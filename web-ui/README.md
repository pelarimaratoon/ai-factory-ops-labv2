# AI Factory Operations Lab — Interactive Web UI

A zero-dependency interactive learning portal for **AI Factory Operations Lab**, written in vanilla HTML, CSS, JavaScript, and Python 3 standard library.

## Running the Web UI

### 1. With Local Workstation Bridge (Recommended)

From the repository root:

```bash
make web-ui
# or:
PORT=8080 python3 web-ui/server.py
```

Then open **`http://127.0.0.1:8080`**.

Running through `server.py` unlocks:
- **Workstation Status Card**: detects installed prerequisites (`docker`, `kind`, `kubectl`, `helm`, `kwok`, `jq`) and existing evidence snapshots.
- **Sim | Live Terminal Toggle**: practice safely in **Simulated Mode** (default), or switch to **Live** to execute real allowlisted lab commands (`make`, `kubectl`, `kind`, `helm`, `docker`, `python3`, `curl`, `sinfo`/`squeue`/`scontrol`/`sacct`) directly in the repository root.

### 2. Standalone Offline Mode (No Server)

Open `web-ui/index.html` directly in your browser. All lessons, 8 labs, stateful terminal simulation, interactive `vi` YAML editor, KV Cache & Capacity Workbench, quizzes, timed challenge, cheat sheet, and runbooks work without any server or internet connection.

## Architecture

| File | Responsibility |
|---|---|
| `index.html` | App shell, collapsible sidebar, `vi` editor modal, runbook modal, toast notifications |
| `styles.css` | Dark & Light theme tokens, responsive grids, split-pane terminal, VRAM stacked bar, print rules |
| `data.js` | Structured English curriculum: 4 tracks, 12 lessons, 8 labs, 40 MCQs, 62 commands, 12 runbooks |
| `simulator.js` | Stateful simulated cluster engine (K8s/KWOK, KAI, HAMi, Volcano, Slurm, DCGM/vLLM, KV/Capacity, lifecycle) |
| `app.js` | SPA router, progress & XP persistence (`localStorage`), lab auto-grader, timed challenge engine, calculators |
| `server.py` | Localhost-only (`127.0.0.1`) HTTP server with `/api/health`, `/api/status`, and safety-allowlisted `/api/exec` |

## Local Bridge Security Model

`web-ui/server.py` binds strictly to `127.0.0.1` (loopback only, not exposed to your LAN). Its `/api/exec` endpoint only accepts safe lab command prefixes (`make`, `kubectl`, `kind`, `helm`, `docker`, `python3`, `curl`, `ls`, `cat`, `pwd`, `./scripts/`, and Slurm CLIs) and rejects destructive patterns (`sudo`, `rm -rf /`, `mkfs`, `dd`).
