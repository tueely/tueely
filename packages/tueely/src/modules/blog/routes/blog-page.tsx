// The blog: every post that's up.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { PAGE_TOP } from "../../../ui/index.js";
import { PostListPage, postListPage } from "../list-page.js";

export function loader({ context, request }: LoaderFunctionArgs) {
  return postListPage({ context, request });
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function BlogPage() {
  return <PostListPage data={useLoaderData<typeof loader>()} />;
}
