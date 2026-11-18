import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { AiError, aiAvailable } from "@/lib/ai/client";
import { parseResumeWithAi } from "@/lib/ai/tasks";
import { HttpError, route } from "@/lib/api";
import { resumeToText } from "@/lib/resume/extract";
import { parseResumeHeuristically } from "@/lib/resume/heuristics";
import { HOSTED } from "@/lib/mode";
import { DATA_DIR, getProfile, saveProfile } from "@/lib/store";
import type { Profile } from "@/lib/types";

const RESUME_FILE = path.join(DATA_DIR, "resume-file");

/** The original resume file, for the extension to attach to application forms. */
export const GET = route(async () => {
  const { resumeFileName } = await getProfile();
  const bytes = HOSTED ? null : await fs.readFile(RESUME_FILE).catch(() => null);
  if (!bytes || !resumeFileName) throw new HttpError("Upload your resume on the Profile page first.", 404);
  const type = /\.pdf$/i.test(resumeFileName)
    ? "application/pdf"
    : /\.docx$/i.test(resumeFileName)
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "application/octet-stream";
  return new Response(bytes, { headers: { "content-type": type, "x-file-name": encodeURIComponent(resumeFileName) } });
});

/** Upload a resume: extract its text, structure it, and fill in the profile. */
export const POST = route(async (request: Request) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError("Attach a resume file.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const resumeText = await resumeToText(file.name, bytes);
  // Keep the original file so the extension can attach it to application forms (local mode only).
  if (!HOSTED) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(RESUME_FILE, bytes);
  }

  let parsed: Partial<Profile>;
  let parsedWith: "ai" | "rules" = "rules";
  let warning = "";
  if (await aiAvailable()) {
    try {
      parsed = await parseResumeWithAi(resumeText);
      parsedWith = "ai";
    } catch (err) {
      // The upload shouldn't fail just because the AI call did.
      parsed = parseResumeHeuristically(resumeText);
      warning = err instanceof AiError ? err.message : "AI parsing failed, so the built-in parser was used instead.";
    }
  } else {
    parsed = parseResumeHeuristically(resumeText);
  }

  // A new resume replaces what the old one told us, but never blanks a field the
  // parser couldn't find, and never touches the preferences the user typed in.
  const current = await getProfile();
  const patch: Partial<Profile> = {};
  for (const [key, value] of Object.entries(parsed) as [keyof Profile, unknown][]) {
    if (key === "links") continue;
    const empty = value === "" || value === undefined || (Array.isArray(value) && value.length === 0);
    if (!empty) (patch as Record<string, unknown>)[key] = value;
  }
  const links = { ...current.links };
  for (const [key, value] of Object.entries(parsed.links ?? {}) as [keyof Profile["links"], string][]) {
    if (value) links[key] = value;
  }

  const profile = await saveProfile({
    ...patch,
    links,
    resumeText,
    resumeFileName: file.name,
    resumeUpdatedAt: new Date().toISOString(),
  });
  return NextResponse.json({ profile, parsedWith, warning });
});
