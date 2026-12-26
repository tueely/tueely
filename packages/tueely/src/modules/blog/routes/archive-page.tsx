// The posts of one month, or of a whole year.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { PAGE_TOP } from "../../../ui/index.js";
import { PostListPage, postListPage } from "../list-page.js";

export function loader({ context, request, params }: LoaderFunctionArgs) {
  return postListPage({ context, request }, { month: params.month ?? "" });
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function ArchivePage() {
  return <PostListPage data={useLoaderData<typeof loader>()} />;
}
