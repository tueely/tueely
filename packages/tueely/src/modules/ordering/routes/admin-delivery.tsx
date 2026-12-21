// Delivery: where deliveries start from, found on the map from an address,
// and a test of what any address would cost.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, wordsFor } from "../../../admin/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Button, Field, formatPrice, Input, Notice } from "../../../ui/index.js";
import { deliveryFee, geocode, orderingConfig, problemText, quoteDelivery, readLocation } from "../server.js";

const WORDS = [
  "ordering.admin.delivery",
  "ordering.admin.deliveryAbout",
  "ordering.deliveryPage.location",
  "ordering.deliveryPage.locationHint",
  "ordering.deliveryPage.address",
  "ordering.deliveryPage.find",
  "ordering.deliveryPage.notSet",
  "ordering.deliveryPage.test",
  "ordering.deliveryPage.testButton",
  "ordering.deliveryPage.settings",
  "ordering.deliveryPage.off",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "ordering.delivery");
  const tueely = getTueely(context);
  const { site, settings } = tueely;
  const [config, stored, switchedOn] = await Promise.all([orderingConfig(tueely), settings.get("ordering.storeLocation"), settings.get<boolean>("ordering.delivery")]);
  const location = readLocation(stored);
  return {
    words: wordsFor(site.t, WORDS),
    current: location ? site.t("ordering.deliveryPage.current", { label: location.label || `${location.lat}, ${location.lng}` }) : null,
    switchedOn: switchedOn === true,
    settingsHref: site.hasRoute("core.settings") ? site.href("core.settings") : null,
    radius: config.deliveryRadiusKm,
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.delivery");
  const tueely = getTueely(context);
  const { db, site, settings } = tueely;
  const form = await request.formData();
  const intent = formText(form, "intent", 10);
  const address = formText(form, "address", 200);
  const origin = new URL(request.url).origin;
  if (intent === "locate") {
    const config = await orderingConfig(tueely);
    let place;
    try {
      place = await geocode(tueely, address, config.store ?? { lat: 0, lng: 0 }, origin);
    } catch {
      return { ok: false as const, message: site.t("ordering.delivery.lookupFailed") };
    }
    if (!place) return { ok: false as const, message: site.t("ordering.delivery.notFound") };
    await settings.set("ordering.storeLocation", { lat: place.lat, lng: place.lng, label: place.label });
    await logActivity(db, { actor: staff.name, module: "ordering", summary: site.t("ordering.activity.location", { label: place.label }) });
    return { ok: true as const, message: site.t("ordering.deliveryPage.saved", { label: place.label }) };
  }
  // A test quote, as a customer would get it, even while delivery is switched off.
  const config = await orderingConfig(tueely);
  const testing = { ...config, delivery: config.store !== null };
  const quote = await quoteDelivery(tueely, testing, address, origin);
  if (!quote.ok) {
    return { ok: false as const, message: problemText(site, { key: `ordering.delivery.${quote.problem}`, values: { km: quote.distanceKm?.toFixed(1) ?? "", radius: config.deliveryRadiusKm } }) };
  }
  const fee = config.pricing.delivery ? deliveryFee(quote.distanceKm, 0, config.pricing.delivery) : 0;
  return { ok: true as const, message: site.t("ordering.deliveryPage.quote", { km: quote.distanceKm.toFixed(1), fee: formatPrice(fee, site.site.currency, site.site.locale) }) };
}

export default function AdminDeliveryPage() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const { words: w } = data;
  return (
    <AdminPage title={w["ordering.admin.delivery"]} description={w["ordering.admin.deliveryAbout"]}>
      {result ? <Notice tone={result.ok ? "success" : "danger"}>{result.message}</Notice> : null}
      {!data.switchedOn ? <Notice>{w["ordering.deliveryPage.off"]}</Notice> : null}
      <AdminSection title={w["ordering.deliveryPage.location"]} description={w["ordering.deliveryPage.locationHint"]}>
        <p className="mb-4 text-sm">{data.current ?? w["ordering.deliveryPage.notSet"]}</p>
        <Form method="post" className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="intent" value="locate" />
          <Field label={w["ordering.deliveryPage.address"]} className="flex-1">
            {(ids) => <Input {...ids} name="address" required maxLength={200} autoComplete="street-address" />}
          </Field>
          <Button disabled={busy}>{w["ordering.deliveryPage.find"]}</Button>
        </Form>
      </AdminSection>
      <AdminSection title={w["ordering.deliveryPage.test"]}>
        <Form method="post" className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="intent" value="test" />
          <Field label={w["ordering.deliveryPage.address"]} className="flex-1">
            {(ids) => <Input {...ids} name="address" required maxLength={200} />}
          </Field>
          <Button tone="secondary" disabled={busy}>
            {w["ordering.deliveryPage.testButton"]}
          </Button>
        </Form>
      </AdminSection>
      {data.settingsHref ? (
        <p className="text-sm text-muted-foreground">
          <a href={data.settingsHref} className="text-primary underline-offset-4 hover:underline">
            {w["ordering.deliveryPage.settings"]}
          </a>
        </p>
      ) : null}
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
