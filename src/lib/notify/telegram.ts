import "server-only";

import { requireEnv } from "@/lib/env";

export type InlineButton = { text: string; callback_data?: string; url?: string };

async function call<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${requireEnv("TELEGRAM_BOT_TOKEN")}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!json.ok) throw new Error(`Telegram ${method}: ${json.description ?? res.status}`);
  return json.result;
}

export function telegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN);
}

export function sendTelegram(chatId: number, text: string, buttons?: InlineButton[][]) {
  return call<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
}

export function telegramApi<T>(method: string, body: Record<string, unknown>) {
  return call<T>(method, body);
}

/** Escape user text for Telegram HTML mode. */
export function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Done / Snooze / Tomorrow buttons for a task ("Not today" for a weekly-target day). */
export function taskButtons(taskId: string, openUrl: string, opts: { dayRole?: string | null } = {}): InlineButton[][] {
  return [
    [
      { text: "✅ Done", callback_data: `done:${taskId}` },
      { text: "⏰ Snooze 1h", callback_data: `snooze:${taskId}` },
      { text: opts.dayRole ? "✖️ Not today" : "➡️ Tomorrow", callback_data: `tmrw:${taskId}` },
    ],
    [{ text: "Open", url: openUrl }],
  ];
}
