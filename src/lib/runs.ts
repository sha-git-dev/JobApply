import { promises as fs } from "node:fs";
import path from "node:path";
import { DATA_DIR, update } from "./store";
import type { Application, Run, RunLogEntry } from "./types";

/**
 * Unattended runs: the extension asks for the next queued application, opens
 * it, fills it and reports how far it got. Every report is one line in
 * data/runs.jsonl, with a screenshot in data/shots, so failures can be traced
 * to a site and a step. Local mode only (the hosted gateway doesn't route here).
 */
const LOG = path.join(DATA_DIR, "runs.jsonl");
export const SHOTS = path.join(DATA_DIR, "shots");
// The extension gives up on a page after 5 minutes; this catches runs whose browser died mid-way.
const STALE_MS = 15 * 60_000;

const entry = (app: Application, run: Run, shot = ""): RunLogEntry => ({
  at: run.at,
  appId: app.id,
  title: app.job.title,
  company: app.job.company,
  url: app.job.applyUrl || app.job.url,
  ats: run.ats,
  state: run.state,
  reason: run.reason,
  shot,
});

async function append(entries: RunLogEntry[]) {
  if (!entries.length) return;
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.appendFile(LOG, entries.map((e) => JSON.stringify(e) + "\n").join(""), "utf8");
}

/** Queue these applications for a run. Ones already queued or running are left alone. Returns how many were queued. */
export async function queueRuns(ids: string[]): Promise<number> {
  const wanted = new Set(ids);
  const at = new Date().toISOString();
  let count = 0;
  await update<Application[]>("applications", [], (apps) =>
    apps.map((a) => {
      if (!wanted.has(a.id) || a.run?.state === "queued" || a.run?.state === "running") return a;
      count++;
      return { ...a, run: { state: "queued", reason: "", ats: "", at } };
    }),
  );
  return count;
}

/** Hand the oldest queued application to the extension and mark it running. */
export async function claimNext(): Promise<{ id: string; url: string } | null> {
  const now = new Date().toISOString();
  const expired: RunLogEntry[] = [];
  let next: { id: string; url: string } | null = null;
  await update<Application[]>("applications", [], (apps) => {
    const out = apps.map((a) => {
      if (a.run?.state !== "running" || Date.now() - Date.parse(a.run.at) < STALE_MS) return a;
      const run: Run = { ...a.run, state: "failed", reason: "The browser never reported back (closed, crashed or asleep).", at: now };
      expired.push(entry(a, run));
      return { ...a, run };
    });
    const pick = out
      .filter((a) => a.run?.state === "queued")
      .sort((x, y) => x.run!.at.localeCompare(y.run!.at))[0];
    if (!pick) return out;
    next = { id: pick.id, url: pick.job.applyUrl || pick.job.url };
    return out.map((a) => (a === pick ? { ...a, run: { ...a.run!, state: "running" as const, at: now } } : a));
  });
  await append(expired);
  return next;
}

/** Record what the extension found. `shot` is a JPEG data URL from the browser, or "". */
export async function reportRun(id: string, result: Pick<Run, "state" | "reason" | "ats">, shot: string): Promise<boolean> {
  const at = new Date().toISOString();
  let file = "";
  if (shot) {
    file = `${id.slice(0, 8)}-${Date.now()}.jpg`;
    await fs.mkdir(SHOTS, { recursive: true });
    await fs.writeFile(path.join(SHOTS, file), Buffer.from(shot.slice(shot.indexOf(",") + 1), "base64"));
  }
  let logged: RunLogEntry | null = null;
  await update<Application[]>("applications", [], (apps) =>
    apps.map((a) => {
      if (a.id !== id) return a;
      const run: Run = { ...result, at };
      logged = entry(a, run, file);
      return { ...a, run };
    }),
  );
  if (logged) await append([logged]);
  return Boolean(logged);
}

/** Newest first. */
export async function readLog(limit = 300): Promise<RunLogEntry[]> {
  try {
    const lines = (await fs.readFile(LOG, "utf8")).trim().split("\n").filter(Boolean);
    return lines.slice(-limit).reverse().map((l) => JSON.parse(l) as RunLogEntry);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}
