self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch { data = { body: event.data ? event.data.text() : "" }; }
  const title = data.title || "Conversor FS";
  const options = {
    body: data.body || "Você recebeu uma nova notificação.",
    tag: data.tag || "conversor-fs-notification",
    data: { url: data.url || "/notificacoes.html" },
    renotify: Boolean(data.renotify),
    requireInteraction: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = event.notification.data && event.notification.data.url || "/notificacoes.html";
  let target;
  try { target = new URL(rawUrl, self.location.origin); }
  catch { target = new URL("/notificacoes.html", self.location.origin); }
  if (target.origin !== self.location.origin) target = new URL("/notificacoes.html", self.location.origin);
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      if (new URL(client.url).origin === self.location.origin && "focus" in client) {
        return client.navigate(target.href).then((windowClient) => (windowClient || client).focus());
      }
    }
    return self.clients.openWindow(target.href);
  }));
});
