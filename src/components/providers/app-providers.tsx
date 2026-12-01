"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { ServiceWorkerRegistrar } from "./service-worker-registrar";

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: true } },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      {/* "user" = follow the OS Reduce Motion setting */}
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
      <ServiceWorkerRegistrar />
    </QueryClientProvider>
  );
}
