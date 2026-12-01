/* Dragon Command service worker.
 * - Installable app + offline fallback page
 * - Push notifications. Tapping one opens /act/<task>, where Done / Snooze /
 *   Tomorrow are one tap away (iPhone can't show buttons on notifications).
 *   Android/desktop also get inline Done / Snooze buttons.
 */
const CACHE = "dc-shell-v2";
const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Dragon Command", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Dragon Command";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      tag: data.tag,
      renotify: Boolean(data.tag),
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/bridge", taskId: data.taskId, notificationId: data.notificationId },
      actions: data.actions || [],
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  const n = event.notification;
  const { url, taskId, notificationId } = n.data || {};
  n.close();

  if ((event.action === "done" || event.action === "snooze") && taskId) {
    event.waitUntil(
      fetch("/api/actions", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: event.action, taskId, notificationId }),
      }).then((res) => {
        // Signed out or failed: fall back to opening the reminder page.
        if (!res.ok) return self.clients.openWindow(url || "/bridge");
      }),
    );
    return;
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const target = new URL(url || "/bridge", self.location.origin).href;
      for (const w of wins) {
        if ("focus" in w) {
          w.navigate(target);
          return w.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
