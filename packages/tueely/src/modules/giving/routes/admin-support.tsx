// How people can give or help, all on one page: the words, the amounts, the
// ways, the goals and the small print.
import { useState } from "react";
import { Form, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditingLock, fillWords, JsonField, MarkdownEditor, MoneyInput, newRowId, PhotoField, PhotoPicker, RowsEditor, SaveBar, stay, UnsavedGuard, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { currencyDigits, parseAmount } from "../../../core/index.js";
import { editing, editingProblem, formText, getTueely, logActivity, photoProblem, readImageField, requireStaff } from "../../../server/index.js";
import { Button, buttonClass, Field, formatPrice, IconBank, IconBanknote, IconButton, IconCreditCard, IconExternalLink, IconFileText, IconHandHeart, IconPlus, IconTarget, IconTrash, Input, TextArea, type IconComponent } from "../../../ui/index.js";
import { GIVING_VOCABULARY } from "../index.js";
import { getPlan, MOST_AMOUNTS, readAmounts, readGoals, readHelps, readWays, savePlan, typedAmount, WAY_KINDS, type GivingGoal, type GivingWay, type WayKind } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const FORM = "giving-form";
/** The page that's locked while someone changes it. There's only one. */
const LOCK = editing("giving.index", "page");

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "giving.edit");
  const { db, site } = getTueely(context);
  const plan = await getPlan(db);
  const { currency } = site.site;
  const typed = (minor: number) => typedAmount(minor, currency);
  return {
    plan: {
      ...plan,
      amounts: plan.amounts.map((amount) => ({ id: amount.id, text: amount.text, amount: typed(amount.minor) })),
      goals: plan.goals.map((goal) => ({ ...goal, raised: typed(goal.raisedMinor), target: typed(goal.targetMinor) })),
    },
    lock: LOCK,
    currency,
    locale: site.site.locale,
    href: site.href("giving.index"),
    title: site.t("giving.title"),
    about: site.t("giving.admin.about"),
    introPlaceholder: site.t("giving.intro", { site: site.site.name }),
    helpHref: site.t("giving.admin.helpHref", { example: site.hasRoute("sharing.index") ? site.href("sharing.index") : "/" }),
    buttonExample: site.t("giving.giveAmountWith", { amount: "{amount}", way: "PayPal" }),
    words: wordsUnder(site.t, GIVING_VOCABULARY, "giving.admin.", "giving.way."),
  };
}

/** What the browser sent, with typed amounts as whole numbers. */
function readLists(json: string, currency: string) {
  let sent: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(json);
    if (typeof value === "object" && value !== null) sent = value as Record<string, unknown>;
  } catch {
    // Not from the page: nothing in it to keep.
  }
  const rows = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null) : []);
  const minor = (value: unknown) => (typeof value === "string" ? (parseAmount(value.trim(), currencyDigits(currency)) ?? 0) : 0);
  return {
    amounts: readAmounts(rows(sent.amounts).map((row) => ({ ...row, minor: minor(row.amount) }))),
    ways: readWays(sent.ways),
    goals: readGoals(rows(sent.goals).map((row) => ({ ...row, raisedMinor: minor(row.raised), targetMinor: minor(row.target) }))),
    helps: readHelps(sent.helps),
    /** A payment page whose address can't be opened. */
    lost: rows(sent.ways).find((way) => way.kind === "link" && typeof way.url === "string" && way.url.trim() !== "" && readWays([{ ...way, title: way.title || "-" }])[0]?.url === ""),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "giving.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const problem = await editingProblem(tueely, form, LOCK);
  if (problem) return { ok: false as const, way: null, message: problem };
  const before = await getPlan(db);
  const image = await readImageField(tueely, form, "image", before.imageUrl);
  if (!image.ok) return { ok: false as const, way: null, message: photoProblem(tueely, image.problem) };
  const { lost, ...lists } = readLists(formText(form, "lists", 100_000), site.site.currency);
  if (lost) return { ok: false as const, way: String(lost.id ?? ""), message: `${String(lost.title ?? "")}: ${site.t("giving.admin.urlFix")}` };
  await savePlan(db, {
    intro: formText(form, "intro", 300),
    body: formText(form, "body", 20_000),
    imageUrl: image.url,
    imageAlt: formText(form, "imageAlt", 200),
    note: formText(form, "note", 2000),
    ...lists,
  });
  await logActivity(db, { actor: staff.name, module: "giving", summary: site.t("giving.activity.saved") });
  return { ok: true as const, way: null, message: null };
}

const WAY_ICONS: Readonly<Record<WayKind, IconComponent>> = { link: IconCreditCard, transfer: IconBank, cheque: IconFileText, cash: IconBanknote, other: IconHandHeart };

type Data = Awaited<ReturnType<typeof loader>>;
type EditedGoal = Omit<GivingGoal, "raisedMinor" | "targetMinor"> & { readonly raised: string; readonly target: string };

export default function AdminSupport() {
  const { plan, lock, currency, locale, href, title, about, introPlaceholder, helpHref, buttonExample, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const money = (amount: string) => formatPrice(parseAmount(amount.trim(), currencyDigits(currency)) ?? 0, currency, locale, { round: true });
  const [amounts, setAmounts] = useState([...plan.amounts]);
  const [ways, setWays] = useState([...plan.ways]);
  const [goals, setGoals] = useState<EditedGoal[]>(plan.goals.map(({ raisedMinor: _, targetMinor: __, ...goal }) => goal));
  const [helps, setHelps] = useState([...plan.helps]);
  const [openWay, setOpenWay] = useState<string | null>(null);
  const [openGoal, setOpenGoal] = useState<string | null>(null);
  const [adding, setAdding] = useState(plan.ways.length === 0);
  const start = (kind: WayKind) => {
    const line = (label: string) => ({ label, value: "" });
    const id = newRowId();
    const details = kind === "transfer" ? [line(w["giving.way.transfer.to"]), line(w["giving.way.transfer.message"])] : kind === "cheque" ? [line(w["giving.way.cheque.to"]), line(w["giving.way.cheque.post"])] : [];
    setWays([...ways, { id, on: true, kind, title: kind === "link" ? "PayPal" : kind === "other" ? "" : w[`giving.way.${kind}`], text: "", url: "", button: "", details }]);
    setOpenWay(id);
    setAdding(false);
  };
  return (
    <AdminPage
      title={title}
      description={about}
      actions={
        <a href={href} className={buttonClass("secondary", "sm")}>
          <IconExternalLink className="size-4" />
          {w["giving.admin.see"]}
        </a>
      }
    >
      <ActionNotice result={result?.ok === false ? { ok: false, message: result.message } : result ? { ok: true } : null} saved={word("core.admin.saved")} />
      <UnsavedGuard form={FORM} />
      <div className="flex max-w-5xl flex-col gap-6">
        <EditingLock editing={lock} form={FORM}>
          <Form method="post" encType="multipart/form-data" id={FORM} className="grid gap-6">
            <JsonField name="lists" value={{ amounts, ways, goals, helps }} />
            <AdminSection title={w["giving.admin.ways"]} description={w["giving.admin.waysAbout"]} flush>
              <RowsEditor rows={ways} onChange={setWays} opens open={openWay} onOpen={setOpenWay} name={(way) => way.title || w[`giving.way.${way.kind}`]} about={(way) => (way.title === w[`giving.way.${way.kind}`] ? null : w[`giving.way.${way.kind}`])} icon={(way) => WAY_ICONS[way.kind]}>
                {(way, change) => <WayFields way={way} change={change} words={w} example={buttonExample} />}
              </RowsEditor>
              <div className={`p-4 sm:px-6 sm:py-5 ${ways.length > 0 ? "border-t border-border" : ""}`}>
                {adding ? (
                  <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {WAY_KINDS.map((kind) => {
                      const Icon = WAY_ICONS[kind];
                      return (
                        <li key={kind}>
                          <button type="button" onClick={() => start(kind)} className="flex size-full cursor-pointer items-start gap-3 rounded-[min(var(--radius-control),0.75rem)] border border-border bg-card p-3.5 text-left transition-colors hover:border-muted-foreground/60 hover:bg-muted">
                            <Icon className="mt-px size-5 shrink-0 text-link" />
                            <span>
                              <span className="block text-[0.9375rem] font-semibold leading-snug">{w[`giving.way.${kind}`]}</span>
                              <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted-foreground">{w[`giving.way.${kind}About`]}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <AddButton onClick={() => setAdding(true)}>{w["giving.admin.addWay"]}</AddButton>
                )}
              </div>
            </AdminSection>

            <AdminSection title={w["giving.admin.amounts"]} description={w["giving.admin.amountsAbout"]} flush>
              <RowsEditor rows={amounts} onChange={setAmounts} name={(amount, index) => amount.amount || `${index + 1}`}>
                {(amount, change) => (
                  <div className="grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)]">
                    <MoneyInput value={amount.amount} onChange={(value) => change({ amount: value })} currency={currency} label={w["giving.admin.amount"]} />
                    <Input value={amount.text} onChange={(event) => change({ text: event.target.value })} onKeyDown={stay} maxLength={160} aria-label={w["giving.admin.amountText"]} placeholder={w["giving.admin.amountText"]} />
                  </div>
                )}
              </RowsEditor>
              <div className={`p-4 sm:px-6 sm:py-5 ${amounts.length > 0 ? "border-t border-border" : ""}`}>
                <AddButton disabled={amounts.length >= MOST_AMOUNTS} onClick={() => setAmounts([...amounts, { id: newRowId(), amount: "", text: "" }])}>
                  {w["giving.admin.addAmount"]}
                </AddButton>
              </div>
            </AdminSection>

            <AdminSection title={w["giving.admin.goals"]} description={w["giving.admin.goalsAbout"]} flush>
              <RowsEditor rows={goals} onChange={setGoals} opens open={openGoal} onOpen={setOpenGoal} name={(goal) => goal.title || w["giving.admin.addGoal"]} about={(goal) => (goal.target ? fillWords(w["giving.admin.goalSoFar"], { raised: money(goal.raised), target: money(goal.target) }) : null)} icon={() => IconTarget}>
                {(goal, change) => <GoalFields goal={goal} change={change} words={w} currency={currency} />}
              </RowsEditor>
              <div className={`p-4 sm:px-6 sm:py-5 ${goals.length > 0 ? "border-t border-border" : ""}`}>
                <AddButton
                  onClick={() => {
                    const id = newRowId();
                    setGoals([...goals, { id, on: true, title: "", text: "", photo: "", photoAlt: "", raised: "", target: "", endsOn: "" }]);
                    setOpenGoal(id);
                  }}
                >
                  {w["giving.admin.addGoal"]}
                </AddButton>
              </div>
            </AdminSection>

            <AdminSection title={w["giving.admin.words"]}>
              <div className="grid gap-5">
                <Field label={w["giving.admin.intro"]}>{(ids) => <TextArea {...ids} name="intro" defaultValue={plan.intro} placeholder={introPlaceholder} maxLength={300} rows={2} />}</Field>
                <MarkdownEditor name="body" label={w["giving.admin.body"]} defaultValue={plan.body} rows={9} />
                <div className="grid gap-5 sm:grid-cols-2">
                  <PhotoField name="image" label={w["giving.admin.photo"]} current={plan.imageUrl} />
                  <Field label={word("core.photo.alt")} hint={word("core.photo.altHint")}>
                    {(ids) => <TextArea {...ids} name="imageAlt" defaultValue={plan.imageAlt} maxLength={200} rows={3} />}
                  </Field>
                </div>
              </div>
            </AdminSection>

            <AdminSection title={w["giving.admin.helps"]} description={w["giving.admin.helpsAbout"]} flush>
              <RowsEditor rows={helps} onChange={setHelps} name={(help, index) => help.title || `${index + 1}`}>
                {(help, change) => (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input value={help.title} onChange={(event) => change({ title: event.target.value })} onKeyDown={stay} maxLength={120} aria-label={w["giving.admin.helpTitle"]} placeholder={w["giving.admin.helpTitle"]} />
                    <Input value={help.href} onChange={(event) => change({ href: event.target.value })} onKeyDown={stay} maxLength={500} aria-label={helpHref} placeholder={helpHref} />
                    <Input value={help.text} onChange={(event) => change({ text: event.target.value })} onKeyDown={stay} maxLength={300} aria-label={w["giving.admin.helpText"]} placeholder={w["giving.admin.helpText"]} className="sm:col-span-2" />
                  </div>
                )}
              </RowsEditor>
              <div className={`p-4 sm:px-6 sm:py-5 ${helps.length > 0 ? "border-t border-border" : ""}`}>
                <AddButton onClick={() => setHelps([...helps, { id: newRowId(), title: "", text: "", href: "" }])}>{w["giving.admin.addHelp"]}</AddButton>
              </div>
            </AdminSection>

            <AdminSection>
              <Field label={w["giving.admin.note"]} hint={w["giving.admin.noteHint"]}>
                {(ids) => <TextArea {...ids} name="note" defaultValue={plan.note} maxLength={2000} rows={3} />}
              </Field>
            </AdminSection>
          </Form>
          <SaveBar form={FORM} />
        </EditingLock>
      </div>
    </AdminPage>
  );
}

type Words = Data["words"];

function AddButton({ children, ...button }: { readonly children: string; readonly disabled?: boolean; readonly onClick: () => void }) {
  return (
    <Button type="button" tone="secondary" {...button}>
      <IconPlus className="size-4.5" />
      {children}
    </Button>
  );
}

function WayFields({ way, change, words: w, example }: { readonly way: GivingWay; readonly change: (next: Partial<GivingWay>) => void; readonly words: Words; readonly example: string }) {
  const { details } = way;
  const setDetail = (at: number, next: Partial<GivingWay["details"][number]>) => change({ details: details.map((detail, index) => (index === at ? { ...detail, ...next } : detail)) });
  return (
    <>
      <Field label={w["giving.admin.wayTitle"]}>{(ids) => <Input {...ids} value={way.title} onChange={(event) => change({ title: event.target.value })} onKeyDown={stay} maxLength={80} className="max-w-md" />}</Field>
      {way.kind === "link" ? (
        <>
          <Field label={w["giving.admin.url"]} hint={w["giving.admin.urlHint"]}>
            {(ids) => <Input {...ids} value={way.url} onChange={(event) => change({ url: event.target.value })} onKeyDown={stay} maxLength={500} inputMode="url" placeholder="https://" />}
          </Field>
          <Field label={w["giving.admin.button"]} hint={fillWords(w["giving.admin.buttonHint"], { example })}>
            {(ids) => <Input {...ids} value={way.button} onChange={(event) => change({ button: event.target.value })} onKeyDown={stay} maxLength={60} className="max-w-md" />}
          </Field>
        </>
      ) : (
        <>
          <Field label={w["giving.admin.wayText"]}>{(ids) => <TextArea {...ids} value={way.text} onChange={(event) => change({ text: event.target.value })} maxLength={2000} rows={3} />}</Field>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{w["giving.admin.details"]}</legend>
            <div className="grid gap-2">
              {details.map((detail, index) => (
                <div key={index} className="grid grid-cols-[minmax(0,1fr)_2.5rem] gap-2 sm:grid-cols-[14rem_minmax(0,1fr)_2.5rem]">
                  <Input value={detail.label} onChange={(event) => setDetail(index, { label: event.target.value })} onKeyDown={stay} maxLength={60} aria-label={w["giving.admin.detailLabel"]} placeholder={w["giving.admin.detailLabel"]} className="max-sm:col-span-2" />
                  <Input value={detail.value} onChange={(event) => setDetail(index, { value: event.target.value })} onKeyDown={stay} maxLength={300} aria-label={`${w["giving.admin.detailValue"]}: ${detail.label}`} placeholder={w["giving.admin.detailValue"]} />
                  <IconButton aria-label={`${w["giving.admin.details"]}: ${detail.label}`} onClick={() => change({ details: details.filter((_, at) => at !== index) })}>
                    <IconTrash className="size-4" />
                  </IconButton>
                </div>
              ))}
              <span>
                <Button type="button" tone="ghost" size="sm" onClick={() => change({ details: [...details, { label: "", value: "" }] })}>
                  <IconPlus className="size-4" />
                  {w["giving.admin.addDetail"]}
                </Button>
              </span>
            </div>
          </fieldset>
        </>
      )}
    </>
  );
}

function GoalFields({ goal, change, words: w, currency }: { readonly goal: EditedGoal; readonly change: (next: Partial<EditedGoal>) => void; readonly words: Words; readonly currency: string }) {
  return (
    <PhotoPicker label={w["giving.admin.photo"]} photo={goal.photo} photoAlt={goal.photoAlt} onChange={change}>
      <Field label={w["giving.admin.goalTitle"]}>{(ids) => <Input {...ids} value={goal.title} onChange={(event) => change({ title: event.target.value })} onKeyDown={stay} maxLength={120} />}</Field>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label={w["giving.admin.raised"]}>{(ids) => <MoneyInput {...ids} value={goal.raised} onChange={(raised) => change({ raised })} currency={currency} />}</Field>
        <Field label={w["giving.admin.target"]} hint={w["giving.admin.targetHint"]}>
          {(ids) => <MoneyInput {...ids} value={goal.target} onChange={(target) => change({ target })} currency={currency} />}
        </Field>
      </div>
      <Field label={w["giving.admin.goalText"]}>{(ids) => <TextArea {...ids} value={goal.text} onChange={(event) => change({ text: event.target.value })} maxLength={600} rows={3} />}</Field>
      <Field label={w["giving.admin.endsOn"]} hint={w["giving.admin.endsOnHint"]}>
        {(ids) => <Input {...ids} type="date" value={goal.endsOn} onChange={(event) => change({ endsOn: event.target.value })} onKeyDown={stay} className="max-w-52" />}
      </Field>
    </PhotoPicker>
  );
}
