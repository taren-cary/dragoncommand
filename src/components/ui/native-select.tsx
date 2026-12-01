import * as React from "react";
import { cn } from "@/lib/utils";

/** Native <select>: best picker on iPhone, styled to match Input. */
export function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-11 w-full min-w-0 appearance-none rounded-lg border border-input bg-input/30 px-3 text-base text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm",
        "bg-[length:16px] bg-[right_0.75rem_center] bg-no-repeat pr-9",
        className,
      )}
      style={{
        backgroundImage:
          "linear-gradient(45deg, transparent 50%, var(--dc-dust) 50%), linear-gradient(135deg, var(--dc-dust) 50%, transparent 50%)",
        backgroundPosition: "calc(100% - 18px) 50%, calc(100% - 13px) 50%",
        backgroundSize: "5px 5px, 5px 5px",
      }}
      {...props}
    >
      {children}
    </select>
  );
}
