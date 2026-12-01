import { Suspense } from "react";
import { MissionView } from "@/components/mission/mission-view";

export default function Page() {
  return (
    <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-card/50" />}>
      <MissionView />
    </Suspense>
  );
}
