// The counter's side of the reward cards: type a code, press one button.
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, fillWords, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { formatPhone, localeRegion, siteOrigin } from "../../../core/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, Field, IconClose, IconGift, IconPlus, IconSearch, Input } from "../../../ui/index.js";
import { LOYALTY_VOCABULARY } from "../index.js";
import { deleteCard, findCards, getCard, giveReward, listCardEvents, loyaltyPlan, makeCard, readCardCode, stampCard, undoLast } from "../server.js";
import { PunchCard } from "../ui.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "loyalty.stamp");
  const { db, site } = getTueely(context);
  const { t } = site;
  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("q") ?? "").trim().slice(0, 60);
  const href = site.href("loyalty.admin");
  const [plan, cards, asked] = await Promise.all([loyaltyPlan(db, site), findCards(db, search), getCard(db, { id: searchParams.get("card") ?? "" })]);
  // A whole code can only mean one card: open it.
  const chosen = asked ?? (search && cards[0]?.code === readCardCode(search) ? cards[0] : null);
  const events = chosen ? await listCardEvents(db, chosen.id, 6) : [];
  const region = localeRegion(site.site.locale);
  const day = new Intl.DateTimeFormat(site.site.locale, { dateStyle: "medium", timeZone: site.site.timezone });
  const moment = new Intl.DateTimeFormat(site.site.locale, { dateStyle: "medium", timeStyle: "short", timeZone: site.site.timezone });
  const ready = (count: number) => (count === 0 ? null : count === 1 ? t("loyalty.admin.ready") : t("loyalty.admin.readyMany", { count }));
  return {
    search,
    href,
    total: plan.stamps,
    reward: plan.reward,
    site: site.site.name,
    canManage: staff.permissions.has("loyalty.manage"),
    address: `${siteOrigin(site, request.url).replace(/^https?:\/\//, "")}${site.href("loyalty.join")}`,
    words: { title: t("loyalty.title"), name: t("loyalty.field.name"), phone: t("loyalty.join.phone"), ...wordsUnder(t, LOYALTY_VOCABULARY, "loyalty.admin.") },
    cards: cards.map((card) => ({
      id: card.id,
      name: card.name,
      code: card.code,
      phone: formatPhone(card.phone, region),
      stamps: t("loyalty.progress", { count: Math.min(card.stamps, plan.stamps), total: plan.stamps }),
      ready: ready(card.rewards),
      href: `${href}?${new URLSearchParams({ ...(search ? { q: search } : {}), card: card.id })}`,
      active: card.id === chosen?.id,
    })),
    chosen: chosen
      ? {
          id: chosen.id,
          name: chosen.name,
          code: chosen.code,
          phone: formatPhone(chosen.phone, region),
          stamps: Math.min(chosen.stamps, plan.stamps),
          label: t("loyalty.progress", { count: Math.min(chosen.stamps, plan.stamps), total: plan.stamps }),
          rewards: chosen.rewards,
          ready: ready(chosen.rewards),
          facts: [t("loyalty.admin.since", { when: day.format(new Date(chosen.createdAt)) }), t("loyalty.admin.ever", { count: chosen.stampsEver })],
          events: events.map((event) => ({
            id: event.id,
            text: event.kind === "reward" ? t("loyalty.admin.event.reward") : event.amount === 1 ? t("loyalty.admin.event.stamp") : t("loyalty.admin.event.stamps", { count: event.amount }),
            when: `${moment.format(new Date(event.createdAt))}${event.staff ? ` ${t("loyalty.admin.by", { name: event.staff })}` : ""}`,
          })),
        }
      : null,
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "loyalty.stamp");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const intent = formText(form, "intent", 10);
  const problem = (key: string) => ({ ok: false as const, message: site.t(`loyalty.problem.${key}`) });
  if (intent === "make") {
    const made = await makeCard(db, site, { name: formText(form, "name", 60), phone: formText(form, "phone", 30) });
    return made.ok ? redirect(`${site.href("loyalty.admin")}?card=${made.card.id}`) : problem(made.problem);
  }
  const [card, plan] = await Promise.all([getCard(db, { id: formText(form, "id", 40) }), loyaltyPlan(db, site)]);
  if (!card) return { ok: false as const, message: site.t("loyalty.card.missing") };
  const log = (key: string) => logActivity(db, { actor: staff.name, module: "loyalty", summary: site.t(`loyalty.activity.${key}`, { name: card.name }) });
  if (intent === "stamp") await stampCard(db, plan, card.id, Number(form.get("amount")) || 1, staff.name);
  else if (intent === "give") {
    if (!(await giveReward(db, card.id, staff.name))) return problem("noReward");
    await log("reward");
  } else if (intent === "undo") {
    if (!(await undoLast(db, plan, card.id))) return problem("nothing");
    await log("undo");
  } else if (intent === "delete") {
    await requireStaff(context, request, "loyalty.manage");
    await deleteCard(db, card.id);
    await log("deleted");
    return redirect(site.href("loyalty.admin"));
  }
  return { ok: true as const };
}

export default function AdminCards() {
  const { search, href, total, reward, site, canManage, address, cards, chosen, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const word = useAdminWords();
  return (
    <AdminPage title={w.title} description={w["loyalty.admin.about"]}>
      <ActionNotice result={result && !result.ok ? result : null} saved={word("core.admin.saved")} />
      <Form method="get" action={href} role="search" className="flex max-w-xl gap-2">
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input key={search} type="search" name="q" defaultValue={search} autoFocus aria-label={w["loyalty.admin.search"]} placeholder={w["loyalty.admin.search"]} maxLength={60} className="h-13! pl-12! text-lg!" />
        </div>
        <Button size="lg" tone="secondary">
          {w["loyalty.admin.find"]}
        </Button>
      </Form>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="grid gap-6 xl:order-2">
          {chosen ? (
            <AdminSection>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold">{chosen.name}</h2>
                  <p className="text-sm text-muted-foreground">{chosen.phone}</p>
                </div>
                <Link to={search ? `${href}?q=${encodeURIComponent(search)}` : href} aria-label={w["loyalty.admin.close"]} className="-mr-2 -mt-1 rounded-control p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <IconClose className="size-5" />
                </Link>
              </div>
              <PunchCard name={site} stamps={chosen.stamps} total={total} label={chosen.label} className="mt-5" aside={<span className="text-lg font-bold tracking-[0.12em]">{chosen.code}</span>}>
                <span className="font-semibold">{chosen.label}</span>
              </PunchCard>
              <div className="mt-5 grid gap-2">
                {chosen.rewards > 0 ? (
                  <ActionButton size="lg" tone="ink" fields={{ intent: "give", id: chosen.id }}>
                    <IconGift className="size-5" />
                    {w["loyalty.admin.give"]}: {reward}
                  </ActionButton>
                ) : null}
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 *:w-full">
                  <ActionButton size="lg" tone="primary" fields={{ intent: "stamp", id: chosen.id, amount: "1" }}>
                    <IconPlus className="size-5" />
                    {w["loyalty.admin.stamp"]}
                  </ActionButton>
                  <ActionButton size="lg" fields={{ intent: "stamp", id: chosen.id, amount: "2" }}>
                    {w["loyalty.admin.stampTwo"]}
                  </ActionButton>
                </div>
              </div>
              {chosen.events.length > 0 ? (
                <div className="mt-6">
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="font-bold">{w["loyalty.admin.history"]}</h3>
                    <ActionButton tone="ghost" fields={{ intent: "undo", id: chosen.id }}>
                      {w["loyalty.admin.undo"]}
                    </ActionButton>
                  </div>
                  <ul className="mt-2 border-t border-border">
                    {chosen.events.map((event) => (
                      <li key={event.id} className="flex flex-wrap justify-between gap-x-4 border-b border-border py-2.5 text-sm">
                        <span className="font-semibold">{event.text}</span>
                        <span className="text-muted-foreground">{event.when}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-muted-foreground">
                <p className="flex flex-wrap gap-x-4">
                  {chosen.facts.map((fact) => (
                    <span key={fact}>{fact}</span>
                  ))}
                </p>
                {canManage ? (
                  <ActionButton tone="ghost" className="text-danger" fields={{ intent: "delete", id: chosen.id }} confirm={fillWords(w["loyalty.admin.deleteConfirm"], { name: chosen.name })}>
                    {w["loyalty.admin.delete"]}
                  </ActionButton>
                ) : null}
              </div>
            </AdminSection>
          ) : (
            <AdminSection title={w["loyalty.admin.add"]} description={fillWords(w["loyalty.admin.addHint"], { address })}>
              <Form method="post" className="grid gap-4">
                <input type="hidden" name="intent" value="make" />
                <Field label={w.name}>{(ids) => <Input {...ids} name="name" maxLength={60} required />}</Field>
                <Field label={w.phone}>{(ids) => <Input {...ids} name="phone" type="tel" maxLength={30} required />}</Field>
                <Button tone="secondary" disabled={busy}>
                  {w["loyalty.admin.addIt"]}
                </Button>
              </Form>
            </AdminSection>
          )}
        </div>
        <AdminSection flush title={search ? w["loyalty.admin.results"] : w["loyalty.admin.recent"]}>
          {cards.length === 0 ? <EmptyState>{search ? w["loyalty.admin.noneFound"] : w["loyalty.admin.none"]}</EmptyState> : null}
          <ul>
            {cards.map((card) => (
              <li key={card.id} className={`relative flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-border px-5 py-3.5 last:border-0 hover:bg-muted/50 sm:px-6 ${card.active ? "bg-primary-soft hover:bg-primary-soft" : ""}`}>
                <div>
                  <p className="flex items-center gap-3">
                    <Link to={card.href} preventScrollReset aria-current={card.active ? "true" : undefined} className="font-bold after:absolute after:inset-0">
                      {card.name}
                    </Link>
                    {card.ready ? <Badge tone="accent">{card.ready}</Badge> : null}
                  </p>
                  <p className="text-sm text-muted-foreground">{card.phone}</p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold">{card.stamps}</p>
                  <p className="tracking-[0.08em] text-muted-foreground">{card.code}</p>
                </div>
              </li>
            ))}
          </ul>
        </AdminSection>
      </div>
    </AdminPage>
  );
}
