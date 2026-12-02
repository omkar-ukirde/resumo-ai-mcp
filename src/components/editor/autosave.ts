"use client";

import { useEffect } from "react";
import type { ResumeStore } from "./resume-store";
import type { ResumeDocument } from "@/lib/resume/schema";

type Editable = Pick<ResumeDocument, "title" | "templateId" | "theme" | "page" | "content">;

const DEBOUNCE_MS = 800;
const MAX_RETRIES = 4;

/** Only these fields are sent; `version` is added per save. */
function editableOf(r: ResumeDocument): Editable {
  return { title: r.title, templateId: r.templateId, theme: r.theme, page: r.page, content: r.content };
}

/** Immer keeps untouched branches referentially stable, so identity compares content. */
function sameEditable(a: Editable, b: Editable) {
  return a.content === b.content && a.title === b.title && a.theme === b.theme && a.page === b.page && a.templateId === b.templateId;
}

type Timers = { save: ReturnType<typeof setTimeout> | null; retries: number; inFlight: Promise<boolean> | null };
const timers = new WeakMap<ResumeStore, Timers>();

function timersOf(store: ResumeStore): Timers {
  let t = timers.get(store);
  if (!t) {
    t = { save: null, retries: 0, inFlight: null };
    timers.set(store, t);
  }
  return t;
}

function schedule(store: ResumeStore, delay = DEBOUNCE_MS) {
  const t = timersOf(store);
  if (t.save) clearTimeout(t.save);
  t.save = setTimeout(() => {
    t.save = null;
    void saveNow(store);
  }, delay);
}

/**
 * PATCHes the current document, serialized per store so two saves from the same tab can
 * never race on the same `version` and cause a self-inflicted 409 conflict.
 */
export async function saveNow(store: ResumeStore, overrideVersion?: number): Promise<boolean> {
  const t = timersOf(store);
  if (t.save) {
    clearTimeout(t.save);
    t.save = null;
  }
  if (t.inFlight) {
    await t.inFlight;
    if (overrideVersion === undefined) {
      const st = store.getState().status;
      if (st === "idle" || st === "saved" || st === "conflict") return st === "saved" || st === "idle";
    }
  }

  const run = doSaveNow(store, overrideVersion);
  t.inFlight = run;
  try {
    return await run;
  } finally {
    if (t.inFlight === run) t.inFlight = null;
  }
}

async function doSaveNow(store: ResumeStore, overrideVersion?: number): Promise<boolean> {
  const snapshot = store.getState().resume;
  if (!snapshot) return false;
  // Nothing unsaved: don't create a pointless history snapshot.
  if (overrideVersion === undefined && (store.getState().status === "idle" || store.getState().status === "saved")) return true;

  store.getState().setStatus("saving");
  try {
    const response = await fetch(`/api/resumes/${snapshot.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: overrideVersion ?? snapshot.version, ...editableOf(snapshot) }),
      keepalive: true,
    });

    if (response.ok) {
      const data = (await response.json()) as { resume: { version: number } };
      timersOf(store).retries = 0;
      store.getState().saved(data.resume.version);
      if (sameEditable(editableOf(store.getState().resume), editableOf(snapshot))) {
        store.getState().setStatus("saved");
      } else {
        schedule(store);
      }
      return true;
    }

    if (response.status === 409) {
      const data = (await response.json().catch(() => null)) as { error?: { details?: { currentVersion?: number } } } | null;
      store.getState().setConflict(data?.error?.details?.currentVersion ?? null);
      return false;
    }

    if (response.status === 401 || response.status === 403 || response.status === 404) {
      // Nothing a retry can fix: the session is gone or the resume was removed.
      store.getState().setStatus("error");
      return false;
    }
    throw new Error(`save failed: ${response.status}`);
  } catch (error) {
    const t = timersOf(store);
    if (t.retries < MAX_RETRIES) {
      t.retries += 1;
      schedule(store, 1000 * 2 ** (t.retries - 1));
    } else {
      store.getState().setStatus("error");
    }
    console.warn("[autosave]", error);
    return false;
  }
}

/** Wires the store to autosave for the lifetime of the editor. */
export function useResumeAutosave(store: ResumeStore) {
  useEffect(() => {
    const unsubscribe = store.subscribe((state, prev) => {
      if (!sameEditable(state.resume, prev.resume)) schedule(store);
    });

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const { status } = store.getState();
      if (status === "saving" || timersOf(store).save) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      unsubscribe();
      window.removeEventListener("beforeunload", onBeforeUnload);
      const t = timersOf(store);
      if (t.save) clearTimeout(t.save);
      t.save = null;
      const { resume, status } = store.getState();
      // Last attempt on unmount (navigation inside the app): keepalive lets the request finish.
      if (status === "saving") {
        void fetch(`/api/resumes/${resume.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: resume.version, ...editableOf(resume) }),
          keepalive: true,
        }).catch(() => {});
      }
    };
  }, [store]);
}
