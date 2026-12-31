#!/usr/bin/env python3
"""Safe polling agent for the Termux bridge. No shell execution is performed."""
import hashlib
import json
import os
import pathlib
import time
import urllib.error
import urllib.request

BASE_URL = os.environ.get("BRIDGE_URL", "").rstrip("/")
TOKEN = os.environ.get("TERMUX_AGENT_TOKEN", "")
HOME = pathlib.Path.home().resolve()
POLL_SECONDS = 4

def request(method, path, payload=None):
    data = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(
        BASE_URL + path, data=data, method=method,
        headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=30) as response:
        return json.loads(response.read().decode())

def safe_path(value):
    candidate = (HOME / value).resolve() if not pathlib.Path(value).is_absolute() else pathlib.Path(value).resolve()
    if candidate != HOME and HOME not in candidate.parents:
        raise ValueError("Caminho fora da pasta HOME bloqueado")
    return candidate

def run_task(task):
    op, args = task["operation"], task.get("args", {})
    path = safe_path(args.get("path", ""))
    if op == "pwd":
        return str(HOME)
    if op == "list_dir":
        if not path.exists() or not path.is_dir(): raise ValueError("Pasta não encontrada")
        return "\n".join(sorted(p.name + ("/" if p.is_dir() else "") for p in path.iterdir())[:300])
    if op == "read_text":
        if not path.is_file(): raise ValueError("Arquivo não encontrado")
        if path.stat().st_size > 65536: raise ValueError("Arquivo maior que 64 KB")
        return path.read_text(errors="replace")
    if op == "find_files":
        if not path.is_dir(): raise ValueError("Pasta não encontrada")
        pattern = args.get("pattern") or "*"
        matches = [str(p.relative_to(HOME)) for p in path.rglob(pattern) if p.is_file()]
        return "\n".join(matches[:100]) or "Nenhum arquivo encontrado"
    if op == "sha256":
        if not path.is_file(): raise ValueError("Arquivo não encontrado")
        digest = hashlib.sha256()
        with path.open("rb") as f:
            for chunk in iter(lambda: f.read(1024 * 1024), b""): digest.update(chunk)
        return digest.hexdigest()
    raise ValueError("Operação não permitida")

def main():
    if not BASE_URL.startswith("https://") or not TOKEN:
        raise SystemExit("Configure BRIDGE_URL (https) e TERMUX_AGENT_TOKEN.")
    print("Agente Termux conectado. Ctrl+C para parar.")
    while True:
        try:
            data = request("GET", "/api/agent/next")
            task = data.get("task")
            if task:
                try:
                    output, code = run_task(task), 0
                except Exception as exc:
                    output, code = "ERRO: " + str(exc), 1
                request("POST", "/api/agent/result", {
                    "id": task["id"], "output": output, "exitCode": code
                })
                print("Tarefa concluída:", task["id"], "código:", code)
        except urllib.error.HTTPError as exc:
            print("HTTP:", exc.code)
        except Exception as exc:
            print("Conexão:", exc)
        time.sleep(POLL_SECONDS)

if __name__ == "__main__":
    main()
