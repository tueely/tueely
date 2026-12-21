// Signing out: a form posts here. Going here in the browser just goes to sign-in.
import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { getTueely, signOut } from "../../server/index.js";

export async function action({ context, request }: ActionFunctionArgs) {
  const { site } = getTueely(context);
  const headers = await signOut(context, request);
  return redirect(`${site.href("core.signIn")}?error=signedOut`, { headers });
}

export function loader({ context }: LoaderFunctionArgs) {
  return redirect(getTueely(context).site.href("core.signIn"));
}
