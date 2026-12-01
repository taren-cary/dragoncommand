import { Suspense } from "react";
import { WorldView } from "@/components/world/world-view";

export default function Page() {
  return (
    <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-card/50" />}>
      <WorldView />
    </Suspense>
  );
}
