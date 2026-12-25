// The admin's first page: what needs an answer, how it's going, and what's
// next. Every feature that's on puts its own figures here.
import { Link, useLoaderData, type LoaderFunctionArgs } from "react-router";
import type { DashboardList } from "../../core/index.js";
import { getSiteData, getTueely, requireStaff } from "../../server/index.js";
import { Disclosure, IconCheck, IconChevronRight, MoreLink, NamedIcon, OpenStatus } from "../../ui/index.js";
import { ColumnChart, Figures, fullRows } from "../charts.js";
import { adminGreeting, adminHome } from "../data.js";
import { AdminErrorBoundary, AdminPage, AdminSection, fillWords, useAdminFrame, useDrawsLook, wordsFor } from "../parts.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request);
  const { site } = getTueely(context);
  const [home, data] = await Promise.all([adminHome(context, staff), getSiteData(context, request)]);
  return {
    ...home,
    ...adminGreeting(context, staff),
    status: data.hours?.status ?? null,
    words: wordsFor(site.t, ["core.dashboard.todo", "core.dashboard.todoNone", "core.dashboard.start", "core.dashboard.done", "core.dashboard.table", "core.dashboard.day", "core.dashboard.all", "core.dashboard.progress"]),
  };
}

export default function AdminHome() {
  const { title, date, status, figures, charts, lists, setup, words } = useLoaderData<typeof loader>();
  const frame = useAdminFrame();
  const links = frame?.links ?? [];
  const drawsLook = useDrawsLook();
  const steps = setup.filter((step) => drawsLook || step.href !== frame?.look);
  const counted = links.filter((link) => link.count !== null);
  const todo = counted.filter((link) => link.count);
  const tiles = fullRows(todo.length);
  // The first list sits beside the chart. Without a chart they all go below, side by side.
  const beside = charts.length > 0 ? lists[0] : undefined;
  const rest = beside ? lists.slice(1) : lists;

  return (
    <AdminPage
      title={title}
      description={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {date}
          {status ? <OpenStatus status={status} className="text-[0.9375rem]!" /> : null}
        </span>
      }
    >
      {steps.some((step) => !step.done) ? <Setup steps={steps} words={words} /> : null}

      {counted.length > 0 ? (
        <section aria-label={words["core.dashboard.todo"]}>
          {todo.length > 0 ? (
            <ul className="grid grid-cols-12 gap-px overflow-hidden rounded-[min(var(--radius-card),1rem)] bg-[color-mix(in_oklab,var(--color-primary-foreground)_22%,var(--color-primary))]">
              {todo.map((link, index) => (
                <li key={link.href} className={`${todo.length % 2 === 1 && index === todo.length - 1 ? "col-span-12" : "col-span-6"} ${tiles[index]}`}>
                  <Link to={link.href} className="group flex h-full flex-col gap-x-4 gap-y-1.5 bg-primary px-5 py-4 text-primary-foreground transition-colors -outline-offset-4 hover:bg-primary-hover sm:flex-row sm:items-center sm:py-5">
                    <span className="type-number text-4xl leading-none">{link.count}</span>
                    <span className="min-w-0 flex-1 text-[0.9375rem] font-semibold leading-snug sm:text-base">{link.countLabel}</span>
                    <IconChevronRight className="hidden size-5 shrink-0 transition-transform group-hover:translate-x-0.5 sm:block" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-3 rounded-[min(var(--radius-card),1rem)] border border-border bg-card px-5 py-4 text-[0.9375rem]">
              <IconCheck className="size-5 shrink-0 text-success" />
              {words["core.dashboard.todoNone"]}
            </p>
          )}
        </section>
      ) : null}

      {figures.length > 0 ? <Figures figures={figures} /> : null}

      {charts.length > 0 ? (
        <div className={`grid items-start gap-6 ${beside ? "xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]" : ""}`}>
          <div className="grid min-w-0 gap-6">
            {charts.map(({ title: name, href, ...chart }) => (
              <AdminSection key={name} title={name} actions={href ? <MoreLink href={href} label={words["core.dashboard.all"]} className="text-sm!" /> : undefined}>
                <ColumnChart chart={chart} label={name} words={{ table: words["core.dashboard.table"], day: words["core.dashboard.day"] }} />
              </AdminSection>
            ))}
          </div>
          {beside ? <ListPanel list={beside} all={words["core.dashboard.all"]} /> : null}
        </div>
      ) : null}

      {rest.length > 0 ? (
        <div className={`grid items-start gap-6 ${rest.length === 1 ? "" : rest.length % 3 === 0 ? "md:grid-cols-2 xl:grid-cols-3" : "md:grid-cols-2"}`}>
          {rest.map((list) => (
            <ListPanel key={list.title} list={list} all={words["core.dashboard.all"]} />
          ))}
        </div>
      ) : null}

      {/* Someone with little to do here, such as a driver, gets their few links large. */}
      {figures.length === 0 && charts.length === 0 && lists.length === 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {links.map((link) => (
            <li key={link.href}>
              <Link to={link.href} className="flex h-full items-start gap-4 rounded-[min(var(--radius-card),1rem)] border border-border bg-card p-5 transition-colors hover:border-muted-foreground/50">
                {link.icon ? <NamedIcon name={link.icon} className="mt-0.5 size-6 shrink-0 text-link" /> : null}
                <span>
                  <span className="block font-semibold">{link.label}</span>
                  {link.description ? <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{link.description}</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </AdminPage>
  );
}

type Data = Awaited<ReturnType<typeof loader>>;

/** What's left to do before the site is ready, each with where it's done. */
function Setup({ steps, words: w }: { readonly steps: Data["setup"]; readonly words: Data["words"] }) {
  const left = steps.filter((step) => !step.done);
  const done = steps.filter((step) => step.done);
  return (
    <AdminSection flush>
      <div className="grid gap-x-10 gap-y-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <div>
          <h2 className="text-lg font-bold leading-snug">{w["core.dashboard.start"]}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{fillWords(w["core.dashboard.progress"], { done: done.length, count: steps.length })}</p>
          <div aria-hidden="true" className="mt-4 h-2 max-w-64 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(done.length / steps.length) * 100}%` }} />
          </div>
        </div>
        <div>
          <ul className="border-t border-border lg:-mt-3 lg:border-t-0">
            {left.map((step) => (
              <li key={step.label} className="border-b border-border">
                <Link to={step.href} className="group flex items-center gap-3 py-3 font-semibold">
                  <span className="size-5 shrink-0 rounded-full border-2 border-muted-foreground/40 group-hover:border-ink" />
                  <span className="min-w-0 flex-1">{step.label}</span>
                  <IconChevronRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
          {done.length > 0 ? (
            <Disclosure label={w["core.dashboard.done"]} className="mt-3.5 text-sm">
              <ul className="mt-2.5 grid gap-1.5">
                {done.map((step) => (
                  <li key={step.label}>
                    <Link to={step.href} className="flex items-center gap-2.5 text-muted-foreground hover:text-foreground">
                      <IconCheck className="size-4 shrink-0 text-success" />
                      {step.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Disclosure>
          ) : null}
        </div>
      </div>
    </AdminSection>
  );
}

function ListPanel({ list, all }: { readonly list: DashboardList; readonly all: string }) {
  return (
    <AdminSection title={list.title} flush actions={list.href ? <MoreLink href={list.href} label={all} className="text-sm!" /> : undefined}>
      {list.rows.length === 0 ? (
        <p className="px-5 py-6 text-[0.9375rem] leading-relaxed text-muted-foreground sm:px-6">{list.empty}</p>
      ) : (
        <ul>
          {list.rows.map((row) => {
            const body = (
              <>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{row.title}</span>
                  {row.detail ? <span className="block truncate text-sm text-muted-foreground">{row.detail}</span> : null}
                </span>
                {row.aside ? <span className="type-figures shrink-0 text-right text-sm font-semibold">{row.aside}</span> : null}
              </>
            );
            const look = "flex items-start justify-between gap-4 px-5 py-3 text-[0.9375rem] sm:px-6";
            return (
              <li key={row.id} className="border-b border-border last:border-0">
                {row.href ? (
                  <Link to={row.href} className={`${look} hover:bg-muted/60`}>
                    {body}
                  </Link>
                ) : (
                  <div className={look}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </AdminSection>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
