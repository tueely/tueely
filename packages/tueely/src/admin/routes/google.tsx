// "Sign in with Google": sends the browser to Google, and finishes when
// Google sends it back here. Its address is the redirect URI to register
// with Google: https://<site>/admin/auth/google.
import { redirect, type LoaderFunctionArgs } from "react-router";
import { finishGoogleSignIn, getTueely, startGoogleSignIn } from "../../server/index.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { site } = getTueely(context);
  const url = new URL(request.url);
  const signIn = site.href("core.signIn");
  if (!url.searchParams.has("code") && !url.searchParams.has("error")) {
    return (await startGoogleSignIn(context, request, url.searchParams.get("next"))) ?? redirect(`${signIn}?error=notSetUp`);
  }
  const result = await finishGoogleSignIn(context, request);
  if (result.ok) return redirect(result.next, { headers: result.headers });
  const query = new URLSearchParams({ error: result.problem, next: result.next });
  if ("email" in result && result.email) query.set("email", result.email);
  return redirect(`${signIn}?${query.toString()}`);
}
