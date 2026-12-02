"use client";

import { useId } from "react";
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from "lucide-react";
import { AiBulletsBox } from "./ai-bullets-box";
import { BulletsField, DateRangeField, TagField, TextAreaField, TextField } from "./fields";
import { moveItem, removeItem, updateItemField } from "./resume-store";
import { useResumeStoreApi } from "./resume-store-context";
import { Sortable } from "./sortable";
import { ITEM_FIELDS } from "@/lib/resume/field-specs";
import type { Section } from "@/lib/resume/schema";

type ListSection = Exclude<Section, { type: "summary" }>;
type ListSectionType = ListSection["type"];

type Props = {
  section: ListSection;
  item: ListSection["items"][number];
  index: number;
  total: number;
  /** accessible label prefix, e.g. "Experience item 2" */
  label: string;
};

const ITEM_NOUN: Record<ListSectionType, string> = {
  experience: "role",
  education: "education",
  skills: "skill group",
  certifications: "certification",
  projects: "project",
  languages: "language",
  custom: "entry",
};

export function itemNoun(type: ListSectionType) {
  return ITEM_NOUN[type];
}

function value(item: Record<string, unknown>, key: string): string {
  const v = item[key];
  return typeof v === "string" ? v : "";
}

export function ItemCard({ section, item, index, total, label }: Props) {
  const store = useResumeStoreApi();
  const spec = ITEM_FIELDS[section.type];
  const fieldsId = useId();
  const record = item as unknown as Record<string, unknown>;

  return (
    <Sortable id={item.id} data={{ type: "item", sectionId: section.id }} className="rounded-card border border-line bg-surface">
      {(drag) => (
        <div className="p-3.5">
          <div className="mb-3 flex items-center gap-1">
            <button
              type="button"
              {...drag}
              aria-label={`${label}: drag to reorder`}
              className="cursor-grab touch-none rounded p-1 text-ink-faint hover:bg-surface-sunk hover:text-ink active:cursor-grabbing"
            >
              <GripVertical size={16} />
            </button>
            <span className="flex-1" />
            <button
              type="button"
              className="rounded p-1 text-ink-faint hover:bg-surface-sunk hover:text-ink disabled:invisible"
              aria-label={`Move ${label} up`}
              disabled={index === 0}
              onClick={() => {
                const prev = section.items[index - 1];
                if (prev) moveItem(store, section.id, item.id, prev.id);
              }}
            >
              <ArrowUp size={15} />
            </button>
            <button
              type="button"
              className="rounded p-1 text-ink-faint hover:bg-surface-sunk hover:text-ink disabled:invisible"
              aria-label={`Move ${label} down`}
              disabled={index === total - 1}
              onClick={() => {
                const next = section.items[index + 1];
                if (next) moveItem(store, section.id, item.id, next.id);
              }}
            >
              <ArrowDown size={15} />
            </button>
            <button
              type="button"
              className="rounded p-1 text-ink-faint hover:bg-danger-soft hover:text-danger"
              aria-label={`Delete this ${ITEM_NOUN[section.type]}`}
              onClick={() => removeItem(store, section.id, item.id)}
            >
              <Trash2 size={15} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {spec.map((field) => {
              const className = field.half ? "sm:col-span-1" : "sm:col-span-2";
              const key = `${fieldsId}-${field.key}`;
              const set = (v: unknown) => updateItemField(store, section.id, item.id, field.key, v);
              switch (field.kind) {
                case "text":
                  return <TextField key={key} label={field.label} value={value(record, field.key)} placeholder={field.placeholder} onChange={set} className={className} />;
                case "textarea":
                  return <TextAreaField key={key} label={field.label} value={value(record, field.key)} placeholder={field.placeholder} onChange={set} className={className} />;
                case "dateRange":
                  return (
                    <DateRangeField
                      key={key}
                      label={field.label}
                      className={className}
                      value={typeof record[field.key] === "object" ? (record[field.key] as never) : undefined}
                      onChange={set}
                    />
                  );
                case "bullets":
                  return <BulletsField key={key} label={field.label} placeholder={field.placeholder} className={className} value={Array.isArray(record[field.key]) ? (record[field.key] as string[]) : []} onChange={(v) => set(v)} />;
                case "skills":
                  return <TagField key={key} label={field.label} placeholder={field.placeholder} className={className} value={Array.isArray(record[field.key]) ? (record[field.key] as string[]) : []} onChange={(v) => set(v)} />;
              }
            })}
          </div>

          {Array.isArray(record.bullets) && (
            <AiBulletsBox
              sectionId={section.id}
              itemId={item.id}
              role={value(record, "role") || value(record, "name") || value(record, "title")}
              company={value(record, "company") || value(record, "subtitle")}
              bullets={record.bullets as string[]}
            />
          )}
        </div>
      )}
    </Sortable>
  );
}
