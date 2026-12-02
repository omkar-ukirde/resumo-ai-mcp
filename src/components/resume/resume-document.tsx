// Self-hosted so every machine prints the same PDF (no network fonts at build or print time).
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/ibm-plex-sans/wght.css";
import "@fontsource-variable/source-serif-4/wght.css";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import "@fontsource/lato/latin-400.css";
import "@fontsource/lato/latin-700.css";
import "./resume.css";
import { formatDateRange, type DateRange, type ResumeDocument, type Section } from "@/lib/resume/schema";

type DocProps = { resume: ResumeDocument };

/**
 * Renders the resume as semantic, single-column HTML: ATS software reads it top to bottom,
 * and the browser paginates it for print. Template variations layer on top of this markup.
 */
export function ResumeDocument({ resume }: DocProps) {
  const { header, sections } = resume.content;
  const contact = [
    header.email.trim() && { label: header.email.trim(), href: `mailto:${header.email.trim()}` },
    header.phone.trim() && { label: header.phone.trim(), href: undefined },
    header.location.trim() && { label: header.location.trim(), href: undefined },
    header.linkedin.trim() && { label: tidyLink(header.linkedin), href: toUrl(header.linkedin) },
    header.website.trim() && { label: tidyLink(header.website), href: toUrl(header.website) },
  ].filter(Boolean) as { label: string; href?: string }[];

  return (
    <div
      className="rs-doc"
      data-template={resume.templateId}
      data-font={resume.theme.font}
      data-font-size={resume.theme.fontSize}
      data-line-height={resume.theme.lineHeight}
      data-accent={resume.theme.accent}
      style={{ "--rs-accent": resume.theme.accent } as React.CSSProperties}
    >
      <header className="rs-header">
        <h1 className="rs-name">{header.name.trim() || <span className="rs-empty">Your name</span>}</h1>
        {header.title.trim() && <p className="rs-headline">{header.title.trim()}</p>}
        {contact.length > 0 && (
          <ul className="rs-contact">
            {contact.map((c) => (
              <li key={c.label}>{c.href ? <a href={c.href}>{c.label}</a> : c.label}</li>
            ))}
          </ul>
        )}
      </header>

      {sections.filter((s) => s.visible).map((section) => (
        <SectionBody key={section.id} section={section} />
      ))}
    </div>
  );
}

function SectionBody({ section }: { section: Section }) {
  const body = renderItems(section);
  if (body === null) return null;
  return (
    <section className="rs-section" aria-label={section.title}>
      <h2 className="rs-section-title">{section.title.trim()}</h2>
      {body}
    </section>
  );
}

/** Returns null when the section has nothing worth showing, so empty sections never print. */
function renderItems(section: Section): React.ReactNode | null {
  switch (section.type) {
    case "summary": {
      const text = section.items[0]?.text.trim();
      return text ? <p className="rs-summary">{text}</p> : null;
    }
    case "experience": {
      const items = section.items.filter((i) => i.role.trim() || i.company.trim() || i.bullets.length);
      if (!items.length) return null;
      return items.map((i) => (
        <article key={i.id} className="rs-item">
          <div className="rs-item-head">
            <h3 className="rs-item-title">
              {i.role.trim()}
              {i.company.trim() && (
                <>
                  <span className="rs-sep">—</span>
                  <span className="rs-sub">{i.company.trim()}</span>
                </>
              )}
            </h3>
            <Dates range={i.dateRange} />
          </div>
          {(i.location.trim() || i.link.trim()) && (
            <div className="rs-item-meta">
              <span>{i.location.trim()}</span>
              {i.link.trim() && (
                <a className="rs-item-link" href={toUrl(i.link)}>
                  {tidyLink(i.link)}
                </a>
              )}
            </div>
          )}
          <Bullets bullets={i.bullets} />
        </article>
      ));
    }
    case "education": {
      const items = section.items.filter((i) => i.institution.trim() || i.degree.trim());
      if (!items.length) return null;
      return items.map((i) => (
        <article key={i.id} className="rs-item">
          <div className="rs-item-head">
            <h3 className="rs-item-title">
              {i.institution.trim()}
              {(i.degree.trim() || i.field.trim()) && (
                <>
                  <span className="rs-sep">—</span>
                  <span className="rs-sub">{[i.degree.trim(), i.field.trim()].filter(Boolean).join(", ")}</span>
                </>
              )}
            </h3>
            <Dates range={i.dateRange} />
          </div>
          {(i.location.trim() || i.gpa.trim()) && (
            <div className="rs-item-meta">
              <span>{i.location.trim()}</span>
              {i.gpa.trim() && <span className="rs-inline-note">{i.gpa.trim()}</span>}
            </div>
          )}
          {i.notes.trim() && <p className="rs-paragraph">{i.notes.trim()}</p>}
        </article>
      ));
    }
    case "skills": {
      const items = section.items.filter((i) => i.skills.length || i.label.trim());
      if (!items.length) return null;
      return (
        <ul className="rs-skills">
          {items.map((i) => (
            <li key={i.id}>
              {i.label.trim() && <span className="rs-skill-label">{i.label.trim()}</span>}{" "}
              <span className="rs-skill-list">{i.skills.join(", ")}</span>
            </li>
          ))}
        </ul>
      );
    }
    case "certifications": {
      const items = section.items.filter((i) => i.name.trim());
      if (!items.length) return null;
      return (
        <ul className="rs-bullets">
          {items.map((i) => (
            <li key={i.id}>
              <strong>{i.name.trim()}</strong>
              {i.issuer.trim() && `, ${i.issuer.trim()}`}
              {i.credentialId.trim() && <span className="rs-inline-note"> · ID {i.credentialId.trim()}</span>}
              {i.link.trim() && (
                <>
                  {" "}
                  <a className="rs-item-link" href={toUrl(i.link)}>
                    ({tidyLink(i.link)})
                  </a>
                </>
              )}
              {formatDateRange(i.dateRange) && <span className="rs-inline-note"> ({formatDateRange(i.dateRange)})</span>}
            </li>
          ))}
        </ul>
      );
    }
    case "projects": {
      const items = section.items.filter((i) => i.name.trim() || i.description.trim() || i.bullets.length);
      if (!items.length) return null;
      return items.map((i) => (
        <article key={i.id} className="rs-item">
          <div className="rs-item-head">
            <h3 className="rs-item-title">
              {i.link.trim() ? (
                <a className="rs-item-link" href={toUrl(i.link)}>
                  {i.name.trim() || tidyLink(i.link)}
                </a>
              ) : (
                i.name.trim()
              )}
            </h3>
            <Dates range={i.dateRange} />
          </div>
          {i.description.trim() && <p className="rs-paragraph">{i.description.trim()}</p>}
          <Bullets bullets={i.bullets} />
        </article>
      ));
    }
    case "languages": {
      const items = section.items.filter((i) => i.name.trim());
      if (!items.length) return null;
      return (
        <ul className="rs-skills">
          {items.map((i) => (
            <li key={i.id}>
              <span className="rs-skill-label">{i.name.trim()}</span> <span className="rs-skill-list">{i.proficiency.trim()}</span>
            </li>
          ))}
        </ul>
      );
    }
    case "custom": {
      const items = section.items.filter((i) => i.title.trim() || i.description.trim() || i.bullets.length);
      if (!items.length) return null;
      return items.map((i) => (
        <article key={i.id} className="rs-item">
          <div className="rs-item-head">
            <h3 className="rs-item-title">
              {i.title.trim()}
              {i.subtitle.trim() && (
                <>
                  <span className="rs-sep">—</span>
                  <span className="rs-sub">{i.subtitle.trim()}</span>
                </>
              )}
            </h3>
            <Dates range={i.dateRange} />
          </div>
          {(i.location.trim() || i.link.trim()) && (
            <div className="rs-item-meta">
              <span>{i.location.trim()}</span>
              {i.link.trim() && (
                <a className="rs-item-link" href={toUrl(i.link)}>
                  {tidyLink(i.link)}
                </a>
              )}
            </div>
          )}
          {i.description.trim() && <p className="rs-paragraph">{i.description.trim()}</p>}
          <Bullets bullets={i.bullets} />
        </article>
      ));
    }
  }
}

function Dates({ range }: { range?: DateRange }) {
  const text = formatDateRange(range);
  return text ? <span className="rs-item-dates">{text}</span> : null;
}

function Bullets({ bullets }: { bullets: string[] }) {
  const list = bullets.map((b) => b.trim()).filter(Boolean);
  if (!list.length) return null;
  return (
    <ul className="rs-bullets">
      {list.map((b, i) => (
        <li key={`${i}-${b.slice(0, 16)}`}>{b}</li>
      ))}
    </ul>
  );
}

function tidyLink(value: string): string {
  return value.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function toUrl(value: string): string {
  const v = value.trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith("mailto:") || v.startsWith("tel:")) return v;
  return `https://${v}`;
}

/** Sheet + document together: what the preview shows and the print route prints. */
export function ResumeSheet({ resume, mode }: { resume: ResumeDocument; mode: "sheet" | "print" }) {
  return (
    <div
      className={mode === "sheet" ? "rs-sheet" : "rs-print"}
      data-size={resume.page.size}
      data-margin={resume.theme.margin}
    >
      <ResumeDocument resume={resume} />
    </div>
  );
}
