import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { sendPushToUser } from "@/lib/notify/push";
import { appUrl } from "@/lib/env";

/** "Send test" button in Settings: pushes to the signed-in user's devices. */
export async function POST() {
  const db = await getSupabaseServerClient();
  const { data: claims } = await db.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId || claims?.claims.aal !== "aal2") return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const res = await sendPushToUser(db, userId, {
      title: "Dragon Command",
      body: "Test notification. Reminders will look like this.",
      tag: "test",
      url: `${appUrl()}/settings`,
    });
    return NextResponse.json(res, { status: res.delivered ? 200 : 502 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
