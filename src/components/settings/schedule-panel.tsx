"use client";

import { useSettings, useUpdateSettings } from "@/lib/queries";
import { parseQuietHours } from "@/lib/notify/quiet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const hhmm = (t: string | undefined) => (t ?? "").slice(0, 5);

/** Wake time, briefing time, sleep quiet hours, all-day reminder time, daily push cap. */
export function SchedulePanel() {
  const { data: s } = useSettings();
  const update = useUpdateSettings();
  if (!s) return null;
  const sleep = parseQuietHours(s.quiet_hours).find((w) => w.label === "sleep") ?? parseQuietHours(s.quiet_hours)[0];

  const setSleep = (patch: { start?: string; end?: string }) => {
    const others = parseQuietHours(s.quiet_hours).filter((w) => w !== sleep);
    const next = { start: sleep?.start ?? "03:00", end: sleep?.end ?? "10:00", label: "sleep", ...patch };
    update.mutate({ quiet_hours: [...others, next] });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your day</CardTitle>
        <CardDescription>Times are New York time. Only critical alerts break quiet hours.</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        <TimeField label="Wake time" value={hhmm(s.wake_time)} onSave={(v) => update.mutate({ wake_time: v })} />
        <TimeField label="Morning briefing" value={hhmm(s.briefing_time)} onSave={(v) => update.mutate({ briefing_time: v })} />
        <TimeField label="Quiet from (sleep)" value={sleep?.start ?? ""} onSave={(v) => setSleep({ start: v })} />
        <TimeField label="Quiet until" value={sleep?.end ?? ""} onSave={(v) => setSleep({ end: v })} />
        <TimeField label="Date-only reminders at" value={hhmm(s.all_day_reminder_time)} onSave={(v) => update.mutate({ all_day_reminder_time: v })} />
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-dust">Max pushes a day</Label>
          <Input
            type="number"
            min={0}
            max={50}
            defaultValue={s.push_daily_cap}
            onBlur={(e) => Number(e.target.value) !== s.push_daily_cap && update.mutate({ push_daily_cap: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function TimeField({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-xs text-dust">{label}</Label>
      <Input type="time" defaultValue={value} onBlur={(e) => e.target.value && e.target.value !== value && onSave(e.target.value)} />
    </div>
  );
}
