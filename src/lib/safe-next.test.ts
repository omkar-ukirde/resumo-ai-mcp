import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("allows same-site paths", () => {
    expect(safeNextPath("/resumes/abc")).toBe("/resumes/abc");
    expect(safeNextPath("/dashboard?tab=recent")).toBe("/dashboard?tab=recent");
  });

  it("falls back for anything that could leave the site", () => {
    expect(safeNextPath("https://evil.example")).toBe("/dashboard");
    expect(safeNextPath("//evil.example/phish")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.example")).toBe("/dashboard");
    expect(safeNextPath("/login")).toBe("/dashboard");
    expect(safeNextPath("/signup?x=1")).toBe("/dashboard");
    expect(safeNextPath(undefined)).toBe("/dashboard");
    expect(safeNextPath(["/resumes/1", "/admin"])).toBe("/resumes/1");
  });
});
