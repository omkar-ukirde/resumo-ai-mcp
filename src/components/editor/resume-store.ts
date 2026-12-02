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

/** Appends a skill tag to the first visible Skills section (creating one if absent). */
export function addSkillTag(store: ResumeStore, skill: string) {
  const clean = skill.trim();
  if (!clean) return;
  edit(store, (d) => {
    let skillsSection = d.content.sections.find((s): s is Extract<typeof s, { type: "skills" }> => s.type === "skills");
    if (!skillsSection) {
      const created = createSection("skills");
      if (created.type !== "skills") return;
      d.content.sections.push(created);
      skillsSection = d.content.sections[d.content.sections.length - 1] as Extract<typeof created, { type: "skills" }>;
    }
    if (skillsSection.items.length === 0) {
      const item = createItem("skills");
      if ("skills" in item) skillsSection.items.push(item);
    }
    const target = skillsSection.items[0];
    if (target && !target.skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      target.skills.push(clean);
    }
  });
}

/** Applies a single indexed bullet or summary suggestion from the AI tailor task. */
export function applyTailorSuggestion(
  store: ResumeStore,
  suggestion: { sectionIndex: number; itemIndex: number; kind: "bullet" | "summary"; bulletIndex: number; suggested: string },
): boolean {
  let applied = false;
  edit(store, (d) => {
    const section = d.content.sections[suggestion.sectionIndex];
    if (!section) return;
    if (suggestion.kind === "summary" && section.type === "summary" && section.items[0]) {
      section.items[0].text = suggestion.suggested;
      applied = true;
      return;
    }
    if (suggestion.kind === "bullet") {
      const item = section.items[suggestion.itemIndex] as { bullets?: string[] } | undefined;
      if (item?.bullets && suggestion.bulletIndex >= 0 && suggestion.bulletIndex < item.bullets.length) {
        item.bullets[suggestion.bulletIndex] = suggestion.suggested;
        applied = true;
      }
    }
  });
  return applied;
}

/** Applies a structured action returned by the AI Resume Copilot drawer. */
export function applyCopilotAction(
  store: ResumeStore,
  action: {
    kind: "set_summary" | "replace_bullet" | "add_bullet" | "add_skills" | "update_header_title";
    sectionIndex: number;
    itemIndex: number;
    bulletIndex: number;
    value: string;
  },
): boolean {
  const val = action.value.trim();
  if (!val) return false;

  if (action.kind === "add_skills") {
    const tags = val
      .split(/[,|\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!tags.length) return false;
    for (const tag of tags) addSkillTag(store, tag);
    return true;
  }

  let applied = false;
  edit(store, (d) => {
    if (action.kind === "update_header_title") {
      d.content.header.title = val.slice(0, 160);
      applied = true;
      return;
    }

    if (action.kind === "set_summary") {
      let sum = d.content.sections.find((s): s is Extract<typeof s, { type: "summary" }> => s.type === "summary");
      if (!sum) {
        const created = createSection("summary");
        if (created.type !== "summary") return;
        d.content.sections.unshift(created);
        sum = d.content.sections[0] as Extract<typeof created, { type: "summary" }>;
      }
      if (sum.items[0]) sum.items[0].text = val;
      else sum.items.push({ id: createItem("experience").id, text: val });
      applied = true;
      return;
    }

    const section = d.content.sections[action.sectionIndex];
    if (!section) return;
    const item = section.items[action.itemIndex] as { bullets?: string[] } | undefined;
    if (!item || !Array.isArray(item.bullets)) return;

    if (action.kind === "replace_bullet" && action.bulletIndex >= 0 && action.bulletIndex < item.bullets.length) {
      item.bullets[action.bulletIndex] = val;
      applied = true;
    } else if (action.kind === "add_bullet") {
      item.bullets.push(val);
      applied = true;
    }
  });
  return applied;
}
