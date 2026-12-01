"use client";

import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { QuickAddProvider } from "@/components/quick-add/quick-add";
import { TaskSheetProvider } from "@/components/task/task-sheet-provider";
import { useRealtimeSync } from "@/lib/queries";

function RealtimeSync() {
  useRealtimeSync();
  return null;
}

/** Everything the signed-in app shell needs: capture, task editor, toasts, live sync. */
export function ShellProviders({ children }: { children: ReactNode }) {
  return (
    <TaskSheetProvider>
      <QuickAddProvider>
        {children}
        <RealtimeSync />
        <Toaster />
      </QuickAddProvider>
    </TaskSheetProvider>
  );
}
