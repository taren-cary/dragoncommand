"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { TaskSheet } from "./task-sheet";

type Ctx = { open: (taskId: string) => void; close: () => void };
const TaskSheetContext = createContext<Ctx | null>(null);

/** One task editor for the whole app; any row can open it. */
export function TaskSheetProvider({ children }: { children: ReactNode }) {
  const [taskId, setTaskId] = useState<string | null>(null);
  const open = useCallback((id: string) => setTaskId(id), []);
  const close = useCallback(() => setTaskId(null), []);
  const value = useMemo(() => ({ open, close }), [open, close]);
  return (
    <TaskSheetContext value={value}>
      {children}
      <TaskSheet taskId={taskId} onClose={close} />
    </TaskSheetContext>
  );
}

export function useTaskSheet() {
  const ctx = useContext(TaskSheetContext);
  if (!ctx) throw new Error("useTaskSheet must be used inside TaskSheetProvider");
  return ctx;
}
