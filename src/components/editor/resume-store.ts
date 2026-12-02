import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import { createItem, createSection } from "@/lib/resume/defaults";
import { ITEM_FIELDS } from "@/lib/resume/field-specs";
import { type AnyItem, type ResumeDocument, type SectionType } from "@/lib/resume/schema";

export type SaveStatus = "idle" | "saving" | "saved" | "error" | "conflict";

export type EditorState = {
  resume: ResumeDocument;
  status: SaveStatus;
  /** version on the server when a 409 came back, so the user can choose to overwrite */
  conflictVersion: number | null;
  lastSavedAt: number | null;

  /** Apply an immutable edit; immer keeps untouched branches referentially stable. */
  update: (recipe: (draft: ResumeDocument) => void) => void;
  setStatus: (status: SaveStatus) => void;
  setConflict: (version: number | null) => void;
  /** Record the version the server assigned to what we saved (content stays as edited). */
  saved: (version: number) => void;
};

export type ResumeStore = ReturnType<typeof createResumeStore>;

/**
 * One store per editor instance, created with the document loaded from the server. A
 * module-level store would be shared between requests during SSR and start out empty.
 */
export function createResumeStore(initial: ResumeDocument) {
  return create<EditorState>()(
    immer((set) => ({
      resume: initial,
      status: "idle",
      conflictVersion: null,
      lastSavedAt: null,

      update: (recipe) =>
        set((state) => {
          recipe(state.resume);
          state.status = "saving";
          state.conflictVersion = null;
        }),
      setStatus: (status) => set({ status }),
      setConflict: (version) => set({ status: "conflict", conflictVersion: version }),
      saved: (version) =>
        set((state) => {
          state.resume.version = version;
          state.lastSavedAt = Date.now();
        }),
    })),
  );
}

// ---------------------------------------------------------------------------
// Actions — plain functions over the store, usable from event handlers and effects
// ---------------------------------------------------------------------------

const edit = (store: ResumeStore, recipe: (draft: ResumeDocument) => void) => store.getState().update(recipe);

export function updateHeader(store: ResumeStore, patch: Partial<ResumeDocument["content"]["header"]>) {
  edit(store, (d) => Object.assign(d.content.header, patch));
}

export function setTitle(store: ResumeStore, title: string) {
  edit(store, (d) => {
    d.title = title;
  });
}

export function setMeta(store: ResumeStore, patch: Partial<Pick<ResumeDocument, "templateId" | "theme" | "page">>) {
  edit(store, (d) => Object.assign(d, patch));
}

export function renameSection(store: ResumeStore, sectionId: string, title: string) {
  edit(store, (d) => {
    const s = d.content.sections.find((x) => x.id === sectionId);
    if (s) s.title = title;
  });
}

export function toggleSection(store: ResumeStore, sectionId: string) {
  edit(store, (d) => {
    const s = d.content.sections.find((x) => x.id === sectionId);
    if (s) s.visible = !s.visible;
  });
}

export function addSection(store: ResumeStore, type: SectionType) {
  const section = createSection(type);
  edit(store, (d) => {
    d.content.sections.push(section);
  });
  return section.id;
}

export function removeSection(store: ResumeStore, sectionId: string) {
  edit(store, (d) => {
    const idx = d.content.sections.findIndex((s) => s.id === sectionId);
    if (idx !== -1) d.content.sections.splice(idx, 1);
  });
}

export function moveSection(store: ResumeStore, sectionId: string, overId: string) {
  if (sectionId === overId) return;
  edit(store, (d) => {
    const list = d.content.sections;
    const from = list.findIndex((s) => s.id === sectionId);
    const to = list.findIndex((s) => s.id === overId);
    if (from === -1 || to === -1) return;
    const [moved] = list.splice(from, 1);
    if (moved) list.splice(to, 0, moved);
  });
}

export function addItem(store: ResumeStore, sectionId: string) {
  edit(store, (d) => {
    const s = d.content.sections.find((x) => x.id === sectionId);
    if (!s || s.type === "summary") return;
    // TypeScript cannot correlate a section's `type` with its `items` through a draft; the
    // factory already produced the right shape for this section type.
    (s.items as unknown as AnyItem[]).push(createItem(s.type));
  });
}

export function removeItem(store: ResumeStore, sectionId: string, itemId: string) {
  edit(store, (d) => {
    const s = d.content.sections.find((x) => x.id === sectionId);
    if (!s) return;
    const items = s.items as unknown as AnyItem[];
    const idx = items.findIndex((i) => i.id === itemId);
    if (idx !== -1) items.splice(idx, 1);
  });
}

export function moveItem(store: ResumeStore, sectionId: string, itemId: string, overId: string) {
  if (itemId === overId) return;
  edit(store, (d) => {
    const s = d.content.sections.find((x) => x.id === sectionId);
    if (!s) return;
    const items = s.items as unknown as AnyItem[];
    const from = items.findIndex((i) => i.id === itemId);
    const to = items.findIndex((i) => i.id === overId);
    if (from === -1 || to === -1) return;
    const [moved] = items.splice(from, 1);
    if (moved) items.splice(to, 0, moved);
  });
}

/**
 * Generic, type-agnostic field setter. The key is checked against the section's field spec,
 * because optional fields (e.g. dateRange) are absent from a new item and `key in item`
 * would wrongly reject them.
 */
export function updateItemField(store: ResumeStore, sectionId: string, itemId: string, key: string, value: unknown) {
  edit(store, (d) => {
    const s = d.content.sections.find((x) => x.id === sectionId);
    if (!s) return;
    const allowed = s.type === "summary" ? ["text"] : ITEM_FIELDS[s.type].map((f) => f.key);
    if (!allowed.includes(key)) return;
    const item = s.items.find((i) => i.id === itemId) as Record<string, unknown> | undefined;
    if (item) item[key] = value;
  });
}
