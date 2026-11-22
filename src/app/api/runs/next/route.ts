import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { claimNext } from "@/lib/runs";

/** The extension asks for work. POST because it marks the job running. */
export const POST = route(async () => NextResponse.json({ job: await claimNext() }));
