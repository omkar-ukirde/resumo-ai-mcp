import { unzipSync } from "fflate";
import { toDateRange } from "@/lib/ai/normalize";
import { SECTION_LABELS } from "@/lib/resume/defaults";
import { newId, resumeContentSchema, type ResumeContent, type Section } from "@/lib/resume/schema";
import { parseCsvRecords } from "./csv";

/**
 * Deterministic, zero-AI-cost parser for LinkedIn's official data export ZIP
 * ("Settings -> Data privacy -> Get a copy of your data").
 */

const MAX_ENTRIES = 250;
const MAX_SINGLE_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 12 * 1024 * 1024;

const INTERESTING_FILES = new Set([
  "profile.csv",
  "positions.csv",
  "education.csv",
  "skills.csv",
  "certifications.csv",
  "projects.csv",
  "languages.csv",
  "email addresses.csv",
  "phonenumbers.csv",
]);

function splitDescriptionBullets(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-•*▪●◦]|\d+[.)])\s+/, "").trim())
    .filter(Boolean)
    .slice(0, 50);
}

/** LinkedIn stores websites like "[PERSONAL:https://example.com,BLOG:https://blog.example.com]" */
function extractFirstUrl(raw: string): string {
  const match = /https?:\/\/[^\s,\]]+/i.exec(raw);
  return match ? match[0] : "";
}

export type LinkedInZipResult = {
  content: ResumeContent;
  warnings: string[];
  filesFound: string[];
};

export function parseLinkedInZip(bytes: Uint8Array): LinkedInZipResult {
  let entryCount = 0;
  let totalUncompressed = 0;

  const files = unzipSync(bytes, {
    filter(file) {
      entryCount += 1;
      if (entryCount > MAX_ENTRIES) {
        throw new Error("ZIP archive contains too many entries.");
      }
      if (file.name.includes("..") || file.name.startsWith("/")) {
        return false;
      }
      const base = file.name.split("/").pop()?.toLowerCase() ?? "";
      if (!INTERESTING_FILES.has(base)) return false;
      if (file.originalSize > MAX_SINGLE_FILE_BYTES) {
        throw new Error(`CSV file "${base}" exceeds the size limit.`);
      }
      totalUncompressed += file.originalSize;
      if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
        throw new Error("ZIP archive exceeds the uncompressed size limit.");
      }
      return true;
    },
  });

  const decoder = new TextDecoder("utf-8", { fatal: false });
  const byName = new Map<string, string>();
  const filesFound: string[] = [];

  for (const [path, data] of Object.entries(files)) {
    const base = path.split("/").pop()?.toLowerCase() ?? "";
    if (!INTERESTING_FILES.has(base) || byName.has(base)) continue;
    byName.set(base, decoder.decode(data));
    filesFound.push(base);
  }

  if (filesFound.length === 0) {
    throw new Error(
      "No LinkedIn CSV files (Profile.csv, Positions.csv, Education.csv, Skills.csv) were found in this ZIP archive.",
    );
  }

  const warnings: string[] = [];
  const profile = parseCsvRecords(byName.get("profile.csv") ?? "")[0] ?? {};
  const emails = parseCsvRecords(byName.get("email addresses.csv") ?? "");
  const phones = parseCsvRecords(byName.get("phonenumbers.csv") ?? "");

  const primaryEmail =
    emails.find((e) => (e["primary"] ?? "").toLowerCase() === "yes")?.["email address"] ??
    emails[0]?.["email address"] ??
    "";

  const fullName = [profile["first name"], profile["last name"]].filter(Boolean).join(" ").trim();
  const header = {
    name: fullName,
    title: profile["headline"] ?? "",
    email: primaryEmail,
    phone: phones[0]?.["number"] ?? "",
    location: profile["geo location"] || profile["address"] || "",
    website: extractFirstUrl(profile["websites"] ?? ""),
    linkedin: "",
  };

  const sections: Section[] = [];

  const summaryText = (profile["summary"] ?? "").trim();
  if (summaryText) {
    sections.push({
      id: newId(),
      type: "summary",
      title: SECTION_LABELS.summary,
      visible: true,
      items: [{ id: newId(), text: summaryText.slice(0, 6000) }],
    });
  }

  const positions = parseCsvRecords(byName.get("positions.csv") ?? "").filter(
    (p) => p["title"] || p["company name"],
  );
  if (positions.length) {
    sections.push({
      id: newId(),
      type: "experience",
      title: SECTION_LABELS.experience,
      visible: true,
      items: positions.slice(0, 50).map((p) => {
        const start = p["started on"] ?? "";
        const end = p["finished on"] || (start ? "Present" : "");
        return {
          id: newId(),
          role: (p["title"] ?? "").slice(0, 160),
          company: (p["company name"] ?? "").slice(0, 160),
          location: (p["location"] ?? "").slice(0, 120),
          link: "",
          dateRange: toDateRange(start, end),
          bullets: splitDescriptionBullets(p["description"] ?? ""),
        };
      }),
    });
  }

  const education = parseCsvRecords(byName.get("education.csv") ?? "").filter(
    (e) => e["school name"] || e["degree name"],
  );
  if (education.length) {
    sections.push({
      id: newId(),
      type: "education",
      title: SECTION_LABELS.education,
      visible: true,
      items: education.slice(0, 20).map((e) => ({
        id: newId(),
        institution: (e["school name"] ?? "").slice(0, 160),
        degree: (e["degree name"] ?? "").slice(0, 160),
        field: "",
        location: "",
        gpa: "",
        notes: [e["notes"], e["activities"]].filter(Boolean).join(" — ").slice(0, 1000),
        dateRange: toDateRange(e["start date"], e["end date"]),
      })),
    });
  }

  const skillNames = parseCsvRecords(byName.get("skills.csv") ?? "")
    .map((s) => (s["name"] ?? "").trim().slice(0, 80))
    .filter(Boolean);
  if (skillNames.length) {
    sections.push({
      id: newId(),
      type: "skills",
      title: SECTION_LABELS.skills,
      visible: true,
      items: [{ id: newId(), label: "Skills", skills: Array.from(new Set(skillNames)).slice(0, 100) }],
    });
  }

  const certs = parseCsvRecords(byName.get("certifications.csv") ?? "").filter((c) => c["name"]);
  if (certs.length) {
    sections.push({
      id: newId(),
      type: "certifications",
      title: SECTION_LABELS.certifications,
      visible: true,
      items: certs.slice(0, 50).map((c) => ({
        id: newId(),
        name: (c["name"] ?? "").slice(0, 200),
        issuer: (c["authority"] ?? "").slice(0, 160),
        credentialId: (c["license number"] ?? "").slice(0, 120),
        link: (c["url"] ?? "").slice(0, 300),
        dateRange: toDateRange(c["started on"], c["finished on"]),
      })),
    });
  }

  const projects = parseCsvRecords(byName.get("projects.csv") ?? "").filter((p) => p["title"]);
  if (projects.length) {
    sections.push({
      id: newId(),
      type: "projects",
      title: SECTION_LABELS.projects,
      visible: true,
      items: projects.slice(0, 50).map((p) => ({
        id: newId(),
        name: (p["title"] ?? "").slice(0, 200),
        link: (p["url"] ?? "").slice(0, 300),
        description: "",
        dateRange: toDateRange(p["started on"], p["finished on"]),
        bullets: splitDescriptionBullets(p["description"] ?? ""),
      })),
    });
  }

  const languages = parseCsvRecords(byName.get("languages.csv") ?? "").filter((l) => l["name"]);
  if (languages.length) {
    sections.push({
      id: newId(),
      type: "languages",
      title: SECTION_LABELS.languages,
      visible: true,
      items: languages.slice(0, 30).map((l) => ({
        id: newId(),
        name: (l["name"] ?? "").slice(0, 80),
        proficiency: (l["proficiency"] ?? "").slice(0, 40),
      })),
    });
  }

  if (!byName.has("profile.csv")) {
    warnings.push("Profile.csv was not in the ZIP; fill in your name and headline in the editor.");
  }
  if (!primaryEmail) {
    warnings.push("No email address found in Email Addresses.csv; add one in the header.");
  }

  return {
    content: resumeContentSchema.parse({ header, sections }),
    warnings,
    filesFound: filesFound.sort(),
  };
}
