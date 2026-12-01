import { Suspense } from "react";
import { ActView } from "@/components/act/act-view";

export default function Page() {
  return (
    <Suspense fallback={<div className="mx-auto h-48 max-w-md animate-pulse rounded-2xl bg-card/50" />}>
      <ActView />
    </Suspense>
  );
}
