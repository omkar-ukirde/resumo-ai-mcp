import { describe, expect, it } from "vitest";
import { DEFAULT_THEME } from "./defaults";
import { coercePage, coerceTheme } from "./compat";

describe("coerceTheme", () => {
  it("keeps every valid field", () => {
    const theme = { ...DEFAULT_THEME, accent: "#1e3a8a", font: "serif" as const, fontSize: "lg" as const };
    expect(coerceTheme(theme)).toEqual(theme);
  });

  it("falls back per field for values from an older version", () => {
    const theme = coerceTheme({ accent: "#1e3a8a", font: "sans", fontSize: "huge", lineHeight: "normal", margin: "wide" });
    expect(theme).toEqual({ accent: "#1e3a8a", font: DEFAULT_THEME.font, fontSize: DEFAULT_THEME.fontSize, lineHeight: "normal", margin: "wide" });
  });

  it("returns the default theme for garbage", () => {
    expect(coerceTheme(undefined)).toEqual(DEFAULT_THEME);
    expect(coerceTheme("nope")).toEqual(DEFAULT_THEME);
    expect(coerceTheme({ accent: "red" })).toEqual(DEFAULT_THEME);
  });
});

describe("coercePage", () => {
  it("accepts a4 and letter and falls back to a4", () => {
    expect(coercePage({ size: "letter" })).toEqual({ size: "letter" });
    expect(coercePage({ size: "a3" })).toEqual({ size: "a4" });
    expect(coercePage(null)).toEqual({ size: "a4" });
  });
});
