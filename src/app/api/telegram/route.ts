import { NextResponse, type NextRequest } from "next/server";
import { webhookCallback } from "grammy";
import { getBot } from "@/bot/bot";

/**
 * Telegram webhook. Telegram sends the secret we registered in
 * X-Telegram-Bot-Api-Secret-Token; anything without it is rejected.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const handle = webhookCallback(getBot(), "std/http", { timeoutMilliseconds: 25_000 });
  return handle(request);
}
