"use client";

import { createContext, use, type ReactNode } from "react";
import type { EditorState, ResumeStore } from "./resume-store";

// ---------------------------------------------------------------------------
// React binding
// ---------------------------------------------------------------------------

const ResumeStoreContext = createContext<ResumeStore | null>(null);

export function ResumeStoreProvider({ store, children }: { store: ResumeStore; children: ReactNode }) {
  return <ResumeStoreContext value={store}>{children}</ResumeStoreContext>;
}

export function useResumeStore<U>(selector: (state: EditorState) => U): U {
  const store = use(ResumeStoreContext);
  if (!store) throw new Error("useResumeStore must be used inside <ResumeStoreProvider>");
  return store(selector);
}

/** The store itself, for calling actions from event handlers. */
export function useResumeStoreApi(): ResumeStore {
  const store = use(ResumeStoreContext);
  if (!store) throw new Error("useResumeStoreApi must be used inside <ResumeStoreProvider>");
  return store;
}


