import { authorized, json } from "../../lib/auth.js";
import { readTask, saveTask } from "../../lib/store.js";

export const config = { runtime: "nodejs" };

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "method_not_allowed" });
  if (!authorized(req, "TERMUX_AGENT_TOKEN")) return json(res, 401, { error: "unauthorized" });
  try {
    const { id, output, exitCode } = req.body || {};
    if (typeof id !== "string" || !/^[a-f0-9-]{20,40}$/i.test(id)) return json(res, 400, { error: "invalid_id" });
    if (typeof output !== "string" || output.length > 100000) return json(res, 400, { error: "invalid_output" });
    const task = await readTask(id);
    if (!task || task.status !== "running") return json(res, 404, { error: "task_not_running" });
    task.status = "complete";
    task.output = output;
    task.exitCode = Number.isInteger(exitCode) ? exitCode : 0;
    task.finishedAt = new Date().toISOString();
    await saveTask(task);
    return json(res, 200, { ok: true });
  } catch {
    return json(res, 500, { error: "result_save_failed" });
  }
}
