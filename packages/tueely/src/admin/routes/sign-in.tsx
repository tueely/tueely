// Staff sign-in: with Google, the shared access code, or a PIN, whichever
// the site turned on. Shown full screen, outside the site's own frame, with
// the business's sign beside it.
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
import { readLook, siteLogo } from "../../core/index.js";
import { Button, buttonClass, Checkbox, Field, IconArrowLeft, IconUndo2, Input, Notice, Sign, SiteLogo, STAFF_PAGE } from "../../ui/index.js";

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
    logo: siteLogo(site.site, readLook(await tueely.settings.get("core.look"))),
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
      about: site.t("core.signIn.about"),
      clear: site.t("core.signIn.clear"),
      back: site.t("core.signIn.back"),
    },
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => [
  { title: loaderData ? `${loaderData.words.title} | ${loaderData.siteName}` : "Sign in" },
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
  const { siteName, logo, next, options, anyWay, googleHref, message, messageTone, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:grid-rows-1">
      <div className="flex flex-col justify-between gap-12 bg-primary px-5 py-5 text-primary-foreground [--color-ring:var(--color-primary-foreground)] sm:px-8 lg:p-12">
        <a href="/" className="type-label flex w-fit items-center gap-2 text-sm">
          <IconArrowLeft className="size-4" />
          {words.back}
        </a>
        <div>
          {logo ? (
            <div className="mb-8 hidden lg:block">
              <SiteLogo src={logo.src} style={logo.style} onBrand className="h-20 max-w-72" />
            </div>
          ) : null}
          <Sign text={siteName} lines={{ phone: 1, wide: 1 }} tallest={0.5} raise className="lg:hidden" />
          {/* Under a logo there's less of the window left for it. */}
          <Sign text={siteName} lines={{ phone: 1, wide: 3 }} tallest={logo ? 0.9 : 1.1} raise className="hidden lg:block" />
        </div>
      </div>

      <div className="flex items-start justify-center bg-background px-5 py-10 sm:px-8 lg:items-center">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <header>
            <h1 className="display-md">{words.title}</h1>
            <p className="mt-2 leading-relaxed text-muted-foreground">{words.about}</p>
          </header>

          {result?.message ? <Notice tone="danger">{result.message}</Notice> : message ? <Notice tone={messageTone}>{message}</Notice> : null}
          {anyWay ? null : <Notice>{words.notSetUp}</Notice>}

          {options.google ? (
            <a href={googleHref} className={`${buttonClass("secondary", "lg")} w-full`}>
              <GoogleMark />
              {words.google}
            </a>
          ) : null}

          {options.code ? (
            <>
              {options.google ? <Divider word={words.or} /> : null}
              <Form method="post" className="flex flex-col gap-4">
                <input type="hidden" name="intent" value="code" />
                <input type="hidden" name="next" value={next} />
                <Field label={words.code} hint={words.codeHint}>
                  {(ids) => <Input {...ids} name="code" type="password" autoComplete="current-password" required className="h-13!" />}
                </Field>
                <Button size="lg" disabled={busy}>
                  {words.submit}
                </Button>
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
            <Form method="post" className="border-t border-border pt-4">
              <input type="hidden" name="intent" value="dev" />
              <input type="hidden" name="next" value={next} />
              <Button tone="ghost" className="w-full" disabled={busy}>
                {words.dev}
              </Button>
            </Form>
          ) : null}
        </div>
      </div>
    </main>
  );
}

function Divider({ word }: { word: string }) {
  return (
    <div className="flex items-center gap-4 text-sm text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {word}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** Google's own mark, in its own colours, as its sign-in guidelines ask. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5 shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Big buttons for a touch screen, and the box still takes typing. */
function PinPad({ next, words, busy }: { next: string; words: { pin: string; submit: string; trust: string; clear: string }; busy: boolean }) {
  const [pin, setPin] = useState("");
  const press = (digit: string) => setPin((current) => (current.length < 8 ? current + digit : current));
  const key = "grid h-14 cursor-pointer place-items-center rounded-[min(var(--radius-control),0.875rem)] text-xl font-semibold transition-colors active:translate-y-px";
  const digitKey = `${key} border border-border bg-card hover:border-muted-foreground/50 hover:bg-muted`;
  return (
    <Form method="post" className="flex flex-col gap-4" onSubmit={() => setPin("")}>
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
            className="h-14! text-center text-2xl! tracking-[0.5em]"
          />
        )}
      </Field>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
          <button key={digit} type="button" onClick={() => press(digit)} className={digitKey}>
            {digit}
          </button>
        ))}
        <button type="button" onClick={() => setPin((current) => current.slice(0, -1))} aria-label={words.clear} className={`${key} text-muted-foreground hover:bg-muted`}>
          <IconUndo2 className="size-6" />
        </button>
        <button type="button" onClick={() => press("0")} className={digitKey}>
          0
        </button>
        <Button disabled={busy || pin.length < 4} className="h-14 text-base">
          {words.submit}
        </Button>
      </div>
      <Checkbox name="trust" label={words.trust} />
    </Form>
  );
}
