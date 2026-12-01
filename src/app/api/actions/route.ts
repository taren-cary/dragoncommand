import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { completeTask, moveToTomorrow, snoozeTask } from "@/lib/tasks/actions";

const ACTIONS = ["done", "snooze", "tomorrow"] as const;
type Action = (typeof ACTIONS)[number];

/**
 * Notification buttons (Android/desktop push actions call this from the
 * service worker). Runs as the signed-in user, so RLS + two-factor apply.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { action?: string; taskId?: string; notificationId?: string } | null;
  if (!body?.taskId || !ACTIONS.includes(body.action as Action)) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const db = await getSupabaseServerClient();
  const { data: claims } = await db.auth.getClaims();
  if (!claims || claims.claims.aal !== "aal2") return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: task, error } = await db.from("tasks").select("*").eq("id", body.taskId).maybeSingle();
  if (error || !task) return NextResponse.json({ error: "not found" }, { status: 404 });

  const action = body.action as Action;
  if (action === "done") await completeTask(db, task);
  else if (action === "snooze") await snoozeTask(db, task);
  else await moveToTomorrow(db, task);

  if (body.notificationId) {
    await db.from("notifications").update({ acted_at: new Date().toISOString(), action }).eq("id", body.notificationId);
  }
  return NextResponse.json({ ok: true, action });
}
