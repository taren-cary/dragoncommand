"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { parseQuickAdd, describeParse } from "@/lib/parser/quick-add";
import { formatDue } from "@/lib/time";
import { useCreateFromCapture, useWorlds, useMissions } from "@/lib/queries";
import { Button } from "@/components/ui/button";

type Defaults = { worldId?: string | null; missionId?: string | null };
type Ctx = { open: (defaults?: Defaults) => void };
const QuickAddContext = createContext<Ctx | null>(null);

export function useQuickAdd() {
  const ctx = useContext(QuickAddContext);
  if (!ctx) throw new Error("useQuickAdd must be used inside QuickAddProvider");
  return ctx;
}

/**
 * Global capture: thumb-reachable button on phone, Ctrl/Cmd+K on desktop.
 * The panel stays mounted (just hidden) so tapping the button can focus the
 * input in the same gesture, which is what makes iOS raise the keyboard.
 * Target: tap -> type -> Enter in under 5 seconds.
 */
export function QuickAddProvider({ children }: { children: ReactNode }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOpen, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [defaults, setDefaults] = useState<Defaults>({});
  const { data: worlds } = useWorlds();
  const { data: missions } = useMissions();
  const create = useCreateFromCapture();

  const open = useCallback((d: Defaults = {}) => {
    setDefaults(d);
    setOpen(true);
    inputRef.current?.focus(); // synchronous: keeps iOS keyboard behavior
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setText("");
    inputRef.current?.blur();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      } else if (e.key === "Escape" && isOpen) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close, isOpen]);

  const worldRefs = useMemo(() => worlds?.map((w) => ({ id: w.id, slug: w.slug, name: w.name })) ?? [], [worlds]);
  const parsed = useMemo(() => (text.trim() ? parseQuickAdd(text, { worlds: worldRefs }) : null), [text, worldRefs]);
  const chips = parsed ? describeParse(parsed, (d, allDay) => formatDue(d, allDay)) : [];
  const defaultWorld = worlds?.find((w) => w.id === defaults.worldId);
  const defaultMission = missions?.find((m) => m.id === defaults.missionId);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!parsed || !parsed.title) return;
    const worldId = parsed.world?.id ?? defaults.worldId ?? null;
    create.mutate(
      { parsed, worldId, missionId: parsed.world && parsed.world.id !== defaults.worldId ? null : (defaults.missionId ?? null) },
      {
        onSuccess: () =>
          toast.success(worldId ? `Added: ${parsed.title}` : `Added to Signals: ${parsed.title}`),
      },
    );
    close();
  }

  return (
    <QuickAddContext value={{ open }}>
      {children}

      {/* Floating button: phone only, above the bottom nav */}
      <button
        type="button"
        aria-label="Add task"
        onClick={() => open()}
        className={cn(
          "fixed right-4 z-40 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-ember/25 transition-transform active:scale-95 md:hidden",
          "bottom-[calc(env(safe-area-inset-bottom)+4.75rem)]",
          isOpen && "pointer-events-none opacity-0",
        )}
      >
        <Plus className="size-7" aria-hidden />
      </button>

      {/* Backdrop */}
      <div
        aria-hidden
        onClick={close}
        className={cn(
          "fixed inset-0 z-50 bg-void/70 backdrop-blur-sm transition-opacity duration-150",
          isOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add task"
        aria-hidden={!isOpen}
        className={cn(
          "fixed inset-x-0 z-50 mx-auto w-full max-w-xl px-3 transition-all duration-150",
          "bottom-[max(0.75rem,env(safe-area-inset-bottom))] md:top-[18vh] md:bottom-auto",
          isOpen ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
        )}
      >
        <form onSubmit={submit} className="rounded-2xl border border-border bg-popover p-3 shadow-2xl">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              tabIndex={isOpen ? 0 : -1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="oil change sat 2pm #ride !high"
              aria-label="What needs doing?"
              autoComplete="off"
              autoCorrect="on"
              enterKeyHint="done"
              className="h-12 min-w-0 flex-1 bg-transparent px-2 text-base text-starlight outline-none placeholder:text-dust/70"
            />
            <Button type="submit" size="icon" aria-label="Save" disabled={!parsed?.title || create.isPending}>
              <Plus aria-hidden />
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Close" onClick={close}>
              <X aria-hidden />
            </Button>
          </div>
          <div className="flex min-h-7 flex-wrap items-center gap-1.5 px-2 pt-1 text-xs">
            {chips.length > 0 ? (
              chips.map((c) => (
                <span
                  key={c}
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-mono",
                    c.endsWith("?") ? "border-siege/50 text-siege" : "border-plasma/40 text-plasma",
                  )}
                >
                  {c}
                </span>
              ))
            ) : (
              <span className="text-dust">
                {defaultMission
                  ? `Goes to ${defaultMission.title}`
                  : defaultWorld
                    ? `Goes to ${defaultWorld.name}`
                    : "#world  !high  ~30m  @phone  tomorrow 2pm  every 15th"}
              </span>
            )}
            {parsed && !parsed.world && (defaultWorld ? <span className="text-dust">→ {defaultWorld.name}</span> : <span className="text-dust">→ Signals</span>)}
          </div>
        </form>
      </div>
    </QuickAddContext>
  );
}
