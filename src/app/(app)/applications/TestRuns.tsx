"use client";

import { useState } from "react";
import { useToast } from "@/components/Toast";
import { Button, Card, Chip } from "@/components/ui";
import { api, useData } from "@/lib/client";
import type { Application, RunLogEntry, RunState } from "@/lib/types";

const LABEL: Record<RunState, { text: string; tone: "neutral" | "match" | "gap" }> = {
  queued: { text: "Queued", tone: "neutral" },
  running: { text: "Running", tone: "neutral" },
  ready: { text: "Ready to submit", tone: "match" },
  "needs-you": { text: "Needs you", tone: "gap" },
  failed: { text: "Failed", tone: "gap" },
};

/** Dry runs: the extension opens each queued job, fills it and stops before submit. This shows how far each got. */
export function TestRuns({ apps, onQueued }: { apps: Application[]; onQueued: () => void }) {
  const log = useData<RunLogEntry[]>("/api/runs");
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const waiting = apps.filter((a) => a.status === "saved" && a.run?.state !== "queued" && a.run?.state !== "running");
  const tried = apps.filter((a) => a.run && a.run.state !== "queued" && a.run.state !== "running");
  const ready = tried.filter((a) => a.run!.state === "ready").length;
  const pending = apps.filter((a) => a.run?.state === "queued" || a.run?.state === "running").length;

  async function queue() {
    setBusy(true);
    try {
      const { queued } = await api<{ queued: number }>("/api/runs", { json: { ids: waiting.map((a) => a.id) } });
      toast(`Queued ${queued} for a dry run. Keep Chrome open with the extension; it starts one a minute.`);
      onQueued();
    } catch (err) {
      toast((err as Error).message, "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mt-6 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">Test runs</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            The extension opens each queued job in Chrome on this computer, fills it, and stops before submit. Nothing is sent.
            {tried.length > 0 && (
              <>
                {" "}
                <strong className="text-ink">
                  {ready} of {tried.length}
                </strong>{" "}
                reached submit with no help{pending ? `; ${pending} still to go` : ""}.
              </>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => { log.reload(); onQueued(); }}>
            Refresh
          </Button>
          <Button size="sm" variant="primary" loading={busy} disabled={!waiting.length} onClick={() => void queue()}>
            Dry-run saved jobs ({waiting.length})
          </Button>
        </div>
      </div>

      {log.error && <p className="mt-3 text-sm text-danger">{log.error}</p>}
      {log.data && log.data.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1.5 pr-3 font-medium">When</th>
                <th className="py-1.5 pr-3 font-medium">Job</th>
                <th className="py-1.5 pr-3 font-medium">System</th>
                <th className="py-1.5 pr-3 font-medium">Result</th>
                <th className="py-1.5 font-medium">Why</th>
              </tr>
            </thead>
            <tbody>
              {log.data.map((e) => (
                <tr key={`${e.appId}-${e.at}`} className="border-t border-line align-top">
                  <td className="whitespace-nowrap py-2 pr-3 text-muted">{new Date(e.at).toLocaleString()}</td>
                  <td className="py-2 pr-3">
                    <a href={e.url} target="_blank" rel="noreferrer" className="hover:text-accent">
                      {e.company ? `${e.company} — ` : ""}
                      {e.title}
                    </a>
                  </td>
                  <td className="py-2 pr-3 text-muted">{e.ats || new URL(e.url || "about:blank").hostname || "—"}</td>
                  <td className="whitespace-nowrap py-2 pr-3">
                    <Chip tone={LABEL[e.state].tone}>{LABEL[e.state].text}</Chip>
                  </td>
                  <td className="py-2">
                    {e.reason}{" "}
                    {e.shot && (
                      <a href={`/api/runs/shots/${e.shot}`} target="_blank" rel="noreferrer" className="text-accent underline">
                        Screenshot
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
