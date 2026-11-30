/* ==========================================================================
   AI Factory Operations Lab — Stateful Interactive Terminal Simulator
   Simulates K8s/KWOK/KAI/HAMi/Volcano, Slurm GRES, DCGM/vLLM, KV/Capacity,
   and BCM-style lifecycle transitions with virtual filesystem + vi editor.
   ========================================================================== */

window.AIFSimulator = class AIFSimulator {
  constructor(onOpenEditor) {
    this.onOpenEditor = onOpenEditor || (() => {});
    this.reset("clean");
  }

  reset(scenario = "clean") {
    this.scenario = scenario;
    this.state = {
      ran: new Set(),
      files: this._defaultFiles(),
      k8s: {
        clusterUp: true,
        kaiUp: false,
        hamiUp: false,
        volcanoUp: false,
        nodes: this._baseNodes(),
        pods: [],
        queues: [],
        podGroups: [],
        events: []
      },
      slurm: {
        clusterUp: false,
        nodes: [
          { name: "node1", state: "idle", cpus: 8, gres: "gpu:8", allocGpu: 0, reason: "none" },
          { name: "node2", state: "idle", cpus: 8, gres: "gpu:8", allocGpu: 0, reason: "none" }
        ],
        jobs: [],
        sacct: [
          { id: "100", name: "bootstrap-check", user: "root", state: "COMPLETED", exit: "0:0", elapsed: "00:00:04", gres: "gpu:1" }
        ]
      },
      obs: {
        stackUp: false,
        dcgmReplicas: 1,
        dcgmScenario: "normal",
        vllmScenario: "normal"
      },
      inference: {
        cpuUp: false
      }
    };

    this._applyScenario(scenario);
  }

  _baseNodes() {
    return [
      { name: "ai-factory-lab-control-plane", role: "control-plane", status: "Ready", gpus: 0, product: "<none>", pool: "<none>", lifecycle: "in-service", imgVer: "v1", taints: ["node-role.kubernetes.io/control-plane:NoSchedule"], devMem: 0 },
      { name: "kwok-gpu-a100-0", role: "kwok-gpu", status: "Ready", gpus: 8, product: "NVIDIA-A100-SXM4-80GB", pool: "a100", lifecycle: "in-service", imgVer: "v1", taints: ["kwok.x-k8s.io/node=fake:NoSchedule"], devMem: 81920 },
      { name: "kwok-gpu-a100-1", role: "kwok-gpu", status: "Ready", gpus: 8, product: "NVIDIA-A100-SXM4-80GB", pool: "a100", lifecycle: "in-service", imgVer: "v1", taints: ["kwok.x-k8s.io/node=fake:NoSchedule"], devMem: 81920 },
      { name: "kwok-gpu-h100-0", role: "kwok-gpu", status: "Ready", gpus: 8, product: "NVIDIA-H100-80GB-HBM3", pool: "h100", lifecycle: "in-service", imgVer: "v1", taints: ["kwok.x-k8s.io/node=fake:NoSchedule"], devMem: 81920 },
      { name: "kwok-gpu-l40s-0", role: "kwok-gpu", status: "Ready", gpus: 4, product: "NVIDIA-L40S", pool: "l40s", lifecycle: "in-service", imgVer: "v1", taints: ["kwok.x-k8s.io/node=fake:NoSchedule"], devMem: 46068 },
      { name: "kwok-gpu-l40s-1", role: "kwok-gpu", status: "Ready", gpus: 4, product: "NVIDIA-L40S", pool: "l40s", lifecycle: "in-service", imgVer: "v1", taints: ["kwok.x-k8s.io/node=fake:NoSchedule"], devMem: 46068 }
    ];
  }

  _defaultFiles() {
    return {
      "workloads/gpu-pod-pending-selector.yaml": `apiVersion: v1
kind: Pod
metadata:
  name: cuda-needs-b200
  namespace: gpu-demo
  labels:
    scenario: pending-selector
spec:
  nodeSelector:
    gpu-pool: b200             # FIX: change to an existing pool (a100, h100, or l40s)
  tolerations:
    - key: kwok.x-k8s.io/node
      operator: Equal
      value: fake
      effect: NoSchedule
  containers:
    - name: app
      image: nvidia/cuda:12.4.1-base-ubuntu22.04
      command: ["sleep", "infinity"]
      resources:
        limits:
          nvidia.com/gpu: 1`,

      "hami/02-overrequest-pending.yaml": `apiVersion: v1
kind: Pod
metadata:
  name: hami-overrequest
  namespace: hami-demo
spec:
  schedulerName: hami-scheduler
  containers:
    - name: app
      image: registry.k8s.io/pause:3.9
      resources:
        limits:
          nvidia.com/gpu: 1
          nvidia.com/gpumem: 999999   # FIX: lower to <= 81920 (e.g. 4096 MiB)
          nvidia.com/gpucores: 30`,

      "volcano/overflow-gang.yaml": `apiVersion: scheduling.volcano.sh/v1beta1
kind: PodGroup
metadata:
  name: overflow-gang
  namespace: gpu-scale
spec:
  queue: research-queue
  minMember: 40                # FIX: right-size to <= 28 (e.g. 8) to fit remaining fleet GPUs
  minResources:
    nvidia.com/gpu: "1"`,

      "coexistence-values.yaml": `# Lesson 6 Part C — NVIDIA GPU Operator Helm values for HAMi coexistence
# Only ONE device plugin may own nvidia.com/gpu on a node.
driver:
  enabled: false       # Host VM image already provides NVIDIA driver
toolkit:
  enabled: true
devicePlugin:
  enabled: false       # Disabled so HAMi's device plugin owns nvidia.com/gpu
dcgmExporter:
  enabled: true        # Real physical DCGM counters remain active`
    };
  }

  _applyScenario(scenario) {
    if (scenario === "lab1-pending") {
      this._deployPhase1Demo();
    } else if (scenario === "lab2-kai") {
      this.state.k8s.kaiUp = true;
    } else if (scenario === "lab3-hami") {
      this.state.k8s.hamiUp = true;
    } else if (scenario === "lab4-volcano") {
      this.state.k8s.clusterUp = true;
    } else if (scenario === "lab5-slurm") {
      this._bootSlurmDemo();
    } else if (scenario === "lab6-dcgm") {
      this.state.obs.stackUp = true;
      this.state.obs.dcgmScenario = "normal";
    } else if (scenario === "lab7-vllm") {
      this.state.obs.stackUp = true;
      this.state.obs.vllmScenario = "normal";
    } else if (scenario === "lab8-lifecycle") {
      this.state.k8s.nodes.push({
        name: "kwok-lifecycle-demo",
        role: "kwok-gpu",
        status: "Ready",
        gpus: 4,
        product: "NVIDIA-L40S",
        pool: "l40s",
        lifecycle: "provisioning",
        imgVer: "v1",
        taints: ["node.lab/health-gate=pending:NoSchedule", "kwok.x-k8s.io/node=fake:NoSchedule"],
        devMem: 46068
      });
    }
  }

  _deployPhase1Demo() {
    this.state.k8s.clusterUp = true;
    this.state.k8s.pods = this.state.k8s.pods.filter((p) => p.ns !== "gpu-demo");
    this.state.k8s.pods.push(
      { ns: "gpu-demo", name: "cuda-batch-small", status: "Running", node: "kwok-gpu-a100-0", pool: "a100", gpus: 1, reason: "Scheduled", msg: "Successfully assigned gpu-demo/cuda-batch-small to kwok-gpu-a100-0" },
      { ns: "gpu-demo", name: "cuda-train-16gpu", status: "Pending", node: "<none>", pool: "any", gpus: 16, reason: "FailedScheduling", msg: "0/6 nodes are available: 1 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: }, 5 Insufficient nvidia.com/gpu." },
      { ns: "gpu-demo", name: "cuda-needs-b200", status: "Pending", node: "<none>", pool: "b200", gpus: 1, reason: "FailedScheduling", msg: "0/6 nodes are available: 6 node(s) didn't match Pod's node affinity/selector." }
    );
    const gpuNodes = ["kwok-gpu-a100-0", "kwok-gpu-a100-1", "kwok-gpu-h100-0", "kwok-gpu-l40s-0", "kwok-gpu-l40s-1"];
    for (let i = 1; i <= 40; i++) {
      const running = i <= 31;
      this.state.k8s.pods.push({
        ns: "gpu-demo",
        name: `queue-pressure-${String(i).padStart(2, "0")}`,
        app: "queue-pressure",
        status: running ? "Running" : "Pending",
        node: running ? gpuNodes[i % gpuNodes.length] : "<none>",
        pool: "any",
        gpus: 1,
        reason: running ? "Scheduled" : "FailedScheduling",
        msg: running ? "Bound to fake GPU slot" : "0/6 nodes are available: 5 Insufficient nvidia.com/gpu."
      });
    }
  }

  _bootSlurmDemo() {
    this.state.slurm.clusterUp = true;
    this.state.slurm.nodes = [
      { name: "node1", state: "alloc", cpus: 8, gres: "gpu:8", allocGpu: 8, reason: "none" },
      { name: "node2", state: "alloc", cpus: 8, gres: "gpu:8", allocGpu: 8, reason: "none" }
    ];
    this.state.slurm.jobs = [
      { id: "101", name: "gpu-small", user: "researcher", partition: "gpu", state: "R", nodes: "node1", gres: "gpu:1", reason: "None", qos: "normal" },
      { id: "102", name: "gpu-qoscap", user: "researcher", partition: "gpu", state: "PD", nodes: "(None)", gres: "gpu:6", reason: "QOSMaxGRESPerUser", qos: "capped (max 4 GPUs/user)" },
      { id: "103_1", name: "qp", user: "trainbot", partition: "gpu", state: "R", nodes: "node1", gres: "gpu:7", reason: "None", qos: "normal" },
      { id: "103_2", name: "qp", user: "trainbot", partition: "gpu", state: "R", nodes: "node2", gres: "gpu:8", reason: "None", qos: "normal" },
      { id: "103_3", name: "qp", user: "trainbot", partition: "gpu", state: "PD", nodes: "(None)", gres: "gpu:4", reason: "Resources", qos: "normal" },
      { id: "103_4", name: "qp", user: "trainbot", partition: "gpu", state: "PD", nodes: "(None)", gres: "gpu:4", reason: "Resources", qos: "normal" }
    ];
  }

  saveFile(path, content) {
    this.state.files[path] = content;
    return `Saved ${path} (${content.split("\n").length} lines). Apply changes to reconcile cluster state.`;
  }

  getActiveAlerts() {
    const alerts = [];
    const s = this.state.obs;
    if (s.dcgmReplicas === 0) {
      alerts.push({ name: "DCGMExporterAbsent", sev: "critical", state: "FIRING", summary: "DCGM metrics are not being scraped", runbook: "runbooks/dcgm-exporter-no-metrics.md" });
    } else {
      alerts.push({ name: "GPUAllocatedButIdle", sev: "info", state: "FIRING", summary: "GPU allocated but idle on fake-gpu-host gpu 3 (L40S money-fire)", runbook: "runbooks/gpu-capacity-planning.md" });
      if (s.dcgmScenario === "mem-pressure") {
        alerts.push({ name: "GPUMemoryPressure", sev: "warning", state: "FIRING", summary: "GPU memory pressure on fake-gpu-host gpu 0 (98.2% FB used)", runbook: "runbooks/gpu-memory-pressure.md" });
      }
      if (s.dcgmScenario === "thermal") {
        alerts.push({ name: "GPUThermalHigh", sev: "warning", state: "FIRING", summary: "GPU temperature high on fake-gpu-host gpu 2 (92 C)", runbook: "runbooks/gpu-node-not-ready.md" });
      }
      if (s.dcgmScenario === "xid") {
        alerts.push({ name: "GPUXidErrors", sev: "critical", state: "FIRING", summary: "XID error reported on fake-gpu-host gpu 1 (Xid 79)", runbook: "runbooks/gpu-node-not-ready.md" });
      }
    }

    if (s.vllmScenario === "saturation") {
      alerts.push(
        { name: "InferenceTTFTSLOBreached", sev: "warning", state: "FIRING", summary: "p95 TTFT 2.45s > 1.0s SLO", runbook: "runbooks/gpu-capacity-planning.md" },
        { name: "InferenceQueueBacklog", sev: "warning", state: "FIRING", summary: "vllm:num_requests_waiting = 92 (> 20)", runbook: "runbooks/gpu-capacity-planning.md" },
        { name: "InferenceKVCacheNearFull", sev: "critical", state: "FIRING", summary: "vllm:gpu_cache_usage_perc = 0.98 (> 0.95)", runbook: "runbooks/gpu-memory-pressure.md" },
        { name: "InferencePreemptions", sev: "warning", state: "FIRING", summary: "vllm:num_preemptions_total climbing (KV memory limit reached)", runbook: "runbooks/gpu-memory-pressure.md" }
      );
    }
    return alerts;
  }

  exec(rawInput) {
    const cmd = (rawInput || "").trim();
    if (!cmd) return { text: "", cls: "" };

    // Handle chained commands separated by &&
    if (cmd.includes("&&")) {
      const parts = cmd.split("&&").map((p) => p.trim()).filter(Boolean);
      const outs = parts.map((p) => this.exec(p).text).filter(Boolean);
      return { text: outs.join("\n\n"), cls: "" };
    }

    // Basic shell utilities
    if (cmd === "clear") return { clear: true, text: "" };
    if (cmd === "help") return { text: this._helpText(), cls: "t-info" };
    if (cmd === "status") return { text: this._statusText(), cls: "" };
    if (cmd === "ls" || cmd.startsWith("ls ")) {
      return { text: Object.keys(this.state.files).sort().join("\n"), cls: "" };
    }
    if (cmd.startsWith("cat ")) {
      const f = cmd.slice(4).trim();
      if (this.state.files[f]) return { text: this.state.files[f], cls: "" };
      return { text: `cat: ${f}: No such file in simulated workspace. Try 'ls' to list editable files.`, cls: "t-err" };
    }
    if (cmd.startsWith("vi ") || cmd.startsWith("vim ") || cmd.startsWith("nano ")) {
      const f = cmd.replace(/^(vi|vim|nano)\s+/, "").trim();
      if (this.state.files[f] !== undefined) {
        this.onOpenEditor(f, this.state.files[f]);
        return { text: `Opening ${f} in interactive editor...`, cls: "t-info" };
      }
      return { text: `Editor: file '${f}' not found. Editable files:\n  ${Object.keys(this.state.files).join("\n  ")}`, cls: "t-err" };
    }

    // nvidia-smi (Lesson 6 illustration)
    if (cmd === "nvidia-smi") {
      return {
        text: `+-----------------------------------------------------------------------------------------+
| NVIDIA-SMI 550.90.07    Driver Version: 550.90.07    CUDA Version: 12.4   [SIMULATED]   |
|-----------------------------------------+------------------------+----------------------+
| GPU  Name                 Persistence-M | Bus-Id          Disp.A | Volatile Uncorr. ECC |
| Fan  Temp   Perf          Pwr:Usage/Cap |           Memory-Usage | GPU-Util  Compute M. |
|=========================================+========================+======================|
|   0  NVIDIA RTX A6000               On  |   00000000:00:05.0 Off |                  Off |
| 30%   41C    P8             24W /  300W |    1420MiB /  49140MiB |      4%      Default |
+-----------------------------------------+------------------------+----------------------+
(Note: Real GPU hardware execution belongs to Lesson 6 on a rented GPU VM.)`,
        cls: ""
      };
    }

    // MAKE targets
    if (cmd.startsWith("make ")) return this._handleMake(cmd.slice(5).trim());

    // KUBECTL
    if (cmd.startsWith("kubectl ")) return this._handleKubectl(cmd);

    // SLURM
    if (/^(sinfo|squeue|scontrol|sacct|sbatch|sacctmgr)\b/.test(cmd)) return this._handleSlurm(cmd);

    // CURL (DCGM, vLLM, Prometheus)
    if (cmd.startsWith("curl ")) return this._handleCurl(cmd);

    // PYTHON calculators (kv-calc.py, capacity-plan.py)
    if (cmd.includes("kv-calc.py")) return this._handleKvCalc(cmd);
    if (cmd.includes("capacity-plan.py")) return this._handleCapacityPlan(cmd);

    return {
      text: `sim-sh: command not recognized in simulator: '${cmd}'\nTip: Type 'help' to see supported lab commands, or switch to 'Live Local' mode (via make web-ui) to run arbitrary host commands.`,
      cls: "t-warn"
    };
  }

  _helpText() {
    return `AI Factory Ops Lab — Simulated Terminal Commands
------------------------------------------------
Workspace : status | ls | cat <file> | vi <file> | clear | help
Make      : make check | make help | make phase1-up | make phase1-demo | make phase1-evidence
            make kai-up | make queues | make demo-quota | make hami-verify | make demo-fractional
            make demo-pending | make demo-placement | make phase1d-up | make phase1d-volcano
            make phase1d-demo | make phase1d-status | make phase1d-evidence
            make phase3-up | make phase3-demo | make phase3-drain | make phase3-evidence
            make phase4-up | make phase4-break | make phase4-evidence
            make phase5-serve-cpu | make phase5-bench | make phase5-prefill | make phase5-decode
            make phase5-capacity | make phase6-drill | make phase2-guide
K8s       : kubectl get nodes -L nvidia.com/gpu.product -L gpu-pool
            kubectl get pods -n <ns> -o wide | kubectl describe pod -n <ns> <pod>
            kubectl get queues.scheduling.run.ai | kubectl apply -f <file>
            kubectl label node ... | kubectl taint node ... | kubectl cordon/uncordon ...
Slurm     : sinfo -N -l | squeue -l | scontrol show job 102 | sacct -X
            scontrol update nodename=node1 state=drain reason="..." | state=resume
Metrics   : curl -s localhost:9400/metrics | grep DCGM_FI_PROF_SM_ACTIVE
            curl -X POST "localhost:9400/scenario?name=mem-pressure|xid|thermal|normal"
            curl -s localhost:8000/metrics | curl -X POST "localhost:8000/scenario?name=saturation|normal"
            curl -s localhost:9090/api/v1/alerts
Calc      : python3 kv-calc.py [--context 8192] [--kv-heads 28] [--weight-dtype int8] [--gpu-mem-gib 24]`;
  }

  _statusText() {
    const k = this.state.k8s;
    const gpuTotal = k.nodes.reduce((a, n) => a + n.gpus, 0);
    const activeAlerts = this.getActiveAlerts().length;
    return `AI Factory Lab Workspace Status (Scenario: ${this.scenario})
------------------------------------------------------------
Kubernetes Fleet : ${k.clusterUp ? "UP" : "DOWN"} (${k.nodes.length} nodes, ${gpuTotal} fake GPUs)
  KAI Scheduler  : ${k.kaiUp ? "INSTALLED" : "not installed"}  |  Queues: ${k.queues.length}
  HAMi Scheduler : ${k.hamiUp ? "INSTALLED" : "not installed"}
  Volcano        : ${k.volcanoUp ? "INSTALLED" : "not installed"}  |  PodGroups: ${k.podGroups.length}
Slurm Cluster    : ${this.state.slurm.clusterUp ? "UP (2 compute nodes, 16 fake GRES GPUs)" : "DOWN"}
Observability    : ${this.state.obs.stackUp ? `UP (DCGM=${this.state.obs.dcgmScenario}, vLLM=${this.state.obs.vllmScenario}, ${activeAlerts} firing alerts)` : "DOWN"}
CPU Inference    : ${this.state.inference.cpuUp ? "UP (Ollama localhost:11434/v1)" : "DOWN"}`;
  }

  _handleMake(target) {
    if (target === "check") {
      return {
        text: `Checking local prerequisites for AI Factory Ops Lab...
  [OK] docker   v27.3.1 (daemon reachable)
  [OK] kind     v0.25.0
  [OK] kubectl  v1.31.2
  [OK] helm     v3.16.2
  [OK] kwok     v0.6.1
  [OK] jq       1.7.1
All prerequisites found. Ready for Lessons 1–5 ($0 simulation mode).`,
        cls: "t-ok"
      };
    }
    if (target === "help") {
      return {
        text: `AI Factory Operations Lab — Makefile Targets
  check                  Verify local prerequisites (docker, kind, kubectl, helm, kwok, jq)
  phase1-up              Create kind cluster, install KWOK + fake-gpu-operator, 5 fake GPU nodes
  phase1-demo            Deploy schedulable + intentionally-pending GPU workloads
  phase1-evidence        Capture kubectl evidence into portfolio-lab/06-validation-reports/
  phase1-down            Delete the kind cluster
  phase1d-up             Lesson 1D: create topology-driven KWOK fake GPU fleet
  phase1d-volcano        Lesson 1D: install Volcano scheduler
  phase1d-demo           Lesson 1D: run Volcano Queue/PodGroup gang scenarios
  phase1d-status         Lesson 1D: show fake fleet and Volcano scheduling state
  phase1d-evidence       Lesson 1D: capture Volcano scale evidence
  phase3-up              Build + start Slurm-in-Docker cluster with fake GRES
  phase3-demo            Submit 4 Slurm GPU scenarios; show queue + pending reasons
  phase3-drain           Run Slurm drain/resume node-maintenance drill
  phase3-evidence        Capture sinfo/squeue/sacct/qos evidence
  phase4-up              Deploy fake-DCGM exporter + kube-prometheus-stack
  phase4-break           Break-it drills: trip GPU alerts on purpose
  phase4-evidence        Capture Prometheus targets, rules, and alert state
  phase5-serve-cpu       [$0] Serve tiny model on CPU for inference drills
  phase5-bench           Run concurrency sweep (TTFT, tok/s, goodput%)
  phase5-prefill         Input-length sweep -> TTFT (prefill cost)
  phase5-decode          Output-length sweep -> e2e/TPOT (decode cost)
  phase5-capacity        Capacity-planning exercise (Little's Law + $/1M tokens)
  phase6-drill           Run BCM-style provision -> health-gate -> patch -> retire drill
  web-ui                 Start interactive Web UI + optional local shell bridge on :8080`,
        cls: ""
      };
    }
    if (target === "phase1-up") {
      this.state.k8s.clusterUp = true;
      this.state.k8s.nodes = this._baseNodes();
      return {
        text: `==> Creating kind cluster 'ai-factory-lab'... OK
==> Installing KWOK controller & stages... OK
==> Installing run.ai fake-gpu-operator (a100/h100/l40s topology)... OK
==> Stamping 5 fake GPU nodes (2x A100-8GPU, 1x H100-8GPU, 2x L40S-4GPU = 32 GPUs)... OK
Done. Verify with: kubectl get nodes -L nvidia.com/gpu.product -L gpu-pool`,
        cls: "t-ok"
      };
    }
    if (target === "phase1-demo") {
      this._deployPhase1Demo();
      return {
        text: `namespace/gpu-demo configured
pod/cuda-batch-small created
pod/cuda-train-16gpu created
pod/cuda-needs-b200 created
deployment.apps/queue-pressure created (40 replicas x 1 GPU)

Summary in namespace gpu-demo:
  cuda-batch-small   Running   (kwok-gpu-a100-0, 1 GPU)
  cuda-train-16gpu   Pending   (Insufficient nvidia.com/gpu — asked for 16, max node = 8)
  cuda-needs-b200    Pending   (selector mismatch — gpu-pool: b200 does not exist)
  queue-pressure     31 Running / 9 Pending (32 fleet GPUs saturated)`,
        cls: ""
      };
    }
    if (target === "phase1-evidence") {
      this.state.ran.add("k8s:evidence");
      const ts = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
      return {
        text: `==> Capturing Kubernetes scheduling evidence...
  Saved nodes.txt, pods-gpu-demo.txt, events-gpu-demo.txt, describe-pending.txt
  Directory: portfolio-lab/06-validation-reports/evidence/k8s-${ts}/
Done.`,
        cls: "t-ok"
      };
    }
    if (target === "phase1-down") {
      this.state.k8s.clusterUp = false;
      this.state.k8s.pods = [];
      return { text: `Deleting cluster "ai-factory-lab" ... Deleted.`, cls: "t-warn" };
    }
    if (target === "phase2-guide") {
      return {
        text: `Real GPU validation is a guided manual process by design.
Follow: portfolio-lab/01-k8s-gpu-platform/gpu-operator-real/README.md
Then capture evidence with: ./scripts/collect-gpu-evidence.sh`,
        cls: "t-info"
      };
    }

    // Lesson 1B KAI
    if (target === "kai-up") {
      this.state.k8s.clusterUp = true;
      this.state.k8s.kaiUp = true;
      return {
        text: `==> Reusing shared Lesson 1 fake-gpu-operator fleet (32 GPUs)... OK
==> Installing NVIDIA KAI Scheduler via Helm into namespace kai-scheduler... OK
Verify: kubectl -n kai-scheduler get pods`,
        cls: "t-ok"
      };
    }
    if (target === "queues") {
      this.state.k8s.kaiUp = true;
      this.state.k8s.queues = [
        { name: "ai-factory", parent: "-", quota: 32, limit: 32, allocated: 0 },
        { name: "team-research", parent: "ai-factory", quota: 8, limit: 16, allocated: 0 },
        { name: "team-prod", parent: "ai-factory", quota: 8, limit: 16, allocated: 0 },
        { name: "gang-demo", parent: "ai-factory", quota: 12, limit: 16, allocated: 0 }
      ];
      return {
        text: `namespace/kai-demo created
queue.scheduling.run.ai/ai-factory created
queue.scheduling.run.ai/team-research created (deservedQuota: 8)
queue.scheduling.run.ai/team-prod created (deservedQuota: 8)
queue.scheduling.run.ai/gang-demo created (deservedQuota: 12)
Verify: kubectl get queues.scheduling.run.ai`,
        cls: "t-ok"
      };
    }
    if (target === "demo-quota") {
      if (this.state.k8s.queues.length === 0) {
        return { text: `Error: KAI queues not created yet. Run 'make queues' first.`, cls: "t-err" };
      }
      this.state.k8s.pods = this.state.k8s.pods.filter((p) => p.ns !== "kai-demo");
      for (let i = 1; i <= 8; i++) {
        this.state.k8s.pods.push({ ns: "kai-demo", name: `research-job-${i}`, queue: "team-research", status: "Running", node: "kwok-gpu-a100-0", gpus: 1 });
        this.state.k8s.pods.push({ ns: "kai-demo", name: `prod-job-${i}`, queue: "team-prod", status: "Running", node: "kwok-gpu-a100-1", gpus: 1 });
      }
      this.state.k8s.queues.forEach((q) => {
        if (q.name === "team-research" || q.name === "team-prod") q.allocated = 8;
        if (q.name === "ai-factory") q.allocated = 16;
      });
      return {
        text: `==> Applying manifests/exercise-a-quota.yaml...
  team-research : 8 Running, 0 Pending (quota: 8/8)
  team-prod     : 8 Running, 0 Pending (quota: 8/8)
Validated: KAI webhook routed all 16 pods and enforced per-queue quotas.
Verify: kubectl get pods -n kai-demo -L kai.scheduler/queue -o wide`,
        cls: "t-ok"
      };
    }

    // Lesson 1C HAMi
    if (target === "hami-verify") {
      this.state.k8s.hamiUp = true;
      this.state.ran.add("hami:verify");
      return {
        text: `HAMi Scheduling Sim Verification:
  NODE              GPUS   HAMI-REGISTER ANNOTATION
  kwok-gpu-a100-0   8      GPU-a100-0:devmem=81920MiB,devcore=100 (registered)
  kwok-gpu-a100-1   8      GPU-a100-1:devmem=81920MiB,devcore=100 (registered)
  kwok-gpu-h100-0   8      GPU-h100-0:devmem=81920MiB,devcore=100 (registered)
  kwok-gpu-l40s-0   4      GPU-l40s-0:devmem=46068MiB,devcore=100 (registered)
All nodes registered with hami-scheduler.`,
        cls: "t-ok"
      };
    }
    if (target === "demo-fractional") {
      this.state.k8s.hamiUp = true;
      this.state.k8s.pods = this.state.k8s.pods.filter((p) => !(p.ns === "hami-demo" && p.name === "hami-fractional-3g"));
      this.state.k8s.pods.push({
        ns: "hami-demo", name: "hami-fractional-3g", status: "Running", node: "kwok-gpu-a100-0",
        gpus: 1, gpumem: 3000, gpucores: 30, reason: "FilteringSucceed",
        msg: "hami-scheduler selected GPU-a100-0 (3000/81920 MiB, 30% cores); annotation hami.io/vgpu-devices-allocated set."
      });
      return {
        text: `pod/hami-fractional-3g created (gpu: 1, gpumem: 3000 MiB, gpucores: 30%)
Event: Normal FilteringSucceed — hami-scheduler placed pod on kwok-gpu-a100-0
Annotation: hami.io/vgpu-devices-allocated: GPU-a100-0,NVIDIA,3000,30
(Note: Scheduling decision proved. Runtime CUDA isolation requires Lesson 6 real GPU.)`,
        cls: "t-ok"
      };
    }
    if (target === "demo-pending") {
      this.state.k8s.hamiUp = true;
      this.state.k8s.pods = this.state.k8s.pods.filter((p) => !(p.ns === "hami-demo" && p.name === "hami-overrequest"));
      this.state.k8s.pods.push({
        ns: "hami-demo", name: "hami-overrequest", status: "Pending", node: "<none>",
        gpus: 1, gpumem: 999999, gpucores: 30, reason: "CardInsufficientMemory",
        msg: "0/5 GPU nodes available: 5 CardInsufficientMemory (requested 999999 MiB > max 81920 MiB)."
      });
      return {
        text: `pod/hami-overrequest created (gpumem: 999999 MiB)
Status: Pending — Reason: CardInsufficientMemory
Verify: kubectl describe pod -n hami-demo hami-overrequest`,
        cls: "t-warn"
      };
    }
    if (target === "demo-placement") {
      return {
        text: `==> Deploying 3 fractional pods (2000 MiB each)...
  hami-spread-0  Normal  FilteringSucceed  Selected kwok-gpu-a100-0 (GPU-a100-0, score 96)
  hami-spread-1  Normal  FilteringSucceed  Selected kwok-gpu-a100-1 (GPU-a100-1, score 96)
  hami-spread-2  Normal  FilteringSucceed  Selected kwok-gpu-h100-0 (GPU-h100-0, score 96)`,
        cls: "t-ok"
      };
    }

    // Lesson 1D Volcano
    if (target === "phase1d-up") {
      this.state.k8s.clusterUp = true;
      return {
        text: `==> Reconciling scale fleet against topology/small.json (5 nodes, 32 fake GPUs)...
  Pool a100: 2 nodes x 8 GPUs (NVIDIA-A100-SXM4-80GB)
  Pool h100: 1 node  x 8 GPUs (NVIDIA-H100-80GB-HBM3)
  Pool l40s: 2 nodes x 4 GPUs (NVIDIA-L40S)
Fleet ready.`,
        cls: "t-ok"
      };
    }
    if (target === "phase1d-volcano") {
      this.state.k8s.volcanoUp = true;
      return {
        text: `==> Installing Volcano v1.10.0 into volcano-system...
  volcano-admission-69947d8b7d-5b8sw     1/1  Running
  volcano-admission-init-xlbsf           0/1  Completed
  volcano-controllers-58c76fbdd7-txrzw   1/1  Running
  volcano-scheduler-58b5974944-rp46l     1/1  Running`,
        cls: "t-ok"
      };
    }
    if (target === "phase1d-demo") {
      if (!this.state.k8s.volcanoUp) return { text: `Error: Volcano not installed. Run 'make phase1d-volcano' first.`, cls: "t-err" };
      this.state.k8s.podGroups = [
        { name: "fit-gang", ns: "gpu-scale", queue: "research-queue", minMember: 4, running: 4, phase: "Running" },
        { name: "overflow-gang", ns: "gpu-scale", queue: "research-queue", minMember: 40, running: 0, phase: "Pending" }
      ];
      return {
        text: `==> Deploying Volcano Queue (research-queue) and gang PodGroups into gpu-scale...
  PodGroup/fit-gang       minMember=4   Running (4/4 bound atomically)
  PodGroup/overflow-gang  minMember=40  Pending (0/40 bound — gang holds all-or-none, preventing deadlock)
Verify: make phase1d-status`,
        cls: ""
      };
    }
    if (target === "phase1d-status") {
      this.state.ran.add("volcano:status");
      const rows = this.state.k8s.podGroups.length
        ? this.state.k8s.podGroups.map((pg) => `  ${pg.name.padEnd(18)} ${pg.queue.padEnd(16)} min=${String(pg.minMember).padEnd(4)} running=${String(pg.running).padEnd(4)} ${pg.phase}`).join("\n")
        : "  (no PodGroups deployed yet — run 'make phase1d-demo')";
      return {
        text: `Volcano Fleet & PodGroup Status (namespace: gpu-scale)
  PODGROUP           QUEUE            MIN      RUN          PHASE
${rows}`,
        cls: ""
      };
    }
    if (target === "phase1d-evidence") {
      this.state.ran.add("volcano:evidence");
      return { text: `==> Captured Volcano PodGroups, Queues, and node inventory into portfolio-lab/06-validation-reports/evidence/.`, cls: "t-ok" };
    }

    // Lesson 2 Slurm
    if (target === "phase3-up") {
      this.state.slurm.clusterUp = true;
      return {
        text: `==> Starting Slurm-in-Docker stack (mariadb, slurmdbd, slurmctld, node1, node2, login)...
  Bootstrapping slurmdbd account 'ai-factory' and QoS 'capped' (MaxTRESPerUser=gres/gpu=4)... OK
  node1: idle (8 CPUs, gres/gpu:8 fake devices)
  node2: idle (8 CPUs, gres/gpu:8 fake devices)`,
        cls: "t-ok"
      };
    }
    if (target === "phase3-demo") {
      this._bootSlurmDemo();
      return {
        text: `==> Submitting 4 Slurm GPU scenarios...
  1) 01-schedulable.sbatch       -> Submitted batch job 101 (RUNNING on node1, 1 GPU)
  2) 02-capacity-mismatch.sbatch -> sbatch: error: Batch job submission failed: Requested node configuration is not available (16 GPUs rejected upfront!)
  3) 03-qos-blocked.sbatch       -> Submitted batch job 102 (PENDING: QOSMaxGRESPerUser)
  4) 04-queue-pressure.sbatch    -> Submitted array job 103 (16 GPUs RUNNING, remainder PENDING: Resources)
Inspect with: sinfo -N -l  and  squeue -l`,
        cls: ""
      };
    }
    if (target === "phase3-drain") {
      this.state.ran.add("slurm:drained-node1");
      return {
        text: `==> Running Slurm node drain/resume drill on node1...
  1) scontrol update nodename=node1 state=drain reason="lab drill"  -> node1 state=drng
  2) Submitting test job -> routed cleanly to node2 (avoiding drained node1)
  3) scontrol update nodename=node1 state=resume                    -> node1 state=alloc/idle
Drill complete.`,
        cls: "t-ok"
      };
    }
    if (target === "phase3-evidence") {
      this.state.ran.add("slurm:evidence");
      return { text: `==> Saved sinfo, squeue, sacct, and QoS snapshots to portfolio-lab/06-validation-reports/evidence/.`, cls: "t-ok" };
    }
    if (target === "phase3-down") {
      this.state.slurm.clusterUp = false;
      this.state.slurm.jobs = [];
      return { text: `Stopped and removed Slurm containers & volumes.`, cls: "t-warn" };
    }

    // Lesson 3 Observability
    if (target === "phase4-up") {
      this.state.obs.stackUp = true;
      this.state.obs.dcgmReplicas = 1;
      this.state.obs.dcgmScenario = "normal";
      return {
        text: `==> Installing kube-prometheus-stack into namespace monitoring... OK
==> Deploying fake-dcgm-exporter into namespace gpu-observability... OK
==> Applying ServiceMonitor, PrometheusRule (6 alerts), and 2 [DESIGN] Grafana dashboards... OK
Endpoints (simulated):
  DCGM Exporter : localhost:9400/metrics
  Prometheus    : localhost:9090/api/v1/alerts`,
        cls: "t-ok"
      };
    }
    if (target === "phase4-break") {
      this.state.obs.stackUp = true;
      this.state.ran.add("obs:tripped-mem");
      this.state.ran.add("obs:tripped-xid");
      this.state.obs.dcgmScenario = "normal";
      return {
        text: `==> Running GPU Observability break-it drills...
  [Drill 1] Scaled fake-dcgm-exporter=0  -> DCGMExporterAbsent FIRING (runbook: dcgm-exporter-no-metrics.md) -> Restored
  [Drill 2] POST /scenario?name=mem-pressure -> GPUMemoryPressure FIRING (98% FB, runbook: gpu-memory-pressure.md)
  [Drill 3] POST /scenario?name=xid          -> GPUXidErrors FIRING (Xid 79, runbook: gpu-node-not-ready.md)
  [Reset]   POST /scenario?name=normal       -> Baseline restored (GPUAllocatedButIdle remains firing for L40S GPU 3).`,
        cls: "t-ok"
      };
    }
    if (target === "phase4-evidence") {
      this.state.ran.add("obs:evidence");
      return { text: `==> Captured Prometheus targets, rules, and firing alerts into portfolio-lab/06-validation-reports/evidence/.`, cls: "t-ok" };
    }

    // Lesson 4 Inference
    if (target === "phase5-serve-cpu") {
      this.state.inference.cpuUp = true;
      return { text: `==> Started Ollama-in-Docker ($0 CPU tier) serving tiny model on http://localhost:11434/v1.`, cls: "t-ok" };
    }
    if (target === "phase5-bench") {
      return {
        text: `Concurrency Sweep (CPU $0 harness — TTFT SLO = 1.00s):
  conc   ttft_p50   ttft_p95   tpot_p50   e2e_p99    tok/s   goodput%   err
     1      0.18s      0.21s      0.014s     1.09s    74.1     100.0%     0
     2      0.41s      0.82s      0.023s     2.28s    86.1     100.0%     0  <- usable capacity
     4      2.94s      4.52s      0.041s     7.14s    90.9      25.0%     0  <- past knee!
     8      7.80s     11.40s      0.079s    16.90s    91.4       0.0%     2
Takeaway: tok/s climbed 86 -> 91, but goodput collapsed to 25%. Capacity is conc=2.`,
        cls: ""
      };
    }
    if (target === "phase5-prefill") {
      return {
        text: `Prefill Sweep (growing input prompt, fixed 64 output tokens):
  in_tok   ttft_p50   ttft_p95   tpot_p50   gen
      64      0.16s      0.19s      0.015s   64
     256      0.48s      0.54s      0.015s   64
    1024      1.85s      2.02s      0.016s   64
Takeaway: TTFT scales with prompt length (prefill is compute-heavy); TPOT stays flat.`,
        cls: ""
      };
    }
    if (target === "phase5-decode") {
      return {
        text: `Decode Sweep (fixed prompt, growing output length):
  max_tok   gen   ttft_p50   tpot_p50   e2e_p95
       32    32      0.17s      0.015s     0.66s
      128   128      0.17s      0.015s     2.12s
      256   256      0.18s      0.016s     4.29s
Takeaway: e2e ~= ttft + tpot * gen. TPOT stays steady per output token.`,
        cls: ""
      };
    }
    if (target === "phase5-capacity") {
      return this._handleCapacityPlan("capacity-plan.py");
    }

    // Lesson 5 Lifecycle
    if (target === "phase6-drill") {
      this.state.ran.add("lc:drill");
      this.state.k8s.nodes = this.state.k8s.nodes.filter((n) => n.name !== "kwok-lifecycle-demo");
      return {
        text: `=== BCM-style lifecycle drill (generic K8s mechanisms, no real BCM) ===
STAGE 1 - PROVISION    : kwok-lifecycle-demo created (image=v1, lifecycle=provisioning, health-gate taint)
STAGE 2 - HEALTH-GATE  : health-check: node advertises 4 GPUs ... PASS -> lifecycle=in-service, taint removed
STAGE 3 - IN-SERVICE   : pod/workload-probe Scheduled & Running on kwok-lifecycle-demo
STAGE 4 - PATCH v1->v2 : cordoned & drained -> reimaged image-version=v2 -> re-gated -> reopened -> workload-probe Running
STAGE 5 - RETIRE       : cordoned, drained, node deleted cleanly.
Done. Full 5-stage lifecycle complete.`,
        cls: "t-ok"
      };
    }

    return { text: `make: *** No simulated rule for target '${target}'. Try 'make help'.`, cls: "t-err" };
  }

  _handleKubectl(cmd) {
    if (!this.state.k8s.clusterUp) {
      return { text: `The connection to the server 127.0.0.1:6443 was refused. Run 'make phase1-up' first.`, cls: "t-err" };
    }

    // kubectl get nodes
    if (/^kubectl\s+get\s+nodes?\b/.test(cmd)) {
      if (cmd.includes("gpu.product") || cmd.includes("gpu-pool")) this.state.ran.add("k8s:get-nodes-labels");
      if (cmd.includes("lifecycle") || cmd.includes("image-version")) this.state.ran.add("lc:get-nodes");
      const showLifecycle = cmd.includes("lifecycle") || cmd.includes("image-version");
      const hdr = showLifecycle
        ? "NAME                           STATUS   GPUS   LIFECYCLE      IMAGE-VERSION"
        : "NAME                           STATUS   GPUS   GPU.PRODUCT             GPU-POOL";
      const lines = this.state.k8s.nodes.map((n) => {
        if (showLifecycle) {
          return `${n.name.padEnd(30)} ${n.status.padEnd(8)} ${String(n.gpus).padEnd(6)} ${n.lifecycle.padEnd(14)} ${n.imgVer}`;
        }
        return `${n.name.padEnd(30)} ${n.status.padEnd(8)} ${String(n.gpus).padEnd(6)} ${n.product.padEnd(23)} ${n.pool}`;
      });
      return { text: [hdr, ...lines].join("\n"), cls: "" };
    }

    // kubectl get queues
    if (cmd.includes("queues.scheduling.run.ai")) {
      this.state.ran.add("kai:get-queues");
      if (!this.state.k8s.queues.length) return { text: `No resources found (run 'make queues' first).`, cls: "t-warn" };
      const hdr = "NAME             PARENT       DESERVED-GPU   LIMIT-GPU   ALLOCATED";
      const rows = this.state.k8s.queues.map((q) => `${q.name.padEnd(16)} ${q.parent.padEnd(12)} ${String(q.quota).padEnd(14)} ${String(q.limit).padEnd(11)} ${q.allocated}`);
      return { text: [hdr, ...rows].join("\n"), cls: "" };
    }

    // kubectl get pods
    if (/^kubectl\b.*\bget\s+pods?\b/.test(cmd)) {
      if (cmd.includes("kai-scheduler")) {
        this.state.ran.add("kai:pods");
        return {
          text: `NAME                                       READY   STATUS    RESTARTS   AGE
kai-scheduler-6f7b9c8d4-x9k2p              1/1     Running   0          4m
kai-admission-webhook-7c5f8b4d2-m8q1r      1/1     Running   0          4m
kai-queue-controller-5d9a7c6b1-z3v4w       1/1     Running   0          4m`,
          cls: ""
        };
      }
      if (cmd.includes("gpu-observability")) {
        return {
          text: `NAME                                  READY   STATUS    RESTARTS   AGE
fake-dcgm-exporter-5c9b8d7f6-4k2lm    ${this.state.obs.dcgmReplicas}/1     ${this.state.obs.dcgmReplicas ? "Running" : "Terminated"}   0          6m`,
          cls: ""
        };
      }
      const nsMatch = cmd.match(/-n\s+([a-z0-9-]+)/);
      const ns = nsMatch ? nsMatch[1] : "gpu-demo";
      const pods = this.state.k8s.pods.filter((p) => p.ns === ns);
      if (!pods.length) return { text: `No resources found in ${ns} namespace.`, cls: "t-warn" };
      const showQueue = cmd.includes("kai.scheduler/queue");
      const hdr = showQueue
        ? "NAME                    STATUS    NODE              GPUS   QUEUE"
        : "NAME                    STATUS    NODE              GPUS";
      const rows = pods.slice(0, 14).map((p) =>
        showQueue
          ? `${p.name.padEnd(23)} ${p.status.padEnd(9)} ${p.node.padEnd(17)} ${String(p.gpus).padEnd(6)} ${p.queue || "-"}`
          : `${p.name.padEnd(23)} ${p.status.padEnd(9)} ${p.node.padEnd(17)} ${p.gpus}`
      );
      if (pods.length > 14) {
        const runningCount = pods.filter((p) => p.status === "Running").length;
        const pendingCount = pods.filter((p) => p.status === "Pending").length;
        rows.push(`... (${pods.length} total pods in ${ns}: ${runningCount} Running, ${pendingCount} Pending)`);
      }
      return { text: [hdr, ...rows].join("\n"), cls: "" };
    }

    // kubectl describe pod
    if (/^kubectl\b.*\bdescribe\s+pod\b/.test(cmd)) {
      const tokens = cmd.split(/\s+/);
      const podName = tokens[tokens.length - 1];
      if (podName === "cuda-train-16gpu") this.state.ran.add("k8s:desc-16gpu");
      if (podName === "cuda-needs-b200") this.state.ran.add("k8s:desc-b200");
      if (podName === "hami-overrequest") this.state.ran.add("hami:desc-over");
      const pod = this.state.k8s.pods.find((p) => p.name === podName);
      if (!pod) return { text: `Error from server (NotFound): pods "${podName}" not found`, cls: "t-err" };
      return {
        text: `Name:         ${pod.name}
Namespace:    ${pod.ns}
Node:         ${pod.node}
Status:       ${pod.status}
Limits:       nvidia.com/gpu: ${pod.gpus}${pod.gpumem ? `\n              nvidia.com/gpumem: ${pod.gpumem} MiB\n              nvidia.com/gpucores: ${pod.gpucores}%` : ""}
Events:
  Type     Reason            From               Message
  ----     ------            ----               -------
  ${pod.status === "Running" ? "Normal " : "Warning"}  ${(pod.reason || "Scheduled").padEnd(16)}  scheduler          ${pod.msg || "Pod bound"}`,
        cls: pod.status === "Running" ? "" : "t-warn"
      };
    }

    // kubectl get events
    if (cmd.includes("get events")) {
      return {
        text: `LAST SEEN   TYPE      REASON             OBJECT                 MESSAGE
1m          Normal    Scheduled          pod/cuda-batch-small   Successfully assigned to kwok-gpu-a100-0
1m          Warning   FailedScheduling   pod/cuda-train-16gpu   0/6 nodes available: 5 Insufficient nvidia.com/gpu
1m          Warning   FailedScheduling   pod/cuda-needs-b200    0/6 nodes available: 6 node(s) didn't match Pod's node affinity/selector`,
        cls: ""
      };
    }

    // kubectl apply -f <file>
    if (cmd.includes("apply -f")) {
      const file = cmd.split("apply -f")[1].trim().split(/\s+/)[0];
      const content = this.state.files[file];
      if (!content) return { text: `error: the path "${file}" does not exist`, cls: "t-err" };

      // Check Lesson 1 selector fix
      if (file === "workloads/gpu-pod-pending-selector.yaml") {
        const m = content.match(/gpu-pool:\s*([a-z0-9_-]+)/);
        const pool = m ? m[1] : "b200";
        const valid = this.state.k8s.nodes.find((n) => n.pool === pool);
        const p = this.state.k8s.pods.find((x) => x.ns === "gpu-demo" && x.name === "cuda-needs-b200");
        if (p) {
          if (valid) {
            p.status = "Running";
            p.node = valid.name;
            p.pool = pool;
            p.reason = "Scheduled";
            p.msg = `Successfully assigned gpu-demo/cuda-needs-b200 to ${valid.name}`;
            return { text: `pod/cuda-needs-b200 configured\nScheduler: Bound to ${valid.name} (gpu-pool=${pool}) -> Running!`, cls: "t-ok" };
          }
          return { text: `pod/cuda-needs-b200 configured\nStill Pending: no nodes match gpu-pool=${pool} (try a100, h100, or l40s).`, cls: "t-warn" };
        }
      }

      // Check Lesson 1C HAMi fix
      if (file === "hami/02-overrequest-pending.yaml") {
        const m = content.match(/nvidia\.com\/gpumem:\s*["']?(\d+)["']?/);
        const mem = m ? parseInt(m[1], 10) : 999999;
        let p = this.state.k8s.pods.find((x) => x.ns === "hami-demo" && x.name === "hami-overrequest");
        if (!p) {
          p = { ns: "hami-demo", name: "hami-overrequest", gpus: 1, gpucores: 30 };
          this.state.k8s.pods.push(p);
        }
        p.gpumem = mem;
        if (mem > 0 && mem <= 81920) {
          p.status = "Running";
          p.node = "kwok-gpu-a100-1";
          p.reason = "FilteringSucceed";
          p.msg = `hami-scheduler placed pod (${mem} MiB) on kwok-gpu-a100-1`;
          return { text: `pod/hami-overrequest configured\nEvent: FilteringSucceed -> Running on kwok-gpu-a100-1 (${mem} MiB allocated)!`, cls: "t-ok" };
        }
        p.status = "Pending";
        p.node = "<none>";
        p.reason = "CardInsufficientMemory";
        return { text: `pod/hami-overrequest configured\nStill Pending: CardInsufficientMemory (${mem} MiB > max 81920 MiB).`, cls: "t-warn" };
      }

      // Check Lesson 1D Volcano fix
      if (file === "volcano/overflow-gang.yaml") {
        const m = content.match(/minMember:\s*(\d+)/);
        const minM = m ? parseInt(m[1], 10) : 40;
        let pg = this.state.k8s.podGroups.find((x) => x.name === "overflow-gang");
        if (!pg) {
          pg = { name: "overflow-gang", ns: "gpu-scale", queue: "research-queue" };
          this.state.k8s.podGroups.push(pg);
        }
        pg.minMember = minM;
        if (minM > 0 && minM <= 28) {
          pg.running = minM;
          pg.phase = "Running";
          return { text: `podgroup.scheduling.volcano.sh/overflow-gang configured\nVolcano admitted all ${minM}/${minM} members atomically -> Running!`, cls: "t-ok" };
        }
        pg.running = 0;
        pg.phase = "Pending";
        return { text: `podgroup.scheduling.volcano.sh/overflow-gang configured\nStill Pending: ${minM} exceeds remaining 28 fleet GPUs (gang holds all-or-none).`, cls: "t-warn" };
      }

      return { text: `Applied ${file} successfully.`, cls: "t-ok" };
    }

    // Lesson 5 Lifecycle kubectl label/taint/cordon/uncordon
    if (cmd.startsWith("kubectl label node ")) {
      const n = this.state.k8s.nodes.find((x) => cmd.includes(x.name));
      if (n && cmd.includes("in-service")) {
        n.lifecycle = "in-service";
        this.state.ran.add("lc:in-service");
        return { text: `node/${n.name} labeled (node.lab/lifecycle=in-service)`, cls: "t-ok" };
      }
      return { text: `Node label updated.`, cls: "t-ok" };
    }
    if (cmd.startsWith("kubectl taint node ")) {
      const n = this.state.k8s.nodes.find((x) => cmd.includes(x.name));
      if (n && cmd.includes("health-gate-")) {
        n.taints = n.taints.filter((t) => !t.includes("health-gate"));
        this.state.ran.add("lc:untaint");
        return { text: `node/${n.name} untainted (node.lab/health-gate removed)`, cls: "t-ok" };
      }
      return { text: `Node taint updated.`, cls: "t-ok" };
    }
    if (cmd.startsWith("kubectl cordon ")) {
      const n = this.state.k8s.nodes.find((x) => cmd.includes(x.name));
      if (n) {
        n.status = "Ready,SchedulingDisabled";
        return { text: `node/${n.name} cordoned`, cls: "t-warn" };
      }
      return { text: `Node not found.`, cls: "t-err" };
    }
    if (cmd.startsWith("kubectl uncordon ")) {
      const n = this.state.k8s.nodes.find((x) => cmd.includes(x.name));
      if (n) {
        n.status = "Ready";
        return { text: `node/${n.name} uncordoned`, cls: "t-ok" };
      }
      return { text: `Node not found.`, cls: "t-err" };
    }

    return { text: `kubectl executed: ${cmd}`, cls: "" };
  }

  _handleSlurm(cmd) {
    if (!this.state.slurm.clusterUp) {
      return { text: `slurm_load_jobs error: Unable to contact slurm controller. Run 'make phase3-up' first.`, cls: "t-err" };
    }
    if (cmd.startsWith("sinfo")) {
      this.state.ran.add("slurm:sinfo");
      const hdr = "NODELIST   PARTITION  STATE   CPUS   GRES    REASON";
      const rows = this.state.slurm.nodes.map((n) =>
        `${n.name.padEnd(10)} gpu*       ${n.state.padEnd(7)} ${String(n.cpus).padEnd(6)} ${n.gres.padEnd(7)} ${n.reason}`
      );
      return { text: [hdr, ...rows].join("\n"), cls: "" };
    }
    if (cmd.startsWith("squeue")) {
      this.state.ran.add("slurm:squeue");
      const hdr = "JOBID    PARTITION  NAME         USER        ST  GRES   NODELIST(REASON)";
      const rows = this.state.slurm.jobs.map((j) =>
        `${j.id.padEnd(8)} ${j.partition.padEnd(10)} ${j.name.padEnd(12)} ${j.user.padEnd(11)} ${j.state.padEnd(3)} ${j.gres.padEnd(6)} ${j.state === "R" ? j.nodes : `(${j.reason})`}`
      );
      return { text: [hdr, ...rows].join("\n"), cls: "" };
    }
    if (cmd.startsWith("scontrol show job")) {
      const id = cmd.split(/\s+/).pop();
      if (id === "102") this.state.ran.add("slurm:scontrol-102");
      const job = this.state.slurm.jobs.find((j) => j.id === id);
      if (!job) return { text: `slurm_load_jobs error: Invalid job id '${id}' (try 101 or 102)`, cls: "t-err" };
      return {
        text: `JobId=${job.id} JobName=${job.name}
   UserId=${job.user}(1001) Account=ai-factory QOS=${job.qos}
   JobState=${job.state === "R" ? "RUNNING" : "PENDING"} Reason=${job.reason}
   Partition=${job.partition} NodeList=${job.nodes}
   TresPerNode=${job.gres}`,
        cls: ""
      };
    }
    if (cmd.startsWith("scontrol update")) {
      const nodeM = cmd.match(/nodename=([a-z0-9_-]+)/i);
      const stateM = cmd.match(/state=([a-z]+)/i);
      const reasonM = cmd.match(/reason=["']?([^"']+)["']?/i);
      const node = this.state.slurm.nodes.find((n) => nodeM && n.name === nodeM[1]);
      if (!node || !stateM) {
        return { text: `Usage: scontrol update nodename=node1 state=drain reason="maintenance"  |  state=resume`, cls: "t-err" };
      }
      const st = stateM[1].toLowerCase();
      if (st === "drain") {
        node.state = "drng";
        node.reason = reasonM ? reasonM[1] : "admin drain";
        if (node.name === "node1") this.state.ran.add("slurm:drained-node1");
        return { text: `Updated ${node.name}: state=drng (draining; running jobs continue, new jobs route around ${node.name}).`, cls: "t-warn" };
      }
      if (st === "resume") {
        node.state = "alloc";
        node.reason = "none";
        return { text: `Updated ${node.name}: state=alloc (returned to active scheduling).`, cls: "t-ok" };
      }
      return { text: `Unsupported state '${st}' in simulator (use drain or resume).`, cls: "t-err" };
    }
    if (cmd.startsWith("sacct")) {
      this.state.ran.add("slurm:sacct");
      const hdr = "JobID      JobName          User       State      ExitCode  Elapsed   AllocTRES";
      const rows = this.state.slurm.sacct.map((r) =>
        `${r.id.padEnd(10)} ${r.name.padEnd(16)} ${r.user.padEnd(10)} ${r.state.padEnd(10)} ${r.exit.padEnd(9)} ${r.elapsed.padEnd(9)} gres/${r.gres}`
      );
      return { text: [hdr, ...rows].join("\n"), cls: "" };
    }
    return { text: `Executed Slurm command: ${cmd}`, cls: "" };
  }

  _handleCurl(cmd) {
    // DCGM scenario switch
    if (cmd.includes("9400/scenario")) {
      const m = cmd.match(/name=([a-z-]+)/);
      const sc = m ? m[1] : "normal";
      if (!["normal", "mem-pressure", "thermal", "xid"].includes(sc)) {
        return { text: `Unknown DCGM scenario '${sc}'. Valid: normal, mem-pressure, thermal, xid`, cls: "t-err" };
      }
      this.state.obs.dcgmScenario = sc;
      if (sc === "mem-pressure") this.state.ran.add("obs:tripped-mem");
      if (sc === "xid") this.state.ran.add("obs:tripped-xid");
      return { text: `{"exporter":"fake-dcgm-exporter","scenario":"${sc}","status":"applied"}`, cls: sc === "normal" ? "t-ok" : "t-warn" };
    }

    // DCGM metrics
    if (cmd.includes("9400/metrics")) {
      this.state.ran.add("obs:dcgm-metrics");
      const fb0 = this.state.obs.dcgmScenario === "mem-pressure" ? 80450 : 41200;
      const xid1 = this.state.obs.dcgmScenario === "xid" ? 79 : 0;
      const temp2 = this.state.obs.dcgmScenario === "thermal" ? 92 : 61;
      const all = [
        `DCGM_FI_PROF_SM_ACTIVE{gpu="0",modelName="NVIDIA A100-SXM4-80GB",Hostname="fake-gpu-host"} 0.87`,
        `DCGM_FI_PROF_SM_ACTIVE{gpu="1",modelName="NVIDIA A100-SXM4-80GB",Hostname="fake-gpu-host"} 0.83`,
        `DCGM_FI_PROF_SM_ACTIVE{gpu="2",modelName="NVIDIA H100 80GB HBM3",Hostname="fake-gpu-host"} 0.64`,
        `DCGM_FI_PROF_SM_ACTIVE{gpu="3",modelName="NVIDIA L40S",Hostname="fake-gpu-host"} 0.01  # <-- idle money-fire!`,
        `DCGM_FI_DEV_FB_USED{gpu="0",modelName="NVIDIA A100-SXM4-80GB"} ${fb0}`,
        `DCGM_FI_DEV_FB_USED{gpu="3",modelName="NVIDIA L40S"} 18432`,
        `DCGM_FI_DEV_GPU_TEMP{gpu="2",modelName="NVIDIA H100 80GB HBM3"} ${temp2}`,
        `DCGM_FI_DEV_XID_ERRORS{gpu="1",modelName="NVIDIA A100-SXM4-80GB"} ${xid1}`
      ];
      if (cmd.includes("grep")) {
        const pat = cmd.split("grep")[1].trim().replace(/['"-E\s]+/g, "");
        return { text: all.filter((l) => l.includes(pat)).join("\n"), cls: "" };
      }
      return { text: all.join("\n"), cls: "" };
    }

    // vLLM scenario switch
    if (cmd.includes("8000/scenario")) {
      const m = cmd.match(/name=([a-z-]+)/);
      const sc = m ? m[1] : "normal";
      this.state.obs.vllmScenario = sc;
      if (sc === "saturation") this.state.ran.add("vllm:sat");
      return { text: `{"exporter":"fake-vllm-exporter","scenario":"${sc}","status":"applied"}`, cls: sc === "normal" ? "t-ok" : "t-warn" };
    }

    // vLLM metrics
    if (cmd.includes("8000/metrics")) {
      this.state.ran.add("vllm:metrics");
      const sat = this.state.obs.vllmScenario === "saturation";
      return {
        text: `vllm:num_requests_running{model_name="Qwen/Qwen2.5-7B-Instruct"} ${sat ? 32 : 6}
vllm:num_requests_waiting{model_name="Qwen/Qwen2.5-7B-Instruct"} ${sat ? 92 : 0}
vllm:gpu_cache_usage_perc{model_name="Qwen/Qwen2.5-7B-Instruct"} ${sat ? 0.98 : 0.35}
vllm:generation_tokens_total{model_name="Qwen/Qwen2.5-7B-Instruct"} ${sat ? 14820 : 2911}
vllm:num_preemptions_total{model_name="Qwen/Qwen2.5-7B-Instruct"} ${sat ? 14 : 0}
vllm:time_to_first_token_seconds_bucket{model_name="Qwen/Qwen2.5-7B-Instruct",le="1.0"} ${sat ? 12 : 98}`,
        cls: sat ? "t-warn" : ""
      };
    }

    // Prometheus alerts
    if (cmd.includes("9090/api/v1/alerts")) {
      this.state.ran.add("obs:alerts");
      const alerts = this.getActiveAlerts();
      const hdr = `Prometheus Active Alerts (${alerts.length} firing):`;
      const rows = alerts.map((a) => `  [${a.state}] ${a.name.padEnd(26)} (${a.sev.padEnd(8)}) ${a.summary}\n           runbook: ${a.runbook}`);
      return { text: [hdr, ...rows].join("\n"), cls: alerts.some((a) => a.sev === "critical") ? "t-err" : "t-warn" };
    }

    return { text: `curl: simulated endpoint not mocked. Supported: :9400 (DCGM), :8000 (vLLM), :9090/api/v1/alerts.`, cls: "t-warn" };
  }

  _handleKvCalc(cmd) {
    const getArg = (flag, def) => {
      const m = cmd.match(new RegExp(`${flag}\\s+([0-9.a-zA-Z]+)`));
      return m ? m[1] : def;
    };
    const dtypeMap = { fp32: 4, fp16: 2, bf16: 2, fp8: 1, int8: 1, int4: 0.5 };
    const layers = parseInt(getArg("--layers", "28"), 10);
    const kvHeads = parseInt(getArg("--kv-heads", "4"), 10);
    const headDim = parseInt(getArg("--head-dim", "128"), 10);
    const dtype = getArg("--dtype", "fp16");
    const paramsB = parseFloat(getArg("--params-b", "7"));
    const wDtype = getArg("--weight-dtype", "fp16");
    const gpuMem = parseFloat(getArg("--gpu-mem-gib", "48"));
    const overhead = parseFloat(getArg("--overhead-gib", "2"));
    const ctx = parseInt(getArg("--context", "4096"), 10);
    if (ctx === 8192) this.state.ran.add("kv:8192");

    const GiB = 1024 ** 3;
    const MiB = 1024 ** 2;
    const elem = dtypeMap[dtype] || 2;
    const wElem = dtypeMap[wDtype] || 2;
    const perTok = 2 * layers * kvHeads * headDim * elem;
    const perReq = perTok * ctx;
    const weightsGiB = (paramsB * 1e9 * wElem) / GiB;
    const freeGiB = gpuMem - weightsGiB - overhead;
    if (freeGiB <= 0) {
      return { text: `Weights (${weightsGiB.toFixed(2)} GiB) + overhead (${overhead} GiB) exceed GPU VRAM (${gpuMem} GiB)!`, cls: "t-err" };
    }
    const maxConc = Math.floor((freeGiB * GiB) / perReq);
    return {
      text: `KV cache calculator (matches portfolio-lab/04-inference-serving/kv-cache/kv-calc.py)
--------------------------------------------------------------------
Model      : ${layers} layers, ${kvHeads} KV heads, head_dim ${headDim}, KV dtype ${dtype} (${elem} B)
Weights    : ~${paramsB}B params @ ${wDtype} -> ${weightsGiB.toFixed(2)} GiB
GPU memory : ${gpuMem} GiB (reserve ${overhead} GiB overhead)
Free for KV: ${freeGiB.toFixed(2)} GiB

KV per token   : 2 x ${layers} x ${kvHeads} x ${headDim} x ${elem} B = ${perTok.toLocaleString()} B (${(perTok / MiB).toFixed(4)} MiB/tok)
KV per request : ${(perReq / MiB).toFixed(1)} MiB @ ${ctx.toLocaleString()} tokens
Max concurrent : ~${maxConc} requests @ ${ctx.toLocaleString()} context`,
      cls: "t-ok"
    };
  }

  _handleCapacityPlan(cmd) {
    const getArg = (flag, def) => {
      const m = cmd.match(new RegExp(`${flag}\\s+([0-9.]+)`));
      return m ? parseFloat(m[1]) : def;
    };
    const target = getArg("--target-tokens-per-s", 2000);
    const repTps = getArg("--replica-tokens-per-s", 550);
    const repConc = getArg("--replica-concurrency", 8);
    const lam = getArg("--arrival-rate", 20);
    const lat = getArg("--mean-latency-s", 1.5);
    const price = getArg("--price-per-hour", 1.2);

    const inFlight = lam * lat;
    const repForConc = Math.ceil(inFlight / Math.max(repConc, 1));
    const repForTps = Math.ceil(target / repTps);
    const replicas = Math.max(repForConc, repForTps);
    const served = replicas * repTps;
    const cost1m = (replicas * price) / ((served * 3600) / 1e6);

    return {
      text: `Little's Law & Fleet Capacity Planner
-------------------------------------
Little's Law : N = ${lam.toFixed(1)} req/s * ${lat.toFixed(2)}s = ${inFlight.toFixed(1)} in-flight -> >= ${repForConc} replicas for concurrency
Throughput   : ceil(${target} / ${repTps}) = ${repForTps} replicas
Provision    : ${replicas} replicas (serves ${served.toFixed(0)} tok/s)
Unit Cost    : $${cost1m.toFixed(3)} per 1M output tokens (${replicas} x $${price.toFixed(2)}/h)`,
      cls: "t-ok"
    };
  }
};
