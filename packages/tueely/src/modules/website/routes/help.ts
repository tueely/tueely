// What the help button asks for: the questions, and a message sent from it.
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { helpQuestions, takeHelp } from "../help.js";

export async function loader({ context }: LoaderFunctionArgs) {
  return Response.json({ questions: await helpQuestions(context) });
}

export async function action({ context, request }: ActionFunctionArgs) {
  return Response.json(await takeHelp(context, request));
}
