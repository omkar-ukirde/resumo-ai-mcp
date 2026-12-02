/** Free-tier limits. Enforced server-side; mirrored in the UI for hints only. */
export const FREE_LIMITS = {
  /** Resumes a free account can own at once. */
  resumes: 3,
  /** AI calls per user per day (UTC) — generous allowance backed by low-cost small models. */
  aiCallsPerDay: 100,
  /** Largest resume patch body we accept, in bytes. */
  resumeBodyBytes: 1_000_000,
  /** Largest file accepted for import, in bytes. */
  importFileBytes: 5_000_000,
} as const;
