import { afterEach, describe, expect, it, vi } from "vitest";
import { servePoster } from "./edge-cache.js";

const JPG = { headers: { "Content-Type": "image/jpeg" } };
afterEach(() => vi.unstubAllGlobals());

function sites(answers: Readonly<Record<string, () => Response>>) {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (address: string) => {
    asked.push(String(address));
    return answers[String(address)]?.() ?? new Response(null, { status: 404 });
  });
  return asked;
}
const get = (service: "youtube" | "vimeo", name: string) => servePoster({ waitUntil: () => {} }, new Request(`https://hall.example/media/${service}/${name}`), service, name);

describe("a video's picture", () => {
  it("is the biggest there is", async () => {
    const asked = sites({ "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg": () => new Response("small", JPG) });
    const answer = await get("youtube", "abcdefghijk.jpg");
    expect(await answer.text()).toBe("small");
    expect(answer.headers.get("Cache-Control")).toBe("public, max-age=86400");
    expect(asked).toEqual(["https://i.ytimg.com/vi/abcdefghijk/maxresdefault.jpg", "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg"]);
  });

  it("is asked for at Vimeo, which only gives its own", async () => {
    const address = `https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent("https://vimeo.com/123456")}`;
    sites({ [address]: () => Response.json({ thumbnail_url: "https://i.vimeocdn.com/video/1.jpg" }), "https://i.vimeocdn.com/video/1.jpg": () => new Response("big", JPG) });
    expect(await (await get("vimeo", "123456.jpg")).text()).toBe("big");
    const asked = sites({ [address]: () => Response.json({ thumbnail_url: "https://evil.example/1.jpg" }) });
    expect((await get("vimeo", "123456.jpg")).status).toBe(404);
    expect(asked).toHaveLength(1);
  });

  it("isn't there for a name that isn't a video's, or when it isn't a picture", async () => {
    const asked = sites({});
    for (const name of ["..%2f..%2fetc.jpg", "abcdefghijk.png", "abc.jpg"]) expect((await get("youtube", name)).status).toBe(404);
    expect(asked).toEqual([]);
    sites({ "https://i.ytimg.com/vi/abcdefghijk/maxresdefault.jpg": () => new Response("<html>", { headers: { "Content-Type": "text/html" } }) });
    expect((await get("youtube", "abcdefghijk.jpg")).status).toBe(404);
  });
});
