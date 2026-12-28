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


// Uploads em segundo plano do Indexador de Rodas (Background Sync + TUS).
const CFS_BG_DB = "cfs-wheels-background";
const CFS_BG_STORE = "jobs";
const CFS_BG_TAG = "cfs-wheels-upload";
const CFS_SUPABASE = "https://piskplionlvgrthmpzai.supabase.co";
const CFS_STORAGE_TUS = "https://piskplionlvgrthmpzai.storage.supabase.co/storage/v1/upload/resumable";
const CFS_BUCKET = "biblioteca-rodas";
const CFS_CHUNK = 6 * 1024 * 1024;

function cfsOpenDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(CFS_BG_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CFS_BG_STORE)) db.createObjectStore(CFS_BG_STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function cfsGetOne(id) {
  const db = await cfsOpenDB();
  try { return await new Promise((resolve, reject) => {
    const tx = db.transaction(CFS_BG_STORE, "readonly"), req = tx.objectStore(CFS_BG_STORE).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  }); } finally { db.close(); }
}
async function cfsGetAll() {
  const db = await cfsOpenDB();
  try { return await new Promise((resolve, reject) => {
    const tx = db.transaction(CFS_BG_STORE, "readonly"), req = tx.objectStore(CFS_BG_STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  }); } finally { db.close(); }
}
async function cfsSave(job) {
  const db = await cfsOpenDB();
  try { await new Promise((resolve, reject) => {
    const tx = db.transaction(CFS_BG_STORE, "readwrite");
    tx.objectStore(CFS_BG_STORE).put(job);
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  }); } finally { db.close(); }
}
async function cfsDelete(id) {
  const db = await cfsOpenDB();
  try { await new Promise((resolve, reject) => {
    const tx = db.transaction(CFS_BG_STORE, "readwrite");
    tx.objectStore(CFS_BG_STORE).delete(id);
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
  }); } finally { db.close(); }
}
function cfsB64(value) {
  const bytes = new TextEncoder().encode(String(value));
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
async function cfsRefresh(job) {
  if (!job.refreshToken) throw new Error("Sessão expirada. Entre novamente no Conversor FS para retomar.");
  const response = await fetch(CFS_SUPABASE + "/auth/v1/token?grant_type=refresh_token", {
    method: "POST", headers: { "content-type": "application/json", apikey: job.apiKey },
    body: JSON.stringify({ refresh_token: job.refreshToken })
  });
  if (!response.ok) throw new Error(response.status === 400 || response.status === 401 ? "Sessão expirada. Entre novamente no Conversor FS para retomar." : "Não foi possível renovar a sessão (" + response.status + ").");
  const session = await response.json();
  job.accessToken = session.access_token;
  job.refreshToken = session.refresh_token || job.refreshToken;
  job.expiresAt = Date.now() + Number(session.expires_in || 3600) * 1000;
  await cfsSave(job);
}
async function cfsHeaders(job, extra = {}) {
  if (!job.accessToken || !job.expiresAt || job.expiresAt < Date.now() + 60000) await cfsRefresh(job);
  return { apikey: job.apiKey, authorization: "Bearer " + job.accessToken, "Tus-Resumable": "1.0.0", ...extra };
}
async function cfsCreateUpload(job) {
  const metadata = [
    ["bucketName", CFS_BUCKET],
    ["objectName", job.path],
    ["contentType", job.contentType || "application/octet-stream"],
    ["cacheControl", "3600"],
    ["metadata", JSON.stringify({ sha256: job.sha256 || "" })]
  ].map(([k, v]) => k + " " + cfsB64(v)).join(",");
  const response = await fetch(CFS_STORAGE_TUS, {
    method: "POST",
    headers: await cfsHeaders(job, {
      "Upload-Length": String(job.size),
      "Upload-Metadata": metadata,
      "x-upsert": job.replace ? "true" : "false"
    })
  });
  if (!response.ok) throw new Error("Supabase recusou iniciar o envio (" + response.status + ").");
  const location = response.headers.get("Location");
  if (!location) throw new Error("Supabase não retornou o endereço de envio resumível.");
  job.uploadUrl = new URL(location, CFS_STORAGE_TUS).href;
  job.offset = 0;
  await cfsSave(job);
}
async function cfsDeleteReplaced(job) {
  const paths = Array.isArray(job.deletePaths) ? job.deletePaths : [];
  if (!paths.length) return;
  const response = await fetch(CFS_SUPABASE + "/storage/v1/object/" + CFS_BUCKET, {
    method: "DELETE",
    headers: await cfsHeaders(job, { "Content-Type": "application/json" }),
    body: JSON.stringify({ prefixes: paths })
  });
  if (!response.ok) throw new Error("O novo arquivo foi enviado, mas não foi possível remover a versão anterior (" + response.status + ").");
}
async function cfsUploadJob(job) {
  if (job.status === "paused" || job.status === "cancelled" || job.status === "completed") return { done: true };
  if (!job.blob) { job.status = "failed"; job.error = "Arquivo local não encontrado para retomar."; await cfsSave(job); return { done: true }; }
  job.status = "uploading"; job.error = ""; await cfsSave(job);
  if (!job.uploadUrl) await cfsCreateUpload(job);
  let head = await fetch(job.uploadUrl, { method: "HEAD", headers: await cfsHeaders(job) });
  if (head.status === 401) { job.expiresAt = 0; await cfsRefresh(job); head = await fetch(job.uploadUrl, { method: "HEAD", headers: await cfsHeaders(job) }); }
  if (head.status === 404 || head.status === 410) {
    job.uploadUrl = null; job.offset = 0; await cfsSave(job); await cfsCreateUpload(job);
    head = await fetch(job.uploadUrl, { method: "HEAD", headers: await cfsHeaders(job) });
  }
  if (!head.ok) throw new Error("Não foi possível consultar o envio resumível (" + head.status + ").");
  let offset = Number(head.headers.get("Upload-Offset") || job.offset || 0);
  job.offset = offset; await cfsSave(job);
  let chunks = 0;
  while (offset < job.size && chunks < 3) {
    const latest = await cfsGetOne(job.id);
    if (!latest || latest.status === "paused" || latest.status === "cancelled") return { done: true };
    job.status = latest.status;
    const end = Math.min(offset + CFS_CHUNK, job.size);
    const response = await fetch(job.uploadUrl, {
      method: "PATCH",
      headers: await cfsHeaders(job, {
        "Upload-Offset": String(offset),
        "Content-Type": "application/offset+octet-stream"
      }),
      body: job.blob.slice(offset, end)
    });
    if (response.status === 409) {
      const check = await fetch(job.uploadUrl, { method: "HEAD", headers: await cfsHeaders(job) });
      if (!check.ok) throw new Error("Falha ao sincronizar o ponto de retomada.");
      offset = Number(check.headers.get("Upload-Offset") || 0);
    } else if (!response.ok) {
      if (response.status === 404 || response.status === 410) { job.uploadUrl = null; job.offset = 0; await cfsSave(job); return { done: false }; }
      if (response.status === 401) { job.expiresAt = 0; await cfsRefresh(job); throw new Error("Sessão renovada; o envio será tentado novamente."); }
      throw new Error("Falha no bloco de envio (" + response.status + ").");
    } else {
      offset = Number(response.headers.get("Upload-Offset") || end);
    }
    const current = await cfsGetOne(job.id); if (!current || current.status === "cancelled") return { done: true }; if (current.status === "paused") { current.offset = offset; current.updatedAt = Date.now(); await cfsSave(current); return { done: true }; } job.status = "uploading"; job.offset = offset; job.updatedAt = Date.now(); await cfsSave(job); chunks++;
  }
  if (offset >= job.size) {
    await cfsDeleteReplaced(job);
    job.status = "completed"; job.offset = job.size; job.completedAt = Date.now(); job.blob = null; job.uploadUrl = null;
    await cfsSave(job);
    return { done: true, completed: true };
  }
  job.status = "queued"; await cfsSave(job);
  return { done: false };
}
async function cfsProcessBackgroundQueue() {
  const jobs = (await cfsGetAll()).filter(j => j.status === "queued" || j.status === "uploading").sort((a, b) => (a.queueOrder ?? a.createdAt ?? 0) - (b.queueOrder ?? b.createdAt ?? 0));
  if (!jobs.length) return;
  let didWork = false;
  for (const initial of jobs) {
    const job = (await cfsGetAll()).find(j => j.id === initial.id);
    if (!job || job.status === "paused" || job.status === "cancelled") continue;
    try {
      const result = await cfsUploadJob(job);
      didWork = true;
      // A notificação geral é exibida uma única vez quando toda a fila terminar.
    } catch (error) {
      job.error = error && error.message || "Falha temporária. Tentaremos novamente.";
      job.updatedAt = Date.now();
      if (job.error.includes("Sessão expirada")) {
        job.status = "failed";
        await cfsSave(job);
        didWork = true;
        continue;
      }
      job.status = "queued";
      await cfsSave(job);
      throw error;
    }
    break; // Limita cada evento de Background Sync a um arquivo para respeitar o tempo do navegador.
  }
  const allAfter = await cfsGetAll();
  const remaining = allAfter.some(j => j.status === "queued" || j.status === "uploading");
  if (remaining && self.registration.sync) await self.registration.sync.register(CFS_BG_TAG);
  else if (!remaining && jobs.length && typeof Notification !== "undefined" && Notification.permission === "granted") {
    await self.registration.showNotification("Conversor FS", { body: "Todos os arquivos da fila de rodas foram enviados.", tag: "cfs-wheels-complete", data: { url: "/gestao/rodas" } });
  }
}
self.addEventListener("sync", event => {
  if (event.tag === CFS_BG_TAG) event.waitUntil(cfsProcessBackgroundQueue());
});
self.addEventListener("message", event => {
  if (event.data && event.data.type === "CFS_PROCESS_WHEEL_QUEUE") event.waitUntil(cfsProcessBackgroundQueue());
});
