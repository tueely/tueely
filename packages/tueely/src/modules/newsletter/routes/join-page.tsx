// A page to join the newsletter, to link to from anywhere. The form at the
// foot of every page sends to it too.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsFor } from "../../../admin/index.js";
import { clientIp, formText, getPageMeta, getTueely, isBot, overLimit } from "../../../server/index.js";
import { BotTrap, Button, Field, Input, MessagePage, Notice, PageHeader, PAGE_TOP, useAnswer, waysOn } from "../../../ui/index.js";
import { joinList } from "../server.js";

const WORDS = ["newsletter.heading", "newsletter.intro", "newsletter.email", "newsletter.name", "newsletter.join", "newsletter.joining", "newsletter.consent", "newsletter.joinedTitle"] as const;

export function loader({ context, request }: LoaderFunctionArgs) {
  const { site } = getTueely(context);
  return { meta: getPageMeta(context, request, { title: site.t("newsletter.title"), description: site.t("newsletter.intro") }), words: wordsFor(site.t, WORDS) };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request }: ActionFunctionArgs) {
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const thanks = (message: string) => ({ ok: true as const, message, links: waysOn(site.t("core.error.home"), site.nav.filter((link) => link.place !== "footer")) });
  if (isBot(form)) return thanks(site.t("newsletter.thanks"));
  if (await overLimit(db, { bucket: "newsletter.join", key: clientIp(request), limit: 8, windowMinutes: 60 })) return { ok: false as const, message: site.t("newsletter.problem.tooMany") };
  const result = await joinList(db, { email: formText(form, "email", 160), name: formText(form, "name", 80), consent: site.t("newsletter.consent") });
  if (!result.ok) return { ok: false as const, message: site.t(`newsletter.problem.${result.problem}`) };
  return thanks(site.t("newsletter.joined", { email: result.email }));
}

export default function JoinPage() {
  const { words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const answer = useAnswer(result);
  const sending = useNavigation().state === "submitting";
  if (result?.ok) return <MessagePage ref={answer} title={w["newsletter.joinedTitle"]} text={result.message} links={result.links} />;
  return (
    <main className="pb-24 lg:pb-32">
      <PageHeader title={w["newsletter.heading"]} intro={w["newsletter.intro"]} />
      <div className="site-width">
        <Form ref={answer} method="post" className="relative grid max-w-xl gap-5">
          <BotTrap />
          {result ? <Notice tone="danger">{result.message}</Notice> : null}
          <Field label={w["newsletter.email"]}>{(ids) => <Input {...ids} name="email" type="email" autoComplete="email" maxLength={160} required className="h-13!" />}</Field>
          <Field label={w["newsletter.name"]}>{(ids) => <Input {...ids} name="name" autoComplete="given-name" maxLength={80} className="h-13!" />}</Field>
          <Button size="lg" disabled={sending} className="w-fit">
            {sending ? w["newsletter.joining"] : w["newsletter.join"]}
          </Button>
          <p className="text-sm text-muted-foreground">{w["newsletter.consent"]}</p>
        </Form>
      </div>
    </main>
  );
}
