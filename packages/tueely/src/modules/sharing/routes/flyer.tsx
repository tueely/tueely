// One flyer, and every way to pass it on.
import { useEffect, useState } from "react";
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { siteOrigin } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { BackLink, Button, buttonClass, handOver, IconDownload, IconImage, IconPrinter, PAGE_TOP, ShareButton, ShareWays, SiteLink, useCanHandOver, wholeWords } from "../../../ui/index.js";
import { flyerView, getFlyer, isUp, type FlyerView } from "../server.js";
import { countSent, FlyerPicture } from "../ui.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const flyer = await getFlyer(db, { slug: params.flyer ?? "" });
  if (!flyer || !isUp(site, flyer)) throw new Response(site.t("sharing.notFound"), { status: 404 });
  return {
    meta: getPageMeta(context, request, { title: flyer.title, image: flyer.imageUrl, ...(flyer.message ? { description: flyer.message } : {}) }),
    flyer: flyerView(site, siteOrigin(site, request.url), flyer),
    printUrl: flyer.printUrl,
    back: { href: site.href("sharing.index"), label: site.t("sharing.back") },
    words: { send: site.t("sharing.send"), save: site.t("sharing.save"), print: site.t("sharing.print"), larger: site.t("sharing.larger") },
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function FlyerPage() {
  const { flyer, printUrl, back, words: w } = useLoaderData<typeof loader>();
  const onShare = () => countSent(flyer.sent);
  const printer = <IconPrinter className="size-4.5" />;
  return (
    <main className="site-width pb-20 pt-8 lg:pb-28 lg:pt-12">
      <BackLink {...back} />
      <div className="mt-6 grid items-start gap-x-[clamp(2rem,6vw,6rem)] gap-y-9 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <a href={flyer.image.src} target="_blank" rel="noopener" title={w.larger} className="cursor-zoom-in rounded-photo lg:sticky lg:top-clear">
          <FlyerPicture image={flyer.image} priority className="print-alone aspect-[4/5] sm:aspect-square lg:aspect-auto lg:h-[min(46rem,calc(100dvh-9rem))]" />
        </a>
        <div className="lg:py-4">
          <div className="[container-type:inline-size]">
            <h1 className="display-lg" style={wholeWords(flyer.title)}>
              {flyer.title}
            </h1>
          </div>
          {flyer.until ? <p className="mt-4 text-lg font-semibold">{flyer.until}</p> : null}
          {flyer.message ? <p className="mt-4 max-w-lg whitespace-pre-line text-lg leading-relaxed text-muted-foreground">{flyer.message}</p> : null}
          {flyer.more ? (
            <SiteLink href={flyer.more.href} className={`${buttonClass("ink", "lg")} mt-7`}>
              {flyer.more.label}
            </SiteLink>
          ) : null}
          <div className="mt-9 grid max-w-lg gap-3 border-t-2 border-foreground pt-7">
            <h2 className="display-xs mb-1">{flyer.share.words.heading}</h2>
            {/* A phone's own list of apps and people beats any buttons of ours. */}
            <div className="hidden gap-3 pointer-coarse:grid">
              <ShareButton share={flyer.share} tone="primary" size="lg" onShare={onShare} />
              <SendPicture flyer={flyer} label={w.send} onShare={onShare} />
            </div>
            <ShareWays share={flyer.share} onShare={onShare} />
            <p className="-ml-5 mt-1 flex flex-wrap gap-y-1">
              <a href={flyer.image.src} download className={buttonClass("ghost")}>
                <IconDownload className="size-4.5" />
                {w.save}
              </a>
              {printUrl ? (
                <a href={printUrl} target="_blank" rel="noopener" className={buttonClass("ghost")}>
                  {printer}
                  {w.print}
                </a>
              ) : (
                <Button type="button" tone="ghost" onClick={() => window.print()}>
                  {printer}
                  {w.print}
                </Button>
              )}
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

/** Hands over the picture itself, for people who'd rather send that than a link. Only where a phone takes files. */
function SendPicture({ flyer, label, onShare }: { readonly flyer: FlyerView; readonly label: string; readonly onShare: () => void }) {
  const canHandOver = useCanHandOver();
  const [picture, setPicture] = useState<File | null>(null);
  const { src } = flyer.image;
  // Ready before the press: a phone only opens its list right after one.
  useEffect(() => {
    if (!canHandOver || typeof navigator.canShare !== "function") return;
    let isGone = false;
    void fetch(src)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
      .then((blob) => {
        const file = new File([blob], `${flyer.href.split("/").at(-1)}.${blob.type.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg"}`, { type: blob.type });
        if (!isGone && navigator.canShare({ files: [file] })) setPicture(file);
      })
      // The picture is on another site, or there's no connection: the link still works.
      .catch(() => {});
    return () => {
      isGone = true;
    };
  }, [canHandOver, src, flyer.href]);
  if (!picture) return null;
  return (
    <Button
      type="button"
      tone="outline"
      size="lg"
      onClick={() => {
        onShare();
        void handOver({ files: [picture], title: flyer.title, text: `${flyer.share.text} ${flyer.share.url}` });
      }}
    >
      <IconImage className="size-5" />
      {label}
    </Button>
  );
}
