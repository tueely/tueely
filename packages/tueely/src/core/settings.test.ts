import { describe, expect, it } from "vitest";
import { checkSetting, parseAmount, readSettingText, settingInput, settingText } from "./settings.js";

describe("settingInput", () => {
  it("fits the default when the setting doesn't say", () => {
    expect(settingInput({ default: true })).toEqual({ kind: "switch" });
    expect(settingInput({ default: 20 })).toEqual({ kind: "number" });
    expect(settingInput({ default: "" })).toEqual({ kind: "text" });
    expect(settingInput({ default: [10, 15] })).toEqual({ kind: "numbers" });
    expect(settingInput({ default: {} })).toBeNull();
    expect(settingInput({ default: 1.5 })).toBeNull();
  });
});

describe("checkSetting", () => {
  it("keeps numbers inside their limits", () => {
    const prep = { default: 20, input: { kind: "number" as const, min: 5, max: 480 } };
    expect(checkSetting(prep, 30)).toEqual({ ok: true, value: 30 });
    expect(checkSetting(prep, 2)).toEqual({ ok: false, problem: { key: "core.setting.tooLow", values: { min: "5" } } });
    expect(checkSetting(prep, 12.5)).toEqual({ ok: false, problem: { key: "core.setting.number" } });
    expect(checkSetting(prep, "30").ok).toBe(false);
  });

  it("writes limits the way the owner types them", () => {
    expect(checkSetting({ default: 0, input: { kind: "percent", max: 3000 } }, 3500)).toEqual({
      ok: false,
      problem: { key: "core.setting.tooHigh", values: { max: "30%" } },
    });
    expect(checkSetting({ default: 0, input: { kind: "money", max: 5000 } }, 6000, "CAD")).toEqual({
      ok: false,
      problem: { key: "core.setting.tooHigh", values: { max: "50.00" } },
    });
    expect(checkSetting({ default: 0, input: { kind: "money", max: 5000 } }, 6000, "JPY")).toEqual({
      ok: false,
      problem: { key: "core.setting.tooHigh", values: { max: "5000" } },
    });
  });

  it("checks text length, choices and lists", () => {
    expect(checkSetting({ default: "", input: { kind: "text", maxLength: 3 } }, "abcd").ok).toBe(false);
    const choice = { default: "a", input: { kind: "choice" as const, choices: [{ value: "a", label: "A" }] } };
    expect(checkSetting(choice, "a").ok).toBe(true);
    expect(checkSetting(choice, "b").ok).toBe(false);
    const tips = { default: [10], input: { kind: "numbers" as const, min: 1, max: 50, maxItems: 4 } };
    expect(checkSetting(tips, [10, 15, 20]).ok).toBe(true);
    expect(checkSetting(tips, [10, 15, 20, 25, 30]).ok).toBe(false);
    expect(checkSetting(tips, [0]).ok).toBe(false);
  });

  it("accepts any value of the default's type for a setting with no input", () => {
    expect(checkSetting({ default: {} }, { staff: [] }).ok).toBe(true);
    expect(checkSetting({ default: {} }, "x").ok).toBe(false);
    expect(checkSetting({ default: null }, { mon: "closed" }).ok).toBe(true);
    expect(checkSetting({ default: [] }, [{ date: "2026-12-25" }]).ok).toBe(true);
  });
});

describe("reading the settings form", () => {
  it("reads each kind of field", () => {
    expect(readSettingText({ kind: "switch" }, "on", "CAD")).toEqual({ ok: true, value: true });
    expect(readSettingText({ kind: "switch" }, null, "CAD")).toEqual({ ok: true, value: false });
    expect(readSettingText({ kind: "number" }, " 25 ", "CAD")).toEqual({ ok: true, value: 25 });
    expect(readSettingText({ kind: "money" }, "$4.5", "CAD")).toEqual({ ok: true, value: 450 });
    expect(readSettingText({ kind: "percent" }, "13 %", "CAD")).toEqual({ ok: true, value: 1300 });
    expect(readSettingText({ kind: "numbers" }, "10, 15 20", "CAD")).toEqual({ ok: true, value: [10, 15, 20] });
    expect(readSettingText({ kind: "text" }, "  Closed\r\nfor renovations ", "CAD")).toEqual({ ok: true, value: "Closed\nfor renovations" });
    expect(readSettingText({ kind: "number" }, "ten", "CAD").ok).toBe(false);
  });

  it("writes stored values back for the form", () => {
    expect(settingText({ kind: "money" }, 450, "CAD")).toBe("4.50");
    expect(settingText({ kind: "percent" }, 1300, "CAD")).toBe("13");
    expect(settingText({ kind: "percent" }, 750, "CAD")).toBe("7.5");
    expect(settingText({ kind: "numbers" }, [10, 15], "CAD")).toBe("10, 15");
  });
});

describe("parseAmount", () => {
  it("reads amounts people type", () => {
    expect(parseAmount("4.50", 2)).toBe(450);
    expect(parseAmount("1,234.5", 2)).toBe(123450);
    expect(parseAmount("KSh 1,200", 2)).toBe(120000);
    expect(parseAmount(".5", 2)).toBe(50);
    expect(parseAmount("-2", 2)).toBe(-200);
    expect(parseAmount("500", 0)).toBe(500);
  });

  it("refuses what isn't an amount, or has too many decimals", () => {
    expect(parseAmount("", 2)).toBeNull();
    expect(parseAmount("abc", 2)).toBeNull();
    expect(parseAmount("4.555", 2)).toBeNull();
    expect(parseAmount("4.5", 0)).toBeNull();
    expect(parseAmount("1.2.3", 2)).toBeNull();
  });
});
