"use client";

import { useSyncExternalStore } from "react";
import { Share, Smartphone } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle, CardContent } from "@/components/ui/card";

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Shows Home Screen install steps until the app runs installed. */
export function InstallPanel() {
  const installed = useSyncExternalStore(
    () => () => {},
    isStandalone,
    () => true, // server: assume installed so nothing flashes
  );
  if (installed) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Smartphone className="size-5 text-plasma" aria-hidden />
          Install on your iPhone
        </CardTitle>
        <CardDescription>Needed for notifications and the full-screen app.</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-starlight">
          <li>Open this page in Safari.</li>
          <li>
            Tap Share <Share className="inline size-4 align-text-bottom" aria-label="share icon" />.
          </li>
          <li>Tap &ldquo;Add to Home Screen&rdquo;, then Add.</li>
          <li>Open Dragon Command from your Home Screen.</li>
        </ol>
      </CardContent>
    </Card>
  );
}
