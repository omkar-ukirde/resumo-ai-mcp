"use client";

import { type ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

type Props = {
  id: string;
  /** identifies what is being dragged: `{ type: "section" }` or `{ type: "item", sectionId }` */
  data: Record<string, unknown>;
  className?: string;
  /** receives the props to spread on the drag handle */
  children: (dragHandle: Record<string, unknown>) => ReactNode;
};

/** A dnd-kit sortable wrapper; everything inside stays a normal form. */
export function Sortable({ id, data, className = "", children }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, data });
  return (
    <div
      ref={setNodeRef}
      className={`${className} ${isDragging ? "relative z-10 opacity-80" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      {children({ ...attributes, ...listeners } as Record<string, unknown>)}
    </div>
  );
}
