"use client";

import { MessageCircle } from "lucide-react";
import { useSettings, useUpdateSettings } from "@/lib/queries";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 20);
}

/** Link this account to the Telegram bot with a one-time code. */
export function TelegramPanel() {
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  const bot = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;
  const linked = Boolean(settings?.telegram_chat_id);
  const code = settings?.telegram_link_code;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageCircle className="size-5 text-plasma" aria-hidden /> Telegram
        </CardTitle>
        <CardDescription>
          {!bot
            ? "The bot isn't set up yet."
            : linked
              ? `Linked to @${bot}. Text it anything to capture; reminders there have Done / Snooze buttons.`
              : "Capture by text, get the briefing, and tap Done right in the chat."}
        </CardDescription>
      </CardHeader>
      {bot && (
        <CardContent className="flex flex-wrap gap-2">
          {!linked && !code && (
            <Button onClick={() => update.mutate({ telegram_link_code: randomCode() })} disabled={update.isPending}>
              Link Telegram
            </Button>
          )}
          {!linked && code && (
            <a className={buttonVariants()} href={`https://t.me/${bot}?start=${code}`} target="_blank" rel="noreferrer">
              Open Telegram and tap Start
            </a>
          )}
          {linked && (
            <Button variant="ghost" onClick={() => update.mutate({ telegram_chat_id: null, telegram_link_code: null })}>
              Unlink
            </Button>
          )}
        </CardContent>
      )}
    </Card>
  );
}
