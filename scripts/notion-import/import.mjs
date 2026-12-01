#!/usr/bin/env node
/**
 * One-time Notion import (spec section 14, prompt 4).
 *
 *   node scripts/notion-import/import.mjs <export.zip | unzipped folder> [options]
 *
 * Options
 *   --email you@example.com   whose account to import into (required)
 *   --apply                   actually write (default is a dry run that only reports)
 *   --default-world life-admin   world for anything that doesn't name one
 *   --tasks "Tasks"           which Notion databases hold tasks (name contains; comma list)
 *   --projects "Projects"     which Notion databases hold projects (name contains; comma list)
 *
 * Mapping
 *   Project database rows -> missions (status mapped), row page text -> mission note
 *   Task database rows    -> tasks (done ones imported as done), due dates, priority,
 *                            linked project -> mission
 *   Other pages           -> missions; their "- [ ]" checkboxes -> tasks; text -> note
 *   Area / Tags / World column matching a world name -> that world
 * Re-runnable: every row is keyed by its Notion id, so a second run updates
 * instead of duplicating.
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (read from .env.local).
 */
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync } from "node:fs";
import { join, basename, extname, dirname } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

// ---------- args & env ----------
const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true) : fallback;
};
const VALUE_FLAGS = new Set(["--email", "--default-world", "--tasks", "--projects"]);
const source = args.find((a, i) => !a.startsWith("--") && !VALUE_FLAGS.has(args[i - 1]));
const APPLY = Boolean(flag("apply", false));
const EMAIL = flag("email");
const DEFAULT_WORLD = flag("default-world", "life-admin");
const TASK_DBS = String(flag("tasks", "task,to-do,todo,to do,action")).toLowerCase().split(",").map((s) => s.trim());
const PROJECT_DBS = String(flag("projects", "project,mission,goal")).toLowerCase().split(",").map((s) => s.trim());

if (!source || !EMAIL) {
  console.error("Usage: node scripts/notion-import/import.mjs <export.zip|folder> --email you@example.com [--apply]");
  process.exit(1);
}

for (const line of existsSync(".env.local") ? readFileSync(".env.local", "utf8").split(/\r?\n/) : []) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}
const { NEXT_PUBLIC_SUPABASE_URL: URL_, SUPABASE_SECRET_KEY: KEY } = process.env;
if (!URL_ || !KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");
  process.exit(1);
}
const db = createClient(URL_, KEY, { auth: { persistSession: false } });

// ---------- helpers ----------
const ID_RE = /\s([0-9a-f]{32})$/i;
const notionId = (file) => basename(file, extname(file)).match(ID_RE)?.[1] ?? null;
const cleanName = (file) => basename(file, extname(file)).replace(ID_RE, "").replace(/_all$/, "").trim();

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

/** RFC 4180 CSV parser (quotes, commas and newlines inside fields). */
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  return (body ?? []).map((r) => Object.fromEntries((header ?? []).map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

const pick = (row, ...names) => {
  for (const n of names) {
    const key = Object.keys(row).find((k) => k.toLowerCase() === n.toLowerCase());
    if (key && row[key]) return row[key];
  }
  return "";
};
const titleOf = (row) => pick(row, "Name", "Title", "Task", "Project", "Task name", "Project name") || Object.values(row)[0] || "";
const stripLink = (s) => s.replace(/\s*\(https?:\/\/[^)]*\)/g, "").replace(/%20/g, " ").split(/,\s*(?=[^,]*$)/)[0].trim();

function parseNotionDate(s) {
  if (!s) return null;
  const first = s.split("→")[0].trim();
  const d = new Date(first);
  if (Number.isNaN(d.getTime())) return null;
  const hasTime = /\d{1,2}:\d{2}/.test(first);
  if (!hasTime) {
    // date only -> 23:59 New York that day (matches the app's all-day convention)
    const ymd = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const utcGuess = new Date(`${ymd}T23:59:00-05:00`);
    return { at: utcGuess.toISOString(), allDay: true };
  }
  return { at: d.toISOString(), allDay: false };
}

const MISSION_STATUS = (s) => {
  const v = s.toLowerCase();
  if (/done|complete|finished|shipped/.test(v)) return "done";
  if (/cancel|kill|abandon|dropped/.test(v)) return "killed";
  if (/pause|hold|blocked|waiting/.test(v)) return "paused";
  if (/progress|doing|active|started/.test(v)) return "in_progress";
  if (/ongoing|recurring|always/.test(v)) return "ongoing";
  if (/idea|backlog|not started|someday|later/.test(v)) return "idea";
  return "in_progress";
};
const isDone = (row) => {
  const status = pick(row, "Status", "State").toLowerCase();
  const check = pick(row, "Done", "Complete", "Completed", "Checkbox").toLowerCase();
  return /done|complete|finished/.test(status) || check === "yes" || check === "true" || check === "checked";
};
const PRIORITY = (s) => (/high|urgent|p1|important/i.test(s) ? "high" : /low|p3|someday/i.test(s) ? "low" : "normal");

// ---------- load export ----------
let root = source;
if (source.toLowerCase().endsWith(".zip")) {
  root = mkdtempSync(join(tmpdir(), "notion-"));
  execFileSync("tar", ["-xf", source, "-C", root]);
  // Notion sometimes nests zips
  for (const f of walk(root).filter((f) => f.toLowerCase().endsWith(".zip"))) execFileSync("tar", ["-xf", f, "-C", dirname(f)]);
}
const files = walk(root);
const csvs = files.filter((f) => f.toLowerCase().endsWith(".csv"));
// Prefer "<db>_all.csv" (full export) over the view-filtered csv when both exist.
const dbFiles = new Map();
for (const f of csvs) {
  const key = cleanName(f).toLowerCase();
  if (!dbFiles.has(key) || f.endsWith("_all.csv")) dbFiles.set(key, f);
}
const mdFiles = files.filter((f) => f.toLowerCase().endsWith(".md"));

const kindOf = (dbName) => {
  const n = dbName.toLowerCase();
  if (PROJECT_DBS.some((p) => n.includes(p))) return "projects";
  if (TASK_DBS.some((p) => n.includes(p))) return "tasks";
  return null;
};

// ---------- resolve user & worlds ----------
const { data: usersPage, error: uErr } = await db.auth.admin.listUsers({ perPage: 200 });
if (uErr) throw uErr;
const user = usersPage.users.find((u) => u.email?.toLowerCase() === String(EMAIL).toLowerCase());
if (!user) { console.error(`No user with email ${EMAIL}`); process.exit(1); }
const { data: worlds } = await db.from("worlds").select("id, slug, name").eq("user_id", user.id).is("archived_at", null);
const defaultWorld = worlds.find((w) => w.slug === DEFAULT_WORLD) ?? worlds[0];
const worldFor = (row) => {
  const hint = [pick(row, "World", "Area", "Areas", "Category", "Tags", "Tag", "Life area")].join(",").toLowerCase();
  if (!hint) return null;
  return worlds.find((w) => hint.includes(w.name.toLowerCase()) || hint.includes(w.slug.replace(/-/g, " "))) ?? null;
};

// ---------- build plan ----------
const plan = { missions: [], tasks: [], notes: [], unmatchedWorld: [], skippedDbs: [] };
const missionByTitle = new Map();
const rowPageIds = new Set();

function markdownBody(file) {
  if (!file) return "";
  return readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter((l, i) => !(i === 0 && l.startsWith("# ")))
    .filter((l) => !/^[A-Za-z ]+: /.test(l) || l.length > 120) // drop the property block Notion puts at the top
    .join("\n")
    .trim();
}

for (const [, file] of dbFiles) {
  const name = cleanName(file);
  const kind = kindOf(name);
  if (!kind) { plan.skippedDbs.push(name); continue; }
  for (const row of parseCsv(readFileSync(file, "utf8"))) {
    const title = titleOf(row).slice(0, 200);
    if (!title) continue;
    const rowFile = [...mdFiles].find((f) => cleanName(f) === title && dirname(f).includes(name));
    const id = (rowFile && notionId(rowFile)) || `${name}:${title}`;
    if (rowFile) rowPageIds.add(notionId(rowFile));
    const world = worldFor(row);
    if (!world) plan.unmatchedWorld.push(title);
    if (kind === "projects") {
      const m = { notion_id: id, title, status: MISSION_STATUS(pick(row, "Status", "State")), world_id: (world ?? defaultWorld).id, target_date: parseNotionDate(pick(row, "Due", "Deadline", "Target", "Date", "Target date"))?.at.slice(0, 10) ?? null };
      plan.missions.push(m);
      missionByTitle.set(title.toLowerCase(), m);
      const body = markdownBody(rowFile);
      if (body) plan.notes.push({ notion_id: `${id}:note`, title, body, missionTitle: title, world_id: m.world_id });
    } else {
      const due = parseNotionDate(pick(row, "Due", "Due date", "Date", "Deadline", "Do date"));
      plan.tasks.push({
        notion_id: id,
        title: title.slice(0, 300),
        status: isDone(row) ? "done" : "todo",
        due_at: due?.at ?? null,
        due_all_day: due?.allDay ?? false,
        priority: PRIORITY(pick(row, "Priority", "Importance")),
        world_id: world?.id ?? null, // no world -> Signals, sorted later
        projectTitle: stripLink(pick(row, "Project", "Projects", "Mission", "Parent")),
        notes: markdownBody(rowFile).slice(0, 4000) || null,
      });
    }
  }
}

// Standalone pages (not database rows) -> missions with their checkboxes as tasks.
for (const f of mdFiles) {
  const id = notionId(f);
  if (!id || rowPageIds.has(id)) continue;
  if (dbFiles.has(cleanName(f).toLowerCase())) continue;
  const text = readFileSync(f, "utf8");
  const todos = [...text.matchAll(/^\s*[-*] \[( |x|X)\] (.+)$/gm)];
  const title = cleanName(f).slice(0, 200);
  const m = { notion_id: id, title, status: todos.some((t) => t[1] === " ") ? "in_progress" : "idea", world_id: defaultWorld.id, target_date: null };
  plan.missions.push(m);
  missionByTitle.set(title.toLowerCase(), m);
  todos.forEach((t, i) =>
    plan.tasks.push({ notion_id: `${id}:todo:${i}`, title: t[2].trim().slice(0, 300), status: t[1] === " " ? "todo" : "done", due_at: null, due_all_day: false, priority: "normal", world_id: defaultWorld.id, projectTitle: title, notes: null }),
  );
  const body = text.replace(/^\s*[-*] \[( |x|X)\] .+$/gm, "").replace(/^# .*$/m, "").trim();
  if (body) plan.notes.push({ notion_id: `${id}:note`, title, body, missionTitle: title, world_id: defaultWorld.id });
}

// ---------- report ----------
const openTasks = plan.tasks.filter((t) => t.status !== "done").length;
console.log(`\nNotion import ${APPLY ? "(APPLYING)" : "(dry run, nothing written)"} for ${user.email}`);
console.log(`  missions: ${plan.missions.length}`);
console.log(`  tasks:    ${plan.tasks.length} (${openTasks} open, ${plan.tasks.length - openTasks} done)`);
console.log(`  notes:    ${plan.notes.length}`);
console.log(`  tasks linked to a mission: ${plan.tasks.filter((t) => t.projectTitle && missionByTitle.has(t.projectTitle.toLowerCase())).length}`);
if (plan.skippedDbs.length) console.log(`  databases not recognized (use --tasks/--projects): ${plan.skippedDbs.join(", ")}`);
if (plan.unmatchedWorld.length) console.log(`  rows with no matching world (missions -> ${defaultWorld.name}, tasks -> Signals): ${plan.unmatchedWorld.length}`);
if (!APPLY) {
  console.log("\nSample missions:", plan.missions.slice(0, 8).map((m) => `${m.title} [${m.status}]`));
  console.log("Sample tasks:", plan.tasks.slice(0, 8).map((t) => `${t.title} [${t.status}]`));
  console.log("\nRe-run with --apply to import.");
  process.exit(0);
}

// ---------- write ----------
const chunk = (arr, n = 200) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
const missionIds = new Map();
for (const part of chunk(plan.missions)) {
  const { data, error } = await db
    .from("missions")
    .upsert(part.map((m) => ({ ...m, user_id: user.id })), { onConflict: "user_id,notion_id" })
    .select("id, title");
  if (error) throw error;
  data.forEach((d) => missionIds.set(d.title.toLowerCase(), d.id));
}
for (const part of chunk(plan.tasks)) {
  const rows = part.map(({ projectTitle, ...t }) => {
    const missionId = projectTitle ? missionIds.get(projectTitle.toLowerCase()) ?? null : null;
    const mission = missionId ? plan.missions.find((m) => m.title.toLowerCase() === projectTitle.toLowerCase()) : null;
    return { ...t, user_id: user.id, mission_id: missionId, world_id: t.world_id ?? mission?.world_id ?? null, completed_at: t.status === "done" ? new Date().toISOString() : null };
  });
  const { error } = await db.from("tasks").upsert(rows, { onConflict: "user_id,notion_id" });
  if (error) throw error;
}
for (const part of chunk(plan.notes)) {
  const rows = part.map(({ missionTitle, body, ...n }) => ({ ...n, user_id: user.id, kind: "imported", mission_id: missionIds.get(missionTitle.toLowerCase()) ?? null, body: { text: body.slice(0, 20000) } }));
  const { error } = await db.from("notes").upsert(rows, { onConflict: "user_id,notion_id" });
  if (error) throw error;
}
console.log("\nImported. Open Signals to give homeless tasks a world, and check missions flagged on the Bridge.");
