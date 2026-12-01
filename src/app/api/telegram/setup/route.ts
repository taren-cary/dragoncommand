import { NextResponse, type NextRequest } from "next/server";
import { appUrl, checkBearer, requireEnv } from "@/lib/env";
import { telegramApi } from "@/lib/notify/telegram";

/** One-time (idempotent): point Telegram at our webhook and register commands. */
export async function POST(request: NextRequest) {
  if (!checkBearer(request.headers.get("authorization"), "CRON_SECRET")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    await telegramApi("setWebhook", {
      url: `${appUrl()}/api/telegram`,
      secret_token: requireEnv("TELEGRAM_WEBHOOK_SECRET"),
      allowed_updates: ["message", "callback_query"],
      drop_pending_updates: true,
    });
    await telegramApi("setMyCommands", {
      commands: [
        { command: "due", description: "What's due this week" },
        { command: "today", description: "Today's briefing" },
      ],
    });
    const info = await telegramApi<{ url: string; pending_update_count: number }>("getWebhookInfo", {});
    const me = await telegramApi<{ username: string }>("getMe", {});
    return NextResponse.json({ ok: true, webhook: info.url, bot: me.username });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
