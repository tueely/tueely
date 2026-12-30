// The page between the test site and the real one. On the real one, things
// are copied in both directions here: see server/copy.ts. On the test site
// it says how that's done, because that one can't reach the real site.
import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { useFetcher, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { CORE_VOCABULARY, dateFormat } from "../../core/index.js";
import { compareSites, formInteger, formText, getTueely, lastCopied, openRealSite, otherSiteAddress, refreshTest, requireStaff, takeFromTest, testSide, type CopyGroup } from "../../server/index.js";
import { Badge, Button, buttonClass, IconArrowUpRight, IconButton, IconCheck, IconChevronDown, Notice } from "../../ui/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, fillWords, wordsUnder } from "../parts.js";

const bare = (address: string) => address.replace(/^https?:\/\//, "").replace(/\/$/, "");
const said = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 300);

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "core.testSite");
  const tueely = getTueely(context);
  const { site } = tueely;
  const isTest = site.env === "dev";
  const usual = otherSiteAddress(tueely, request)!;
  /** Before the real site opens, its address leads nowhere, or to what the business had before. It can have a second one by then. */
  const open = isTest ? await openRealSite(tueely, request) : usual;
  const other = open ?? usual;
  const here = new URL(request.url).origin;
  /** The site's own address, wherever it was opened: before it has it, or on somebody's own computer. */
  const own = isTest ? site.site.testUrl : site.site.url;
  const [ownName, otherName] = [bare(own ?? here), bare(other === usual ? site.otherUrl! : other)];
  const date = dateFormat(site.site.locale, { dateStyle: "medium", timeStyle: "short", timeZone: site.site.timezone });
  const last = await lastCopied(tueely);
  const line = (key: "core.testSite.last" | "core.testSite.lastHere", copied: { at: string; by: string } | null) => (copied ? site.t(key, { when: date.format(new Date(copied.at)), name: copied.by }) : null);

  const test = testSide(tueely);
  let groups: readonly CopyGroup[] = [];
  let isEmpty = false;
  let problem = isTest || test ? null : site.t("core.testSite.notConnected");
  if (test) {
    try {
      ({ groups, isEmpty } = await compareSites(tueely, test, other));
    } catch (error) {
      console.error("The test site couldn't be read:", error);
      problem = site.t("core.testSite.unreadable", { why: said(error) });
    }
  }
  return {
    title: site.t("core.admin.testSite"),
    isTest,
    isOpen: open !== null,
    real: { address: isTest ? other : here, name: isTest ? otherName : ownName },
    test: { address: isTest ? here : other, name: isTest ? ownName : otherName },
    /** This same page on the other site. */
    there: new URL(site.href("core.testSite"), other).href,
    problem,
    groups,
    isEmpty,
    /** Whether a stranger may have written what's on the test site. */
    isAnyones: site.admin?.openTestSite === true,
    lastToTest: line(isTest ? "core.testSite.lastHere" : "core.testSite.last", last.toTest),
    lastToReal: line("core.testSite.last", last.toReal),
    words: wordsUnder(site.t, CORE_VOCABULARY, "core.testSite."),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "core.testSite");
  const tueely = getTueely(context);
  const { t } = tueely.site;
  const test = testSide(tueely);
  if (!test) return { ok: false as const, left: 0, failed: 0, message: t("core.testSite.notConnected") };
  const form = await request.formData();
  const failed = Math.max(0, formInteger(form, "failed") ?? 0);
  const isRefresh = formText(form, "intent", 10) === "refresh";
  try {
    const result = isRefresh
      ? await refreshTest(tueely, test, staff, failed)
      : await takeFromTest(tueely, test, staff, form.getAll("take").filter((id): id is string => typeof id === "string"), failed);
    if (!result.done) return { ok: true as const, left: result.left, failed: result.failed };
    const message = isRefresh ? t("core.testSite.refreshed") : t(result.count === 1 ? "core.testSite.tookOne" : "core.testSite.took", { count: result.count });
    return { ok: true as const, left: 0, failed: 0, message: result.failed > 0 ? `${message} ${t("core.testSite.failed", { count: result.failed })}` : message };
  } catch (error) {
    console.error("Copying between the two sites didn't work:", error);
    return { ok: false as const, left: 0, failed: 0, message: t("core.testSite.stopped", { why: said(error) }) };
  }
}

type Data = Awaited<ReturnType<typeof loader>>;
type Words = Data["words"];

export default function TestSitePage() {
  const data = useLoaderData<typeof loader>();
  const { title, isTest, isOpen, real, test, problem, words: w } = data;
  return (
    <AdminPage title={title} description={w["core.testSite.intro"]}>
      <div className="grid gap-4 md:grid-cols-2">
        <Side name={w["core.testSite.real"]} about={w[isOpen ? "core.testSite.realAbout" : "core.testSite.realSoon"]} site={real} isHere={!isTest} isOpen={isOpen} words={w} className="on-ink" />
        <Side name={w["core.testSite.test"]} about={w["core.testSite.testAbout"]} site={test} isHere={isTest} words={w} className="bg-accent text-accent-foreground" isTaped />
      </div>
      {problem ? <Notice tone="danger">{problem}</Notice> : isTest ? <HowTo data={data} /> : <Copying data={data} />}
    </AdminPage>
  );
}

interface SideProps {
  readonly name: string;
  readonly about: string;
  readonly site: Data["real"];
  readonly isHere: boolean;
  /** Whether there's a site to lead to. Default true. */
  readonly isOpen?: boolean;
  readonly words: Words;
  readonly className: string;
  readonly isTaped?: boolean;
}

/** One of the two sites, on a sign with its address. */
function Side({ name, about, site, isHere, isOpen = true, words: w, className, isTaped = false }: SideProps) {
  return (
    <section className={`relative flex flex-col gap-3 overflow-clip rounded-[min(var(--radius-card),1rem)] px-5 pb-6 pt-4.5 sm:px-6 ${className}`}>
      {isTaped ? <span aria-hidden="true" className="taped absolute inset-x-0 bottom-0" /> : null}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <h2 className="font-semibold">{name}</h2>
        {isHere ? (
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <IconCheck className="size-4" />
            {w["core.testSite.here"]}
          </span>
        ) : !isOpen ? (
          <span className="font-semibold">{w["core.testSite.notOpen"]}</span>
        ) : (
          <a href={site.address} target="_blank" rel="noreferrer" className="tap-box inline-flex items-center gap-1 font-semibold underline underline-offset-4">
            {w["core.testSite.open"]}
            <IconArrowUpRight className="size-4" />
          </a>
        )}
      </div>
      <p className="display-sm break-words">{site.name}</p>
      <p className="max-w-md text-[0.9375rem] leading-relaxed opacity-90">{about}</p>
    </section>
  );
}

/** On the test site: what to do when something on it is ready. */
function HowTo({ data }: { readonly data: Data }) {
  const { words: w, isOpen, there, lastToTest } = data;
  if (!isOpen) {
    return (
      <AdminSection title={w["core.testSite.howTitle"]}>
        <p className="max-w-2xl text-[0.9375rem] leading-relaxed">{w["core.testSite.howLater"]}</p>
      </AdminSection>
    );
  }
  return (
    <AdminSection title={w["core.testSite.howTitle"]}>
      <ol className="grid max-w-2xl gap-3.5 text-[0.9375rem] leading-relaxed">
        {[w["core.testSite.howOpen"], w["core.testSite.howTick"], w["core.testSite.howAgain"]].map((step, index) => (
          <li key={step} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3.5">
            <span aria-hidden="true" className="type-number grid size-7 place-items-center rounded-full bg-primary pt-[0.05em] text-sm text-primary-foreground">
              {index + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <a href={there} target="_blank" rel="noreferrer" className={buttonClass("primary")}>
          {w["core.testSite.howDo"]}
          <IconArrowUpRight className="size-4.5" />
        </a>
        {lastToTest ? <span className="text-sm text-muted-foreground">{lastToTest}</span> : null}
      </div>
    </AdminSection>
  );
}

/** What "all of these" ticks. Not what's newer on the real site: taking that puts an older one back, so it's ticked by itself. */
const usualOf = ({ items }: CopyGroup) => items.filter((item) => !item.isTaken && item.state !== "older").map((item) => item.id);

/** On the real one: from the test site to here, and from here to the test site. */
function Copying({ data }: { readonly data: Data }) {
  const { words: w, groups, isEmpty, isAnyones, lastToTest, lastToReal } = data;
  const copier = useCopier();
  const { left, busy } = copier;
  const free = groups.flatMap((group) => group.items.filter((item) => !item.isTaken).map((item) => item.id));
  // A new real site takes everything, unless someone says otherwise.
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(isEmpty ? groups.flatMap(usualOf) : []));
  const chosen = free.filter((id) => ticked.has(id));
  const tick = (ids: readonly string[], on: boolean) => setTicked((before) => new Set(on ? [...before, ...ids] : [...before].filter((id) => !ids.includes(id))));
  // More than fits on a screen or two starts folded up, with only how many there are of each kind.
  const many = groups.reduce((sum, group) => sum + group.items.length, 0) > 24;
  const going = left > 0 ? fillWords(w["core.testSite.copying"], { left }) : null;
  const about = [w[isEmpty && groups.length > 0 ? "core.testSite.takeFirst" : "core.testSite.takeAbout"], ...(isAnyones ? [w["core.testSite.takeOpen"]] : [])].join(" ");

  return (
    <>
      <ActionNotice result={busy ? null : copier.result} saved="" />
      <AdminSection title={w["core.testSite.take"]} description={about} flush actions={lastToReal ? <span className="text-sm text-muted-foreground">{lastToReal}</span> : undefined}>
        {groups.length === 0 ? (
          <EmptyState>{w["core.testSite.same"]}</EmptyState>
        ) : (
          <copier.Form method="post" onSubmit={copier.start}>
            <input type="hidden" name="intent" value="take" />
            {chosen.map((id) => (
              <input key={id} type="hidden" name="take" value={id} />
            ))}
            {groups.map((group) => (
              <Group key={group.title} group={group} ticked={ticked} tick={tick} opens={many} words={w} />
            ))}
            <div className="sticky bottom-0 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border bg-card px-5 py-4 sm:px-6">
              <Button disabled={busy || chosen.length === 0}>
                {chosen.length === 0 ? w["core.testSite.takeNone"] : chosen.length === 1 ? w["core.testSite.takeOne"] : fillWords(w["core.testSite.takeMany"], { count: chosen.length })}
              </Button>
              {busy && copier.intent === "take" ? <Going>{going}</Going> : null}
            </div>
          </copier.Form>
        )}
      </AdminSection>

      <AdminSection title={w["core.testSite.refresh"]} description={w["core.testSite.refreshAbout"]}>
        <copier.Form
          method="post"
          className="flex flex-wrap items-center gap-x-5 gap-y-3"
          onSubmit={(event) => {
            if (window.confirm(w["core.testSite.refreshConfirm"])) copier.start(event);
            else event.preventDefault();
          }}
        >
          <input type="hidden" name="intent" value="refresh" />
          <Button tone="secondary" disabled={busy}>
            {w["core.testSite.refreshDo"]}
          </Button>
          {busy && copier.intent === "refresh" ? <Going>{going}</Going> : lastToTest ? <span className="text-sm text-muted-foreground">{lastToTest}</span> : null}
        </copier.Form>
      </AdminSection>
    </>
  );
}

function Going({ children }: { readonly children: ReactNode }) {
  return (
    <span role="status" className="text-sm font-medium text-muted-foreground">
      {children}
    </span>
  );
}

/** Everything of one kind that's different, to tick one by one or all at once. */
function Group({ group, ticked, tick, opens, words: w }: { readonly group: CopyGroup; readonly ticked: ReadonlySet<string>; readonly tick: (ids: readonly string[], on: boolean) => void; readonly opens: boolean; readonly words: Words }) {
  const list = useId();
  const [open, setOpen] = useState(!opens);
  const usual = usualOf(group);
  const on = group.items.filter((item) => !item.isTaken && ticked.has(item.id)).length;
  const isAll = usual.length > 0 && usual.every((id) => ticked.has(id));
  const all = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (all.current) all.current.indeterminate = on > 0 && !isAll;
  }, [on, isAll]);
  const box = "size-4.5 shrink-0 accent-[var(--color-link)]";
  return (
    <fieldset className="border-b border-border last-of-type:border-0">
      <legend className="sr-only">{group.title}</legend>
      <div className="flex items-center gap-3 bg-muted/60 pl-5 pr-3 text-sm sm:pl-6 sm:pr-4">
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-3">
          <input ref={all} type="checkbox" checked={isAll} disabled={usual.length === 0} onChange={(event) => tick(event.target.checked ? usual : group.items.map((item) => item.id), event.target.checked)} aria-label={`${group.title}: ${w["core.testSite.all"]}`} className={box} />
          <span className="font-bold">{group.title}</span>
          <span className="type-figures ml-auto text-muted-foreground">{fillWords(w["core.testSite.count"], { ticked: on, count: group.items.length })}</span>
        </label>
        <IconButton aria-expanded={open} aria-controls={list} aria-label={fillWords(w[open ? "core.testSite.hide" : "core.testSite.show"], { title: group.title })} onClick={() => setOpen(!open)} className="min-h-9!">
          <IconChevronDown className={`size-5 transition-transform ${open ? "rotate-180" : ""}`} />
        </IconButton>
      </div>
      {open ? (
        <ul id={list} className="divide-y divide-border">
          {group.items.map((item) => {
            const why = item.isTaken ? w["core.testSite.takenAbout"] : item.state === "older" ? w["core.testSite.olderAbout"] : null;
            return (
              <li key={item.id} className="flex items-start gap-x-4 px-5 sm:px-6">
                <label className={`flex min-w-0 flex-1 items-start gap-3 py-3 text-[0.9375rem] ${item.isTaken ? "" : "cursor-pointer"}`}>
                  <input type="checkbox" checked={ticked.has(item.id) && !item.isTaken} disabled={item.isTaken} onChange={(event) => tick([item.id], event.target.checked)} className={`mt-0.5 ${box}`} />
                  <span className="min-w-0">
                    <span className="mr-2.5 break-words font-medium">{item.name}</span>
                    <Badge tone={item.isTaken ? "danger" : item.state === "new" ? "success" : item.state === "older" ? "accent" : "neutral"}>{item.isTaken ? w["core.testSite.taken"] : w[`core.testSite.${item.state}`]}</Badge>
                    {why ? <span className="mt-1 block text-sm leading-snug text-muted-foreground">{why}</span> : null}
                  </span>
                </label>
                {item.href ? (
                  <a href={item.href} target="_blank" rel="noreferrer" title={w["core.testSite.see"]} aria-label={`${w["core.testSite.see"]}: ${item.name}`} className="tap-box my-2.5 shrink-0 rounded-[min(var(--radius-control),0.5rem)] p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <IconArrowUpRight className="size-4.5" />
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </fieldset>
  );
}

/** Sends a form, and sends it again for as long as there are photos and files to go. */
function useCopier() {
  const fetcher = useFetcher<typeof action>();
  const { state, data, submit } = fetcher;
  const [sent, setSent] = useState<FormData | null>(null);
  const goesOn = sent !== null && data?.ok === true && data.left > 0;
  useEffect(() => {
    if (state !== "idle" || !sent || !data) return;
    if (!goesOn) return setSent(null);
    sent.set("failed", String(data.failed));
    submit(sent, { method: "post" });
  }, [state, data, sent, goesOn, submit]);
  return {
    Form: fetcher.Form,
    start: (event: SubmitEvent<HTMLFormElement>) => setSent(new FormData(event.currentTarget)),
    intent: sent?.get("intent") ?? null,
    left: data?.ok ? data.left : 0,
    busy: state !== "idle" || goesOn,
    result: data ?? null,
  };
}

export { AdminErrorBoundary as ErrorBoundary };
