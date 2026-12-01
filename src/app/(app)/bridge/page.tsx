import type { Metadata } from "next";
import { ComingInPhase, PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Bridge" };

export default function Page() {
  return (
    <>
      <PageHeader title="Bridge" subtitle="What now." />
      <ComingInPhase phase={1} what="Now card, today's timeline, must-dos and the overdue sorting pass." />
    </>
  );
}
