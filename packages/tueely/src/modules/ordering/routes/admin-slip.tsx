// A packing slip: the address to cut out and stick on, and what to put in
// the box. No prices, because it might be a present.
import { useEffect } from "react";
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { dateFormat, formatAddress, postalLines } from "../../../core/index.js";
import { getTueely, requireStaff } from "../../../server/index.js";
import { buttonClass, IconPrinter, STAFF_PAGE } from "../../../ui/index.js";
import { getOrder, orderingConfig, shippingText } from "../server.js";

// Printed on its own, without the site's header and footer.
export const handle = STAFF_PAGE;

export const meta: MetaFunction = () => [{ name: "robots", content: "noindex, nofollow" }];

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  await requireStaff(context, request, "ordering.orders");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const order = await getOrder(db, params.id ?? "");
  const to = order?.shipping?.to;
  if (!order || !to) throw new Response(site.t("ordering.problem.notFound"), { status: 404 });
  const { locale, timezone, name, contact } = site.site;
  const config = await orderingConfig(tueely);
  return {
    business: name,
    from: contact?.address ? formatAddress(contact.address) : null,
    to: [order.customerName, ...postalLines(to, { locale, home: contact?.address?.country })],
    order: site.t("ordering.order.title", { code: order.code }),
    when: dateFormat(locale, { dateStyle: "long", timeZone: timezone }).format(new Date(order.createdAt)),
    by: shippingText(order),
    lines: order.lines.map((line) => ({ id: line.id, quantity: line.quantity, name: line.name, options: line.options.map((option) => option.name).join(", "), notes: line.notes, bin: line.binLocation })),
    notes: order.notes,
    thanks: config.receiptFooter || site.t("ordering.receipt.thanks"),
    words: { to: site.t("ordering.slip.to"), from: site.t("ordering.slip.from"), inside: site.t("ordering.slip.inside"), notes: site.t("ordering.slip.notes"), print: site.t("ordering.receipt.print") },
    autoPrint: new URL(request.url).searchParams.has("print"),
  };
}

export default function PackingSlip() {
  const { words: w, ...data } = useLoaderData<typeof loader>();
  useEffect(() => {
    if (data.autoPrint) window.print();
  }, [data.autoPrint]);
  return (
    <main className="min-h-dvh bg-muted px-4 py-10 print:min-h-0 print:bg-white print:p-0">
      <article className="mx-auto max-w-2xl bg-card px-6 py-9 leading-snug text-foreground sm:px-12 sm:py-12 print:max-w-none print:p-0 print:text-black">
        <section className="relative rounded-[1rem] border-2 border-dashed border-foreground/40 px-6 pb-7 pt-5 sm:px-8 print:border-black">
          <p className="text-sm text-muted-foreground print:text-black">
            {w.from} {data.business}
            {data.from ? `, ${data.from}` : ""}
          </p>
          <p className="mt-6 text-sm font-semibold">{w.to}</p>
          <address className="mt-1 text-2xl font-bold not-italic leading-[1.35] sm:ml-10 sm:text-[1.75rem]">
            {data.to.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </address>
          {data.by ? <p className="mt-6 text-sm font-semibold sm:ml-10">{data.by}</p> : null}
        </section>

        <header className="mt-12 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <h1 className="display-md">{data.order}</h1>
          <p className="text-[0.9375rem]">{data.when}</p>
        </header>
        <h2 className="mt-6 text-sm font-semibold">{w.inside}</h2>
        <ul className="mt-2 border-t-2 border-foreground print:border-black">
          {data.lines.map((line) => (
            <li key={line.id} className="grid grid-cols-[1.25rem_2.25rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-border py-3 print:border-black/30">
              {/* A box to tick while packing. */}
              <span aria-hidden="true" className="size-4 self-center rounded-[0.1875rem] border-2 border-foreground print:border-black" />
              <span className="type-number text-xl leading-none">{line.quantity}</span>
              <span>
                <span className="font-semibold">{line.name}</span>
                {line.options ? <span className="block text-sm">{line.options}</span> : null}
                {line.notes ? <span className="block text-sm italic">{line.notes}</span> : null}
              </span>
              {line.bin ? <span className="text-sm">{line.bin}</span> : null}
            </li>
          ))}
        </ul>
        {data.notes ? (
          <p className="mt-6">
            <span className="block text-sm font-semibold">{w.notes}</span>
            {data.notes}
          </p>
        ) : null}
        <p className="mt-10 whitespace-pre-line font-semibold">{data.thanks}</p>
      </article>
      <div className="mt-8 text-center print:hidden">
        <button type="button" className={buttonClass("primary", "lg")} onClick={() => window.print()}>
          <IconPrinter className="size-5" />
          {w.print}
        </button>
      </div>
    </main>
  );
}
