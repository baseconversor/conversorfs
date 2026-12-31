import { put, list, get } from "@vercel/blob";

const PREFIX = "termux-bridge/tasks/";

export async function saveTask(task) {
  const path = `${PREFIX}${task.id}.json`;
  await put(path, JSON.stringify(task), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
}

export async function readTask(id) {
  const { blobs } = await list({ prefix: `${PREFIX}${id}.json` });
  const item = blobs.find((b) => b.pathname === `${PREFIX}${id}.json`);
  if (!item) return null;
  const result = await get(item.url, { access: "private" });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  return await new Response(result.stream).json();
}

export async function nextPendingTask() {
  const { blobs } = await list({ prefix: PREFIX, limit: 1000 });
  const ordered = blobs.sort((a, b) => a.uploadedAt - b.uploadedAt);
  for (const item of ordered) {
    const result = await get(item.url, { access: "private" });
    if (!result?.stream) continue;
    const task = await new Response(result.stream).json();
    if (task.status === "pending") return task;
  }
  return null;
}
