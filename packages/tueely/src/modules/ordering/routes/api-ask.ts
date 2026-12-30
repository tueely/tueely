// The till asking a manager to allow a discount or a refund: POST to ask,
// then GET ?id= every few seconds until there's an answer.
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { formInteger, formText, getTueely, requireStaff } from "../../../server/index.js";
import { approvalState, askApproval } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "ordering.till");
  const id = new URL(request.url).searchParams.get("id") ?? "";
  return { id, ...(await approvalState(getTueely(context).db, id)) };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.till");
  const form = await request.formData();
  const id = await askApproval(getTueely(context).db, staff, {
    kind: formText(form, "kind", 10) === "refund" ? "refund" : "discount",
    ref: formText(form, "ref", 64),
    amountMinor: formInteger(form, "amount") ?? 0,
    detail: formText(form, "detail", 300),
  });
  return { id };
}
