// The kinds of posts there are, and the ways a page can show them. On their
// own, so a page in the browser can list them without anything from the server.
export const SORTS = ["newest", "oldest", "order"] as const;
export type ChannelSort = (typeof SORTS)[number];

/** Who finds a page: everybody, whoever has its address, or nobody. */
export const SHOWN = ["all", "link", "none"] as const;
export type ChannelShown = (typeof SHOWN)[number];

export const POST_KINDS = ["text", "photo", "video", "sound", "file", "link"] as const;
export type PostKind = (typeof POST_KINDS)[number];
export type FileKind = Exclude<PostKind, "text" | "link">;

/** The kinds a source can bring in. */
export const TAKES = ["text", "photo", "video", "sound", "file"] as const;
