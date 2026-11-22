import assert from "node:assert/strict";
import { mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

test("runs queue, hand out one job at a time, expire stale ones and log every result", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "jobapply-runs-"));
  process.env.JOBAPPLY_DATA_DIR = dir;
  const app = (id: string) => ({ id, job: { title: `Job ${id}`, company: "Acme", url: `https://jobs.lever.co/acme/${id}`, applyUrl: "" } });
  await writeFile(path.join(dir, "applications.json"), JSON.stringify([app("a"), app("b"), app("c")]));
  const { queueRuns, claimNext, reportRun, readLog } = await import("../src/lib/runs");
  const { getApplications, updateApplication } = await import("../src/lib/store");

  assert.equal(await queueRuns(["a", "b"]), 2);
  assert.equal(await queueRuns(["a"]), 0, "already queued");
  const first = await claimNext();
  assert.equal(first?.id, "a");
  assert.equal(first?.url, "https://jobs.lever.co/acme/a");
  assert.equal((await claimNext())?.id, "b");
  assert.equal(await claimNext(), null);

  // A tiny real JPEG isn't needed; any base64 payload is written as-is.
  assert.equal(await reportRun("a", { state: "ready", reason: "ok", ats: "lever" }, "data:image/jpeg;base64,AAAA"), true);
  assert.equal(await reportRun("gone", { state: "failed", reason: "", ats: "" }, ""), false);
  assert.equal((await readdir(path.join(dir, "shots"))).length, 1);

  // b's browser died: after 15 minutes the next claim marks it failed.
  await updateApplication("b", (x) => ({ ...x, run: { ...x.run!, at: new Date(Date.now() - 16 * 60_000).toISOString() } }));
  assert.equal(await claimNext(), null);
  const apps = await getApplications();
  assert.deepEqual(apps.map((x) => x.run?.state), ["ready", "failed", undefined]);

  const log = await readLog();
  assert.deepEqual(log.map((e) => [e.appId, e.state]), [["b", "failed"], ["a", "ready"]]);
  assert.match(log[1].shot, /^a-\d+\.jpg$/);
});
