// A photo, a recording or a file in a post, passed on from Telegram. See ../files.ts.
import type { LoaderFunctionArgs } from "react-router";
import { getTueely } from "../../../server/index.js";
import { servePosted } from "../files.js";

export const loader = ({ context, request, params }: LoaderFunctionArgs) => servePosted(getTueely(context), request, params.file ?? "", params.name ?? "");
