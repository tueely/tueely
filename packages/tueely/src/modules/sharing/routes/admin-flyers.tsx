// What's up for people to pass on, in the order they see it.
import { Link, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, MoveButtons, wordsFor } from "../../../admin/index.js";
import { formText, getTueely, requireStaff } from "../../../server/index.js";
import { Badge, buttonClass, IconPlus } from "../../../ui/index.js";
import { isUp, listAllFlyers, moveFlyer } from "../server.js";
import { FlyerPicture } from "../ui.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "sharing.edit");
  const { db, site } = getTueely(context);
  return {
    words: wordsFor(site.t, ["sharing.title", "sharing.admin.about", "sharing.admin.add", "sharing.admin.none"]),
    newHref: site.href("sharing.adminItem", { id: "new" }),
    flyers: (await listAllFlyers(db)).map((flyer) => ({
      id: flyer.id,
      title: flyer.title,
      image: { src: flyer.imageUrl, alt: "" },
      href: site.href("sharing.adminItem", { id: flyer.id }),
      state: isUp(site, flyer) ? null : site.t(flyer.isVisible ? "sharing.admin.over" : "sharing.admin.hidden"),
      sends: flyer.sends === 0 ? site.t("sharing.admin.sendsNone") : flyer.sends === 1 ? site.t("sharing.admin.sendsOne") : site.t("sharing.admin.sends", { count: flyer.sends }),
    })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  await requireStaff(context, request, "sharing.edit");
  const form = await request.formData();
  if (formText(form, "intent", 10) === "move") await moveFlyer(getTueely(context).db, formText(form, "id", 40), formText(form, "by", 3) === "-1" ? -1 : 1);
  return null;
}

export default function AdminFlyers() {
  const { flyers, newHref, words: w } = useLoaderData<typeof loader>();
  const add = (
    <Link to={newHref} className={buttonClass("primary")}>
      <IconPlus className="size-4.5" />
      {w["sharing.admin.add"]}
    </Link>
  );
  return (
    <AdminPage title={w["sharing.title"]} description={w["sharing.admin.about"]} {...(flyers.length > 0 ? { actions: add } : {})}>
      {flyers.length === 0 ? (
        <AdminSection flush>
          <EmptyState action={add}>{w["sharing.admin.none"]}</EmptyState>
        </AdminSection>
      ) : (
        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-4">
          {flyers.map((flyer, index) => (
            <li key={flyer.id} className="group relative flex flex-col overflow-hidden rounded-[min(var(--radius-card),0.875rem)] border border-border bg-card">
              <FlyerPicture image={flyer.image} className={`aspect-[5/4] rounded-none! ${flyer.state ? "[&>img]:opacity-40" : ""}`} />
              {flyer.state ? <Badge className="absolute left-2.5 top-2.5 bg-card!">{flyer.state}</Badge> : null}
              <div className="flex flex-1 items-start justify-between gap-1 py-3 pl-4 pr-1.5 max-sm:flex-wrap">
                <div className="min-w-0 max-sm:basis-full">
                  <Link to={flyer.href} className="line-clamp-2 font-bold leading-snug underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                    {flyer.title}
                  </Link>
                  <p className="mt-0.5 text-sm text-muted-foreground">{flyer.sends}</p>
                </div>
                <div className="relative z-10">
                  <MoveButtons across id={flyer.id} name={flyer.title} first={index === 0} last={index === flyers.length - 1} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </AdminPage>
  );
}
