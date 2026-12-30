// Everything there is to pass on.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { siteOrigin } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { PageHeader, PAGE_TOP } from "../../../ui/index.js";
import { flyerView, listFlyers } from "../server.js";
import { FlyerFeature, Flyers } from "../ui.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const flyers = await listFlyers(db, site);
  const origin = siteOrigin(site, request.url);
  return {
    meta: getPageMeta(context, request, { title: site.t("sharing.heading"), description: site.t("sharing.intro"), ...(flyers[0] ? { image: flyers[0].imageUrl } : {}) }),
    title: site.t("sharing.heading"),
    intro: site.t(flyers.length > 0 ? "sharing.intro" : "sharing.empty"),
    flyers: flyers.map((flyer) => flyerView(site, origin, flyer)),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function FlyersPage() {
  const { title, intro, flyers } = useLoaderData<typeof loader>();
  const [only] = flyers.length === 1 ? flyers : [];
  return (
    <main>
      <PageHeader title={title} intro={intro} />
      {flyers.length > 0 ? (
        <div className="site-width pb-20 lg:pb-28">
          {only ? (
            <FlyerFeature flyer={only}>
              <h2 className="display-md">
                <Link to={only.href} prefetch="intent" className="decoration-[0.06em] underline-offset-[0.12em] hover:underline">
                  {only.title}
                </Link>
              </h2>
            </FlyerFeature>
          ) : (
            <Flyers flyers={flyers} />
          )}
        </div>
      ) : null}
    </main>
  );
}
