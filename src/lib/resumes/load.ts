import "server-only";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api/http";
import { getResume } from "./service";

/** For pages: a missing (or someone else's) resume becomes the 404 page. */
export async function loadResume(userId: string, id: string) {
  try {
    return await getResume(userId, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
