// Where Telegram says what's new. See ../telegram.ts.
import type { ActionFunctionArgs } from "react-router";
import { getTueely } from "../../../server/index.js";
import { isFromTelegram, receive, type TelegramUpdate } from "../telegram.js";

export async function action({ context, request }: ActionFunctionArgs) {
  const tueely = getTueely(context);
  if (!(await isFromTelegram(tueely, request))) return new Response(null, { status: 401 });
  try {
    await receive(tueely, (await request.json()) as TelegramUpdate);
  } catch (error) {
    // Telegram sends it again after a while.
    console.error("What Telegram sent couldn't be kept:", error);
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
