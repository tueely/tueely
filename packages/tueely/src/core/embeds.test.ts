import { describe, expect, it } from "vitest";
import { embedHeight, readEmbed, serviceOf, youtubeId } from "./embeds.js";

const src = (address: string) => readEmbed(address)?.src;

describe("serviceOf", () => {
  it("knows sites by name, and any other by its domain", () => {
    expect(serviceOf("https://m.youtube.com/watch?v=x")).toBe("YouTube");
    expect(serviceOf("https://chat.whatsapp.com/abc")).toBe("WhatsApp");
    expect(serviceOf("https://us02web.zoom.us/j/1")).toBe("Zoom");
    expect(serviceOf("https://www.example.com/a")).toBe("example.com");
    // Not one that only ends the same.
    expect(serviceOf("https://notx.com/a")).toBe("notx.com");
    expect([serviceOf("/media/a.mp3"), serviceOf("nonsense")]).toEqual(["", ""]);
  });
});

describe("readEmbed", () => {
  it("reads videos the way people copy them", () => {
    const youtube = "https://www.youtube-nocookie.com/embed/abcdefghijk?autoplay=1&rel=0";
    for (const address of ["https://www.youtube.com/watch?v=abcdefghijk&list=x", "https://youtu.be/abcdefghijk?si=1", "https://www.youtube.com/live/abcdefghijk"]) expect(readEmbed(address)).toEqual({ service: "YouTube", kind: "video", src: youtube, ratio: 16 / 9, poster: "/media/youtube/abcdefghijk.jpg" });
    expect(readEmbed("https://m.youtube.com/shorts/abcdefghijk")).toMatchObject({ src: youtube, ratio: 9 / 16 });
    expect(src("https://youtu.be/abcdefghijk?t=1m30s")).toMatch(/&start=90$/);
    expect(src("https://www.youtube.com/playlist?list=PLabcdefghijklmnop")).toContain("videoseries?list=PLabcdefghijklmnop");
    expect(readEmbed("https://vimeo.com/123456789")).toMatchObject({ service: "Vimeo", src: "https://player.vimeo.com/video/123456789?autoplay=1&dnt=1", poster: "/media/vimeo/123456789.jpg" });
    expect(src("https://vimeo.com/123456789/0a1b2c3d4e")).toMatch(/&h=0a1b2c3d4e$/);
    expect(readEmbed("https://www.tiktok.com/@someone/video/7301234567890123456?lang=en")).toMatchObject({ kind: "video", src: "https://www.tiktok.com/player/v1/7301234567890123456?autoplay=1&rel=0", ratio: 9 / 16 });
    expect(src("https://www.facebook.com/someone/videos/123456/")).toContain("plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Fsomeone%2Fvideos%2F123456%2F");
  });

  it("reads posts, which are as tall as they are", () => {
    expect(readEmbed("https://www.instagram.com/p/Cabc_123-xy/?igsh=1")).toEqual({ service: "Instagram", kind: "post", src: "https://www.instagram.com/p/Cabc_123-xy/embed/captioned/", ratio: null, poster: null });
    expect(src("https://www.instagram.com/someone/reel/Cabc_123-xy/")).toBe("https://www.instagram.com/reel/Cabc_123-xy/embed/captioned/");
    expect(src("https://www.threads.net/@some.one/post/Cabc123")).toBe("https://www.threads.com/@some.one/post/Cabc123/embed");
    expect(src("https://www.facebook.com/someone/posts/123")).toContain("plugins/post.php");
    expect(src("https://twitter.com/someone/status/1234567890?s=20")).toBe("https://platform.twitter.com/embed/Tweet.html?id=1234567890&dnt=true");
    expect(src("https://t.me/s/durov/123")).toBe("https://t.me/durov/123?embed=1&mode=tme");
    expect(src("https://www.linkedin.com/posts/someone_we-moved-activity-7012345678901234567-AbCd")).toBe("https://www.linkedin.com/embed/feed/update/urn:li:activity:7012345678901234567");
    expect(src("https://www.linkedin.com/feed/update/urn%3Ali%3AugcPost%3A7012345678901234567/")).toBe("https://www.linkedin.com/embed/feed/update/urn:li:ugcPost:7012345678901234567");
  });

  it("reads files that were shared", () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
    expect(readEmbed(`https://drive.google.com/file/d/${id}/view?usp=sharing`)).toMatchObject({ service: "Google Drive", kind: "file", src: `https://drive.google.com/file/d/${id}/preview` });
    expect(src(`https://drive.google.com/open?id=${id}`)).toBe(`https://drive.google.com/file/d/${id}/preview`);
    expect(src(`https://drive.google.com/drive/u/0/folders/${id}`)).toContain(`embeddedfolderview?id=${id}`);
    expect(src(`https://docs.google.com/presentation/d/${id}/edit#slide=1`)).toBe(`https://docs.google.com/presentation/d/${id}/embed`);
    expect(src("https://archive.org/details/some-talk")).toBe("https://archive.org/embed/some-talk");
  });

  it("leaves anything else a link", () => {
    for (const address of [
      "",
      "video",
      "/media/a.mp4",
      "//example.com/a.mp4",
      "javascript:alert(1)",
      "https://example.com/watch?v=abcdefghijk",
      "https://www.youtube.com/@channel",
      "https://youtu.be/<script>",
      "https://www.instagram.com/someone/",
      "https://chat.whatsapp.com/abc",
      "https://whatsapp.com/channel/0029VaAbCdE/101",
      // Only members see a post in a private channel.
      "https://t.me/c/1234567890/12",
      "https://t.me/+invite",
      "https://us02web.zoom.us/j/1",
      "https://drive.google.com/drive/my-drive",
    ])
      expect(readEmbed(address), address).toBeNull();
  });

  it("only ever makes an address of the site it's about", () => {
    const tried = ["https://www.instagram.com/p/../../evil/", "https://x.com/a/status/1%22onload", "https://t.me/a%22b/1", "https://www.facebook.com/a/posts/1?x=\"><script>"];
    for (const address of tried) expect(readEmbed(address)?.src ?? "https://", address).toMatch(/^https:\/\/([\w.-]+\.)?(instagram\.com|twitter\.com|t\.me|facebook\.com)?[^"<>]*$/);
  });
});

it("youtubeId gives the ID, or nothing", () => {
  expect(youtubeId("https://www.youtube.com/embed/abcdefghijk")).toBe("abcdefghijk");
  expect(youtubeId("https://www.youtube.com/watch?v=short")).toBeNull();
  expect(youtubeId("https://example.com/abcdefghijk")).toBeNull();
});

it("embedHeight understands each site's way of saying it, and nothing silly", () => {
  expect(embedHeight('{"type":"MEASURE","details":{"height":684}}')).toBe(684);
  expect(embedHeight(511.2)).toBe(512);
  expect(embedHeight("730")).toBe(730);
  expect(embedHeight({ "twttr.embed": { method: "twttr.private.resize", params: [{ width: 550, height: 402 }] } })).toBe(402);
  expect(embedHeight('{"event":"resize","height":300}')).toBe(300);
  for (const other of [null, undefined, "hello", {}, { height: 500 }, 4, 90_000, { details: { height: "500" } }]) expect(embedHeight(other)).toBeNull();
});
