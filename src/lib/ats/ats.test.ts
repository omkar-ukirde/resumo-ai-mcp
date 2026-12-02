import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseResumeLocally } from "@/lib/parsers/local-parse";
import { extractJdKeywords, matchKeywords } from "./keywords";
import { analyzeResumeAts } from "./score";

const linkedinFixture = readFileSync(resolve(process.cwd(), "samples/fixtures/linkedin-security.txt"), "utf8");
const jdFixture = readFileSync(resolve(process.cwd(), "samples/fixtures/jd-appsec.txt"), "utf8");

describe("ATS keyword engine", () => {
  it("extracts technical phrases and certifications from a JD", () => {
    const kws = extractJdKeywords(jdFixture);
    const lower = kws.map((k) => k.toLowerCase());
    expect(lower).toContain("application security");
    expect(lower).toContain("threat modeling");
    expect(lower).toContain("github actions");
    expect(lower).toContain("burp suite");
    expect(lower).toContain("oscp");
    expect(lower).toContain("mtls");
  });

  it("matches synonyms (e.g. Postgres / PostgreSQL, K8s / Kubernetes)", () => {
    const res = matchKeywords("Built services on Postgres and K8s with OAuth2.", "Requires PostgreSQL, Kubernetes, OAuth 2.0, and Terraform.");
    expect(res.matched.map((k) => k.toLowerCase())).toEqual(expect.arrayContaining(["postgresql", "kubernetes", "oauth 2.0"]));
    expect(res.missing.map((k) => k.toLowerCase())).toContain("terraform");
    expect(res.score).toBe(75);
  });

  it("scores a full resume against a JD deterministically", () => {
    const { content } = parseResumeLocally(linkedinFixture);
    const withoutJd = analyzeResumeAts(content);
    expect(withoutJd.keywordScore).toBeNull();
    expect(withoutJd.score).toBeGreaterThan(50);

    const withJd = analyzeResumeAts(content, jdFixture);
    expect(withJd.keywordScore).not.toBeNull();
    expect(withJd.matchedKeywords.length).toBeGreaterThan(5);
    expect(withJd.missingKeywords.map((k) => k.toLowerCase())).toContain("mtls");
  });
});
