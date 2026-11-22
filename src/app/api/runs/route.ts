import { NextResponse } from "next/server";
import { z } from "zod";
import { body, route } from "@/lib/api";
import { queueRuns, readLog } from "@/lib/runs";

export const GET = route(async () => NextResponse.json(await readLog()));

export const POST = route(async (request: Request) => {
  const { ids } = await body(request, z.object({ ids: z.array(z.string().max(100)).max(500) }));
  return NextResponse.json({ queued: await queueRuns(ids) });
});
