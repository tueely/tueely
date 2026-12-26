// import { ServiceIndex } from "tueely/services/ui"
// What the business does as a list set big, with the photo of the one
// you're on beside it. On a phone each row carries its own small photo.
import { useState } from "react";
import { Link } from "react-router";
import { Photo } from "../../ui/index.js";

/** From serviceView(site, service) in the page's loader. */
export interface ServiceView {
  readonly id: string;
  readonly href: string;
  readonly name: string;
  readonly summary: string;
  readonly price: string;
  readonly photo: { readonly src: string; readonly alt: string } | null;
}

export function ServiceIndex({ services }: { readonly services: readonly ServiceView[] }) {
  const pictured = services.filter((service) => service.photo);
  const [at, setAt] = useState(pictured[0]?.id ?? null);
  return (
    <div className={`grid items-start gap-x-[clamp(2rem,6vw,6rem)] ${pictured.length > 0 ? "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : ""}`}>
      <ul className="border-t-2 border-foreground">
        {services.map((service) => (
          <li
            key={service.id}
            className={`group relative grid gap-x-5 border-b border-border py-6 sm:gap-x-8 sm:py-7 ${service.photo ? "grid-cols-[minmax(0,1fr)_6.5rem] sm:grid-cols-[minmax(0,1fr)_11rem] lg:grid-cols-1" : ""}`}
            onPointerEnter={() => (service.photo ? setAt(service.id) : null)}
            onFocus={() => (service.photo ? setAt(service.id) : null)}
          >
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
                <h3 className="display-md">
                  <Link to={service.href} prefetch="intent" className="decoration-[0.06em] underline-offset-[0.12em] after:absolute after:inset-0 group-hover:underline">
                    {service.name}
                  </Link>
                </h3>
                <p className="type-figures font-bold sm:text-lg">{service.price}</p>
              </div>
              {service.summary ? <p className="mt-2 max-w-xl leading-relaxed text-muted-foreground">{service.summary}</p> : null}
            </div>
            {service.photo ? <Photo src={service.photo.src} alt="" className="aspect-square w-full self-start rounded-photo sm:aspect-[4/3] lg:hidden" /> : null}
          </li>
        ))}
      </ul>
      {pictured.length > 0 ? (
        <div className="sticky top-clear hidden aspect-[4/5] max-h-[calc(100dvh-9rem)] w-full overflow-hidden rounded-photo lg:block">
          {pictured.map((service) => (
            <Photo key={service.id} src={service.photo!.src} alt={service.id === at ? service.photo!.alt : ""} className={`absolute! inset-0 h-full transition-opacity duration-300 ${service.id === at ? "" : "opacity-0"}`} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
