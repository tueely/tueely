// Takes a file from the admin in parts, however big it is, and answers with
// its address. FileField sends them. For anyone signed in to the admin: what
// it can be used in has its own check.
import type { ActionFunctionArgs } from "react-router";
import { fileAddress, finishUpload, formInteger, formText, getTueely, putPart, requireStaff, startUpload, stopUpload, type FileKind, type FileProblem } from "../../server/index.js";

const KINDS: readonly FileKind[] = ["sound", "document", "photo"];

export async function action({ context, request }: ActionFunctionArgs) {
  await requireStaff(context, request);
  const tueely = getTueely(context);
  const refuse = (problem: FileProblem) => Response.json({ message: tueely.site.t(`core.file.${problem}`) }, { status: 400 });

  // One part, as it is: ?file=<id>&part=2&kinds=sound
  const { searchParams } = new URL(request.url);
  const file = searchParams.get("file");
  if (file) {
    const kinds = (searchParams.get("kinds") ?? "").split(",").filter((kind): kind is FileKind => KINDS.includes(kind as FileKind));
    const result = await putPart(tueely, file, Number(searchParams.get("part")), await request.arrayBuffer(), kinds);
    return result.ok ? Response.json({ etag: result.etag }) : refuse(result.problem);
  }

  const form = await request.formData();
  const id = formText(form, "id", 40);
  switch (formText(form, "intent", 10)) {
    case "start": {
      const result = await startUpload(tueely, { name: formText(form, "name", 200), size: formInteger(form, "size") ?? 0 });
      return result.ok ? Response.json({ id: result.id, part: result.part }) : refuse(result.problem);
    }
    case "finish": {
      const result = await finishUpload(tueely, id, form.getAll("etag").map(String));
      return result.ok ? Response.json({ url: fileAddress(result.file), name: result.file.name, size: result.file.size, type: result.file.contentType }) : refuse(result.problem);
    }
    case "stop":
      await stopUpload(tueely, id);
      return Response.json({});
    default:
      return refuse("gone");
  }
}
