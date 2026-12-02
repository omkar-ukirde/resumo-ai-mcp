import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseCsvRecords, parseCsvRows } from "./csv";
import { parseLinkedInZip } from "./linkedin-zip";
import { parseResumeLocally } from "./local-parse";
import { looksLikeLinkedInPdf } from "./pdf";

describe("CSV parser", () => {
  it("handles quotes, escaped quotes, embedded newlines and BOM", () => {
    const csv = '\uFEFFName,Notes\r\n"Ada, Lovelace","Line 1\n""Quoted"" line 2"\r\nBob,Plain';
    expect(parseCsvRows(csv)).toEqual([
      ["Name", "Notes"],
      ["Ada, Lovelace", 'Line 1\n"Quoted" line 2'],
      ["Bob", "Plain"],
    ]);
    expect(parseCsvRecords(csv)[0]).toEqual({
      name: "Ada, Lovelace",
      notes: 'Line 1\n"Quoted" line 2',
    });
  });
});

describe("LinkedIn ZIP parser", () => {
  it("parses LinkedIn CSVs nested inside a folder into schema-valid ResumeContent", () => {
    const archive = zipSync({
      "Basic_LinkedInDataExport/Profile.csv": strToU8(
        'First Name,Last Name,Headline,Summary,Geo Location,Websites\nPriya,Nair,Staff AppSec Engineer,"Securing cloud APIs.","Bengaluru, India","[PERSONAL:https://priyanair.dev]"\n',
      ),
      "Basic_LinkedInDataExport/Email Addresses.csv": strToU8(
        "Email Address,Confirmed,Primary\nalt@example.com,Yes,No\npriya@example.com,Yes,Yes\n",
      ),
      "Basic_LinkedInDataExport/Positions.csv": strToU8(
        'Company Name,Title,Description,Location,Started On,Finished On\nAegis Cloud,Staff AppSec Engineer,"- Led threat modeling\n- Built SAST gates",Bengaluru,Mar 2023,\n',
      ),
      "Basic_LinkedInDataExport/Education.csv": strToU8(
        "School Name,Start Date,End Date,Notes,Degree Name,Activities\nNITK,2016,2020,,BTech CS,Security Club\n",
      ),
      "Basic_LinkedInDataExport/Skills.csv": strToU8("Name\nApplication Security\nBurp Suite\nApplication Security\n"),
      "Basic_LinkedInDataExport/Certifications.csv": strToU8(
        "Name,Url,Authority,Started On,Finished On,License Number\nOSCP,,OffSec,Jan 2022,,OS-12345\n",
      ),
    });

    const result = parseLinkedInZip(archive);
    expect(result.content.header).toMatchObject({
      name: "Priya Nair",
      title: "Staff AppSec Engineer",
      email: "priya@example.com",
      location: "Bengaluru, India",
      website: "https://priyanair.dev",
    });
    expect(result.content.sections.map((s) => s.type)).toEqual([
      "summary",
      "experience",
      "education",
      "skills",
      "certifications",
    ]);

    const exp = result.content.sections[1];
    expect(exp.type).toBe("experience");
    if (exp.type === "experience") {
      expect(exp.items[0].bullets).toEqual(["Led threat modeling", "Built SAST gates"]);
      expect(exp.items[0].dateRange).toEqual({ start: { year: 2023, month: 3 }, current: true });
    }

    const skills = result.content.sections[3];
    if (skills.type === "skills") {
      expect(skills.items[0].skills).toEqual(["Application Security", "Burp Suite"]);
    }
    expect(result.filesFound).toContain("positions.csv");
  });

  it("rejects ZIPs with no LinkedIn CSVs", () => {
    const emptyZip = zipSync({ "readme.txt": strToU8("hello") });
    expect(() => parseLinkedInZip(emptyZip)).toThrow(/No LinkedIn CSV/);
  });
});

describe("PDF detection & local fallback parser", () => {
  it("recognises LinkedIn Save-to-PDF exports", () => {
    expect(looksLikeLinkedInPdf("Contact\nwww.linkedin.com/in/demo (LinkedIn)\nTop Skills\nSecurity\nPage 1 of 2")).toBe(true);
    expect(looksLikeLinkedInPdf("Regular resume\nExperience\nEngineer at Acme")).toBe(false);
  });

  it("extracts header, experience, education and skills locally", () => {
    const raw = `DEVON CHEN
Staff Backend Engineer
devon.chen@example.com | +1 415 555 0192 | https://devonchen.dev

SUMMARY
Distributed systems engineer.

EXPERIENCE
Harborline Logistics — Staff Engineer (Jan 2022 – Present)
- Designed shipment pipeline processing 180k events/min.

SKILLS
Languages: Go, TypeScript, SQL`;

    const res = parseResumeLocally(raw);
    expect(res.content.header.name).toBe("DEVON CHEN");
    expect(res.content.header.email).toBe("devon.chen@example.com");
    expect(res.content.header.website).toBe("https://devonchen.dev");
    expect(res.content.sections.map((s) => s.type)).toEqual(["summary", "experience", "skills"]);
  });
});
