import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";
import { appUrl } from "@/lib/env";
import { rankTasks } from "@/lib/scoring/priority";
import { APP_TZ, formatDue, zonedDateKey, zonedDayDiff, zonedParts } from "@/lib/time";
import { sendPushToUser } from "./push";
import { esc, sendTelegram, telegramConfigured } from "./telegram";

export type Briefing = { text: string; pushBody: string; empty: boolean };

/** Morning briefing: top 3 moves, today, overdue, bills in 7 days, held-back alerts, Signals. */
export async function composeBriefing(db: AdminClient, userId: string, now: Date, tz = APP_TZ): Promise<Briefing> {
  const [{ data: tasks }, { data: worlds }, { count: signals }, { data: held }, { count: flagged }] = await Promise.all([
    db.from("tasks").select("*").eq("user_id", userId).in("status", ["todo", "doing"]).is("archived_at", null),
    db.from("worlds").select("*").eq("user_id", userId).is("archived_at", null),
    db.from("inbox_items").select("id", { count: "exact", head: true }).eq("user_id", userId).in("status", ["new", "needs_confirm"]),
    db
      .from("reminders")
      .select("task_id")
      .eq("user_id", userId)
      .eq("status", "skipped")
      .gte("updated_at", new Date(now.getTime() - 24 * 3_600_000).toISOString()),
    db.from("v_missions_flagged").select("id", { count: "exact", head: true }).eq("user_id", userId),
  ]);

  const open = tasks ?? [];
  const worldById = new Map((worlds ?? []).map((w) => [w.id, w]));
  const overdue = open.filter((t) => t.due_at && (t.due_all_day ? zonedDayDiff(now, new Date(t.due_at), tz) < 0 : new Date(t.due_at) < now));
  const today = open.filter((t) => t.due_at && !overdue.includes(t) && zonedDayDiff(now, new Date(t.due_at), tz) === 0);
  const bills = open
    .filter((t) => t.kind === "bill" && t.due_at && !overdue.includes(t) && zonedDayDiff(now, new Date(t.due_at), tz) <= 7)
    .sort((a, b) => Date.parse(a.due_at!) - Date.parse(b.due_at!));
  const top = rankTasks(open, { now, tz, worldOf: (t) => (t.world_id ? worldById.get(t.world_id) : null) }).slice(0, 3);
  const heldTitles = [...new Set((held ?? []).map((h) => h.task_id))]
    .map((id) => open.find((t) => t.id === id)?.title)
    .filter(Boolean) as string[];

  const dateLabel = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "short", day: "numeric" }).format(now);
  const lines: string[] = [`☀️ <b>${esc(dateLabel)}</b>`];

  if (top.length) {
    lines.push("", "<b>Top moves</b>");
    top.forEach(({ task, score }, i) => lines.push(`${i + 1}. ${esc(task.title)} <i>(${esc(score.reason)})</i>`));
  }
  if (today.length) {
    lines.push("", `<b>Due today</b> (${today.length})`);
    for (const t of today.slice(0, 6)) lines.push(`• ${esc(t.title)}${t.due_all_day ? "" : ` · ${formatDue(new Date(t.due_at!), false, now, tz).replace("Today ", "")}`}`);
  }
  if (overdue.length) lines.push("", `<b>To sort:</b> ${overdue.length} slipped past their date`);
  if (bills.length) {
    lines.push("", "<b>Bills next 7 days</b>");
    for (const b of bills.slice(0, 6)) lines.push(`• ${esc(b.title)} · ${formatDue(new Date(b.due_at!), b.due_all_day, now, tz)}`);
  }
  if (heldTitles.length) lines.push("", `<b>Held back yesterday:</b> ${heldTitles.slice(0, 5).map(esc).join(", ")}`);
  if (signals) lines.push("", `📥 ${signals} waiting in Signals`);
  if (flagged) lines.push(`🚩 ${flagged} mission${flagged > 1 ? "s" : ""} with no next action`);

  const empty = !top.length && !today.length && !overdue.length && !bills.length && !signals;
  if (empty) lines.push("", "Nothing on the board. Enjoy it.");
  lines.push("", `<a href="${appUrl()}/bridge">Open the Bridge</a>`);

  const pushBody = [
    top[0] ? `Now: ${top[0].task.title}` : null,
    today.length ? `${today.length} due today` : null,
    overdue.length ? `${overdue.length} to sort` : null,
    bills.length ? `${bills.length} bill${bills.length > 1 ? "s" : ""} this week` : null,
  ]
    .filter(Boolean)
    .join(" · ") || "Clear board today.";

  return { text: lines.join("\n"), pushBody, empty };
}

/**
 * Sends each user's briefing once per day, any time from their briefing time
 * up to 3 hours after (so a missed cron tick still delivers).
 */
export async function processBriefings(db: AdminClient, now = new Date()) {
  const { data: users, error } = await db.from("settings").select("user_id, timezone, briefing_time, telegram_chat_id").is("archived_at", null);
  if (error) throw error;
  const out: { userId: string; result: string }[] = [];

  for (const u of users ?? []) {
    const tz = u.timezone ?? APP_TZ;
    const p = zonedParts(now, tz);
    const [bh, bm] = u.briefing_time.split(":").map(Number);
    const minutesSince = p.hour * 60 + p.minute - (bh * 60 + bm);
    if (minutesSince < 0 || minutesSince > 180) continue;

    const day = zonedDateKey(now, tz);
    const briefing = await composeBriefing(db, u.user_id, now, tz);
    const results: string[] = [];

    const channels: ("telegram" | "push")[] = u.telegram_chat_id && telegramConfigured() ? ["telegram", "push"] : ["push"];
    for (const channel of channels) {
      const { data: rows } = await db
        .from("notifications")
        .upsert(
          {
            user_id: u.user_id,
            channel,
            kind: "briefing",
            title: "Morning briefing",
            body: briefing.pushBody,
            dedupe_key: `briefing:${u.user_id}:${day}:${channel}`,
          },
          { onConflict: "dedupe_key", ignoreDuplicates: true },
        )
        .select("id");
      const id = rows?.[0]?.id;
      if (!id) continue; // already sent today
      try {
        if (channel === "telegram") await sendTelegram(u.telegram_chat_id!, briefing.text);
        else {
          const r = await sendPushToUser(db, u.user_id, { title: "Morning briefing", body: briefing.pushBody, tag: `briefing-${day}`, url: `${appUrl()}/bridge` });
          if (!r.delivered) throw new Error(r.devices ? r.errors.join("; ") : "no devices enabled");
        }
        await db.from("notifications").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", id);
        results.push(`${channel}: sent`);
      } catch (e) {
        await db.from("notifications").update({ status: "failed", error: (e as Error).message.slice(0, 500) }).eq("id", id);
        results.push(`${channel}: ${(e as Error).message}`);
      }
    }
    out.push({ userId: u.user_id, result: results.join(", ") || "already sent" });
  }
  return out;
}
