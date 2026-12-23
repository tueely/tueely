// How the rewards work, a form to make a card, and one to open a card on
// another phone. Someone with a card in this browser goes straight to it.
import { Form, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsUnder } from "../../../admin/index.js";
import { clientIp, formText, getPageMeta, getTueely, isBot, overLimit } from "../../../server/index.js";
import { BotTrap, Button, Disclosure, Field, Input, Notice, useAnswer } from "../../../ui/index.js";
import { LOYALTY_VOCABULARY } from "../index.js";
import { getCard, keepCard, keptCard, loyaltyPlan, makeCard, openCard, planWords } from "../server.js";
import { PunchCard } from "../ui.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const kept = keptCard(request);
  if (kept && !new URL(request.url).searchParams.has("new")) {
    const card = await getCard(db, { token: kept });
    if (card) throw redirect(site.href("loyalty.card", { token: card.token }));
  }
  const plan = await loyaltyPlan(db, site);
  const words = planWords(site, plan);
  return {
    meta: getPageMeta(context, request, { title: site.t("loyalty.title"), description: words.intro }),
    name: site.site.name,
    plan: { ...words, total: plan.stamps, terms: plan.terms, example: site.t("loyalty.progress", { count: 0, total: plan.stamps }), use: site.t("loyalty.how.useText", { reward: plan.reward }) },
    words: wordsUnder(site.t, LOYALTY_VOCABULARY, "loyalty.how.", "loyalty.join.", "loyalty.open."),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request }: ActionFunctionArgs) {
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const opening = form.get("intent") === "open";
  const problem = (key: string, field: string | null) => ({ form: opening ? ("open" as const) : ("join" as const), field, message: site.t(`loyalty.problem.${key}`) });
  if (isBot(form)) return problem("tooMany", null);
  // Guessing a code takes hundreds of millions of tries: this leaves a few.
  if (await overLimit(db, { bucket: opening ? "loyalty.open" : "loyalty.join", key: clientIp(request), limit: 8, windowMinutes: 60 })) return problem("tooMany", null);
  if (opening) {
    const card = await openCard(db, site, formText(form, "phone", 30), formText(form, "code", 20));
    if (!card) return problem("code", null);
    throw redirect(site.href("loyalty.card", { token: card.token }), { headers: { "Set-Cookie": keepCard(request, card.token) } });
  }
  const made = await makeCard(db, site, { name: formText(form, "name", 60), phone: formText(form, "phone", 30) });
  if (!made.ok) return problem(made.problem, made.problem === "name" ? "name" : "phone");
  throw redirect(site.href("loyalty.card", { token: made.card.token }), { headers: { "Set-Cookie": keepCard(request, made.card.token) } });
}

export default function RewardsPage() {
  const { name, plan, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const answer = useAnswer(result);
  const { state, formData } = useNavigation();
  const sending = state !== "idle" && formData ? (formData.get("intent") === "open" ? "open" : "join") : null;
  const steps = [
    { title: w["loyalty.how.make"], text: w["loyalty.how.makeText"] },
    { title: w["loyalty.how.show"], text: plan.rule },
    { title: w["loyalty.how.use"], text: plan.use },
  ];
  return (
    <main>
      <div className="site-width grid items-center gap-x-16 gap-y-12 pb-20 pt-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:pb-28 lg:pt-20">
        <div>
          <h1 className="display-xl">{plan.heading}</h1>
          <p className="mt-6 max-w-xl text-xl leading-relaxed text-muted-foreground">{plan.intro}</p>
        </div>
        <PunchCard name={name} stamps={0} total={plan.total} label={plan.example} className="rotate-2">
          <span className="block text-sm">{plan.next}</span>
          <span className="block text-lg font-bold first-letter:uppercase">{plan.reward}</span>
        </PunchCard>
      </div>
      <section className="bg-muted">
        <div className="site-width section-pad grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_27rem]">
          <div>
            <h2 className="display-lg">{w["loyalty.how.title"]}</h2>
            <ol className="mt-8 border-t-2 border-foreground">
              {steps.map((step, index) => (
                <li key={step.title} className="grid grid-cols-[3.25rem_minmax(0,1fr)] border-b border-border py-6">
                  <span className="type-number text-4xl leading-none">{index + 1}</span>
                  <div>
                    <h3 className="text-xl font-bold">{step.title}</h3>
                    <p className="mt-1.5 leading-relaxed text-muted-foreground first-letter:uppercase">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            {plan.terms ? <p className="mt-6 max-w-xl whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{plan.terms}</p> : null}
          </div>
          <div ref={answer} className="grid gap-5">
            <div className="rounded-card bg-card p-6 sm:p-8">
              <Form method="post" className="relative grid gap-5">
                <BotTrap />
                <h2 className="display-md">{w["loyalty.join.title"]}</h2>
                {result?.form === "join" && !result.field ? <Notice tone="danger">{result.message}</Notice> : null}
                <Field label={w["loyalty.join.name"]} {...(result?.form === "join" && result.field === "name" ? { error: result.message } : {})}>
                  {(ids) => <Input {...ids} name="name" autoComplete="given-name" maxLength={60} required />}
                </Field>
                <Field label={w["loyalty.join.phone"]} hint={w["loyalty.join.phoneHint"]} {...(result?.form === "join" && result.field === "phone" ? { error: result.message } : {})}>
                  {(ids) => <Input {...ids} name="phone" type="tel" autoComplete="tel" maxLength={30} required />}
                </Field>
                <Button size="lg" disabled={sending !== null}>
                  {sending === "join" ? w["loyalty.join.sending"] : w["loyalty.join.send"]}
                </Button>
              </Form>
            </div>
            <Disclosure large label={w["loyalty.open.title"]} open={result?.form === "open"} className="rounded-card border border-border p-6 sm:px-8">
              <Form method="post" className="relative mt-4 grid gap-5">
                <BotTrap />
                <input type="hidden" name="intent" value="open" />
                <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">{w["loyalty.open.text"]}</p>
                {result?.form === "open" ? <Notice tone="danger">{result.message}</Notice> : null}
                <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-3">
                  <Field label={w["loyalty.join.phone"]}>{(ids) => <Input {...ids} name="phone" type="tel" autoComplete="tel" maxLength={30} required />}</Field>
                  <Field label={w["loyalty.open.code"]}>{(ids) => <Input {...ids} name="code" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={12} required className="uppercase" />}</Field>
                </div>
                <Button tone="secondary" disabled={sending !== null}>
                  {w["loyalty.open.send"]}
                </Button>
              </Form>
            </Disclosure>
          </div>
        </div>
      </section>
    </main>
  );
}
