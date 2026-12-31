# Termux Bridge (isolated)

This directory is deployed as its own Vercel project. It does not replace or modify the Conversor FS application.

## Security model
- Separate bearer tokens for ChatGPT MCP and the Termux agent.
- Private Vercel Blob storage for queued tasks.
- No arbitrary shell execution.
- The Termux agent only accesses files inside its own HOME directory.
- Initial operations: `pwd`, `list_dir`, `read_text` (64 KB max), `find_files` (100 results max), and `sha256`.

## Required environment variables
- `BLOB_READ_WRITE_TOKEN` (created when connecting a private Blob store)
- `CHATGPT_MCP_TOKEN` (secret bearer token for the MCP endpoint)
- `TERMUX_AGENT_TOKEN` (different secret bearer token for Termux)

## Endpoints
- `POST /api/mcp`: Streamable HTTP MCP endpoint.
- `GET /api/agent/next`: authenticated task polling.
- `POST /api/agent/result`: authenticated result submission.

The Termux agent makes outbound HTTPS requests only; it does not expose a listening port.
