import { authorized, json } from "../../lib/auth.js";
import { nextPendingTask, saveTask } from "../../lib/store.js";

export const config = { runtime: "nodejs" };

export default async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "method_not_allowed" });
  if (!authorized(req, "TERMUX_AGENT_TOKEN")) return json(res, 401, { error: "unauthorized" });
  try {
    const task = await nextPendingTask();
    if (!task) return json(res, 200, { task: null });
    task.status = "running";
    task.startedAt = new Date().toISOString();
    await saveTask(task);
    return json(res, 200, { task });
  } catch {
    return json(res, 500, { error: "queue_unavailable" });
  }
}
