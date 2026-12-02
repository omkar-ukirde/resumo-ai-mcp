"use client";

import { useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { SectionBlock } from "./section-block";
import { TextField } from "./fields";
import { addSection, moveItem, moveSection, updateHeader } from "./resume-store";
import { useResumeStore, useResumeStoreApi } from "./resume-store-context";
import { HEADER_FIELDS } from "@/lib/resume/field-specs";
import { SECTION_LABELS } from "@/lib/resume/defaults";
import { SECTION_TYPES, type SectionType } from "@/lib/resume/schema";

export function EditPanel() {
  const store = useResumeStoreApi();
  const sections = useResumeStore((s) => s.resume.content.sections);
  const header = useResumeStore((s) => s.resume.content.header);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    const a = active.data.current as { type?: string; sectionId?: string } | undefined;
    const o = over.data.current as { type?: string; sectionId?: string } | undefined;
    if (a?.type === "section" && o?.type === "section") moveSection(store, String(active.id), String(over.id));
    if (a?.type === "item" && o?.type === "item" && a.sectionId === o.sectionId) {
      moveItem(store, a.sectionId!, String(active.id), String(over.id));
    }
  }

  return (
    <div className="space-y-3">
      <section className="rounded-card border border-line bg-surface p-3.5" aria-label="Name and contact">
        <h2 className="mb-3 px-1 text-[15px] font-semibold text-ink">Name &amp; contact</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {HEADER_FIELDS.map((field) => (
            <TextField
              key={field.key}
              label={field.label}
              value={header[field.key as keyof typeof header]}
              placeholder={field.placeholder}
              className={field.half ? "sm:col-span-1" : "sm:col-span-2"}
              onChange={(v) => updateHeader(store, { [field.key]: v })}
            />
          ))}
        </div>
      </section>

      <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
        <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-3">
            {sections.map((section) => (
              <SectionBlock key={section.id} section={section} />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <AddSectionMenu existing={sections.map((s) => s.type)} onAdd={(type) => addSection(store, type)} />
    </div>
  );
}

function AddSectionMenu({ existing, onAdd }: { existing: SectionType[]; onAdd: (type: SectionType) => void }) {
  const [open, setOpen] = useState(false);
  const options = SECTION_TYPES.filter((t) => t === "custom" || !existing.includes(t));

  return (
    <div className="relative">
      <button
        type="button"
        className="flex w-full items-center justify-center gap-1.5 rounded-card border border-dashed border-line-strong py-3 text-[14px] font-medium text-ink-muted hover:border-accent hover:text-accent"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Plus size={16} />
        Add section
      </button>
      {open && (
        <div role="menu" className="absolute inset-x-0 bottom-full z-20 mb-2 rounded-card border border-line bg-surface p-1.5 shadow-[0_8px_24px_-8px_rgba(21,24,26,0.25)]">
          {options.length === 0 && <p className="px-3 py-2 text-[13px] text-ink-faint">Every section type is already on the resume.</p>}
          {options.map((type) => (
            <button
              key={type}
              type="button"
              role="menuitem"
              className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-[14px] text-ink hover:bg-surface-sunk"
              onClick={() => {
                setOpen(false);
                onAdd(type);
              }}
            >
              {SECTION_LABELS[type]}
              <span className="text-[12px] text-ink-faint">{SECTION_HINTS[type]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const SECTION_HINTS: Record<SectionType, string> = {
  summary: "Who you are",
  experience: "Jobs and achievements",
  education: "Degrees and schools",
  skills: "Grouped skills",
  certifications: "Certificates and IDs",
  projects: "Portfolio work",
  languages: "Languages you speak",
  custom: "Anything else",
};
