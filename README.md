<div align="center" markdown="1">

<img src="docs/assets/social-preview.svg" alt="AI Factory Operations Lab" width="820">

# AI Factory Operations Lab — Interactive Web UI Edition

**Learn GPU & AI/HPC infrastructure operations without owning a GPU.**  
Build, break, diagnose, and prove Kubernetes GPU scheduling, KAI queues, HAMi fractional sharing, Volcano gang scheduling, Slurm GRES, DCGM/vLLM observability, KV cache sizing, and BCM-style cluster lifecycle — right in your browser or on your laptop for **$0**, then optionally validate hardware-specific behavior on one rented GPU.

[![Interactive Web UI](https://img.shields.io/badge/Web%20UI-Interactive%20Lab%20Simulator-6d4aff?style=flat-square)](#-quick-start--interactive-web-ui)
[![Start Free](https://img.shields.io/badge/start-%240%20%C2%B7%20no%20GPU-22c55e?style=flat-square)](#-how-it-works-simulation-vs-real-gpu)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-kind%20%C2%B7%20KWOK%20%C2%B7%20k3s-326ce5?style=flat-square&logo=kubernetes&logoColor=white)](#the-learning-path)
[![NVIDIA GPU](https://img.shields.io/badge/NVIDIA-GPU%20Operator%20%C2%B7%20DCGM-76b900?style=flat-square&logo=nvidia&logoColor=white)](#the-learning-path)
[![Slurm](https://img.shields.io/badge/HPC-Slurm%20GRES-1f6feb?style=flat-square)](#the-learning-path)
[![vLLM](https://img.shields.io/badge/Inference-vLLM%20%C2%B7%20KV%20Cache-ff6f61?style=flat-square)](#the-learning-path)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square)](./LICENSE)

</div>

---

## Why This Project Exists

Most of what an AI infrastructure / GPU platform engineer does every day is **control-plane engineering**: GPU scheduling, multi-team queueing, fractional placement decisions, alert-to-runbook design, KV cache capacity math, and cluster lifecycle automation. None of those require physical GPU silicon to learn.

This repository combines two ways to practice:

1. **Interactive Web UI (`web-ui/`)** — A self-contained, zero-dependency English learning portal with guided & challenge labs, a stateful simulated terminal + `vi` YAML editor, visual KV cache & Little's Law calculators, 40 scenario quizzes, 12 incident runbooks, a 45-minute timed lab challenge, and an optional **Live Local Shell** bridge to run real commands against your local repo.
2. **Real Local Lab Stacks (`portfolio-lab/`)** — Reproducible `Makefile`-driven simulations using `kind` + `KWOK` + `fake-gpu-operator`, Slurm-in-Docker with fake GRES, Prometheus/Grafana over synthetic DCGM & vLLM exporters, a $0 CPU inference load harness, and an optional single-rental Real GPU Capstone (Lesson 6).

---

## Quick Start — Interactive Web UI

No Node.js, npm, or Python packages required. Uses Python 3 standard library only.

### Option A: Launch with Local Bridge (Recommended)

```bash
git clone https://github.com/pelarimaratoon/ai-factory-ops-labv2.git
cd ai-factory-ops-labv2
make web-ui
```

Open **`http://127.0.0.1:8080`** in your browser.

- Starts in **Simulated Mode** by default (instant, safe, works even without Docker or Kubernetes installed).
- Automatically unlocks the **Sim | Live** toggle inside every terminal pane so you can execute real `make`, `kubectl`, `docker`, and `python3` lab commands directly against your local workstation when ready.

### Option B: Zero-Server Offline Mode

Open [`web-ui/index.html`](./web-ui/index.html) directly in any modern browser. All 12 lessons, 8 automated labs, interactive `vi` manifest editor, calculators, quizzes, cheat sheet, and runbooks work 100% offline.

---

## What's Inside the Web UI

| Module | What You Get |
|---|---|
| **Dashboard** | Course progress rings, KPI cards, per-track completion bars, XP/level/streak tracking (`localStorage`), Dark & Light mode toggle, and Local Workstation tool status. |
| **Course (12 Lessons)** | Lessons `0`, `1`, `1B`, `1C`, `1D`, `2`, `3`, `3B`, `4A`, `4B`, `5`, and `6` across 4 tracks — each with **Overview** (objectives, architecture diagram, *Proved vs Not Proved* scope box), **Hands-on Steps** (one-click `Type & Run`), and **Knowledge Check**. |
| **Interactive Labs (8)** | Split-pane lab workspace in **Guided Mode** (hints + walkthrough) or **Challenge Mode** (no hints) with automated state verification, live score ring, and an in-browser `vi` YAML editor (`workloads/`, `hami/`, `volcano/`). |
| **Cluster Sandbox** | Load a clean 32-GPU fleet or any of the 8 lab fault scenarios on demand with grouped one-click command chips. |
| **KV & Capacity Workbench** | Interactive visual port of `kv-calc.py` + `capacity-plan.py`: model presets (Qwen2.5-7B, Llama-3-8B/70B, No-GQA MHA), sliders, stacked VRAM breakdown bar, Context-vs-Concurrency table, Little's Law replicas, and `$/1M tokens` unit cost. |
| **Practice Quiz & Timed Challenge** | 40 scenario-based MCQs with per-distractor explanations (`Keys 1–4`, `Enter`), plus a 45-minute **Timed Lab Challenge** combining Part A (15 MCQs + navigator/flagging) and Part B (3 live-checked hands-on labs, 50/50 weighted score). |
| **Cheat Sheet & Runbooks** | Live-searchable 62-command reference (printable) + all 12 operational incident runbooks (`runbooks/`) accessible directly from lessons and alerts. |

See [`web-ui/README.md`](./web-ui/README.md) for architecture and local bridge security details.

---

## How It Works: Simulation vs Real GPU

Every lesson explicitly states which mode it runs in and what it proves (tracked in [`fake-vs-real-limitations.md`](./portfolio-lab/06-validation-reports/fake-vs-real-limitations.md)):

| Mode | Lessons | Cost | What It Proves | What It Does **NOT** Prove |
|---|---|---|---|---|
| **🟦 Simulation** | `0, 1, 1B, 1C, 1D, 2, 3, 3B, 4A, 4B, 5` | **$0** (laptop) | Control-plane behavior: GPU scheduling, queueing, fractional placement arithmetic, Slurm GRES/QoS/drain, PromQL alert→runbook wiring, KV cache math, lifecycle transitions. | Anything below the kubelet: CUDA execution, driver/toolkit loading, HAMi-core memory enforcement, MIG, NCCL/NVLink, real GPU throughput. |
| **🟥 Real GPU** | `6` (Capstone) | **$5–10** (optional, 1 rental) | Full driver→toolkit→pod runtime path, real `DCGM_FI_*` telemetry, enforced HAMi memory cap & GPU Operator coexistence, real vLLM inference benchmark on 1 entry-level GPU. | Multi-node distributed training at scale, InfiniBand/RDMA fabric, NVSwitch topology, hardware MIG (on non-MIG cards). |

---

## The Learning Path

Work through the lessons in order. Lessons `1–1D` build the Kubernetes GPU scheduling foundation; Lessons `2–5` expand into Slurm, observability, inference serving, and cluster lifecycle; Lesson `6` consolidates every hardware-specific validation into one short GPU VM rental.

| # | Lesson | Mode | GPU? | Key Skills |
|---|---|---|---|---|
| **0** | [Orientation & setup](#lesson-0---orientation--setup) | Setup | No | Verify prerequisites and Makefile workflow |
| **1** | [Kubernetes GPU scheduling](./portfolio-lab/01-k8s-gpu-platform/README.md) | 🟦 Sim | No | Build a 5-node / 32-GPU fake fleet (A100/H100/L40S); diagnose `Insufficient nvidia.com/gpu` vs selector mismatch |
| **1B** | [Queue-based scheduling — KAI Scheduler](./portfolio-lab/01-k8s-gpu-platform/kai-scheduler/README.md) | 🟦 Sim | No | Configure hierarchical queues (`ai-factory`, `team-research`, `team-prod`) and enforce per-team GPU quotas |
| **1C** | [GPU sharing & fractional GPUs — HAMi](./portfolio-lab/01-k8s-gpu-platform/hami/README.md) | 🟦 Sim | No | Compare Time-Slicing/MPS/MIG/HAMi; prove `gpumem`/`gpucores` placement and `CardInsufficientMemory` rejection |
| **1D** | [GPU fleet scale simulation — Volcano](./portfolio-lab/01-k8s-gpu-platform/volcano-scale-sim/README.md) | 🟦 Sim | No | Generate fleets from topology JSON and validate Volcano `Queue` & `PodGroup` all-or-nothing gang scheduling |
| **2** | [Slurm GPU workload management](./portfolio-lab/02-slurm-gpu-platform/README.md) | 🟦 Sim | No | Run Slurm-in-Docker with fake GRES (`sinfo`, `squeue`, `scontrol`, `sacct`), QoS caps, and drain/resume drills |
| **3** | [GPU observability](./portfolio-lab/03-observability/README.md) | 🟦 Sim | No | Deploy Prometheus/Grafana over synthetic DCGM; spot idle "money-fire" GPUs (`SM_ACTIVE` vs `GPU_UTIL`); trip alerts |
| **3B** | [Inference observability](./portfolio-lab/03-observability/inference-observability/README.md) | 🟦 Sim | No | Build token-level PromQL SLOs (p95 TTFT, queue depth, KV usage, preemptions) over synthetic vLLM metrics |
| **4A** | [Inference benchmarks](./portfolio-lab/04-inference-serving/README.md) | 🟦 Sim | No | Run the $0 CPU load harness for TTFT/TPOT/goodput%, prefill vs decode separation, knee detection, and Little's Law |
| **4B** | [The KV cache](./portfolio-lab/04-inference-serving/kv-cache/README.md) | 🟦 Sim | No | Calculate per-token/per-request KV memory from `config.json`; test context length, GQA, quantization, and prefix caching |
| **5** | [BCM-style cluster lifecycle](./portfolio-lab/05-bcm-style-cluster-lifecycle/README.md) | 🟨 Concept+Drill | No | Run a provision → health-gate → in-service → patch (`v1→v2`) → retire K8s drill and map it to BCM concepts |
| **6** | [Real GPU Capstone](./portfolio-lab/real-gpu-session/README.md) | 🟥 Real | Opt (1) | One rented entry-level GPU (L4/L40S/A6000): runtime path + real DCGM, HAMi isolation, coexistence, vLLM benchmark |
| **★** | [Lab notebook & validation reports](./portfolio-lab/06-validation-reports/README.md) | Evidence | — | Capture real command output; a module is only "Complete" when backed by captured evidence |

---

## Lesson 0 - Orientation & setup

If you want to run the **real local CLI clusters** (in addition to the browser-based Web UI simulator), install the simulation toolchain below.

### Step 1 — Install prerequisites

| Tool | macOS | Linux | Windows (WSL2) |
|---|---|---|---|
| Docker | Docker Desktop / OrbStack | `docker-ce` | Docker Desktop + WSL2 backend |
| kind | `brew install kind` | release binary | release binary inside WSL2 |
| kubectl | `brew install kubectl` | apt / release binary | inside WSL2 |
| helm | `brew install helm` | release binary | inside WSL2 |
| kwok | `brew install kwok` | release binary | inside WSL2 |
| jq | `brew install jq` | `apt install jq` | `apt install jq` inside WSL2 |

### Step 2 — Verify your machine

```bash
make check    # checks docker, kind, kubectl, helm, kwok, jq
make help     # lists every lab target in the Makefile
```

> Looking for a concise macOS execution order in Bahasa Indonesia? See [`PANDUAN-LAB.md`](./PANDUAN-LAB.md).

---

## Quick Reference — CLI & Makefile Loops

Run each lesson's build → break → diagnose → capture → teardown loop from the repo root:

```bash
# Interactive Web UI (browser simulator + optional live local shell on :8080)
make web-ui

# Lesson 1 — Kubernetes fake-GPU scheduling (kind + KWOK + fake-gpu-operator)
make phase1-up && make phase1-demo && make phase1-evidence && make phase1-down

# Lesson 1B — Queueing with KAI Scheduler (reuses Lesson 1 fleet)
( cd portfolio-lab/01-k8s-gpu-platform/kai-scheduler && make up && make queues && make demo-quota )

# Lesson 1C — Fractional GPU scheduling with HAMi (no GPU)
( cd portfolio-lab/01-k8s-gpu-platform/hami/hami-scheduling-sim && make up && make demo-fractional )

# Lesson 1D — Fleet scale & gang scheduling with Volcano
make phase1d-up && make phase1d-volcano && make phase1d-demo && make phase1d-evidence && make phase1d-down

# Lesson 2 — Slurm-in-Docker with fake GRES (targets: phase3-*)
make phase3-up && make phase3-demo && make phase3-drain && make phase3-evidence && make phase3-down

# Lesson 3 — GPU Observability (requires Lesson 1 kind cluster; targets: phase4-*)
make phase4-up && make phase4-break && make phase4-evidence && make phase4-down

# Lesson 4 — Inference load harness ($0 CPU tier) & capacity planner (targets: phase5-*)
make phase5-serve-cpu && make phase5-bench && make phase5-capacity && make phase5-down

# Lesson 5 — BCM-style node lifecycle drill (requires Lesson 1 kind cluster; target: phase6-drill)
make phase6-drill

# Local MkDocs documentation site on http://127.0.0.1:8001
make docs-serve
```

---

## Repository Structure

```text
ai-factory-ops-lab/
├── web-ui/                            Interactive Web UI (HTML/CSS/JS simulator + Python local bridge)
│   ├── index.html                     Single-page app shell (works offline or via `make web-ui`)
│   ├── styles.css                     Dark/Light theme tokens, split-pane terminal & responsive layouts
│   ├── data.js                        12 lessons, 8 labs, 40 MCQs, 62 commands, 12 runbooks (English)
│   ├── simulator.js                   Stateful K8s/KAI/HAMi/Volcano/Slurm/DCGM/vLLM terminal engine
│   ├── app.js                         SPA views, KV/Capacity workbench, lab auto-grader & timed challenge
│   └── server.py                      Zero-dependency localhost HTTP server + safe Live Shell bridge
├── portfolio-lab/
│   ├── 01-k8s-gpu-platform/           Lessons 1, 1B (KAI), 1C (HAMi), 1D (Volcano), & Lesson 6 Part A/B/C
│   ├── 02-slurm-gpu-platform/         Lesson 2 (Slurm-in-Docker fake GRES) & Lesson 6 Part E
│   ├── 03-observability/              Lessons 3 (DCGM) & 3B (vLLM) exporters, alerts, dashboards
│   ├── 04-inference-serving/          Lessons 4A (load harness, capacity-plan.py) & 4B (kv-calc.py)
│   ├── 05-bcm-style-cluster-lifecycle/ Lesson 5 runnable K8s lifecycle drill + BCM concept map
│   ├── real-gpu-session/              Lesson 6 one-rental real-GPU capstone scripts & checklist
│   └── 06-validation-reports/         Lab notebook, evidence captures & fake-vs-real-limitations.md
├── runbooks/                          12 operational troubleshooting playbooks linked by alerts
├── diagrams/                          Mermaid architecture & lifecycle diagrams
├── scripts/                           Prerequisite checks, evidence collectors, docs sync & cleanup
├── Makefile                           Unified command index (`make help`)
└── PANDUAN-LAB.md                     Compact execution order guide (Bahasa Indonesia)
```

---

## What This Lab Proves (and Does NOT Prove)

- **Proves:** Designing and operating Kubernetes GPU scheduling pools; diagnosing Pending GPU pods; queue quota and gang scheduling (KAI & Volcano); fractional GPU scheduling arithmetic (HAMi) and real-GPU memory enforcement (Lesson 6); Slurm GRES/TRES scheduling, QoS caps, and node drain/resume; DCGM/vLLM PromQL observability and alert→runbook drills; KV cache memory budgeting and Little's Law capacity planning.
- **Does NOT prove (in simulation mode):** CUDA kernel performance, NCCL multi-node collectives, NVLink/NVSwitch topology, GPUDirect RDMA, hardware MIG isolation, real GPU OOM/memory fragmentation, or production-scale multi-tenant fleet operations. See [`fake-vs-real-limitations.md`](./portfolio-lab/06-validation-reports/fake-vs-real-limitations.md).

---

## License & Attribution

- Licensed under the [MIT License](./LICENSE).
- Built upon the open-source curriculum **[ld-singh/ai-factory-ops-lab](https://github.com/ld-singh/ai-factory-ops-lab)** by **Lovedeep Singh**, extended with an interactive Web UI, stateful browser terminal simulator, automated lab checker, visual KV Cache & Capacity Workbench, and optional local workstation execution bridge (`web-ui/`).
- All third-party tools (`kind`, `KWOK`, `fake-gpu-operator`, `NVIDIA GPU Operator`, `KAI Scheduler`, `HAMi`, `Volcano`, `Slurm`, `vLLM`, `Prometheus`, `Grafana`) belong to their respective projects.
