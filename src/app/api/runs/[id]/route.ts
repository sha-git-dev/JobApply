import { NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, body, route } from "@/lib/api";
import { reportRun } from "@/lib/runs";
import { RUN_RESULTS } from "@/lib/types";

const Report = z.object({
  state: z.enum(RUN_RESULTS),
  reason: z.string().max(2000),
  ats: z.string().max(40),
  // ~6 MB of base64 is far more than a 60%-quality JPEG of one screen.
  shot: z.union([z.literal(""), z.string().max(8_000_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)]).default(""),
});

type Ctx = RouteContext<"/api/runs/[id]">;

/** The extension reports how far a run got. */
export const POST = route(async (request: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { shot, ...result } = await body(request, Report);
  if (!(await reportRun(id, result, shot))) throw new HttpError("That application no longer exists.", 404);
  return NextResponse.json({ ok: true });
});
