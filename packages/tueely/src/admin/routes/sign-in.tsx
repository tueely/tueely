// Staff sign-in: with Google, and no other way. Shown full screen, outside
// the site's own frame, with the business's sign beside it.
import { useEffect, useRef, type RefObject } from "react";
import { Form, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { isEmailAddress, readLook, siteLogo } from "../../core/index.js";
import { formText, getStaff, getTueely, isOpenSite, safeNext, signInOnOwnComputer, signInWay, staffSecrets } from "../../server/index.js";
import { Button, buttonClass, Field, IconArrowLeft, IconButton, IconClose, Input, Notice, rememberStaff, Sign, SiteLogo, STAFF_PAGE } from "../../ui/index.js";
import { wordsFor } from "../parts.js";

export const handle = STAFF_PAGE;

const PROBLEMS: readonly string[] = ["tooMany", "notStaff", "paused", "expired", "failed", "signedOut"];
/** Where anyone makes a Google account with the address they have. */
const MAKE_ACCOUNT = "https://accounts.google.com/signup";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { site, db } = tueely;
  const { searchParams } = new URL(request.url);
  const next = safeNext(searchParams.get("next"), site.href("core.admin"));
  if (await getStaff(context, request)) throw redirect(next);
  const way = signInWay(tueely, request);
  const secrets = staffSecrets(tueely.env);
  // Without an owner nobody could let anyone in: ADMIN_EMAILS names the first.
  const hasOwner = isOpenSite(tueely) || secrets.adminEmails.length > 0 || (await db.prepare("SELECT 1 AS found FROM core_staff WHERE role = 'owner' AND google_id IS NOT NULL LIMIT 1").first()) !== null;
  const missing = way === "local" ? [] : [...(secrets.googleClientId ? [] : ["GOOGLE_CLIENT_ID"]), ...(secrets.googleClientSecret ? [] : ["GOOGLE_CLIENT_SECRET"]), ...(hasOwner ? [] : ["ADMIN_EMAILS"])];
  // Anyone can write a link to this page, so of what's in it only an address is repeated.
  const problem = searchParams.get("error") ?? "";
  const email = searchParams.get("email") ?? "";
  // Accounts used here before, to press instead of type. Only on a developer's own computer.
  const before = way === "local" ? (await db.prepare("SELECT email, name FROM core_staff WHERE email IS NOT NULL ORDER BY last_seen_at DESC, email LIMIT 8").all<{ email: string; name: string }>()).results : [];
  return {
    siteName: site.site.name,
    logo: siteLogo(site.site, readLook(await tueely.settings.get("core.look"))),
    next,
    way,
    googleHref: `${site.href("core.google")}?next=${encodeURIComponent(next)}`,
    before,
    message: PROBLEMS.includes(problem) && (email === "" || isEmailAddress(email)) ? site.t(`core.signIn.${problem}`, { email }) : null,
    messageTone: problem === "signedOut" ? ("success" as const) : ("danger" as const),
    about: site.t(isOpenSite(tueely) ? "core.signIn.testOpen" : site.env === "dev" ? "core.signIn.test" : "core.signIn.about"),
    notSetUp: missing.length > 0 ? site.t("core.signIn.notSetUp", { missing: missing.join(", ") }) : null,
    words: wordsFor(site.t, [
      "core.signIn.title",
      "core.signIn.google",
      "core.signIn.address",
      "core.signIn.makeAccount",
      "core.signIn.back",
      "core.signIn.local",
      "core.signIn.localAbout",
      "core.signIn.localEmail",
      "core.signIn.localBefore",
      "core.nav.close",
    ]),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => [
  { title: loaderData ? `${loaderData.words["core.signIn.title"]} | ${loaderData.siteName}` : "Sign in" },
  { name: "robots", content: "noindex, nofollow" },
];

/** Only for a developer's own computer. With Google, its own page does everything: see google.tsx. */
export async function action({ context, request }: ActionFunctionArgs) {
  const { site } = getTueely(context);
  const form = await request.formData();
  const email = formText(form, "email", 254);
  const result = await signInOnOwnComputer(context, request, email);
  if (result.ok) throw redirect(safeNext(formText(form, "next", 500), site.href("core.admin")), { headers: result.headers });
  return { message: site.t(`core.signIn.${result.problem}`, { email, missing: "" }) };
}

export default function SignIn() {
  const { siteName, logo, way, googleHref, about, notSetUp, message, messageTone, words: w, ...data } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const accounts = useRef<HTMLDialogElement>(null);
  // Whoever sees this page isn't signed in, or not any more.
  useEffect(() => rememberStaff(false), []);
  // What it says is on the page, under the dialog.
  useEffect(() => {
    if (result) accounts.current?.close();
  }, [result]);
  const button = `${buttonClass("secondary", "lg")} w-full`;

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:grid-rows-1">
      <div className="flex flex-col justify-between gap-12 bg-sign px-5 py-5 text-sign-foreground [--color-ring:var(--color-sign-foreground)] sm:px-8 lg:p-12">
        <a href="/" className="type-label flex w-fit items-center gap-2 text-sm">
          <IconArrowLeft className="size-4" />
          {w["core.signIn.back"]}
        </a>
        <div>
          {logo ? (
            <div className="mb-8 hidden lg:block">
              <SiteLogo src={logo.src} style={logo.style} on="sign" className="h-20 max-w-72" />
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
            <h1 className="display-md">{w["core.signIn.title"]}</h1>
            <p className="mt-2 leading-relaxed text-muted-foreground">{about}</p>
          </header>

          {result?.message ? <Notice tone="danger">{result.message}</Notice> : message ? <Notice tone={messageTone}>{message}</Notice> : null}

          {notSetUp ? (
            <Notice>{notSetUp}</Notice>
          ) : (
            <div className="grid gap-4">
              {way === "google" ? (
                <a href={googleHref} className={button}>
                  <GoogleMark />
                  {w["core.signIn.google"]}
                </a>
              ) : (
                <button type="button" onClick={() => accounts.current?.showModal()} className={button}>
                  <GoogleMark />
                  {w["core.signIn.google"]}
                </button>
              )}
              <p className="text-sm leading-relaxed text-muted-foreground">
                {w["core.signIn.address"]}{" "}
                <a href={MAKE_ACCOUNT} target="_blank" rel="noopener noreferrer" className="font-semibold text-link underline underline-offset-4">
                  {w["core.signIn.makeAccount"]}
                </a>
              </p>
            </div>
          )}
        </div>
      </div>
      {way === "local" ? <OwnComputer dialog={accounts} {...data} words={w} /> : null}
    </main>
  );
}

type Data = Awaited<ReturnType<typeof loader>>;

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

/** Stands in for Google's own page on a developer's computer: any address, and nobody checks. */
function OwnComputer({ dialog, next, before, words: w }: { readonly dialog: RefObject<HTMLDialogElement | null>; readonly next: string; readonly before: Data["before"]; readonly words: Data["words"] }) {
  const busy = useNavigation().state !== "idle";
  return (
    <dialog ref={dialog} aria-labelledby="own-computer" className="tueely-dialog m-auto w-[min(26rem,calc(100vw-2rem))] max-w-none rounded-[min(var(--radius-card),1rem)] bg-card p-6 text-foreground shadow-2xl">
      <div className="flex items-start justify-between gap-4">
        <h2 id="own-computer" className="text-lg font-bold">
          {w["core.signIn.local"]}
        </h2>
        <IconButton aria-label={w["core.nav.close"]} onClick={() => dialog.current?.close()} className="-mr-2 -mt-2">
          <IconClose className="size-5" />
        </IconButton>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{w["core.signIn.localAbout"]}</p>
      <Form method="post" className="mt-5 grid gap-4">
        <input type="hidden" name="next" value={next} />
        <Field label={w["core.signIn.localEmail"]}>{(ids) => <Input {...ids} name="email" type="email" autoComplete="email" autoFocus required maxLength={254} />}</Field>
        <Button disabled={busy}>{w["core.signIn.title"]}</Button>
      </Form>
      {before.length > 0 ? (
        <Form method="post" className="mt-6 border-t border-border pt-4">
          <input type="hidden" name="next" value={next} />
          <h3 className="mb-2 text-sm font-semibold">{w["core.signIn.localBefore"]}</h3>
          <ul className="-mx-2">
            {before.map((account) => (
              <li key={account.email}>
                <button name="email" value={account.email} disabled={busy} className="block w-full cursor-pointer truncate rounded-[0.625rem] px-2 py-2 text-left text-[0.9375rem] hover:bg-muted">
                  {account.email}
                  {account.name === account.email ? null : <span className="text-muted-foreground"> {account.name}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Form>
      ) : null}
    </dialog>
  );
}
