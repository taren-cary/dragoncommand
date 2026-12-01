"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Send } from "lucide-react";
import { toast } from "sonner";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type State = "loading" | "unsupported" | "needs-install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Turn on push for this device, and send a test. */
export function NotificationsPanel() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return setState(isIos() && !isStandalone() ? "needs-install" : "unsupported");
      }
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function enable() {
    setBusy(true);
    try {
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) throw new Error("Push isn't configured on the server yet.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const { error } = await getSupabaseBrowserClient()
        .from("push_subscriptions")
        .upsert(
          { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, user_agent: navigator.userAgent.slice(0, 200), archived_at: null, failure_count: 0 },
          { onConflict: "endpoint" },
        );
      if (error) throw error;
      setState("on");
      toast.success("Notifications are on for this device");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await getSupabaseBrowserClient().from("push_subscriptions").update({ archived_at: new Date().toISOString() }).eq("endpoint", sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? json.errors?.join("; ") ?? "Test failed");
      toast.success(`Sent to ${json.delivered} device${json.delivered === 1 ? "" : "s"}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notifications</CardTitle>
        <CardDescription>
          {state === "needs-install" && "On iPhone, add Dragon Command to your Home Screen first, then open it from there to turn on notifications."}
          {state === "unsupported" && "This browser can't receive push notifications. Telegram reminders still work."}
          {state === "denied" && "Notifications are blocked. Allow them in iPhone Settings → Notifications → Dragon, then come back."}
          {state === "off" && "Reminders and the morning briefing arrive on this device."}
          {state === "on" && "On for this device. Tap a reminder to get Done, Snooze and Tomorrow buttons."}
          {state === "loading" && "Checking…"}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {state === "off" && (
          <Button onClick={enable} disabled={busy}>
            <Bell aria-hidden /> Turn on notifications
          </Button>
        )}
        {state === "on" && (
          <>
            <Button variant="outline" onClick={test} disabled={busy}>
              <Send aria-hidden /> Send test
            </Button>
            <Button variant="ghost" onClick={disable} disabled={busy}>
              <BellOff aria-hidden /> Turn off here
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
