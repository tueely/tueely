// Discounts and refunds someone at the till asks for, for whoever may allow
// them. Made for a phone: the question, and two large buttons.
import { useEffect } from "react";
import { useLoaderData, useActionData, useRevalidator, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, wordsFor } from "../../../admin/index.js";
import { dateFormat } from "../../../core/index.js";
import { formText, getTueely, requireStaff } from "../../../server/index.js";
import { formatPrice, Notice } from "../../../ui/index.js";
import { answerApproval, listApprovals } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

/** Someone is standing at the till while this is open. */
const EVERY = 5_000;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "ordering.approvals");
  const { db, site } = getTueely(context);
  const { currency, locale, timezone } = site.site;
  const time = dateFormat(locale, { timeStyle: "short", timeZone: timezone });
  return {
    approvals: (await listApprovals(db)).map(({ id, kind, amountMinor, detail, askedBy, createdAt }) => ({
      id,
      question: site.t(`ordering.approvals.${kind}`, { name: askedBy, amount: formatPrice(amountMinor, currency, locale) }),
      detail,
      at: time.format(new Date(createdAt)),
    })),
    words: wordsFor(site.t, ["ordering.approvals.title", "ordering.approvals.about", "ordering.approvals.none", "ordering.approvals.allow", "ordering.approvals.refuse", "core.admin.saved"]),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.approvals");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const isAnswered = await answerApproval(db, staff, formText(form, "id", 40), formText(form, "intent", 10) === "allow");
  return isAnswered ? { ok: true as const } : { ok: false as const, message: site.t("ordering.approvals.gone") };
}

export default function AdminApprovalsPage() {
  const { approvals, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const revalidator = useRevalidator();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (revalidator.state === "idle" && document.visibilityState === "visible") void revalidator.revalidate();
    }, EVERY);
    return () => window.clearInterval(timer);
  }, [revalidator]);

  return (
    <AdminPage title={w["ordering.approvals.title"]} description={w["ordering.approvals.about"]} narrow>
      {result && !result.ok ? <Notice tone="danger">{result.message}</Notice> : <ActionNotice result={result} saved={w["core.admin.saved"]} />}
      {approvals.length === 0 ? (
        <AdminSection>
          <EmptyState>{w["ordering.approvals.none"]}</EmptyState>
        </AdminSection>
      ) : (
        approvals.map((approval) => (
          <AdminSection key={approval.id}>
            <h2 className="text-lg font-bold leading-snug">{approval.question}</h2>
            {approval.detail ? <p className="mt-1 text-[0.9375rem] leading-relaxed text-muted-foreground">{approval.detail}</p> : null}
            <p className="mt-0.5 text-sm text-muted-foreground">{approval.at}</p>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:flex">
              <ActionButton tone="primary" size="lg" fields={{ intent: "allow", id: approval.id }}>
                {w["ordering.approvals.allow"]}
              </ActionButton>
              <ActionButton size="lg" fields={{ intent: "refuse", id: approval.id }}>
                {w["ordering.approvals.refuse"]}
              </ActionButton>
            </div>
          </AdminSection>
        ))
      )}
    </AdminPage>
  );
}
