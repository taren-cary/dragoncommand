import type { Metadata } from "next";
import { ComingInPhase, PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Worlds" };

export default function Page() {
  return (
    <>
      <PageHeader title="Worlds" subtitle="Your life domains." />
      <ComingInPhase phase={1} what="Worlds, missions and routines." />
    </>
  );
}
