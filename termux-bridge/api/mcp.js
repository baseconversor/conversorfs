import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { authorized, json } from "../lib/auth.js";
import { readTask, saveTask } from "../lib/store.js";

export const config = { runtime: "nodejs", api: { bodyParser: true } };

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "method_not_allowed" });
  if (!authorized(req, "CHATGPT_MCP_TOKEN")) return json(res, 401, { error: "unauthorized" });

  const server = new McpServer({ name: "termux-bridge", version: "0.1.0" });
  server.tool(
    "termux_queue_task",
    "Enfileira uma tarefa local segura para o agente Termux. Não executa comandos shell arbitrários. Operações: pwd, list_dir, read_text, find_files, sha256.",
    {
      operation: z.enum(["pwd", "list_dir", "read_text", "find_files", "sha256"]),
      path: z.string().max(500).optional(),
      pattern: z.string().max(120).optional(),
    },
    async ({ operation, path = "", pattern = "" }) => {
      const id = randomUUID();
      const task = {
        id, operation, args: { path, pattern }, status: "pending",
        createdAt: new Date().toISOString(),
      };
      await saveTask(task);
      return { content: [{ type: "text", text: JSON.stringify({ id, status: task.status, operation }) }] };
    }
  );
  server.tool(
    "termux_get_task",
    "Consulta o estado e o resultado de uma tarefa enviada ao Termux.",
    { id: z.string().uuid() },
    async ({ id }) => {
      const task = await readTask(id);
      if (!task) return { content: [{ type: "text", text: "Tarefa não encontrada." }], isError: true };
      return { content: [{ type: "text", text: JSON.stringify(task) }] };
    }
  );

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch {
    if (!res.headersSent) json(res, 500, { error: "mcp_request_failed" });
    else res.end();
  } finally {
    await transport.close();
    await server.close();
  }
}
