// The home page. What's on it is the owner's to choose: see ../home.ts.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta } from "../../../server/index.js";
import type { PageHandle } from "../../../ui/index.js";
import { Hero } from "../hero.js";
import { homeData, type HomeData } from "../home-data.js";
import { Sections } from "../sections.js";

export const handle: PageHandle<HomeData> = { tueely: { header: "brand", footer: ({ sections }) => (sections.at(-1)?.kind === "visit" ? "short" : "full") } };

export async function loader({ context, request }: LoaderFunctionArgs) {
  const data = await homeData(context, request);
  return { ...data, meta: getPageMeta(context, request, data.hero.photo ? { image: data.hero.photo } : {}) };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function HomePage() {
  const { hero, sections } = useLoaderData<typeof loader>();
  return (
    <main>
      <Hero {...hero} />
      <Sections sections={sections} />
    </main>
  );
}
