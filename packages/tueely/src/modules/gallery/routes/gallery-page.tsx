// The gallery page: every visible photo, in the staff's order.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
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

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function GalleryPage() {
  const data = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{data.title}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{data.intro}</p>
      {data.photos.length === 0 ? <p className="mt-10 text-muted-foreground">{data.empty}</p> : <PhotoGrid photos={data.photos} words={data.words} className="mt-8" />}
    </main>
  );
}
