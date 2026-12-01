import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { checkBearer } from "@/lib/env";

/** Wraps a cron job: bearer-secret check, timing, JSON result. */
export function cronHandler(job: () => Promise<unknown>) {
  return async (request: NextRequest) => {
    if (!checkBearer(request.headers.get("authorization"), "CRON_SECRET")) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const started = Date.now();
    try {
      const result = await job();
      return NextResponse.json({ ok: true, ms: Date.now() - started, result });
    } catch (e) {
      console.error("cron job failed", e);
      return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
    }
  };
}
