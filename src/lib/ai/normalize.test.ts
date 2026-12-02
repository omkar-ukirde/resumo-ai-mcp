import { describe, expect, it } from "vitest";
import { normalizeParsedResume, parseFlexibleDate, toDateRange } from "./normalize";
import type { ParseResumeOutput } from "./schemas";

describe("parseFlexibleDate", () => {
  it("parses month-year, numeric, year-only and present formats", () => {
    expect(parseFlexibleDate("Mar 2026")).toEqual({ year: 2026, month: 3 });
    expect(parseFlexibleDate("September 2021")).toEqual({ year: 2021, month: 9 });
    expect(parseFlexibleDate("2024-07")).toEqual({ year: 2024, month: 7 });
    expect(parseFlexibleDate("03/2020")).toEqual({ year: 2020, month: 3 });
    expect(parseFlexibleDate("2019")).toEqual({ year: 2019 });
    expect(parseFlexibleDate("Present")).toBe("present");
    expect(parseFlexibleDate("Till Date")).toBe("present");
    expect(parseFlexibleDate("sometime ago")).toBeNull();
    expect(parseFlexibleDate("")).toBeNull();
  });

  it("builds date ranges cleanly", () => {
    expect(toDateRange("Mar 2023", "Present")).toEqual({ start: { year: 2023, month: 3 }, current: true });
    expect(toDateRange("2016", "2020")).toEqual({ start: { year: 2016 }, end: { year: 2020 } });
    expect(toDateRange("", "")).toBeUndefined();
  });
});

describe("normalizeParsedResume", () => {
  it("converts flat AI output into schema-valid ResumeContent and collects date warnings", () => {
    const raw: ParseResumeOutput = {
      header: {
        name: "  Alex Rivera  ",
        title: "Security Engineer",
        email: "alex@example.com",
        phone: "",
        location: "Austin, TX",
        website: "",
        linkedin: "linkedin.com/in/alex",
      },
      summary: "Experienced security engineer.",
      experience: [
        {
          role: "Security Engineer",
          company: "Acme Corp",
          location: "Remote",
          link: "",
          startDate: "Jan 2022",
          endDate: "Present",
          bullets: ["Led API pentests.", "  "],
        },
        {
          role: "Intern",
          company: "Beta LLC",
          location: "",
          link: "",
          startDate: "Summerish",
          endDate: "2021",
          bullets: [],
        },
      ],
      education: [],
      skills: [{ label: "Tools", skills: ["Burp Suite", "Semgrep"] }],
      certifications: [],
      projects: [],
      languages: [],
      custom: [],
      warnings: ["Check internship dates"],
    };

    const { content, warnings } = normalizeParsedResume(raw);
    expect(content.header.name).toBe("Alex Rivera");
    expect(content.sections.map((s) => s.type)).toEqual(["summary", "experience", "skills"]);
    const exp = content.sections[1];
    expect(exp.type).toBe("experience");
    if (exp.type === "experience") {
      expect(exp.items[0].bullets).toEqual(["Led API pentests."]);
      expect(exp.items[0].dateRange).toEqual({ start: { year: 2022, month: 1 }, current: true });
    }
    expect(warnings).toContain("Check internship dates");
    expect(warnings.some((w) => w.includes("Summerish"))).toBe(true);
  });
});
