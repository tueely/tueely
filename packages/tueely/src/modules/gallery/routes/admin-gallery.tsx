// The photos: add, caption, feature on the home page, order, hide, delete.
import { useEffect, useRef, useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, MoveButtons, PhotoField, useAdminWords, wordsFor } from "../../../admin/index.js";
import { formChecked, formText, getTueely, logActivity, photoProblem, readImageField, requireStaff } from "../../../server/index.js";
import { Badge, Button, Field, IconButton, IconClose, IconPlus, IconStar, Input, Notice, Switch } from "../../../ui/index.js";
import { addPhoto, deletePhoto, getPhoto, listPhotos, movePhoto, updatePhoto, type GalleryPhoto, type PhotoInput } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const WORDS = [
  "gallery.admin.title",
  "gallery.admin.intro",
  "gallery.admin.add",
  "gallery.admin.edit",
  "gallery.admin.photo",
  "gallery.admin.alt",
  "gallery.admin.altHint",
  "gallery.admin.caption",
  "gallery.admin.link",
  "gallery.admin.linkHint",
  "gallery.admin.featured",
  "gallery.admin.visible",
  "gallery.admin.saved",
  "gallery.admin.delete",
  "gallery.admin.deleteConfirm",
  "gallery.admin.hidden",
  "gallery.admin.featuredBadge",
  "gallery.admin.empty",
  "core.nav.close",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "gallery.manage");
  const { db, site } = getTueely(context);
  return { words: wordsFor(site.t, WORDS), photos: await listPhotos(db, { includeHidden: true }) };
}

type Result = { ok: boolean; message: string };

export async function action({ context, request }: ActionFunctionArgs): Promise<Result | null> {
  const staff = await requireStaff(context, request, "gallery.manage");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const intent = formText(form, "intent", 20);
  const fail = (key: string): Result => ({ ok: false, message: site.t(key) });
  const id = formText(form, "id", 40);

  if (intent === "move") {
    await movePhoto(db, id, formText(form, "by", 3) === "-1" ? -1 : 1);
    return null;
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
  if (!image.ok) return { ok: false, message: photoProblem(tueely, image.problem) };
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
    isVisible: formChecked(form, "visible"),
  };
  if (intent === "add") {
    await addPhoto(db, input);
    await logActivity(db, { actor: staff.name, module: "gallery", summary: site.t("gallery.activity.added", { alt }) });
    return { ok: true, message: site.t("gallery.admin.added") };
  }
  return (await updatePhoto(db, id, input)) ? { ok: true, message: site.t("gallery.admin.saved") } : fail("gallery.admin.notFound");
}

type Words = Awaited<ReturnType<typeof loader>>["words"];

export default function AdminGalleryPage() {
  const { words: w, photos } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  // The photo being changed, or "new".
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (result?.ok) setOpen(null);
  }, [result]);
  const editing = photos.find((photo) => photo.id === open) ?? null;
  const add = (
    <Button type="button" size={photos.length > 0 ? "md" : "lg"} onClick={() => setOpen("new")}>
      <IconPlus className="size-4.5" />
      {w["gallery.admin.add"]}
    </Button>
  );
  return (
    <AdminPage title={w["gallery.admin.title"]} description={w["gallery.admin.intro"]} actions={photos.length > 0 ? add : undefined}>
      <ActionNotice result={open && result && !result.ok ? null : result} saved={w["gallery.admin.saved"]} />
      {photos.length === 0 ? (
        <AdminSection flush>
          <EmptyState action={add}>{w["gallery.admin.empty"]}</EmptyState>
        </AdminSection>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 2xl:grid-cols-5 xl:grid-cols-4">
          {photos.map((photo, index) => (
            <li key={photo.id} className="relative flex flex-col overflow-hidden rounded-[min(var(--radius-card),0.875rem)] border border-border bg-card">
              <button type="button" onClick={() => setOpen(photo.id)} aria-label={`${w["gallery.admin.edit"]}: ${photo.caption ?? photo.alt}`} className="group cursor-pointer overflow-hidden text-left outline-offset-[-3px]">
                <img src={photo.imageUrl} alt="" loading="lazy" className={`aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${photo.isVisible ? "" : "opacity-40"}`} />
              </button>
              <div className="pointer-events-none absolute left-2.5 top-2.5 flex gap-1.5">
                {photo.isFeatured ? (
                  <Badge tone="primary">
                    <IconStar className="mr-1 size-3 fill-current" />
                    {w["gallery.admin.featuredBadge"]}
                  </Badge>
                ) : null}
                {photo.isVisible ? null : <Badge className="bg-card!">{w["gallery.admin.hidden"]}</Badge>}
              </div>
              <div className="flex items-center justify-end gap-1 py-1.5 pl-3.5 pr-1.5 max-sm:flex-wrap max-sm:pt-2.5">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold max-sm:basis-full max-sm:pr-2">{photo.caption ?? photo.alt}</span>
                <MoveButtons across id={photo.id} name={photo.caption ?? photo.alt} first={index === 0} last={index === photos.length - 1} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {open === "new" || editing ? <PhotoDialog key={open} photo={editing} words={w} problem={result && !result.ok ? result.message : null} onClose={() => setOpen(null)} /> : null}
    </AdminPage>
  );
}

/** One photo with everything about it, over the page. */
function PhotoDialog({ photo, words: w, problem, onClose }: { readonly photo: GalleryPhoto | null; readonly words: Words; readonly problem: string | null; readonly onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const word = useAdminWords();
  const busy = useNavigation().state !== "idle";
  // A problem from before it was opened belongs to another photo.
  const [stale] = useState(problem);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={photo ? w["gallery.admin.edit"] : w["gallery.admin.add"]}
      onClose={onClose}
      onClick={(event) => (event.target === dialog.current ? dialog.current.close() : null)}
      className="tueely-dialog m-auto max-h-[calc(100dvh-2rem)] w-[min(50rem,calc(100vw-2rem))] max-w-none overflow-y-auto rounded-[min(var(--radius-card),1rem)] bg-card p-0 text-foreground shadow-2xl"
    >
      <Form method="post" encType="multipart/form-data" preventScrollReset>
        {photo ? <input type="hidden" name="id" value={photo.id} /> : null}
        <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-3 sm:px-6">
          <h2 className="text-lg font-bold">{photo ? w["gallery.admin.edit"] : w["gallery.admin.add"]}</h2>
          <IconButton aria-label={w["core.nav.close"]} onClick={() => dialog.current?.close()} className="-mr-2">
            <IconClose className="size-5" />
          </IconButton>
        </header>
        <div className="grid gap-6 p-5 sm:grid-cols-2 sm:p-6">
          <PhotoField name="image" label={w["gallery.admin.photo"]} current={photo?.imageUrl ?? null} shape="aspect-square" />
          <div className="grid content-start gap-5">
            {problem && problem !== stale ? <Notice tone="danger">{problem}</Notice> : null}
            <Field label={w["gallery.admin.alt"]} hint={w["gallery.admin.altHint"]}>
              {(ids) => <Input {...ids} name="alt" defaultValue={photo?.alt ?? ""} maxLength={200} required />}
            </Field>
            <Field label={w["gallery.admin.caption"]}>{(ids) => <Input {...ids} name="caption" defaultValue={photo?.caption ?? ""} maxLength={200} />}</Field>
            <Field label={w["gallery.admin.link"]} hint={w["gallery.admin.linkHint"]}>
              {(ids) => <Input {...ids} name="link" defaultValue={photo?.linkUrl ?? ""} maxLength={300} />}
            </Field>
            <Switch name="visible" value="1" label={w["gallery.admin.visible"]} defaultChecked={photo?.isVisible ?? true} />
            <Switch name="featured" value="1" label={w["gallery.admin.featured"]} defaultChecked={photo?.isFeatured ?? false} />
          </div>
        </div>
        <footer className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-5 py-3.5 sm:px-6">
          <Button name="intent" value={photo ? "save" : "add"} disabled={busy}>
            {photo ? word("core.admin.save") : w["gallery.admin.add"]}
          </Button>
          {photo ? (
            <Button
              name="intent"
              value="delete"
              tone="ghost"
              formNoValidate
              disabled={busy}
              className="text-danger"
              onClick={(event) => {
                if (!window.confirm(w["gallery.admin.deleteConfirm"])) event.preventDefault();
              }}
            >
              {w["gallery.admin.delete"]}
            </Button>
          ) : null}
        </footer>
      </Form>
    </dialog>
  );
}
