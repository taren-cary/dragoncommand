import "server-only";

import { Bot, type Context } from "grammy";
import { getSupabaseAdmin, type AdminClient } from "@/lib/supabase/admin";
import { requireEnv, appUrl } from "@/lib/env";
import { parseQuickAdd, describeParse } from "@/lib/parser/quick-add";
import { completeTask, moveToTomorrow, snoozeTask } from "@/lib/tasks/actions";
import { composeBriefing } from "@/lib/notify/briefing";
import { esc } from "@/lib/notify/telegram";
import { APP_TZ, formatDue, zonedDayDiff } from "@/lib/time";

/**
 * Dragon Command Telegram bot.
 * - /start <code>  links this chat to the account (code from Settings)
 * - any text       becomes a capture in Signals (quick-add syntax works)
 * - /due           what's due this week
 * - /today         the briefing, on demand
 * - buttons        Done / Snooze 1h / Tomorrow on reminders
 * Only the linked chat is answered; everyone else is told it's private.
 */
let bot: Bot | null = null;

export function getBot() {
  if (bot) return bot;
  bot = new Bot(requireEnv("TELEGRAM_BOT_TOKEN"));
  const db = getSupabaseAdmin();

  bot.use(async (ctx, next) => {
    if (ctx.chat && ctx.chat.type !== "private") return; // private chats only
    await next();
  });

  bot.command("start", async (ctx) => {
    const code = ctx.match?.trim();
    if (!code) {
      const user = await linkedUser(db, ctx);
      return ctx.reply(user ? "You're linked. Send me anything to capture it." : "This bot is private. Link it from Settings in Dragon Command.");
    }
    const { data: s } = await db.from("settings").select("id, user_id").eq("telegram_link_code", code).maybeSingle();
    if (!s) return ctx.reply("That link code isn't valid anymore. Make a new one in Settings.");
    await db.from("settings").update({ telegram_chat_id: null }).eq("telegram_chat_id", ctx.chat!.id); // one account per chat
    await db.from("settings").update({ telegram_chat_id: ctx.chat!.id, telegram_link_code: null }).eq("id", s.id);
    return ctx.reply(
      "Linked ✅\n\nSend me anything to capture it, e.g.\n<code>renew registration before Jan #ride</code>\n\n/due  what's due this week\n/today  the briefing",
      { parse_mode: "HTML" },
    );
  });

  bot.command("due", async (ctx) => {
    const userId = await requireLinked(db, ctx);
    if (!userId) return;
    const now = new Date();
    const { data: tasks } = await db
      .from("tasks")
      .select("title, due_at, due_all_day, kind")
      .eq("user_id", userId)
      .in("status", ["todo", "doing"])
      .is("archived_at", null)
      .not("due_at", "is", null)
      .lte("due_at", new Date(now.getTime() + 8 * 86_400_000).toISOString())
      .order("due_at");
    if (!tasks?.length) return ctx.reply("Nothing due this week. 🎉");
    const lines = tasks.slice(0, 25).map((t) => {
      const d = new Date(t.due_at!);
      const late = t.due_all_day ? zonedDayDiff(now, d, APP_TZ) < 0 : d < now;
      return `${late ? "🔴" : t.kind === "bill" ? "💵" : "•"} ${esc(t.title)} · <i>${formatDue(d, t.due_all_day, now)}</i>`;
    });
    return ctx.reply(`<b>Due this week</b>\n${lines.join("\n")}`, { parse_mode: "HTML" });
  });

  bot.command("today", async (ctx) => {
    const userId = await requireLinked(db, ctx);
    if (!userId) return;
    const b = await composeBriefing(db, userId, new Date());
    return ctx.reply(b.text, { parse_mode: "HTML", link_preview_options: { is_disabled: true } });
  });

  bot.on("callback_query:data", async (ctx) => {
    const userId = await linkedUser(db, ctx);
    const [action, taskId] = ctx.callbackQuery.data.split(":");
    if (!userId || !taskId) return ctx.answerCallbackQuery({ text: "Not linked." });
    const { data: task } = await db.from("tasks").select("*").eq("id", taskId).eq("user_id", userId).maybeSingle();
    if (!task) return ctx.answerCallbackQuery({ text: "Task not found." });
    if (!["todo", "doing"].includes(task.status)) return ctx.answerCallbackQuery({ text: "Already closed." });

    let label = "";
    if (action === "done") {
      await completeTask(db, task);
      label = "✅ Done";
    } else if (action === "snooze") {
      await snoozeTask(db, task);
      label = "⏰ Snoozed 1h";
    } else if (action === "tmrw") {
      await moveToTomorrow(db, task);
      label = "➡️ Moved to tomorrow";
    } else return ctx.answerCallbackQuery();

    await db
      .from("notifications")
      .update({ acted_at: new Date().toISOString(), action: action === "tmrw" ? "tomorrow" : action })
      .eq("task_id", task.id)
      .eq("channel", "telegram")
      .is("acted_at", null);
    await ctx.answerCallbackQuery({ text: label });
    const original = ctx.callbackQuery.message && "text" in ctx.callbackQuery.message ? ctx.callbackQuery.message.text : task.title;
    await ctx.editMessageText(`${esc(original ?? task.title)}\n\n<b>${label}</b>`, { parse_mode: "HTML" }).catch(() => {});
  });

  bot.on("message:text", async (ctx) => {
    const userId = await requireLinked(db, ctx);
    if (!userId) return;
    const text = ctx.message.text.trim();
    if (!text || text.startsWith("/")) return ctx.reply("Commands: /due, /today. Anything else gets captured.");

    const { data: worlds } = await db.from("worlds").select("id, slug, name").eq("user_id", userId).is("archived_at", null);
    const parsed = parseQuickAdd(text, { worlds: worlds ?? [] });
    const chips = describeParse(parsed, (d, allDay) => formatDue(d, allDay));
    const { error } = await db.from("inbox_items").insert({
      user_id: userId,
      source: "telegram",
      raw_content: text,
      parsed_json: {
        title: parsed.title,
        world_id: parsed.world?.id ?? null,
        due_at: parsed.dueAt?.toISOString() ?? null,
        all_day: parsed.allDay,
        priority: parsed.priority,
        kind: parsed.kind,
        repeat: parsed.repeat?.label ?? null,
      },
      parse_confidence: parsed.confidence,
      status: parsed.needsConfirm ? "needs_confirm" : "new",
    });
    if (error) return ctx.reply("Couldn't save that. Try again in a moment.");
    return ctx.reply(
      `📥 In Signals: <b>${esc(parsed.title || text)}</b>${chips.length ? `\n${chips.map(esc).join(" · ")}` : ""}${parsed.needsConfirm ? "\n<i>Marked to confirm.</i>" : ""}`,
      { parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text: "Open Signals", url: `${appUrl()}/signals` }]] } },
    );
  });

  bot.catch((err) => console.error("telegram bot error", err.error));
  return bot;
}

async function linkedUser(db: AdminClient, ctx: Context): Promise<string | null> {
  if (!ctx.chat) return null;
  const { data } = await db.from("settings").select("user_id").eq("telegram_chat_id", ctx.chat.id).maybeSingle();
  return data?.user_id ?? null;
}

async function requireLinked(db: AdminClient, ctx: Context) {
  const userId = await linkedUser(db, ctx);
  if (!userId) await ctx.reply("This bot is private. Link it from Settings in Dragon Command.");
  return userId;
}
