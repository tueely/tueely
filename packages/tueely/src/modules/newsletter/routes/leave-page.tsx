// Leaving the newsletter, at the secret address in each email. Opening it
// only asks: mail programs open links by themselves to check them. A mail
// program's own "unsubscribe" button posts here, which is enough.
import { Form, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { formText, getPageMeta, getTueely } from "../../../server/index.js";
import { Button } from "../../../ui/index.js";
import { getSubscriber, setListed } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const subscriber = await getSubscriber(db, params.token ?? "");
  if (!subscriber) throw new Response(site.t("newsletter.notFound"), { status: 404 });
  const listed = subscriber.status === "on";
  return {
    meta: getPageMeta(context, request, { title: site.t("newsletter.title") }),
    listed,
    title: site.t(listed ? "newsletter.leaveTitle" : "newsletter.leftTitle"),
    text: site.t(listed ? "newsletter.leaveText" : "newsletter.left", { email: subscriber.email }),
    button: site.t(listed ? "newsletter.leave" : "newsletter.rejoin"),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request, params }: ActionFunctionArgs) {
  const { db } = getTueely(context);
  await setListed(db, params.token ?? "", formText(await request.formData(), "back", 1) === "1");
  return null;
}

export default function LeavePage() {
  const { listed, title, text, button } = useLoaderData<typeof loader>();
  return (
    <main className="site-width grid min-h-[60vh] content-center py-20">
      <h1 className="display-xl">{title}</h1>
      <p className="mt-5 max-w-lg break-words text-lg leading-relaxed text-muted-foreground">{text}</p>
      <Form method="post" className="mt-9">
        {listed ? null : <input type="hidden" name="back" value="1" />}
        <Button size="lg" tone={listed ? "primary" : "secondary"}>
          {button}
        </Button>
      </Form>
    </main>
  );
}
