import type { Metadata } from "next";
import { ComingInPhase, PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Star Map" };

export default function Page() {
  return (
    <>
      <PageHeader title="Star Map" subtitle="Every world at once." />
      <ComingInPhase phase={1} what="Planets for each world, dimmed when neglected." />
    </>
  );
}
