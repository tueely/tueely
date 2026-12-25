// The posts about one thing.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { PostListPage, postListPage } from "../list-page.js";

export function loader({ context, request, params }: LoaderFunctionArgs) {
  return postListPage({ context, request }, params.topic ?? "");
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function TopicPage() {
  return <PostListPage data={useLoaderData<typeof loader>()} />;
}
