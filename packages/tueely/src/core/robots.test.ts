import { describe, expect, it } from "vitest";
import { isRobot } from "./robots.js";

describe("isRobot", () => {
  it("knows programs from people's browsers", () => {
    for (const agent of ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "facebookexternalhit/1.1", "WhatsApp/2.23 LinkPreview", "curl/8.7.1", "node"]) expect(isRobot(agent)).toBe(true);
    for (const agent of [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
    ]) {
      expect(isRobot(agent)).toBe(false);
    }
  });
});
