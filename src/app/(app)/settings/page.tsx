import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { AccountPanel } from "@/components/settings/account-panel";
import { AppearancePanel } from "@/components/settings/appearance-panel";
import { InstallPanel } from "@/components/settings/install-panel";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" subtitle="Account, appearance and install." />
      <div className="flex max-w-xl flex-col gap-4">
        <InstallPanel />
        <AppearancePanel />
        <AccountPanel />
      </div>
    </>
  );
}
