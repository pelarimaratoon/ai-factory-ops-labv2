#!/usr/bin/env python3
"""Local HTTP server + optional live lab command bridge for AI Factory Ops Lab Web UI.

Zero external dependencies (Python 3 stdlib only). Binds strictly to 127.0.0.1.

Usage:
    python3 web-ui/server.py              # serves on http://127.0.0.1:8080
    PORT=8090 python3 web-ui/server.py
"""
import json
import os
import shutil
import subprocess
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

WEB_DIR = Path(__file__).resolve().parent
REPO_ROOT = WEB_DIR.parent
EVIDENCE_DIR = REPO_ROOT / "portfolio-lab" / "06-validation-reports" / "evidence"
TOOLS = ("docker", "kind", "kubectl", "helm", "kwok", "jq")

# Allowlist of safe lab command prefixes for the optional Live Local Shell mode.
ALLOWED_PREFIXES = (
    "make ",
    "kubectl ",
    "kind ",
    "helm ",
    "docker ",
    "python3 ",
    "curl ",
    "ls",
    "cat ",
    "pwd",
    "git status",
    "git log",
    "./scripts/",
    "sinfo",
    "squeue",
    "scontrol ",
    "sacct",
)

BLOCKED_SUBSTRINGS = ("rm -rf /", "sudo ", "; rm ", "&& rm ", "mkfs", "dd if=")


def is_allowed_command(cmd: str) -> bool:
    stripped = cmd.strip()
    if not stripped:
        return False
    lowered = stripped.lower()
    if any(b in lowered for b in BLOCKED_SUBSTRINGS):
        return False
    return any(stripped == p.strip() or stripped.startswith(p) for p in ALLOWED_PREFIXES)


class LabUIHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def log_message(self, fmt, *args):
        sys.stderr.write(f"[web-ui] {self.address_string()} - {fmt % args}\n")

    def _send_json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/health":
            return self._send_json({
                "ok": True,
                "repo": str(REPO_ROOT),
                "mode": "local-bridge",
            })

        if self.path == "/api/status":
            tool_status = {t: shutil.which(t) is not None for t in TOOLS}
            evidence_count = 0
            if EVIDENCE_DIR.is_dir():
                evidence_count = sum(1 for p in EVIDENCE_DIR.iterdir() if p.is_dir())
            return self._send_json({
                "repo": str(REPO_ROOT),
                "tools": tool_status,
                "evidenceCount": evidence_count,
            })

        return super().do_GET()

    def do_POST(self):
        if self.path != "/api/exec":
            return self._send_json({"error": "Not found"}, status=404)

        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(min(length, 65536))
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            return self._send_json({"error": "Invalid JSON body"}, status=400)

        cmd = str(body.get("command", "")).strip()
        if not is_allowed_command(cmd):
            return self._send_json({
                "error": (
                    f"Command blocked by local bridge safety policy: '{cmd}'.\n"
                    "Allowed prefixes: make, kubectl, kind, helm, docker, python3, curl, ls, cat, pwd, ./scripts/, sinfo/squeue/scontrol/sacct."
                )
            }, status=400)

        try:
            proc = subprocess.run(
                cmd,
                shell=True,
                cwd=str(REPO_ROOT),
                capture_output=True,
                text=True,
                timeout=180,
            )
            return self._send_json({
                "stdout": proc.stdout[-24000:],
                "stderr": proc.stderr[-12000:],
                "returncode": proc.returncode,
            })
        except subprocess.TimeoutExpired:
            return self._send_json({
                "error": "Command timed out after 180s. For long-running builds (e.g. phase3-up or phase4-up), run directly in your terminal."
            }, status=504)
        except Exception as exc:
            return self._send_json({"error": str(exc)}, status=500)


def main():
    host = "127.0.0.1"
    port = int(os.environ.get("PORT", "8080"))
    server = ThreadingHTTPServer((host, port), LabUIHandler)
    print(f"AI Factory Operations Lab Web UI running at http://{host}:{port}")
    print(f"Repository root: {REPO_ROOT}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Web UI server.")
        server.server_close()


if __name__ == "__main__":
    main()
