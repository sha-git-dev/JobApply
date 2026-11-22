import { promises as fs } from "node:fs";
import path from "node:path";
import { HttpError, route } from "@/lib/api";
import { SHOTS } from "@/lib/runs";

type Ctx = RouteContext<"/api/runs/shots/[name]">;

export const GET = route(async (_request: Request, ctx: Ctx) => {
  const { name } = await ctx.params;
  if (!/^[\w-]+\.jpg$/.test(name)) throw new HttpError("Not found.", 404); // no path tricks
  try {
    return new Response(await fs.readFile(path.join(SHOTS, name)), { headers: { "Content-Type": "image/jpeg" } });
  } catch {
    throw new HttpError("Not found.", 404);
  }
});
