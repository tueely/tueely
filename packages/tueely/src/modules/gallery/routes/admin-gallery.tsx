// The photos: add, caption, feature on the home page, order, hide, delete.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, wordsFor } from "../../../admin/index.js";
import { formChecked, formText, getTueely, logActivity, readImageField, requireStaff } from "../../../server/index.js";
import { Badge, Button, Checkbox, Field, ImageField, Input } from "../../../ui/index.js";
import { addPhoto, deletePhoto, getPhoto, listPhotos, movePhoto, updatePhoto, type PhotoInput } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const WORDS = [
  "gallery.admin.title",
  "gallery.admin.intro",
  "gallery.admin.add",
  "gallery.admin.photo",
  "gallery.admin.upload",
  "gallery.admin.url",
  "gallery.admin.remove",
  "gallery.admin.photoHint",
  "gallery.admin.alt",
  "gallery.admin.altHint",
  "gallery.admin.caption",
  "gallery.admin.link",
  "gallery.admin.linkHint",
  "gallery.admin.featured",
  "gallery.admin.visible",
  "gallery.admin.save",
  "gallery.admin.saved",
  "gallery.admin.delete",
  "gallery.admin.deleteConfirm",
  "gallery.admin.up",
  "gallery.admin.down",
  "gallery.admin.hidden",
  "gallery.admin.featuredBadge",
  "gallery.admin.empty",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "gallery.manage");
  const { db, site } = getTueely(context);
  return { words: wordsFor(site.t, WORDS), photos: await listPhotos(db, { includeHidden: true }) };
}

type Result = { ok: boolean; message: string };

export async function action({ context, request }: ActionFunctionArgs): Promise<Result> {
  const staff = await requireStaff(context, request, "gallery.manage");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const intent = formText(form, "intent", 20);
  const fail = (key: string): Result => ({ ok: false, message: site.t(key) });
  const id = formText(form, "id", 40);

  if (intent === "up" || intent === "down") {
    await movePhoto(db, id, intent === "up" ? -1 : 1);
    return { ok: true, message: site.t("gallery.admin.saved") };
  }
  if (intent === "delete") {
    const photo = await deletePhoto(db, id);
    if (!photo) return fail("gallery.admin.notFound");
    await logActivity(db, { actor: staff.name, module: "gallery", summary: site.t("gallery.activity.deleted", { alt: photo.alt || photo.caption || photo.imageUrl }) });
    return { ok: true, message: site.t("gallery.admin.deleted") };
  }
  if (intent !== "add" && intent !== "save") return fail("gallery.admin.notFound");

  const current = intent === "save" ? await getPhoto(db, id) : null;
  if (intent === "save" && !current) return fail("gallery.admin.notFound");
  const image = await readImageField(tueely, form, "image", current?.imageUrl ?? null);
  if (!image.ok) return fail(image.problem === "type" ? "gallery.admin.photoType" : image.problem === "size" ? "gallery.admin.photoSize" : "gallery.admin.photoUrl");
  if (!image.url) return fail("gallery.admin.needPhoto");
  const alt = formText(form, "alt", 200);
  if (!alt) return fail("gallery.admin.needAlt");
  const link = formText(form, "link", 300);
  if (link && !/^\/(?!\/)\S*$/.test(link) && !/^https?:\/\/\S+$/.test(link)) return fail("gallery.admin.badLink");
  const input: PhotoInput = {
    imageUrl: image.url,
    alt,
    caption: formText(form, "caption", 200) || null,
    linkUrl: link || null,
    isFeatured: formChecked(form, "featured"),
    isVisible: intent === "add" ? true : formChecked(form, "visible"),
  };
  if (intent === "add") {
    await addPhoto(db, input);
    await logActivity(db, { actor: staff.name, module: "gallery", summary: site.t("gallery.activity.added", { alt }) });
    return { ok: true, message: site.t("gallery.admin.added") };
  }
  return (await updatePhoto(db, id, input)) ? { ok: true, message: site.t("gallery.admin.saved") } : fail("gallery.admin.notFound");
}

export default function AdminGalleryPage() {
  const { words: w, photos } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const imageWords = { upload: w["gallery.admin.upload"], url: w["gallery.admin.url"], remove: w["gallery.admin.remove"], hint: w["gallery.admin.photoHint"] };
  return (
    <AdminPage title={w["gallery.admin.title"]} description={w["gallery.admin.intro"]}>
      <ActionNotice result={result} saved={w["gallery.admin.saved"]} />
      <AdminSection title={w["gallery.admin.add"]}>
        {/* A new key after each save empties the form for the next photo. */}
        <Form key={photos.length} method="post" encType="multipart/form-data" className="grid gap-4 md:grid-cols-2">
          <input type="hidden" name="intent" value="add" />
          <ImageField name="image" label={w["gallery.admin.photo"]} current={null} words={imageWords} />
          <div className="flex flex-col gap-4">
            <Field label={w["gallery.admin.alt"]} hint={w["gallery.admin.altHint"]}>
              {(props) => <Input {...props} name="alt" maxLength={200} required />}
            </Field>
            <Field label={w["gallery.admin.caption"]}>{(props) => <Input {...props} name="caption" maxLength={200} />}</Field>
            <Field label={w["gallery.admin.link"]} hint={w["gallery.admin.linkHint"]}>
              {(props) => <Input {...props} name="link" maxLength={300} placeholder="/menu" />}
            </Field>
            <Checkbox name="featured" label={w["gallery.admin.featured"]} />
            <Button className="self-start" disabled={busy}>
              {w["gallery.admin.add"]}
            </Button>
          </div>
        </Form>
      </AdminSection>

      {photos.length === 0 ? <p className="text-muted-foreground">{w["gallery.admin.empty"]}</p> : null}
      <ul className="flex flex-col gap-4">
        {photos.map((photo, index) => (
          <li key={photo.id} className="rounded-card border border-border bg-card p-4">
            <Form method="post" encType="multipart/form-data" className="grid gap-4 md:grid-cols-[12rem_1fr]">
              <input type="hidden" name="id" value={photo.id} />
              <div className="flex flex-col gap-2">
                <img src={photo.imageUrl} alt={photo.alt} className={`aspect-square w-full rounded-lg object-cover ${photo.isVisible ? "" : "opacity-50"}`} />
                <span className="flex flex-wrap gap-1.5">
                  {photo.isFeatured ? <Badge tone="primary">{w["gallery.admin.featuredBadge"]}</Badge> : null}
                  {!photo.isVisible ? <Badge>{w["gallery.admin.hidden"]}</Badge> : null}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={w["gallery.admin.alt"]}>{(props) => <Input {...props} name="alt" defaultValue={photo.alt} maxLength={200} required />}</Field>
                <Field label={w["gallery.admin.caption"]}>{(props) => <Input {...props} name="caption" defaultValue={photo.caption ?? ""} maxLength={200} />}</Field>
                <Field label={w["gallery.admin.link"]}>{(props) => <Input {...props} name="link" defaultValue={photo.linkUrl ?? ""} maxLength={300} />}</Field>
                <Field label={w["gallery.admin.url"]}>{(props) => <Input {...props} name="imageUrl" defaultValue={photo.imageUrl} maxLength={500} />}</Field>
                <Checkbox name="featured" label={w["gallery.admin.featured"]} defaultChecked={photo.isFeatured} />
                <Checkbox name="visible" label={w["gallery.admin.visible"]} defaultChecked={photo.isVisible} />
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <Button name="intent" value="save" size="sm" disabled={busy}>
                    {w["gallery.admin.save"]}
                  </Button>
                  <Button name="intent" value="up" size="sm" tone="secondary" disabled={busy || index === 0}>
                    {w["gallery.admin.up"]}
                  </Button>
                  <Button name="intent" value="down" size="sm" tone="secondary" disabled={busy || index === photos.length - 1}>
                    {w["gallery.admin.down"]}
                  </Button>
                  <Button
                    name="intent"
                    value="delete"
                    size="sm"
                    tone="danger"
                    className="ml-auto"
                    disabled={busy}
                    onClick={(event) => {
                      if (!window.confirm(w["gallery.admin.deleteConfirm"])) event.preventDefault();
                    }}
                  >
                    {w["gallery.admin.delete"]}
                  </Button>
                </div>
              </div>
            </Form>
          </li>
        ))}
      </ul>
    </AdminPage>
  );
}
