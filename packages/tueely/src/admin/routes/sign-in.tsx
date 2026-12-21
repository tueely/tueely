// Staff sign-in: with Google, the shared access code, or a PIN, whichever
// the site turned on. Shown full screen, outside the site's own frame.
import { useState } from "react";
import { Form, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import {
  formChecked,
  formText,
  getStaff,
  getTueely,
  safeNext,
  signInForDevelopment,
  signInOptions,
  signInWithCode,
  signInWithPin,
  type SignInProblem,
} from "../../server/index.js";
import { Button, buttonClass, Checkbox, Field, Input, Notice, STAFF_PAGE } from "../../ui/index.js";

export const handle = STAFF_PAGE;

const PROBLEMS: readonly string[] = ["wrong", "wrongPin", "tooMany", "paused", "notSetUp", "notStaff", "expired", "failed", "signedOut"];

export async function loader({ context, request }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { site } = tueely;
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"), site.href("core.admin"));
  if (await getStaff(context, request)) throw redirect(next);
  const options = signInOptions(tueely, request);
  const error = url.searchParams.get("error");
  const email = url.searchParams.get("email")?.slice(0, 254) ?? "";
  const message =
    error && PROBLEMS.includes(error) ? site.t(error === "signedOut" ? "core.signIn.signedOut" : `core.signIn.${error}`, { email }) : null;
  return {
    siteName: site.site.name,
    next,
    options,
    anyWay: options.google || options.code || options.pin || options.dev,
    googleHref: `${site.href("core.google")}?next=${encodeURIComponent(next)}`,
    message,
    messageTone: error === "signedOut" ? ("success" as const) : ("danger" as const),
    words: {
      title: site.t("core.signIn.title"),
      google: site.t("core.signIn.google"),
      code: site.t("core.signIn.code"),
      codeHint: site.t("core.signIn.codeHint"),
      pin: site.t("core.signIn.pin"),
      submit: site.t("core.signIn.submit"),
      dev: site.t("core.signIn.dev"),
      or: site.t("core.signIn.or"),
      trust: site.t("core.signIn.trust"),
      notSetUp: site.t("core.signIn.notSetUp"),
      clear: "⌫",
    },
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => [
  { title: loaderData ? `${loaderData.words.title} · ${loaderData.siteName}` : "Sign in" },
  { name: "robots", content: "noindex, nofollow" },
];

export async function action({ context, request }: ActionFunctionArgs) {
  const { site } = getTueely(context);
  const form = await request.formData();
  const next = safeNext(formText(form, "next", 500), site.href("core.admin"));
  const intent = formText(form, "intent", 10);
  const result =
    intent === "code"
      ? await signInWithCode(context, request, formText(form, "code", 200))
      : intent === "pin"
        ? await signInWithPin(context, request, formText(form, "pin", 20), { trust: formChecked(form, "trust") })
        : intent === "dev"
          ? await signInForDevelopment(context, request)
          : ({ ok: false, problem: "wrong" } as const);
  if (result.ok) throw redirect(next, { headers: result.headers });
  return { intent, message: site.t(`core.signIn.${result.problem satisfies SignInProblem}`) };
}

export default function SignIn() {
  const { siteName, next, options, anyWay, googleHref, message, messageTone, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-card border border-border bg-card p-8 shadow-sm">
        <header className="text-center">
          <p className="text-sm text-muted-foreground">{siteName}</p>
          <h1 className="font-display text-2xl font-semibold text-foreground">{words.title}</h1>
        </header>

        {result?.message ? <Notice tone="danger">{result.message}</Notice> : message ? <Notice tone={messageTone}>{message}</Notice> : null}
        {anyWay ? null : <Notice>{words.notSetUp}</Notice>}

        {options.google ? (
          <a href={googleHref} className={`${buttonClass("secondary", "lg")} w-full`}>
            {words.google}
          </a>
        ) : null}

        {options.code ? (
          <>
            {options.google ? <Divider word={words.or} /> : null}
            <Form method="post" className="flex flex-col gap-3">
              <input type="hidden" name="intent" value="code" />
              <input type="hidden" name="next" value={next} />
              <Field label={words.code} hint={words.codeHint}>
                {(ids) => <Input {...ids} name="code" type="password" autoComplete="current-password" required />}
              </Field>
              <Button disabled={busy}>{words.submit}</Button>
            </Form>
          </>
        ) : null}

        {options.pin ? (
          <>
            {options.google || options.code ? <Divider word={words.or} /> : null}
            <PinPad next={next} words={words} busy={busy} />
          </>
        ) : null}

        {options.dev ? (
          <Form method="post">
            <input type="hidden" name="intent" value="dev" />
            <input type="hidden" name="next" value={next} />
            <Button tone="ghost" className="w-full" disabled={busy}>
              {words.dev}
            </Button>
          </Form>
        ) : null}
      </div>
    </main>
  );
}

function Divider({ word }: { word: string }) {
  return (
    <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {word}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** Big buttons for a touch screen, and the box still takes typing. */
function PinPad({ next, words, busy }: { next: string; words: { pin: string; submit: string; trust: string; clear: string }; busy: boolean }) {
  const [pin, setPin] = useState("");
  const press = (digit: string) => setPin((current) => (current.length < 8 ? current + digit : current));
  return (
    <Form method="post" className="flex flex-col gap-3" onSubmit={() => setPin("")}>
      <input type="hidden" name="intent" value="pin" />
      <input type="hidden" name="next" value={next} />
      <Field label={words.pin}>
        {(ids) => (
          <Input
            {...ids}
            name="pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9]{4,8}"
            maxLength={8}
            required
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
            className="text-center text-2xl tracking-[0.5em]"
          />
        )}
      </Field>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
          <button key={digit} type="button" onClick={() => press(digit)} className="rounded-lg border border-border bg-background py-3 text-xl font-medium text-foreground hover:border-primary">
            {digit}
          </button>
        ))}
        <button type="button" onClick={() => setPin((current) => current.slice(0, -1))} aria-label="Delete" className="rounded-lg py-3 text-xl text-muted-foreground hover:bg-muted">
          {words.clear}
        </button>
        <button type="button" onClick={() => press("0")} className="rounded-lg border border-border bg-background py-3 text-xl font-medium text-foreground hover:border-primary">
          0
        </button>
        <Button disabled={busy || pin.length < 4} className="text-base">
          {words.submit}
        </Button>
      </div>
      <Checkbox name="trust" label={words.trust} />
    </Form>
  );
}
