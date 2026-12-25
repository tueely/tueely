// The gallery page: every visible photo, in the staff's order.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { PageHeader, PAGE_TOP } from "../../../ui/index.js";
import { listPhotos } from "../server.js";
import { PhotoGrid } from "../ui.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const photos = await listPhotos(db);
  return {
    meta: getPageMeta(context, request, { title: site.t("gallery.title"), ...(photos[0] ? { image: photos[0].imageUrl } : {}) }),
    title: site.t("gallery.title"),
    intro: site.t("gallery.intro"),
    empty: site.t("gallery.empty"),
    words: {
      open: site.t("gallery.open"),
      close: site.t("gallery.close"),
      previous: site.t("gallery.previous"),
      next: site.t("gallery.next"),
      photoOf: site.t("gallery.photoOf"),
    },
    photos: photos.map(({ id, imageUrl, alt, caption }) => ({ id, imageUrl, alt, caption })),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function GalleryPage() {
  const data = useLoaderData<typeof loader>();
  return (
    <main className="pb-[clamp(4rem,8vw,8rem)]">
      <PageHeader title={data.title} intro={data.intro} />
      <div className="site-width">
        {data.photos.length === 0 ? <p className="text-lg text-muted-foreground">{data.empty}</p> : <PhotoGrid photos={data.photos} words={data.words} />}
      </div>
    </main>
  );
}
