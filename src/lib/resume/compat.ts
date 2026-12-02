import { DEFAULT_THEME } from "./defaults";
import { pageSchema, themeSchema, type PageSettings, type Theme } from "./schema";

function asRecord(raw: unknown): Record<string, unknown> {
  return typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
}

/**
 * Theme and page settings are cosmetic. A value written by an older version (an enum member
 * that no longer exists, a renamed key) falls back to the default for that field instead of
 * making the whole resume unreadable. Content is never coerced — that is the user's data.
 */
export function coerceTheme(raw: unknown): Theme {
  const record = asRecord(raw);
  const pick = <K extends keyof Theme>(key: K): Theme[K] => {
    const result = themeSchema.shape[key].safeParse(record[key]);
    return result.success ? (result.data as Theme[K]) : DEFAULT_THEME[key];
  };
  return {
    accent: pick("accent"),
    font: pick("font"),
    fontSize: pick("fontSize"),
    lineHeight: pick("lineHeight"),
    margin: pick("margin"),
  };
}

export function coercePage(raw: unknown): PageSettings {
  const record = asRecord(raw);
  const result = pageSchema.shape.size.safeParse(record.size);
  return result.success ? { size: result.data } : { size: "a4" };
}
