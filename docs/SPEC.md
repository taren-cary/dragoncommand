# Dragon Command — Life Command Center Spec

Dec 1, 2026 · @Taren

## 1. Vision and principles

Dragon Command (working name) is one app for every obligation, project and routine in Taren's life. It decides what comes next, warns him before anything slips, and hands legwork to AI agents. It succeeds when nothing falls through the cracks and he spends less time working out what to do.

**In one line: a 24/7 personal secretary for his empire.** It sees every mission, task, routine and shift, tells him what to do in every waking hour and how to do it, hands off whatever AI agents can do, and comes to him instead of waiting to be checked. Section 5a describes the Secretary.

**The problem it solves.** Life is split across many unrelated domains: ventures, the bartending job, the car, the home search, money, health and food. No one can hold all of that in their head. Notion only stores things. It doesn't push reminders, plan a day or act on anything.

**Design principles**

1. **Capture in under 5 seconds, from anywhere.** That means phone, voice, text message, a photo, the share sheet or a forwarded email. Anything that can't be captured instantly gets forgotten.
2. **The app comes to you.** Briefings, alerts and nudges arrive without opening the app. It should never depend on Taren remembering to check it.
3. **One answer to "what now?"** At any moment the app can name the single best next action, and say why.
4. **Everything has a home and a next step.** Every task belongs to a world. Every active mission has a next action, or it gets flagged.
5. **Agents do the legwork, Taren approves.** Agents handle research, drafting, comparing and planning. Nothing gets sent, booked or paid without a tap from Taren.
6. **Built around his real week.** Bartending shifts, late nights, irregular tip income and energy levels shape the plan.
7. **Forgiving, not punishing.** Like Materialize, missed days lower a stability score instead of resetting it to zero. Overdue work gets a quick sorting pass, not a red wall of shame.
8. **His data stays his.** Everything lives in one database and can be exported.
9. **A secretary, not a list.** The app doesn't just rank tasks. It plans his whole waking day around shifts and energy, says how to do each thing, re-plans when life happens, and checks in at the moments that matter.

**New in this spec (beyond our first conversation)**

- Shift-aware planning that protects sleep after late shifts
- Escalating alerts: push, then Telegram, then SMS, for things that truly can't be missed
- Photo capture: snap a bill, ticket or dashboard warning light and it becomes a task
- A document vault with expiry alerts (license, registration, insurance, lease)
- A "waiting on" tracker for things other people owe him
- Errand batching by location
- An "I have 20 minutes" button
- An idea vault where new ideas cool off for 7 days before they can become missions
- A decision log so settled questions stay settled
- A dropped-ball counter, with zero as the goal
- Approve agent work straight from a Telegram message
- Watcher agents that monitor listings, recalls and prices
- A moving plan that builds itself once an apartment is approved

## 2. Core concepts

Everything hangs off **Worlds**. A world holds Missions, a Mission holds Tasks, and Routines, Assets, Documents and People attach to whichever world they serve.

| Object | What it is | Key fields |
| --- | --- | --- |
| World | A life domain, shown as a planet | Name, tier (Core / Active / Maintenance / Dormant), color, weekly hours budget, neglect threshold (days) |
| Mission | A project or ongoing responsibility | Status (Idea / In Progress / Ongoing / Paused / Done / Killed), objective, definition of done, next action, target date, kill criteria |
| Task | One concrete action | Due date, scheduled block, duration estimate, energy (high/low), context (phone, laptop, errand, home, bar), priority, consequence if missed, agent-eligible flag |
| Routine | Something that repeats | Fixed schedule, "X days after last done", "X times a week" (planned days, bonus/make-up days, days off), mileage-based option, stability score |
| Waiting-on | Something someone else owes Taren | Person, what was promised, follow-up date |
| Event | A calendar item (synced with Google Calendar) | Time, location, linked task or mission |
| Shift | A bartending shift | Fixed weekly pattern, one-off swaps or extra shifts, recovery buffer after |
| Asset | Car, apartment, devices, subscriptions | Maintenance schedule, documents, service log |
| Document | A file in the vault | Type, expiry date, linked asset or world |
| Person | A lightweight contact (landlord, mechanic, lead) | Role, last contact, follow-up cadence |
| Note | Brainstorm page, journal entry or meeting note | Linked world or mission, rich text |
| Idea | A raw business or project idea | Score against his criteria, cool-off date, promoted/killed |
| Decision | A settled choice | What was decided, why, date, revisit date |
| Agent run | A job handed to Claude or a Grok bot | Input, status, output, approval state, cost |
| Win | Something worth remembering | Date, world, note |

**Starting worlds** (editable in settings). Core from day one: Body, Fuel, Treasury, The Bar, Ride, Home Base and Life Admin. Everything else starts as Active and can be promoted at any time.

- **Body:** gym, sleep, checkups
- **Fuel:** meal plans, groceries, pantry staples
- **Treasury:** bills, subscriptions, income including tips, savings goals, taxes
- **The Bar:** shifts, job tasks, work contacts
- **Ride:** the car, including maintenance, registration, insurance and repairs
- **Home Base:** the new-home search, then moving, then upkeep
- **Ventures:** one world per business or project, such as Materialize, TikTok Shop, RRR, a Sauma revival and the idea search
- **Life Admin:** documents, appointments, legal matters, government forms
- **Pets:** vet visits, vaccines, food and supply reorders
- **People:** key relationships, birthdays, follow-ups

**Two rules the data enforces**

- A mission marked In Progress must have a next action. If it doesn't, it shows up flagged on the Bridge.
- A task with no world goes to the Inbox, never into a void.

## 3. Screens

The Bridge is home base. On the phone, the app is mostly the Bridge, the Inbox and approvals. Deeper planning happens on the laptop.

| Screen | Purpose | What's on it |
| --- | --- | --- |
| Bridge (Today) | Answer "what now?" | Now card (current block, what to do, why, and how), today's live timeline (events, shift, time blocks), must-dos, this week's habit targets, overdue sorting pass, approvals waiting, bills due in the next 7 days, "I have 20 minutes" button |
| Secretary | Talk to it | Chat with the Secretary (same conversation as Telegram): ask "what now?", change the plan in plain words, get a game plan for any task, dispatch work |
| All tasks | Find anything | Every open task, searchable, grouped by due date, with filters by world and mission |
| Star Map | See every world at once | Planets sized by tier and colored by health, orbit rings for active missions, neglected worlds dimmed |
| World | Everything in one domain | Mission board by status, tasks, routines, notes, assets, documents, people, world metrics |
| Mission | Drive one project | Objective, next action, task list, brainstorm doc, milestones, agent runs, decision log |
| Signals (Inbox) | Sort new captures | Each capture with an AI-suggested world, date and duration; swipe to accept or edit |
| Calendar | Plan time | Week view, shifts as locked blocks, drag tasks into open slots, two-way Google sync |
| Hangar (Agents) | Hand off work | Agent library, running jobs, outputs waiting for approval, spend this month |
| Treasury | Money at a glance | Bills calendar, subscriptions, income log, savings goals, safe-to-spend number |
| Vault | Important documents | Files by type, expiry countdowns, ready-made packets (such as a rental application) |
| War Room | Reviews | Daily shutdown, weekly review wizard, monthly and quarterly check-ins |
| Command palette | Speed | Cmd+K search and quick actions anywhere; global quick-add button on every screen |
| Settings | Control | Worlds, notification rules, quiet hours, integrations, data export |

Themed names are for places. Actions use plain words, so buttons say "Add task" and "Done", never anything clever.

## 4. Capture

Every capture route drops into Signals (the Inbox). Claude parses each item into a structured draft: world, mission, due date, duration and priority. Taren accepts it with one tap or edits it.

| Route | Example | What happens |
| --- | --- | --- |
| Quick-add bar | "oil change sat 2pm #ride !high" | Natural-language parser fills the fields instantly, no AI call needed for simple syntax |
| Voice | Hold the button and ramble for 2 minutes | Transcribed, then split into separate tasks across worlds |
| Telegram bot | Text "renew registration before Jan" | Lands in Signals; the bot also answers "what's due this week?" |
| Photo | Snap a bill, parking ticket, receipt or dashboard warning light | Read by Claude vision; becomes a bill, task or repair note with the due date pulled out |
| Share sheet / iOS Shortcut | Share an apartment listing, TikTok product or article | Saved to the right world with a short summary |
| Email forward | Forward a bill, booking or appointment confirmation to a private address | Parsed into a bill, event or task; original kept as an attachment |
| Brain-dump mode | A 5-minute timer to empty your head | Everything gets sorted afterward in one batch |

**Sorting rules**

- Signals is cleared once a day. The shutdown review prompts it.
- Items under 2 minutes get a "just do it" tag and go to the top of the Bridge.
- Anything the parser is unsure about is marked for a quick confirm instead of a guess.
- Duplicates are detected ("looks like 'pay Pepco' already exists, merge?").

## 5. Planning engine

The engine turns a pile of tasks into a realistic day that fits around his shifts. It proposes the plan, explains its choices, and Taren has the final say.

**Daily plan**

- Built the night before (after a shift) or first thing in the morning, Taren's choice.
- Order of placement: fixed events and shifts first, then 1–3 Big Moves, then maintenance tasks, then batched errands, then a gym slot.
- Capacity check: it adds up task durations against free time. If he's overbooked, it says so and suggests what to push back.
- Shift-aware: after a late close, nothing is scheduled before a set wake time. Short pre-shift windows get small tasks only.

**Priority score.** Each task gets a score, and the reason is shown in plain words. Inputs:

- How close the deadline is
- What missing it costs (late fee, penalty, lost lead, nothing)
- The world's tier
- How long the world has been neglected
- Fit with his current energy and context
- Whether finishing it unblocks other tasks

**Tools inside the engine**

- **"I have 20 minutes":** picks the best task that fits the time, energy and place he's in.
- **Errand batching:** tasks with locations get grouped into one trip ("AutoZone and Giant are 4 minutes apart: do both Thursday").
- **Planning backward from a deadline:** give a mission a target date and it generates milestones working back from it.
- **End-of-day rollover:** unfinished tasks never roll over silently. Each one gets a choice: tomorrow, pick a date, hand to an agent, or drop.
- **Focus mode:** a timer that shows only the current task and logs the time to its world.
- **World time budgets:** set target hours per week per world. Focus sessions and completed tasks track the actual hours against the target.

**Weekly plan.** On Sunday he picks up to 3 Big Moves per core world and sets that week's time budgets. Big Moves are what the daily planner protects first.

## 5a. The Secretary

The Secretary is the layer that turns everything above into a personal assistant that runs his day. The planning engine (section 5) is its toolkit; the Secretary decides, explains and follows up. Its job description: **know everything, say what to do in every waking hour, say how to do it, hand off what agents can do, and come to Taren instead of waiting to be checked.**

**What it sees**

- Missions, tasks, routines and weekly habit targets (with how the week is going)
- Shifts, Google Calendar events, wake time and the sleep window
- Deadlines, bills, expiring documents, waiting-ons
- Energy and context: after a late close, before a shift, at home, out on errands
- Agent runs in flight and drafts waiting for approval
- History: what he actually does, when, and how long things really take

**What it does**

1. **Plans every waking hour.** A live timeline from wake to sleep: shift and events locked first, then Big Moves, then routines (gym in an open slot, a make-up when the week is short), then batched errands and small tasks, with real buffers for travel, meals and rest. It never schedules before wake time after a late close, and it protects sleep.
2. **Re-plans when life happens.** A task done early, skipped or running long, a new capture, a calendar change or a shift swap reshuffles the rest of the day. Each re-plan comes with one short sentence: "Moved the car call to tomorrow; gym fits before your shift."
3. **Always answers "what now?"** The Now card shows the current block, what's next, and why. When the day has a gap, it offers the best thing that fits (the "I have 20 minutes" logic).
4. **Says how, not just what.** Any task can open a **game plan**: the first physical step, the steps after it, what to bring, who to contact (with the number or link), a time estimate, and ready-to-send drafts for messages or emails. Game plans are generated on demand, kept with the task, and editable.
5. **Comes to him at the moments that matter.** Check-ins at transitions, not random pings:
   - **Wake-up:** the day's plan, top 3, anything urgent
   - **Pre-shift (about 60 minutes before):** what to finish, what to bring, what can wait
   - **After close:** a 2-minute shutdown, and tomorrow's plan built for a late start
   - **Open window:** an unplanned gap of 30+ minutes gets a suggestion
   - **Drift:** if the current block is ignored for about 20 minutes, a single "still on this, or switch?"
   
   All of these follow quiet hours, the daily cap and bundling (section 6). There's a one-tap "leave me alone for N hours."
6. **Takes orders in plain words.** On Telegram or in the app: "what should I do now?", "I'm wiped, give me something easy", "picked up a shift Thursday 6pm", "move everything after 4 to tomorrow", "how do I renew my registration?" Changes to his own plan and tasks apply right away with an undo. Anything that leaves the app follows the agent permission tiers (section 8).
7. **Delegates.** Every new task gets a quick check: can an agent do it, or prep it? If so, the Secretary offers to dispatch it, picks the backend (Claude, the Grok Bot team, or Claude Code), tracks the run, and puts the result in front of Taren for approval. Agent output feeds back into the plan ("draft ready, review it on your break").
8. **Learns.** It compares estimates with actual time, notices when habits really happen (gym tends to happen around 2–4 PM), and adjusts future plans. What it has learned is stored as plain-language preferences he can see, edit or delete.

**Guardrails**

- **It suggests and explains; Taren decides.** Every plan and recommendation comes with a reason in plain words.
- **Act-tier actions always wait for approval:** sending, booking, buying, paying, posting, submitting. This applies to every backend, including the Grok Bot team.
- **AI is never in the critical path.** If the AI is down, the rules-based planner (section 5), the priority score and all reminders keep working. The Secretary layers judgment on top.
- **Respectful by default:** it never nags in a loop, gives one nudge per drift, and backs off after a "not now."
- **Costs are capped:** Secretary calls count toward the monthly AI budget, with cheaper models for routine re-plans and the strongest model for planning the day and game plans.
- **Logged:** every plan, re-plan, check-in and conversation turn is stored, so "why did it tell me that?" always has an answer.

**Agent backends.** The Secretary talks to one agent adapter (section 8). Claude is the default. The **Grok Bot team** (SpaceXAI's always-on agents that sign into apps and websites) plugs in as a worker for jobs that need hands on real websites, once there's a way to send it jobs and get results back (API, webhook or a relay). Dragon Command stays the system of record: it holds the plan, the approvals and the history; outside agents do assigned jobs.

## 6. Alerts and nudges

Alerts are few, actionable and escalate only when it matters. Every notification has buttons (Done, Snooze 1h, Tomorrow, Open), so most can be handled without opening the app.

**Channels**

| Channel | Used for | Note |
| --- | --- | --- |
| Web push (PWA) | Day-to-day reminders | On iPhone this only works after the app is added to the Home Screen |
| Telegram bot | Briefings, approvals, fallback for push | Most reliable; supports inline buttons |
| SMS (Twilio) | Critical items only | Rent, registration, court or legal deadlines |
| Google Calendar | Event alarms | Keeps working even if the app is down |
| Email digest | Weekly summary | Optional |

**Alert types**

- **Morning briefing:** top 3 moves, schedule, bills due, anything expiring. Timed around his shifts.
- **Lead-time reminders:** set per task type. For example, bills alert 3 days before and on the day, and a document expiry alerts 30 days and 7 days before.
- **Escalation ladder:** a task marked critical that gets ignored escalates: push, then Telegram an hour later, then SMS.
- **Neglect alert:** "Ride hasn't been touched in 21 days. 2 items are waiting."
- **Follow-ups:** when a waiting-on date passes, it offers to draft a nudge message.
- **Agent done:** the output arrives with Approve / Edit / Reject buttons right in Telegram.
- **Shutdown nudge:** after a shift or at a set time, a 2-minute end-of-day review.
- **Location reminders:** grocery list near the store, car tasks near the auto shop. These run through iOS Shortcuts automations at first, and natively in a later phase.

**Guardrails**

- Quiet hours during shifts and sleep. Only critical alerts get through.
- Non-urgent alerts get bundled into the next briefing instead of buzzing one at a time.
- A daily cap on non-critical pushes (default 6).
- Every alert links straight to the item it's about.

## 7. Life-ops modules

Each module is a world with extra built-in structure, so common life chores run on autopilot instead of being retyped every month.

**Treasury (money)**

- Bills and subscriptions list: amount, due day, autopay yes/no, link to the pay portal, late-fee risk. Bills create their own reminders and the next month's entry.
- Quick income log for tips and shift pay. It shows money in versus bills due in the next 14 days, plus a "safe to spend" number.
- Subscription audit every month: total monthly cost, plus a flag on anything not used lately.
- Savings goals, such as a move-in fund covering deposit, first month and movers.
- Business receipts tagged to a venture by photo, plus reminders for quarterly estimated taxes.
- Bank sync through Plaid pulls transactions and balances automatically, which means less manual logging. Plaid handles the bank login, and the app keeps only access tokens (in Supabase Vault) and transaction data, never card or account numbers.

**Ride (car)**

- Vehicle profile and a mileage log: once a month it asks for a photo of the odometer.
- Maintenance on time or mileage, whichever comes first: oil, tire rotation, brakes, wipers, battery.
- Countdowns for registration, insurance renewal and the state emissions test, from the dates on his notices.
- Service history with receipts, plus mechanic contacts.
- Recall check using the car's VIN.
- An issue log for noises and warning lights, with photos.
- Agent: "get 3 quotes for this repair," which drafts the call script and compares the answers.

**Home Base (new home)**

- Requirements profile: budget, areas, commute time to work, pet policy, bedrooms, must-haves and deal-breakers.
- Listing pipeline: Saved → Contacted → Tour booked → Applied → Approved or Passed. Each listing is scored against the requirements.
- A tour checklist to fill in on the phone during viewings (water pressure, noise, cell signal, parking).
- A rental application packet ready in the Vault: ID, pay proof, references, pet records.
- Once a place is approved, a moving plan generates itself: notice to the current landlord, utilities, internet install, change of address everywhere, movers, and a packing schedule.

**Body (health)**

- Gym as a "times a week" routine (built in Phase 1: 4–6 a week, planned Mon–Thu, Fri/Sat as make-ups or bonuses, Sunday off, 2 PM reminder) with a weekly stability score. From Phase 2 the Secretary places it in an open slot around shifts, and only suggests Friday when there's time before the shift.
- A simple workout log, or import from Apple Health through a Shortcut.
- A sleep window protected after late shifts.
- Recurring checkups (dentist, physical, eye exam) as routines.

**Fuel (food)**

- A weekly meal plan made by an agent, based on his tastes, budget and schedule.
- The grocery list builds itself from the meals plus staples running low, grouped by store aisle.
- Pantry staples: tap "running low" and it's on the next list.
- A meal-prep block scheduled on a day off.

**Ventures (businesses and side projects)**

- Each venture gets its own world with a mission board, KPI tiles (downloads, sales, followers; manual or by API), a light lead/contact pipeline, a content calendar and a decision log.
- Kill criteria on every mission, written when it starts ("if no paying customer by March, kill it").
- **Idea Vault:** new ideas get scored against his own criteria (productized, margin, sales cycle, automated fulfillment). They sit in a 7-day cool-off before they can become missions. This guards against shiny-object switching.

**Life Admin, Pets and People**

- Documents with expiry dates: license, registration, insurance, lease, passport.
- A legal-matters tracker: deadlines, filings, contacts and documents per matter.
- Pets: vet visits, vaccines, medication schedules, food reorder reminders.
- People: birthdays, follow-up cadence for key contacts ("you haven't talked to X in 30 days"), and the waiting-on list.

## 8. Agent layer

Any task marked agent-eligible gets a **Dispatch** button. The job goes to Claude with full context (Grok bots plug in later), and the result comes back as a draft waiting for approval.

**How a dispatch works**

1. Taren taps Dispatch (or a watcher fires on its schedule).
2. A context pack gets built: the task, its mission and world notes, linked documents, and his standing preferences (location, budget, tastes).
3. For now every job runs on Claude: the Claude API with web search for research and drafting, and Claude Code for code tasks through a GitHub issue. All backends sit behind one adapter, so the Grok bot team can be added later without changing the rest of the app.
4. The output lands in the Hangar and in Telegram as a draft.
5. He approves, edits or rejects. Approved actions run, and the task closes or moves forward.

**Permission tiers**

| Tier | Can do | Approval |
| --- | --- | --- |
| Read | Research, summarize, compare | None needed; results are just shown |
| Draft | Write messages, plans, lists, documents | Review before use |
| Act | Send, book, buy, submit, post | Always a tap from Taren; per-agent allowlist |

**Starter agent library**

| Agent | What it delivers |
| --- | --- |
| Meal planner | 7-day meal plan + aisle-sorted grocery list |
| Apartment scout | New listings scored against his requirements, top 5 with pros and cons |
| Mission breaker | Turns a project into milestones and first tasks |
| Daily planner | The proposed day plan (section 5) |
| Inbox sorter | World, date and duration for every new capture |
| Bill and email parser | Turns forwarded emails and photos into bills, events and tasks |
| Document explainer | Plain-English summary of a lease or contract with red flags marked |
| Quote finder | Call or email script for repairs and services, plus a comparison table |
| Message drafter | Follow-ups, landlord emails, client replies in his voice |
| Research brief | A one-page brief on any question, with sources |
| Idea evaluator | Scores a new idea against his venture criteria |
| Weekly review prep | Summary of the week: done, slipped, neglected, wins |

**Watchers (scheduled agents)**

- New apartment listings matching his criteria, daily
- Vehicle recall check, monthly
- Price drops on items he's tracking
- App Store reviews and ratings for Materialize, daily
- Competitor or market signals for an active venture, weekly

**Controls**

- A monthly AI spending cap that starts at $20 and can be raised or lowered in Settings at any time, plus a per-run limit and a running cost display in the Hangar.
- Every run is logged with its input, output, cost and who approved it.
- Agents can write what they learn back into world notes ("prefers listings with in-unit laundry"), so the next run starts smarter.

## 9. Reviews, metrics and the conquest layer

Reviews are what keep the system honest. The game layer makes doing them feel like progress, not paperwork.

**Review rhythm**

| Review | When | Length | Steps |
| --- | --- | --- | --- |
| Shutdown | End of each day or after a shift | 2 min | Clear Signals, decide on unfinished tasks, confirm tomorrow's top 3 |
| Weekly (War Room) | Sunday | 15–20 min | Empty the inbox → walk the Star Map world by world → fix missions with no next action → check waiting-ons → check calendar and bills for the next 2 weeks → pick Big Moves → log wins |
| Monthly | First weekend | 30 min | Hours by world vs budget, pause or kill stalled missions, subscription audit, money check |
| Quarterly | Every 3 months | 60 min | Set 1–3 campaign goals per core world; review the decision log |

**Metrics shown**

- Dropped balls: things that slipped past their deadline with a real cost. Target: zero.
- Overdue count, trending over time
- Hours by world against the budget
- Routine stability scores, using the same logic as Materialize
- Missions moved forward this week
- Agent hours saved, estimated per run

**Conquest layer**

- Each world has a **Dominion score** from 0 to 100. It's built from overdue items, days since last touched, routine stability and mission progress.
- Planets change state: **Conquered** (gold, above 80), **Contested** (orange), **Under siege** (red, neglected or overdue).
- The dragon earns XP from completed work, weighted by importance, so ten trivial tasks don't outrank one hard one. Levels unlock cosmetic upgrades (dragon forms, ship skins, star map effects).
- Achievements are tied to real outcomes, such as "30 days with no late bills" or "every world above 60."
- **Ledger of Victories:** a running log of wins. It's useful for motivation and as raw material for his brand content.
- No punishing streaks. The whole game layer can be switched off.

## 10. Theme and design system

Dark space, ember fire and dragon gold. The theme should feel like commanding a fleet, but every screen must still read in a two-second glance.

**Palette**

| Token | Hex | Used for |
| --- | --- | --- |
| Void | #07080D | App background |
| Nebula | #1B1640 | Cards, panels, gradients behind the star map |
| Ember | #FF6A1A | Primary accent, buttons, Now card |
| Dragon gold | #F5B942 | Conquered worlds, wins, XP |
| Plasma | #3DE0FF | Agents, info, links |
| Siege red | #FF3B4E | Critical, overdue, under siege |
| Starlight | #E8E6F0 | Main text |
| Dust | #8B87A3 | Secondary text |

**Type.** Orbitron or Michroma for screen titles and world names only. Inter for everything else. JetBrains Mono for numbers, times and money.

**Motifs**

- Star map home: a slow parallax starfield, with a planet per world and orbit rings for missions. It goes still when Reduce Motion is on.
- A dragon sigil as the logo and loading animation (the dragon coiling around a planet).
- Faint dragon-scale texture on card edges, never behind text.
- Small ember sparks when a task is completed, and a short wave of fire across a planet when its overdue list hits zero.
- Optional sound and phone haptics on big wins.

**Rules**

- Contrast meets accessibility standard AA everywhere.
- Themed names for places (Bridge, Hangar, Treasury, Vault, War Room, Signals). Plain verbs for actions.
- Mobile first: thumb-reachable quick-add, bottom navigation, 44 px minimum tap targets.
- Animations stay under 300 ms and never block input.
- A "dim" variant for late nights after a shift.

## 11. Technical architecture

One Supabase backend holds everything. Every capture route writes into it, and its scheduler sends reminders, briefings and agent jobs back out.

&#91;embedded content: system architecture · 4 inputs, 1 core, 4 outputs\]

AI sits beside the core, never in the critical path: if the Claude API is down, reminders still fire.

**Stack**

- **Front end:** Next.js (App Router), TypeScript, Tailwind, shadcn/ui, Framer Motion. One codebase works as an installable phone app (PWA) and on desktop.
- **Backend:** Supabase for Postgres, login, file storage, realtime updates, Edge Functions and the pg\_cron scheduler.
- **Hosting:** Vercel for the app, Supabase for the rest.
- **Notifications:** web push (VAPID keys), a Telegram bot (grammY), Twilio for critical SMS.
- **AI:** Claude API for parsing, planning, vision and agents; a transcription service for voice; the Grok bot team added later behind the same agent adapter.
- **Later:** an Expo app (he has shipped with Expo before) for geofences, widgets and Live Activities.

**Integrations**

| Integration | Purpose | Phase |
| --- | --- | --- |
| Google Calendar | Two-way event sync | 2 |
| Telegram | Capture, briefings, approvals | 1 |
| Notion export | One-time migration | 1 |
| Inbound email address | Bills and confirmations | 3 |
| iOS Shortcuts | Share sheet, location triggers, Apple Health | 2–3 |
| NHTSA recall lookup | Vehicle recalls by VIN | 3 |
| GitHub + Claude Code | Code tasks from venture missions | 4 |
| Plaid | Bank sync (transactions, balances) | 3 |

**Reliability and security**

- The service worker caches the Bridge and queues captures made offline.
- Nightly JSON backup to Google Drive. One-click full export.
- Two-factor login. Secrets in environment variables and Supabase Vault. Row-level security on every table.
- Scheduled jobs are idempotent and logged, so a retry never sends the same alert twice.

## 12. Database schema

This is a Postgres (Supabase) schema for one user, built so a second user could be added later. Every table has `id uuid`, `user_id`, `created_at`, `updated_at` and `archived_at` (soft delete), with row-level security on `user_id`.

| Table | Purpose | Key columns |
| --- | --- | --- |
| worlds | Life domains | name, slug, tier, color, icon, weekly\_hours\_budget, neglect\_days, sort\_order |
| missions | Projects and responsibilities | world\_id, title, status, objective, done\_definition, next\_task\_id, target\_date, kill\_criteria |
| tasks | Actions | world\_id, mission\_id, title, notes, status, due\_at, scheduled\_start, duration\_min, energy, context, priority, miss\_cost, is\_critical, agent\_eligible, routine\_id, location |
| task\_links | Dependencies | task\_id, blocks\_task\_id |
| routines | Recurring rules | world\_id, title, rule (RRULE, interval\_days, interval\_miles or weekly\_target), anchor (fixed or after\_completion), weekly\_min, weekly\_max, main\_days, bonus\_days, remind\_time, stability\_score, last\_done\_at |
| checklist\_items | Sub-steps | task\_id, text, done |
| inbox\_items | Raw captures | source (text, voice, photo, email, share, telegram), raw\_content, file\_url, parsed\_json, status |
| events | Calendar cache | google\_event\_id, title, start\_at, end\_at, location, task\_id, mission\_id |
| shifts | Bartending shifts | start\_at, end\_at, recovery\_hours |
| waiting\_on | Owed to him | person\_id, world\_id, what, follow\_up\_at, resolved\_at |
| people | Contacts | name, role, world\_id, phone, email, last\_contact\_at, cadence\_days, birthday |
| notes | Brainstorms and journal | world\_id, mission\_id, title, body (rich text JSON), kind |
| assets | Car, home, subscriptions | world\_id, type, name, details\_json, current\_mileage |
| asset\_logs | Service and mileage | asset\_id, kind, value, cost, date, file\_url |
| documents | Vault | world\_id, asset\_id, type, title, file\_url, expires\_at, remind\_days\[\] |
| bills | Recurring payments | name, amount, due\_rule, autopay, pay\_url, world\_id, last\_paid\_at |
| money\_entries | Income and expenses | kind, amount, category, venture\_world\_id, date, receipt\_url, tax\_deductible, source (manual or plaid), plaid\_transaction\_id |
| goals | Savings and campaign goals | world\_id, kind, title, target, current, due\_date |
| listings | Home search | url, address, rent, beds, score, status, pros, cons, tour\_at |
| ideas | Idea vault | title, pitch, scores\_json, total\_score, cool\_off\_until, status |
| decisions | Decision log | world\_id, mission\_id, decision, reasoning, decided\_at, revisit\_at |
| agents | Agent definitions | name, backend (claude, grok, claude\_code), prompt\_template, tier, schedule\_cron, monthly\_cap |
| agent\_runs | Jobs | agent\_id, task\_id, input\_json, output, status, approval\_state, cost\_usd, approved\_at |
| notifications | Sent alerts | channel, kind, entity\_ref, sent\_at, acted\_at, action |
| notification\_rules | Alert settings | kind, lead\_times\[\], channels\[\], quiet\_hours, escalation |
| focus\_sessions | Time tracking | task\_id, world\_id, start\_at, end\_at |
| reviews | Review records | kind, completed\_at, answers\_json |
| wins | Ledger of Victories | world\_id, text, date |
| world\_scores | Daily Dominion snapshot | world\_id, date, score, components\_json |
| settings | Preferences | wake\_time, briefing\_time, timezone, game\_layer\_on, caps |
| day\_plans | The Secretary's plan for a day | date, version, built\_at, reason (what triggered it), summary |
| plan\_blocks | Time blocks in a plan | day\_plan\_id, start\_at, end\_at, kind (task, routine, shift, event, buffer, break, open), task\_id, event\_id, note, status (planned, done, skipped, moved) |
| game\_plans | "How to do it" for a task | task\_id, steps\_json, bring, contacts\_json, drafts\_json, estimate\_min, model, generated\_at |
| secretary\_messages | Conversation with the Secretary (app and Telegram) | channel, role (taren or secretary), text, actions\_json (what it changed), undo\_of |
| secretary\_memory | What it has learned, in plain words | topic, fact, source, confidence, last\_used\_at |
| check\_ins | Proactive check-ins | kind (wake, pre\_shift, after\_close, open\_window, drift), fired\_at, response, plan\_id |

**Conventions:** times are stored in UTC and shown in the America/New\_York timezone. Recurrence uses RRULE strings. All AI outputs keep their raw text, so they can be checked later.

## 13. Build phases

Ship in six phases. **Rule: don't start the next phase until the current one has been used every day for 7 days.** Daily use is the real test; features nobody uses are wasted time.

1. **Phase 0: Launch pad (half a day).** Repo, Supabase project, login, theme tokens, deploy to Vercel, installable PWA.
   - [ ] The app installs on the phone's Home Screen and opens without a browser bar
   - [ ] Login works; data is private to his account
2. **Phase 1: Core (week 1).** Worlds, missions, tasks, routines, Signals with the quick-add parser, Bridge, basic Star Map, Notion import, web push plus the Telegram bot, morning briefing.
   - [ ] A task can be captured from the phone in under 5 seconds
   - [ ] Completing a recurring bill creates the next one automatically
   - [ ] A reminder arrives on the phone at the set time, with working Done and Snooze buttons
   - [ ] Every Notion task and project page has been moved over
3. **Phase 2: Time + the Secretary (weeks 2–4).** Shifts, two-way Google Calendar sync, the All tasks screen, and the Secretary (section 5a): a live plan for every waking hour that re-plans itself, the Now card driven by the plan, game plans on any task, check-ins at transitions, and talking to it on Telegram and in the app. Plus capacity warnings, end-of-day rollover, focus mode, the weekly review wizard, voice and photo capture. **Moved up from Phase 4:** the agent adapter, the approval queue and three safe agents (Research brief, Message drafter, Mission breaker; Read and Draft tiers only), so the Secretary can delegate from the start.
   - [ ] The proposed day never overlaps a shift or puts tasks before wake time after a late close
   - [ ] Every waking hour of a normal day is covered by the plan (blocks, buffers or open time), and marking a task done or skipped re-plans the rest of the day within a minute
   - [ ] "What should I do now?" on Telegram gets a specific answer with a reason within 10 seconds
   - [ ] Any task can show a game plan with a concrete first step
   - [ ] Wake, pre-shift and after-close check-ins arrive on time and respect quiet hours
   - [ ] With the AI turned off, the rules-based plan and all reminders still work
   - [ ] An event moved in Google Calendar shows up in the app within 1 minute, and the reverse
   - [ ] A 2-minute voice dump becomes correctly sorted tasks at least 90% of the time
4. **Phase 3: Life ops (weeks 3–4).** Treasury, Ride, Home Base, Vault with expiry alerts, Fuel, Pets, People and waiting-ons, the email-forward inbox, and Plaid bank sync.
   - [ ] A forwarded bill email becomes a bill with the right amount and due date
   - [ ] Every expiring document triggers alerts at 30 and 7 days
   - [ ] The car shows the next service due by date or mileage
5. **Phase 4: Agents (weeks 5–6).** The Hangar, Telegram approvals, the rest of the 12 starter agents, watchers, Act-tier actions behind approvals, the Grok Bot team as a backend (once it can take jobs from outside), and per-agent spending caps. The adapter, approval queue and first three agents arrive in Phase 2.
   - [ ] Meal planner output turns into a grocery list in one tap
   - [ ] No Act-tier action runs without approval (backed by a test)
   - [ ] Monthly AI spend is visible, and runs stop at the cap
6. **Phase 5: Conquest and polish (week 7+).** Dominion scores, planet states, XP and achievements, metrics dashboards, animations, sound.
   - [ ] Planet states match the Dominion scores every day
   - [ ] The app scores 90+ on Lighthouse performance on mobile
7. **Phase 6: Optional native app.** An Expo app for geofenced reminders, Home Screen widgets and Live Activities for focus sessions. Since he's on iPhone, this is the upgrade most worth doing.

## 14. Claude Code handoff

Export this doc as Markdown and save it in the repo as `docs/SPEC.md`. Add the CLAUDE.md below at the repo root. Then run one phase per session, starting each in plan mode.

**CLAUDE.md**

```markdown
# Dragon Command
Personal life command center for one user (Taren). Full spec: docs/SPEC.md.

## Stack
Next.js (App Router) + TypeScript + Tailwind + shadcn/ui + Framer Motion
Supabase: Postgres, Auth, Storage, Realtime, Edge Functions, pg_cron
TanStack Query for data. web-push (VAPID) for notifications. grammY for the Telegram bot.
Claude API for parsing, planning and agents. Deployed on Vercel.

## Rules
- Build only the current phase in docs/SPEC.md section 13. Stop and list acceptance checks when done.
- Every table: id uuid, user_id, created_at, updated_at, archived_at; RLS on user_id.
- Times stored in UTC, displayed in America/New_York. Recurrence = RRULE strings.
- Mobile first. Bottom nav on phone, sidebar on desktop. Min tap target 44px.
- Theme tokens only (no raw hex in components). Respect prefers-reduced-motion.
- No Act-tier agent action without an approval record. Write a test for this.
- Never store card or bank account numbers.
- Unit-test recurrence, priority scoring and the daily planner.
- Keep secrets in env vars / Supabase Vault. Never commit .env.
```

**Kickoff prompts, in order**

1. "Read docs/SPEC.md and CLAUDE.md. In plan mode, propose the folder structure, the Phase 0 and Phase 1 migrations, and a task list. Don't write code yet."
2. "Build Phase 0. Finish by checking it against the Phase 0 acceptance list."
3. "Build Phase 1, data layer first: migrations, RLS, seed data for my worlds. Then the screens, then notifications."
4. "Write a one-time import script for my Notion export (Markdown/CSV zip) that maps pages to missions and to-dos to tasks."
5. Repeat for each later phase. Each session ends with the acceptance checklist and a short changelog.

## 15. Decisions

Settled on Dec 1, 2026, and the spec above now reflects them.

- **Phone:** iPhone or Android? It decides how push notifications and location reminders work. *Iphone*
- **Calendar:** Google Calendar or Apple iCloud? *Google Calendar*
- **Grok bot team:** can it take jobs by API or webhook, or only through chat? If only chat, it gets relayed through Telegram. *Right now lets use Claude tasks until i setup my Grok Bots*
- **Shift schedule:** a fixed weekly pattern, or posted in a scheduling app? If posted, which app? *Fixed weekly schedule*
- **Bank sync:** connect accounts later through Plaid, or keep money tracking manual? *If we can sync with Plaid that would be lovely*
- **Launch worlds:** which worlds are Core vs Maintenance on day one? *Body, Fuel, Treasury, The Bar, Ride, Home Base, and Life Admin*
- **AI budget:** monthly cap for agent runs (a suggested start is $20–30) \*we can start at $20 but have a way that i can increase or decrease\*
- **Materialize:** pull habit data from it, or rebuild routines inside Dragon Command? *Rebuild inside dragon command*
- **Name:** keep Dragon Command, or pick something else? *and yes i like Dragon Command*

Settled on Dec 9, 2026:

- **The app is a secretary, not just a planner.** It should tell Taren what to do in every waking hour and how to do it, hand work to agents, and come to him 24/7. Section 5a was added, and Phase 2 now builds the Secretary.
- **Agents start earlier.** The agent adapter, the approval queue and three Read/Draft agents move from Phase 4 into Phase 2.
- **Grok Bot:** SpaceXAI's Grok Bot (always-on agents that sign into apps and websites) is planned as a worker behind the agent adapter, not as a replacement for Dragon Command. Dragon Command stays the system of record and the planner. *Open question: can Grok Bot take jobs and return results via API or webhook? If not, relay through Telegram or skip it until it can.*
- **Weekly habit targets** ("X times a week" routines) were built during Phase 1 for the gym.
