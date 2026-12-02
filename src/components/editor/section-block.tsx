"use client";

import { useId } from "react";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Eye, EyeOff, GripVertical, Plus, Trash2 } from "lucide-react";
import { ItemCard } from "./item-card";
import { AiSummaryBox } from "./ai-summary-box";
import { TextAreaField, inputClass } from "./fields";
import { addItem, removeSection, renameSection, toggleSection, updateItemField } from "./resume-store";
import { useResumeStoreApi } from "./resume-store-context";
import { Sortable } from "./sortable";
import { SECTION_LABELS } from "@/lib/resume/defaults";
import type { Section } from "@/lib/resume/schema";

type Props = { section: Section };

const NEW_LABEL: Record<Section["type"], string> = {
  summary: "Write a summary",
  experience: "Add role",
  education: "Add education",
  skills: "Add skill group",
  certifications: "Add certification",
  projects: "Add project",
  languages: "Add language",
  custom: "Add entry",
};

export function SectionBlock({ section }: Props) {
  const store = useResumeStoreApi();
  const titleId = useId();

  return (
    <Sortable id={section.id} data={{ type: "section" }} className="rounded-card border border-line bg-surface">
      {(drag) => (
        <section className="p-3.5" aria-labelledby={titleId}>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              {...drag}
              aria-label="Drag to reorder sections"
              className="cursor-grab touch-none rounded p-1 text-ink-faint hover:bg-surface-sunk hover:text-ink active:cursor-grabbing"
            >
              <GripVertical size={16} />
            </button>
            <input
              id={titleId}
              className={`${inputClass} flex-1 border-transparent bg-transparent px-1 text-[15px] font-semibold text-ink hover:border-line-strong focus:border-accent focus:bg-surface`}
              value={section.title}
              aria-label="Section title"
              onChange={(e) => renameSection(store, section.id, e.target.value)}
            />
            <button
              type="button"
              className={`rounded p-1.5 ${section.visible ? "text-ink-muted" : "text-ink-faint"} hover:bg-surface-sunk hover:text-ink`}
              aria-label={section.visible ? `Hide ${section.title} from the resume` : `Show ${section.title} on the resume`}
              aria-pressed={section.visible}
              title={section.visible ? "Shown on resume — click to hide" : "Hidden — click to show"}
              onClick={() => toggleSection(store, section.id)}
            >
              {section.visible ? <Eye size={16} /> : <EyeOff size={16} />}
            </button>
            <button
              type="button"
              className="rounded p-1.5 text-ink-faint hover:bg-danger-soft hover:text-danger"
              aria-label={`Delete section ${section.title}`}
              onClick={() => removeSection(store, section.id)}
            >
              <Trash2 size={16} />
            </button>
          </div>

          {!section.visible && (
            <p className="ml-9 mt-1 text-[12px] text-attention">Hidden — this section will not appear on the resume.</p>
          )}

          <div className="mt-3">
            {section.type === "summary" ? (
              <SummaryBody section={section} />
            ) : (
              <SortableContext items={section.items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-3">
                  {section.items.map((item, i) => (
                    <ItemCard
                      key={item.id}
                      section={section}
                      item={item}
                      index={i}
                      total={section.items.length}
                      label={`${section.title || SECTION_LABELS[section.type]} ${i + 1}`}
                    />
                  ))}
                  {section.items.length === 0 && (
                    <p className="rounded-md border border-dashed border-line-strong px-3 py-4 text-center text-[13px] text-ink-faint">
                      Nothing here yet.
                    </p>
                  )}
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-accent hover:bg-accent-soft"
                    onClick={() => addItem(store, section.id)}
                  >
                    <Plus size={15} />
                    {NEW_LABEL[section.type]}
                  </button>
                </div>
              </SortableContext>
            )}
          </div>
        </section>
      )}
    </Sortable>
  );
}

function SummaryBody({ section }: { section: Extract<Section, { type: "summary" }> }) {
  const store = useResumeStoreApi();
  const item = section.items[0];
  if (!item) return null;
  return (
    <div className="ml-1">
      <TextAreaField
        label="Summary"
        rows={6}
        value={item.text}
        placeholder="2–4 short paragraphs: who you are, what you have delivered, and what you are looking for."
        onChange={(v) => updateItemField(store, section.id, item.id, "text", v)}
      />
      <p className="mt-1 text-[12px] text-ink-faint">{item.text.trim() ? `${item.text.trim().split(/\s+/).length} words` : "No summary yet"}</p>
      <AiSummaryBox sectionId={section.id} itemId={item.id} />
    </div>
  );
}
