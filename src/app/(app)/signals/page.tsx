import type { Metadata } from "next";
import { ComingInPhase, PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Signals" };

export default function Page() {
  return (
    <>
      <PageHeader title="Signals" subtitle="Everything you capture lands here first." />
      <ComingInPhase phase={1} what="Quick-add parser, Telegram captures and one-tap sorting." />
    </>
  );
}
