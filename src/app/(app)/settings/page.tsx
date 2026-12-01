import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { AccountPanel } from "@/components/settings/account-panel";
import { AppearancePanel } from "@/components/settings/appearance-panel";
import { InstallPanel } from "@/components/settings/install-panel";
import { NotificationsPanel } from "@/components/settings/notifications-panel";
import { SchedulePanel } from "@/components/settings/schedule-panel";
import { TelegramPanel } from "@/components/settings/telegram-panel";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" subtitle="Notifications, your day, Telegram, appearance." />
      <div className="flex max-w-xl flex-col gap-4">
        <InstallPanel />
        <NotificationsPanel />
        <TelegramPanel />
        <SchedulePanel />
        <AppearancePanel />
        <AccountPanel />
      </div>
    </>
  );
}
