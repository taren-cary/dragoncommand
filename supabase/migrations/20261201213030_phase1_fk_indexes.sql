-- Covering indexes for the composite (ref_id, user_id) foreign keys.
-- (The earlier single-column indexes stay; drop them later if they go unused.)

create index missions_world_user_idx        on public.missions (world_id, user_id);
create index missions_next_task_user_idx    on public.missions (next_task_id, user_id);
create index routines_world_user_idx        on public.routines (world_id, user_id);
create index inbox_items_task_user_idx      on public.inbox_items (task_id, user_id);
create index tasks_world_user_idx           on public.tasks (world_id, user_id);
create index tasks_mission_user_idx         on public.tasks (mission_id, user_id);
create index tasks_routine_user_idx         on public.tasks (routine_id, user_id);
create index tasks_inbox_user_idx           on public.tasks (source_inbox_id, user_id);
create index task_links_task_user_idx       on public.task_links (task_id, user_id);
create index task_links_blocks_user_idx     on public.task_links (blocks_task_id, user_id);
create index checklist_items_task_user_idx  on public.checklist_items (task_id, user_id);
create index notes_world_user_idx           on public.notes (world_id, user_id);
create index notes_mission_user_idx         on public.notes (mission_id, user_id);
create index reminders_task_user_idx        on public.reminders (task_id, user_id);
create index notifications_task_user_idx    on public.notifications (task_id, user_id);
create index notifications_reminder_user_idx on public.notifications (reminder_id, user_id);
