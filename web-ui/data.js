/* ==========================================================================
   AI Factory Operations Lab — Structured Curriculum, Labs, Quizzes & Runbooks
   100% English content faithful to ai-factory-ops-lab (Simulation vs Real GPU)
   ========================================================================== */

window.AIF_DATA = (() => {
  const TRACKS = [
    {
      id: "k8s",
      num: 1,
      name: "Kubernetes GPU Scheduling",
      short: "K8s GPU Scheduling",
      weight: 35,
      color: "var(--d1)",
      desc: "Default kube-scheduler GPU pools, KAI hierarchical queues, HAMi fractional sharing, and Volcano fleet-scale gang scheduling."
    },
    {
      id: "slurm",
      num: 2,
      name: "HPC & Slurm GPU Platform",
      short: "Slurm GPU Platform",
      weight: 15,
      color: "var(--d2)",
      desc: "Slurm-in-Docker with fake GRES/TRES accounting, QoS caps, pending reason triage, and node drain/resume maintenance drills."
    },
    {
      id: "obs",
      num: 3,
      name: "GPU & Inference Observability",
      short: "Observability & Alerts",
      weight: 20,
      color: "var(--d3)",
      desc: "Prometheus & Grafana over synthetic DCGM and vLLM metrics, SM_ACTIVE vs GPU_UTIL, idle GPU detection, and runbook-backed alert drills."
    },
    {
      id: "inf",
      num: 4,
      name: "Inference, Lifecycle & Capstone",
      short: "Inference & Lifecycle",
      weight: 30,
      color: "var(--d4)",
      desc: "LLM serving latency vs throughput trade-offs, KV cache sizing, Little's Law capacity planning, BCM-style lifecycle, and real-GPU capstone."
    }
  ];

  const LESSONS = [
    {
      id: "0",
      code: "Lesson 0",
      track: "k8s",
      title: "Orientation & Toolchain Setup",
      subtitle: "Install local prerequisites and verify your laptop is ready for $0 control-plane simulation.",
      mode: "sim",
      modeLabel: "Setup · $0",
      gpuRequired: "No",
      duration: "10 min",
      makefileLoop: "make check && make help",
      objectives: [
        "Verify Docker, kind, kubectl, helm, kwok, and jq are installed before launching labs.",
        "Understand the Makefile command index mapping lab phases to automation scripts.",
        "Distinguish Simulation Mode (control-plane behavior on a laptop) from Real GPU Mode (Lesson 6 capstone)."
      ],
      bigIdea: "Most GPU platform engineering work is control-plane logic: scheduling, queueing, fractional placement decisions, alert design, and capacity math. You can learn and test all of that for $0 on a laptop, then spend $5–10 once in Lesson 6 to prove the hardware-specific runtime path.",
      keyPoints: [
        "<code>make check</code> executes <code>scripts/check-prereqs.sh</code> so missing CLI tools fail loudly up front.",
        "<code>make help</code> prints the live command map for every lab phase in the repository.",
        "Every lesson follows the same loop: <strong>Build → Break → Diagnose → Capture Evidence → Tear Down</strong>.",
        "A lesson is only truly complete when real output is captured under <code>portfolio-lab/06-validation-reports/</code>."
      ],
      architectureDiagram: `Laptop (macOS / Linux / WSL2) — $0 Simulation Tier
├── Docker Desktop / OrbStack
├── kind (real Kubernetes control plane)
│   ├── KWOK (fake GPU node objects, zero kubelet overhead)
│   ├── fake-gpu-operator (advertises nvidia.com/gpu + synthetic DCGM_FI_*)
│   ├── KAI Scheduler / HAMi / Volcano (scheduling exercises)
│   └── kube-prometheus-stack (Prometheus + Grafana + Alertmanager)
├── Slurm-in-Docker (slurmctld + slurmdbd + MariaDB + 2x slurmd fake GRES)
└── CPU Inference Harness + kv-calc.py + capacity-plan.py`,
      proved: [
        "Local environment readiness for all $0 simulation labs (Lessons 1–5).",
        "Reproducible Makefile entrypoints for building and tearing down lab stacks."
      ],
      notProved: [
        "NVIDIA host driver or Container Toolkit presence (only required on the Lesson 6 GPU VM).",
        "CUDA execution or hardware performance."
      ],
      handsOnSteps: [
        {
          title: "Verify local prerequisites",
          desc: "Run the repository prerequisite checker to confirm docker, kind, kubectl, helm, kwok, and jq are available.",
          cmd: "make check",
          expected: "All required tools report [OK] with detected versions.",
          why: "Catching a missing binary up front avoids half-created clusters later."
        },
        {
          title: "Inspect the course Makefile map",
          desc: "Print all available lab targets from the repository root.",
          cmd: "make help",
          expected: "Displays phase1-*, phase1d-*, phase3-*, phase4-*, phase5-*, phase6-drill, docs-serve, and web-ui targets.",
          why: "Historical phaseN target names stay stable across lesson renumbering; make help is the canonical index."
        },
        {
          title: "Check simulated cluster status",
          desc: "Inspect the current state of the interactive lab workspace.",
          cmd: "status",
          expected: "Shows current K8s fleet, Slurm cluster, Observability stack, and Inference server states.",
          why: "Helps you keep track of active components while practicing."
        }
      ],
      relatedRunbooks: ["gpu-capacity-planning"]
    },
    {
      id: "1",
      code: "Lesson 1",
      track: "k8s",
      title: "Kubernetes GPU Scheduling",
      subtitle: "Build a heterogeneous 5-node / 32-GPU fake fleet and diagnose canonical Pending GPU pod failures.",
      mode: "sim",
      modeLabel: "Simulation · $0",
      gpuRequired: "No",
      duration: "25 min",
      makefileLoop: "make phase1-up && make phase1-demo && make phase1-evidence && make phase1-down",
      objectives: [
        "Explain why nvidia.com/gpu is an integer extended resource to the default kube-scheduler.",
        "Model a heterogeneous fleet (2× A100 8-GPU, 1× H100 8-GPU, 2× L40S 4-GPU = 32 GPUs) with labels and taints.",
        "Distinguish capacity mismatch (Insufficient nvidia.com/gpu) from fleet/selector mismatch (node affinity/selector).",
        "Reproduce queue pressure (40 pods competing for 32 GPUs) and capture kubectl evidence."
      ],
      bigIdea: "The default Kubernetes scheduler never talks to physical silicon. It compares integer requests against node allocatable counts. KWOK creates lightweight fake API nodes while run.ai's fake-gpu-operator advertises nvidia.com/gpu and emits synthetic DCGM metrics—exercising the exact same scheduler code path as production.",
      keyPoints: [
        "Simulated fleet pools: <code>a100</code> (2 nodes × 8 GPUs), <code>h100</code> (1 node × 8 GPUs), <code>l40s</code> (2 nodes × 4 GPUs) = <strong>32 GPUs</strong>.",
        "<code>cuda-batch-small</code> requests 1 GPU on pool <code>a100</code> → schedules and runs immediately.",
        "<code>cuda-train-16gpu</code> requests 16 GPUs in one pod → stays Pending with <code>Insufficient nvidia.com/gpu</code> (max node has 8).",
        "<code>cuda-needs-b200</code> selects <code>gpu-pool: b200</code> → stays Pending with <code>node(s) didn't match Pod's node affinity/selector</code>.",
        "<code>queue-pressure</code> Deployment requests 40 × 1 GPU replicas → ~32 Running, remainder Pending."
      ],
      architectureDiagram: `kind control plane (real kube-scheduler)
 ├── kwok-gpu-a100-0  [8x NVIDIA-A100-SXM4-80GB]  gpu-pool=a100
 ├── kwok-gpu-a100-1  [8x NVIDIA-A100-SXM4-80GB]  gpu-pool=a100
 ├── kwok-gpu-h100-0  [8x NVIDIA-H100-80GB-HBM3]  gpu-pool=h100
 ├── kwok-gpu-l40s-0  [4x NVIDIA-L40S]            gpu-pool=l40s
 └── kwok-gpu-l40s-1  [4x NVIDIA-L40S]            gpu-pool=l40s`,
      proved: [
        "GPU-aware scheduling and pool placement across heterogeneous A100/H100/L40S nodes.",
        "Pending-pod root-cause triage (Insufficient GPU vs nodeSelector mismatch).",
        "Capacity contention / queue pressure when demand exceeds 32 GPUs."
      ],
      notProved: [
        "CUDA kernel execution, driver loading, or container toolkit injection.",
        "NCCL, NVLink/NVSwitch topology, MIG, or real VRAM exhaustion."
      ],
      handsOnSteps: [
        {
          title: "Stand up the 32-GPU fake fleet",
          desc: "Create the kind cluster, install KWOK + fake-gpu-operator, and stamp out the 5 heterogeneous GPU nodes.",
          cmd: "make phase1-up",
          expected: "5 kwok-gpu-* nodes join with 32 total nvidia.com/gpu advertised.",
          why: "KWOK provides fake node lifecycle; fake-gpu-operator advertises GPU resources and GFD product labels."
        },
        {
          title: "Inspect GPU node pools and labels",
          desc: "List nodes showing NVIDIA product labels and custom gpu-pool assignments.",
          cmd: "kubectl get nodes -L nvidia.com/gpu.product -L gpu-pool",
          expected: "Shows a100 (2), h100 (1), and l40s (2) nodes in Ready state.",
          why: "Real clusters use GPU Feature Discovery (GFD) labels to route workloads to matching silicon."
        },
        {
          title: "Deploy the four scheduling scenarios",
          desc: "Apply schedulable, 16-GPU capacity mismatch, b200 selector mismatch, and 40-replica queue-pressure workloads.",
          cmd: "make phase1-demo",
          expected: "cuda-batch-small Running; cuda-train-16gpu & cuda-needs-b200 Pending; queue-pressure partially Running.",
          why: "Deliberately breaking scheduling lets you practice reading scheduler events before a real incident."
        },
        {
          title: "Diagnose capacity mismatch (cuda-train-16gpu)",
          desc: "Inspect pod events to see why the 16-GPU single-pod request cannot bind.",
          cmd: "kubectl describe pod -n gpu-demo cuda-train-16gpu",
          expected: "FailedScheduling: 0/6 nodes are available: 5 Insufficient nvidia.com/gpu.",
          why: "No single node exposes 16 GPUs; a multi-node distributed job is required instead of one 16-GPU pod."
        },
        {
          title: "Diagnose fleet/selector mismatch (cuda-needs-b200)",
          desc: "Inspect pod events to contrast selector failure against capacity failure.",
          cmd: "kubectl describe pod -n gpu-demo cuda-needs-b200",
          expected: "FailedScheduling: node(s) didn't match Pod's node affinity/selector.",
          why: "Same symptom (Pending), completely different root cause: no node has label gpu-pool=b200."
        },
        {
          title: "Capture validation evidence",
          desc: "Snapshot node, pod, and event state into the lab notebook directory.",
          cmd: "make phase1-evidence",
          expected: "Writes timestamped evidence snapshot under portfolio-lab/06-validation-reports/evidence/.",
          why: "Operational proof requires captured artifacts, not memory."
        }
      ],
      relatedRunbooks: ["device-plugin-not-advertising-gpus", "gpu-node-not-ready", "gpu-capacity-planning"]
    },
    {
      id: "1B",
      code: "Lesson 1B",
      track: "k8s",
      title: "Queue-Based Scheduling — KAI Scheduler",
      subtitle: "Solve default-scheduler queue chaos with hierarchical queues, guaranteed quotas, borrowing, reclaim, and gang policy.",
      mode: "sim",
      modeLabel: "Simulation · $0",
      gpuRequired: "No",
      duration: "25 min",
      makefileLoop: "(cd portfolio-lab/01-k8s-gpu-platform/kai-scheduler && make up && make queues && make demo-quota)",
      objectives: [
        "Explain why default kube-scheduler cannot enforce multi-team GPU fairness or prevent gang deadlocks.",
        "Configure a parent queue (ai-factory) with leaf team queues (team-research, team-prod, quota 8 each).",
        "Verify per-queue quota enforcement via schedulerName: kai-scheduler and kai.scheduler/queue labels.",
        "Understand borrowing, reclaim, and gang scheduling concepts—and their exact simulation limits on KWOK."
      ],
      bigIdea: "When 40 pods compete for 32 GPUs under default kube-scheduler, whoever submits fastest wins and distributed jobs deadlock holding partial GPUs. KAI Scheduler adds hierarchical queues, guaranteed quotas, over-quota borrowing/reclaim, and PodGroup gang admission.",
      keyPoints: [
        "KAI requires GPU-operator topology (not bare KWOK integers), which is why it reuses Lesson 1's <code>fake-gpu-operator</code> fleet.",
        "Pods join a queue via <code>schedulerName: kai-scheduler</code> and label <code>kai.scheduler/queue: team-prod</code>.",
        "<strong>Exercise A (Validated):</strong> <code>team-research</code> (8 pods) + <code>team-prod</code> (8 pods) both hit 8/8 Running under quota.",
        "<strong>Exercises B/C/D (Concept + Sim limits):</strong> Over-quota borrowing, reclaim preemption, and batch-job gang hold have documented KWOK limitations—never claim KWOK proved runtime reclaim."
      ],
      architectureDiagram: `Parent Queue: ai-factory (cluster pool: 32 GPUs)
 ├── Leaf Queue: team-research   (deservedQuota: 8 GPUs)
 ├── Leaf Queue: team-prod       (deservedQuota: 8 GPUs)
 └── Leaf Queue: gang-demo       (batch-min-member: 10, all-or-none)`,
      proved: [
        "KAI Scheduler installation and webhook routing on the fake-gpu-operator fleet.",
        "Hierarchical queue CRD creation and per-team GPU quota enforcement (Exercise A)."
      ],
      notProved: [
        "Production multi-tenant over-quota borrowing/reclaim preemption cycles.",
        "KWOK Job gang-hold persistence (KWOK completes batch Job pods immediately)."
      ],
      handsOnSteps: [
        {
          title: "Install KAI Scheduler on the shared fleet",
          desc: "Ensure the Lesson 1 fake fleet is up and deploy KAI Scheduler components.",
          cmd: "make kai-up",
          expected: "kai-scheduler pods Running in namespace kai-scheduler.",
          why: "KAI reads GPU topology from fake-gpu-operator to compute queue capacity."
        },
        {
          title: "Create hierarchical queues",
          desc: "Apply manifests/queues.yaml defining ai-factory, team-research, team-prod, and gang-demo.",
          cmd: "make queues",
          expected: "Queues ai-factory, team-research, team-prod, and gang-demo created.",
          why: "Queues are the primary governance primitive for multi-team GPU allocation."
        },
        {
          title: "Inspect KAI queues",
          desc: "List Queue custom resources and verify quotas.",
          cmd: "kubectl get queues.scheduling.run.ai",
          expected: "Shows ai-factory parent and team-research/team-prod with 8 GPU deserved quota.",
          why: "Confirms the scheduler controller reconciled the hierarchy."
        },
        {
          title: "Run Exercise A — Quota enforcement",
          desc: "Submit 8 pods to team-research and 8 pods to team-prod.",
          cmd: "make demo-quota",
          expected: "Both team-research and team-prod reach 8 Running, 0 Pending.",
          why: "Proves KAI webhook routing and per-queue quota accounting end-to-end."
        },
        {
          title: "Inspect queue-labelled pods",
          desc: "Verify pods in kai-demo bound through KAI with their queue labels.",
          cmd: "kubectl get pods -n kai-demo -L kai.scheduler/queue -o wide",
          expected: "16 Running pods cleanly tagged by team-research and team-prod.",
          why: "Operational verification confirms schedulerName and queue binding."
        }
      ],
      relatedRunbooks: ["kai-scheduler-queue-starvation", "gpu-capacity-planning"]
    },
    {
      id: "1C",
      code: "Lesson 1C",
      track: "k8s",
      title: "GPU Sharing & Fractional GPUs — HAMi",
      subtitle: "Compare Time-Slicing, MPS, MIG, and HAMi; validate fractional scheduling decisions without a GPU.",
      mode: "sim",
      modeLabel: "Sim + Real Split",
      gpuRequired: "No (Isolation in L6)",
      duration: "25 min",
      makefileLoop: "(cd portfolio-lab/01-k8s-gpu-platform/hami/hami-scheduling-sim && make up && make demo-fractional)",
      objectives: [
        "Compare Time-Slicing, MPS, MIG, and HAMi across memory isolation, compute isolation, and hardware requirements.",
        "Trace HAMi's pipeline: mutating webhook → hami-scheduler → hami-device-plugin → HAMi-core (libvgpu.so).",
        "Prove fractional scheduling decisions (gpumem / gpucores placement and CardInsufficientMemory rejection) on fake GPUs.",
        "Articulate the strict boundary between scheduling arithmetic (simulation) and CUDA malloc enforcement (Lesson 6 real GPU)."
      ],
      bigIdea: "Whole-GPU scheduling wastes expensive silicon when an inference pod only needs 3 GB of an 80 GB card. HAMi splits the problem cleanly into two halves: ① Scheduling decision (bin-packing gpumem/gpucores numbers, testable for free) and ② Runtime enforcement (HAMi-core intercepting CUDA API calls, proved on a real GPU in Lesson 6).",
      keyPoints: [
        "<strong>Time-slicing:</strong> No memory or compute isolation; one OOM kills neighbors.",
        "<strong>MPS:</strong> Shared CUDA daemon; partial compute limits, weak fault isolation.",
        "<strong>MIG:</strong> Hardware-enforced memory & compute partitioning, but requires A100/H100/B200 (NOT L4/L40S/A6000).",
        "<strong>HAMi:</strong> Software CUDA-API memory enforcement via <code>libvgpu.so</code>; works on affordable GPUs too (and adopted by KAI Scheduler).",
        "Fractional resources: <code>nvidia.com/gpu: 1</code>, <code>nvidia.com/gpumem: 3000</code> (MiB), <code>nvidia.com/gpucores: 30</code> (%)."
      ],
      architectureDiagram: `Pod requests nvidia.com/gpu: 1, gpumem: 3000, gpucores: 30
  └─▶ HAMi Mutating Webhook (sets schedulerName: hami-scheduler)
       └─▶ hami-scheduler (scores hami.io/node-nvidia-register devmem/devcore)
            ├─ Fits?    ─▶ FilteringSucceed + hami.io/vgpu-devices-allocated
            └─ Too big? ─▶ Pending (CardInsufficientMemory)
                 └─▶ [Real GPU Only] HAMi-core (libvgpu.so) enforces CUDA cap`,
      proved: [
        "HAMi mutating webhook routing and scheduler filter/score arithmetic.",
        "Fractional pod placement (FilteringSucceed) and over-request rejection (CardInsufficientMemory)."
      ],
      notProved: [
        "Multi-pod co-resident sharing on one physical GPU (mock plugin cannot release hami.io/mutex.lock).",
        "In-container virtualized nvidia-smi or CUDA OOM enforcement at slice limit (proved in Lesson 6 Part B)."
      ],
      handsOnSteps: [
        {
          title: "Verify HAMi node registration annotation",
          desc: "Check that nodes advertise nvidia.com/gpu and carry the hami.io/node-nvidia-register annotation.",
          cmd: "make hami-verify",
          expected: "Shows nodes registered with devmem (e.g. 16384 MiB / 81920 MiB) and devcore=100.",
          why: "Without node registration, hami-scheduler rejects nodes as unregistered."
        },
        {
          title: "Exercise 1 — Schedule a fractional slice",
          desc: "Submit a pod requesting 3000 MiB GPU memory and 30% compute cores.",
          cmd: "make demo-fractional",
          expected: "Pod placed with FilteringSucceed event and hami.io/vgpu-devices-allocated annotation.",
          why: "Demonstrates fractional resource arithmetic beyond whole integers."
        },
        {
          title: "Exercise 2 — Reject an impossible memory slice",
          desc: "Submit a pod asking for gpumem: 999999 (~976 GiB), exceeding every GPU.",
          cmd: "make demo-pending",
          expected: "Pod stays Pending with reason CardInsufficientMemory.",
          why: "Clean, deterministic proof of per-device memory bookkeeping in the scheduler."
        },
        {
          title: "Exercise 3 — Observe placement spread",
          desc: "Deploy three fractional pods and inspect hami-scheduler FilteringSucceed events.",
          cmd: "make demo-placement",
          expected: "Prints per-pod FilteringSucceed decisions and chosen device UUIDs.",
          why: "Shows how the scheduler scores and selects specific devices per pod."
        }
      ],
      relatedRunbooks: ["hami-troubleshooting", "cuda-visible-devices-debugging", "gpu-memory-pressure"]
    },
    {
      id: "1D",
      code: "Lesson 1D",
      track: "k8s",
      title: "GPU Fleet Scale Simulation — Volcano",
      subtitle: "Generate topology-driven fake GPU fleets and validate Volcano Queue and PodGroup all-or-nothing gang scheduling.",
      mode: "sim",
      modeLabel: "Simulation · $0",
      gpuRequired: "No",
      duration: "25 min",
      makefileLoop: "make phase1d-up && make phase1d-volcano && make phase1d-demo && make phase1d-evidence && make phase1d-down",
      objectives: [
        "Generate a heterogeneous fake GPU fleet directly from topology JSON (small.json, medium.json, large-1k.json).",
        "Install Volcano scheduler and explicitly route workloads with schedulerName: volcano.",
        "Use Volcano Queue and PodGroup objects to prove all-or-nothing gang admission (fit-gang vs overflow-gang).",
        "Reconcile stale fake nodes when switching topologies so overflow tests remain valid."
      ],
      bigIdea: "Volcano excels at batch/HPC gang scheduling at fleet scale. By pairing topology-generated KWOK fleets with Volcano PodGroups, you can test whether a distributed training job fits or holds atomically—answering 'where would this job land?' across hundreds of simulated nodes for $0.",
      keyPoints: [
        "Topology profiles: <code>small.json</code> (5 nodes / 32 GPUs), <code>medium.json</code> (160 nodes), <code>large-1k.json</code> (1,000-node template).",
        "<code>fit-gang</code> fits within the fleet → Volcano admits all pods together (PodGroup <code>Running</code>).",
        "<code>overflow-gang</code> asks for more GPUs than remain → Volcano holds the <strong>entire</strong> gang Pending (zero partial allocation, preventing deadlock).",
        "Switching from a larger topology to <code>small.json</code> automatically cleans stale <code>scale-sim</code> nodes so overflow tests don't silently pass."
      ],
      architectureDiagram: `topology/small.json (or medium.json / large-1k.json)
  └─▶ KWOK + fake-gpu-operator Fleet
       └─▶ Volcano Scheduler (volcano-system)
            ├── Queue: research-queue
            ├── PodGroup: fit-gang      (minMember=4)  ─▶ Running (all 4 bound)
            └── PodGroup: overflow-gang (minMember=40) ─▶ Pending (0/40 bound, no deadlock)`,
      proved: [
        "Topology-driven scale fleet generation and stale-node reconciliation.",
        "Volcano scheduler handoff, Queue capacity boundaries, and PodGroup gang all-or-nothing admission."
      ],
      notProved: [
        "NCCL all-reduce bandwidth, InfiniBand/RoCE fabric contention, or actual distributed training throughput.",
        "Production etcd/API-server tuning under real kubelet heartbeats."
      ],
      handsOnSteps: [
        {
          title: "Stand up topology-driven scale fleet",
          desc: "Generate fake GPU nodes from topology/small.json (32 GPUs).",
          cmd: "make phase1d-up",
          expected: "Reconciles fleet to 5 nodes / 32 fake GPUs matching small.json.",
          why: "Topology JSON keeps fleet sizing declarative and repeatable."
        },
        {
          title: "Install Volcano scheduler",
          desc: "Deploy volcano-scheduler, volcano-controllers, and volcano-admission webhook.",
          cmd: "make phase1d-volcano",
          expected: "volcano-scheduler, volcano-controllers, volcano-admission Running; volcano-admission-init Completed.",
          why: "Volcano provides Queue and PodGroup CRDs for gang scheduling."
        },
        {
          title: "Run Volcano gang-scheduling demo",
          desc: "Deploy fit-gang and overflow-gang PodGroups into namespace gpu-scale.",
          cmd: "make phase1d-demo",
          expected: "fit-gang Running; overflow-gang held completely Pending (0 partial pods scheduled).",
          why: "Prevents distributed jobs from hoarding partial GPUs and deadlocking the cluster."
        },
        {
          title: "Inspect fleet & Volcano PodGroup status",
          desc: "Check PodGroup phases and Volcano queue allocation.",
          cmd: "make phase1d-status",
          expected: "Prints Volcano queues, PodGroups (Running vs Pending), and pod placements.",
          why: "Confirms gang state at the PodGroup level rather than individual pods."
        }
      ],
      relatedRunbooks: ["gpu-capacity-planning", "kai-scheduler-queue-starvation"]
    },
    {
      id: "2",
      code: "Lesson 2",
      track: "slurm",
      title: "Slurm GPU Workload Management",
      subtitle: "Run a real Slurm-in-Docker cluster with fake GRES; master sinfo, squeue, QoS caps, and drain/resume drills.",
      mode: "sim",
      modeLabel: "Simulation · $0",
      gpuRequired: "No",
      duration: "30 min",
      makefileLoop: "make phase3-up && make phase3-demo && make phase3-drain && make phase3-evidence && make phase3-down",
      objectives: [
        "Stand up a multi-container Slurm cluster (slurmctld, slurmdbd, MariaDB, 2× slurmd, login) with fake GRES.",
        "Map Kubernetes concepts to Slurm counterparts (GRES vs nvidia.com/gpu, TRES/QoS vs KAI quotas, native gang vs PodGroup).",
        "Diagnose submit-time rejection, QOSMaxGRESPerUser, and Resources pending reasons via squeue and scontrol.",
        "Execute a live node drain/resume maintenance drill without killing running jobs."
      ],
      bigIdea: "Slurm runs most of the world's AI training clusters. Fake GRES (8 dummy char devices per slurmd node declared in gres.conf) is to Slurm what KWOK is to Kubernetes: slurmctld executes real scheduling, QoS, and accounting logic without needing physical GPU silicon.",
      keyPoints: [
        "<strong>GRES</strong> (Generic Resource) declares consumable devices per node (<code>--gres=gpu:2</code>).",
        "<strong>TRES</strong> (Trackable Resource) powers accounting, fair-share, and QoS caps (e.g., max 4 GPUs per user).",
        "<strong>K8s vs Slurm contrast:</strong> Requesting 16 GPUs on 8-GPU nodes stays Pending forever in K8s, but Slurm <strong>rejects it immediately at submit time</strong>.",
        "<code>scontrol update nodename=node1 state=drain reason=\"...\"</code> stops new placement gracefully; <code>state=resume</code> returns the node to service."
      ],
      architectureDiagram: `sbatch / squeue / scontrol (login container)
       │
       ▼
 ┌───────────┐  accounting   ┌──────────┐     ┌─────────┐
 │ slurmctld │──────────────▶│ slurmdbd │────▶│ MariaDB │
 └─────┬─────┘               └──────────┘     └─────────┘
       ├───────────────┐
       ▼               ▼
 ┌───────────┐   ┌───────────┐
 │  slurmd   │   │  slurmd   │   2 compute nodes × 8 fake GRES GPUs = 16 GPUs
 │   node1   │   │   node2   │
 └───────────┘   └───────────┘`,
      proved: [
        "Real slurmctld scheduling, slurmdbd MariaDB accounting, and QoS TRES limit enforcement.",
        "Pending-reason triage (QOSMaxGRESPerUser, Resources) and live drain/resume operations."
      ],
      notProved: [
        "Real cgroup device confinement (/dev/nvidia*) or CUDA_VISIBLE_DEVICES hardware binding (Lesson 6 Part E)."
      ],
      handsOnSteps: [
        {
          title: "Start the Slurm-in-Docker cluster",
          desc: "Build and start slurmctld, slurmdbd, MariaDB, 2 compute nodes (8 fake GPUs each), and login node.",
          cmd: "make phase3-up",
          expected: "Cluster online with node1 and node2 reporting gpu:8 in idle state.",
          why: "Bootstraps real Slurm daemons and registers accounting QoS policies."
        },
        {
          title: "Submit the four Slurm GPU scenarios",
          desc: "Run gpu-small (fits), gpu-toobig (16 GPUs rejected), gpu-qoscap (exceeds 4-GPU QoS), and qp array (queue pressure).",
          cmd: "make phase3-demo",
          expected: "gpu-small RUNNING; gpu-toobig REJECTED; gpu-qoscap PD (QOSMaxGRESPerUser); qp array 16 RUNNING + rest PD (Resources).",
          why: "Exercises every major Slurm admission and pending code path."
        },
        {
          title: "Inspect compute nodes with sinfo",
          desc: "View per-node state, CPU count, and GRES GPU inventory.",
          cmd: "sinfo -N -l",
          expected: "Lists node1 and node2 with GRES gpu:8 and current allocation state.",
          why: "Supply-side triage starts with checking node availability and drained states."
        },
        {
          title: "Inspect job queue and pending reasons",
          desc: "Read STATE and REASON columns for every queued job.",
          cmd: "squeue -l",
          expected: "Clearly displays QOSMaxGRESPerUser and Resources pending reasons.",
          why: "Unlike K8s where you describe pods, Slurm surfaces the pending reason directly in squeue."
        },
        {
          title: "Run the node drain/resume drill",
          desc: "Drain node1 for maintenance, watch jobs route around it, then resume it.",
          cmd: "make phase3-drain",
          expected: "node1 transitions to drain/drng, routes new work to node2, then returns to idle/alloc on resume.",
          why: "Safe hardware maintenance requires draining without killing in-flight training jobs."
        }
      ],
      relatedRunbooks: ["slurm-job-pending-reason-gres", "slurm-node-drained", "cuda-visible-devices-debugging"]
    },
    {
      id: "3",
      code: "Lesson 3",
      track: "obs",
      title: "GPU Observability (DCGM + Prometheus)",
      subtitle: "Build a full scrape → dashboard → alert → runbook pipeline over synthetic DCGM metrics and trip alerts on purpose.",
      mode: "sim",
      modeLabel: "Simulation · $0",
      gpuRequired: "No",
      duration: "25 min",
      makefileLoop: "make phase4-up && make phase4-break && make phase4-evidence && make phase4-down",
      objectives: [
        "Deploy kube-prometheus-stack with a synthetic DCGM exporter emitting real DCGM_FI_* metric names.",
        "Explain why DCGM_FI_DEV_GPU_UTIL lies and why DCGM_FI_PROF_SM_ACTIVE + SM_OCCUPANCY tell the truth.",
        "Detect an allocated-but-idle 'money fire' GPU (GPU 3 L40S: VRAM held, ~0 SM_ACTIVE).",
        "Trip DCGMExporterAbsent, GPUMemoryPressure, and GPUXidErrors on purpose and verify runbook annotations."
      ],
      bigIdea: "Dashboards and PromQL alert rules are pure queries and thresholds—they are either valid or broken regardless of whether the numbers underneath are synthetic or real. Build and test the full alert-to-runbook wiring for $0 here, then plug in real DCGM telemetry in Lesson 6.",
      keyPoints: [
        "<strong>Why GPU_UTIL lies:</strong> Reads 100% if even one tiny kernel was active during the sample window; <code>DCGM_FI_PROF_SM_ACTIVE</code> measures real SM compute utilization.",
        "<strong>USE Method for GPUs:</strong> Utilization (SM_ACTIVE, FB_USED), Saturation (Pending pods / Slurm queue / inference waiting — lives in schedulers, not DCGM!), Errors (XID codes, thermal throttling).",
        "<strong>Money-Fire Alert (<code>GPUAllocatedButIdle</code>):</strong> Catches GPUs holding framebuffer memory with <code>SM_ACTIVE &lt; 0.05</code>.",
        "<strong>Rule:</strong> No alert ships without a linked <code>runbook</code> annotation."
      ],
      architectureDiagram: `fake-dcgm-exporter (:9400/metrics + /scenario)
  ├── GPU 0, 1 (A100): busy   (high SM_ACTIVE, healthy)
  ├── GPU 2    (H100): spiky  (oscillating load)
  └── GPU 3    (L40S): idle   (FB_USED > 0, SM_ACTIVE ~0 → Money-Fire!)
        │
        ▼  ServiceMonitor scrape
  Prometheus ──▶ PrometheusRule (6 alerts + runbook annotations)
        │
        ▼
  Grafana ([DESIGN] GPU Fleet Overview + [DESIGN] Idle-GPU / Money-Fire)`,
      proved: [
        "End-to-end Prometheus ServiceMonitor scraping and Grafana dashboard rendering.",
        "Alert rule evaluation and firing transitions with linked runbook annotations."
      ],
      notProved: [
        "Real hardware temperature, power draw, or XID fault telemetry (requires Lesson 6 real DCGM)."
      ],
      handsOnSteps: [
        {
          title: "Deploy Prometheus, Grafana & fake DCGM exporter",
          desc: "Install kube-prometheus-stack, ServiceMonitor, 6 PrometheusRules, and 2 Grafana dashboards.",
          cmd: "make phase4-up",
          expected: "fake-dcgm-exporter Running in gpu-observability; Prometheus target UP.",
          why: "Stands up the exact production observability architecture without needing a GPU."
        },
        {
          title: "Inspect raw synthetic DCGM metrics",
          desc: "Query the exporter endpoint to inspect SM_ACTIVE across all 4 simulated GPUs.",
          cmd: "curl -s localhost:9400/metrics | grep DCGM_FI_PROF_SM_ACTIVE",
          expected: "GPUs 0–1 high (~0.85), GPU 2 spiky, GPU 3 (L40S) stranded near ~0.01.",
          why: "GPU 3 demonstrates the 'money fire' pattern: allocated memory doing no real work."
        },
        {
          title: "Trigger GPU memory pressure scenario",
          desc: "Drive framebuffer usage to 98% via the exporter's /scenario control endpoint.",
          cmd: "curl -X POST \"localhost:9400/scenario?name=mem-pressure\"",
          expected: "Scenario set to mem-pressure; GPUMemoryPressure alert transitions to Firing.",
          why: "An alert you have never watched fire cannot be trusted during a 3 AM incident."
        },
        {
          title: "Check firing Prometheus alerts",
          desc: "Query Prometheus alerts API to confirm active alerts and their runbook annotations.",
          cmd: "curl -s localhost:9090/api/v1/alerts",
          expected: "Shows GPUAllocatedButIdle and GPUMemoryPressure FIRING with runbook paths.",
          why: "Verifies alert → runbook wiring end-to-end."
        },
        {
          title: "Run the automated break-it drill",
          desc: "Trip DCGMExporterAbsent, GPUMemoryPressure, and GPUXidErrors sequentially and restore normal.",
          cmd: "make phase4-break",
          expected: "All three fault alerts trip and recover cleanly back to normal.",
          why: "Repeatable chaos drills validate alerting resilience."
        }
      ],
      relatedRunbooks: ["dcgm-exporter-no-metrics", "gpu-memory-pressure", "gpu-node-not-ready"]
    },
    {
      id: "3B",
      code: "Lesson 3B",
      track: "obs",
      title: "Inference Observability (vLLM SLOs)",
      subtitle: "Monitor token-level serving SLOs: TTFT, TPOT, goodput, queue backlog, KV cache pressure, and preemptions.",
      mode: "sim",
      modeLabel: "Simulation · $0",
      gpuRequired: "No",
      duration: "20 min",
      makefileLoop: "python3 portfolio-lab/03-observability/inference-observability/fake-vllm-exporter/app.py",
      objectives: [
        "Explain why 'GPU busy' (DCGM) and 'serving well' (vLLM token SLOs) are different questions.",
        "Write PromQL queries for p95 TTFT, p95 TPOT, output tokens/sec, goodput ratio, and prefix-cache hit rate.",
        "Recognize the server-side saturation signature: num_requests_waiting climbing while tok/s flattens.",
        "Trip InferenceQueueBacklog, InferenceKVCacheNearFull, InferencePreemptions, and InferenceTTFTSLOBreached."
      ],
      bigIdea: "A GPU running at 95% utilization can still be delivering a terrible user experience if requests are queuing or getting preempted due to a full KV cache. Inference observability watches token-level histograms and queue gauges directly from vLLM.",
      keyPoints: [
        "<code>vllm:num_requests_waiting</code> climbing while <code>rate(vllm:generation_tokens_total[5m])</code> stays flat = <strong>saturation</strong>.",
        "<code>vllm:gpu_cache_usage_perc</code> approaching 1.0 signals imminent request preemption (<code>vllm:num_preemptions_total</code>).",
        "Histogram quantiles require <code>histogram_quantile(0.95, sum(rate(vllm:time_to_first_token_seconds_bucket[5m])) by (le))</code>.",
        "<code>InferenceTTFTSLOBreached</code> fires when p95 TTFT exceeds 1.0s."
      ],
      architectureDiagram: `vLLM Server / fake-vllm-exporter (:8000/metrics)
 ├── vllm:num_requests_running / waiting    (batch & backpressure)
 ├── vllm:gpu_cache_usage_perc              (KV cache ceiling)
 ├── vllm:num_preemptions_total             (KV eviction signal)
 ├── vllm:time_to_first_token_seconds       (TTFT histogram → p95 SLO)
 └── vllm:generation_tokens_total           (output throughput)
       │
       ▼  PrometheusRule (inference-alerts.yaml)
  6 Token-SLO Alerts (TTFT, ErrorRate, QueueBacklog, KVCache, Preemptions, Absent)`,
      proved: [
        "Token-level PromQL SLO query formulation and alert rule evaluation under synthetic saturation."
      ],
      notProved: [
        "Real model serving latencies or live KV cache eviction behavior on physical VRAM (Lesson 6 Part D)."
      ],
      handsOnSteps: [
        {
          title: "Inspect synthetic vLLM metrics",
          desc: "Fetch the /metrics stream from the synthetic vLLM exporter on port 8000.",
          cmd: "curl -s localhost:8000/metrics",
          expected: "Displays vllm:num_requests_running, waiting, gpu_cache_usage_perc, and TTFT histogram buckets.",
          why: "Familiarizes you with exact Prometheus metric families exposed by vLLM."
        },
        {
          title: "Drive the server into saturation",
          desc: "Switch the synthetic vLLM exporter to the saturation fault scenario.",
          cmd: "curl -X POST \"localhost:8000/scenario?name=saturation\"",
          expected: "waiting jumps to ~90, gpu_cache_usage_perc hits ~0.98, preemptions climb, p95 TTFT > 1s.",
          why: "Simulates the server-side telemetry of a KV-bound overload."
        },
        {
          title: "Verify inference SLO alerts firing",
          desc: "Check active Prometheus alerts to see all four saturation alerts firing.",
          cmd: "curl -s localhost:9090/api/v1/alerts",
          expected: "InferenceQueueBacklog, InferenceKVCacheNearFull, InferencePreemptions, InferenceTTFTSLOBreached FIRING.",
          why: "Confirms SLO alert thresholds catch overload immediately."
        },
        {
          title: "Restore normal serving state",
          desc: "Reset the exporter scenario back to normal.",
          cmd: "curl -X POST \"localhost:8000/scenario?name=normal\"",
          expected: "Queue clears, KV usage returns to ~0.35, alerts resolve.",
          why: "Verifies alert auto-resolution when pressure subsides."
        }
      ],
      relatedRunbooks: ["gpu-memory-pressure", "gpu-capacity-planning"]
    },
    {
      id: "4A",
      code: "Lesson 4A",
      track: "inf",
      title: "Inference Benchmarks & Serving Trade-offs",
      subtitle: "Study TTFT, TPOT, goodput cliffs, prefill vs decode bottlenecks, and Little's Law capacity planning on CPU for $0.",
      mode: "sim",
      modeLabel: "CPU Harness · $0",
      gpuRequired: "No (Real bench in L6)",
      duration: "30 min",
      makefileLoop: "make phase5-serve-cpu && make phase5-bench && make phase5-prefill && make phase5-decode && make phase5-capacity && make phase5-down",
      objectives: [
        "Interpret TTFT, TPOT/ITL, p95/p99 e2e latency, tok/s throughput, and goodput%.",
        "Demonstrate how in-flight load steals latency from short interactive requests (contention).",
        "Separate prefill (input-length driven, compute-bound → TTFT) from decode (output-length driven, memory-BW bound → e2e).",
        "Find the saturation knee where tok/s looks higher while goodput% collapses, and size replicas with Little's Law."
      ],
      bigIdea: "LLM serving is a constant trade-off between throughput (serve many cheaply) and latency (serve each fast), dialed by batch size. High tok/s while missing your TTFT/e2e SLO is a lie—goodput% is the honest capacity metric.",
      keyPoints: [
        "<strong>Two-phase formula:</strong> <code>e2e ≈ TTFT + TPOT × generated_tokens</code>.",
        "<strong>Prefill</strong> processes the entire prompt to emit token 1 (compute-heavy → drives TTFT).",
        "<strong>Decode</strong> generates subsequent tokens one by one (memory-bandwidth bound → steady TPOT).",
        "<strong>CPU vs Real GPU nuance:</strong> On CPU, overload queues requests (spiking TTFT). On a real GPU with vLLM continuous batching, TTFT stays flatter while TPOT/e2e rises.",
        "<strong>Little's Law:</strong> <code>N = λ × W</code> (in-flight concurrency = arrival rate × mean latency). Provision for <code>max(throughput_replicas, concurrency_replicas)</code>."
      ],
      architectureDiagram: `loadgen.py (concurrency sweep: 1 → 2 → 4 → 8 → overload)
      │  OpenAI-compatible /v1/chat/completions (streaming)
      ▼
Ollama CPU Server ($0)  ──or──  vLLM on Real GPU (Lesson 6 Part D)
      │
      ▼  Measures: ttft_p95, tpot_p50, e2e_p99, tok/s, goodput%
      └─▶ capacity-plan.py (Little's Law + replica count + $/1M tokens)`,
      proved: [
        "Load-generator methodology, latency-vs-throughput trade-offs, prefill vs decode separation, and Little's Law sizing."
      ],
      notProved: [
        "Actual GPU tokens/sec throughput numbers or vLLM continuous-batching TTFT protection (Lesson 6 Part D)."
      ],
      handsOnSteps: [
        {
          title: "Start the $0 CPU inference server",
          desc: "Launch Ollama-in-Docker serving a tiny model over an OpenAI-compatible API.",
          cmd: "make phase5-serve-cpu",
          expected: "Local CPU inference server ready on http://localhost:11434/v1.",
          why: "Lets you debug your load harness and study serving dynamics before paying for GPU time."
        },
        {
          title: "Run the baseline concurrency sweep",
          desc: "Sweep concurrency 1, 2, 4, 8 and compare tok/s against ttft_p95 and goodput%.",
          cmd: "make phase5-bench",
          expected: "Shows tok/s rising while goodput% drops once ttft_p95 breaches the 1s SLO.",
          why: "Reveals why capacity is the highest concurrency that still holds high goodput%."
        },
        {
          title: "Run prefill vs decode separation drills",
          desc: "Grow prompt length (prefill) to watch TTFT climb while TPOT remains steady.",
          cmd: "make phase5-prefill",
          expected: "Input tokens increase → ttft_p50/p95 rises sharply, tpot_p50 stays ~flat.",
          why: "Proves prefill is input-length driven and distinct from per-token decode cost."
        },
        {
          title: "Run Little's Law capacity planner",
          desc: "Convert measured replica performance into fleet size and $/1M output tokens.",
          cmd: "make phase5-capacity",
          expected: "Prints in-flight concurrency (N=λW), required replicas, headroom%, and $/1M tokens.",
          why: "Turns benchmark telemetry into concrete infrastructure procurement math."
        }
      ],
      relatedRunbooks: ["gpu-capacity-planning", "gpu-memory-pressure"]
    },
    {
      id: "4B",
      code: "Lesson 4B",
      track: "inf",
      title: "The KV Cache (True Concurrency Limit)",
      subtitle: "Calculate per-token and per-request KV cache memory from config.json; master GQA, quantization, and prefix caching.",
      mode: "sim",
      modeLabel: "Calculator · $0",
      gpuRequired: "No",
      duration: "20 min",
      makefileLoop: "python3 portfolio-lab/04-inference-serving/kv-cache/kv-calc.py",
      objectives: [
        "Explain why decode relies on the KV cache and why VRAM capacity—not tok/s—usually caps concurrency.",
        "Compute KV bytes/token using 2 × num_layers × num_kv_heads × head_dim × bytes_per_element.",
        "Read architecture fields straight from a model's config.json without guessing.",
        "Quantify the impact of context length, GQA, weight quantization, and shared prefix caching."
      ],
      bigIdea: "How many users fit on one GPU is usually a MEMORY question, not a speed question. Each in-flight request carries its own KV cache proportional to its context length. Doubling context length halves maximum concurrency on the same GPU.",
      keyPoints: [
        "<strong>Core formula:</strong> <code>KV/token = 2 × num_hidden_layers × num_key_value_heads × head_dim × bytes</code>.",
        "<strong>Total GPU KV:</strong> <code>KV/token × context_length × concurrency</code> (each request holds its own context!).",
        "<strong>GQA (Grouped-Query Attention):</strong> Qwen2.5-7B has 28 query heads but only 4 KV heads → <strong>7× smaller KV cache</strong> than MHA.",
        "<strong>Weight quantization</strong> (e.g., fp16 → int8/int4) shrinks model weights, directly expanding <code>Free for KV</code> headroom.",
        "<strong>Prefix caching</strong> stores shared system prompts/preambles once across concurrent requests—saving gigabytes of VRAM."
      ],
      architectureDiagram: `48 GiB GPU VRAM (Example: Qwen2.5-7B @ fp16, 4096 ctx)
├── [ 13.04 GiB ] Model Weights (~7B params × 2B)
├── [  2.00 GiB ] CUDA Context + Activations Overhead
└── [ 32.96 GiB ] Free for KV Cache
      └─÷ 224.0 MiB/req (2×28×4×128×2B × 4096) = ~150 max concurrent requests!
      (At 8,192 ctx → ~75 concurrent | Turn off GQA (28 KV heads) → ~21 concurrent!)`,
      proved: [
        "Exact analytical VRAM budgeting and concurrency ceilings from model architecture configs."
      ],
      notProved: [
        "Live vLLM PagedAttention fragmentation or real-time prefix-cache hit ratios under production traffic."
      ],
      handsOnSteps: [
        {
          title: "Run the baseline KV cache calculation",
          desc: "Compute KV/token, KV/request, and max concurrency for the default 7B GQA model on 48 GiB.",
          cmd: "python3 kv-calc.py",
          expected: "57,344 B/tok, 224.0 MiB/req @ 4096 ctx, ~150 max concurrent requests.",
          why: "Establishes the baseline memory budget before turning levers."
        },
        {
          title: "Drill 1 — Double the context length",
          desc: "Increase context from 4,096 to 8,192 tokens and observe concurrency halve.",
          cmd: "python3 kv-calc.py --context 8192",
          expected: "KV/req doubles to 448.0 MiB; max concurrency drops from ~150 to ~75.",
          why: "Long-context serving is a direct memory capacity tax."
        },
        {
          title: "Drill 2 — Turn off GQA (MHA comparison)",
          desc: "Set --kv-heads 28 (equal to attention heads) to see why modern LLMs depend on GQA.",
          cmd: "python3 kv-calc.py --kv-heads 28",
          expected: "KV/token jumps 7× (401,408 B/tok); max concurrency collapses to ~21.",
          why: "Makes Grouped-Query Attention's memory savings concrete."
        },
        {
          title: "Drill 3 — Quantize weights to int8",
          desc: "Load model weights in int8 to reclaim VRAM for extra KV cache slots.",
          cmd: "python3 kv-calc.py --weight-dtype int8",
          expected: "Weights drop to ~6.52 GiB; Free for KV grows to 39.48 GiB (~180 concurrent).",
          why: "Quantization buys concurrency room, not just smaller files."
        }
      ],
      relatedRunbooks: ["gpu-capacity-planning", "gpu-memory-pressure"]
    },
    {
      id: "5",
      code: "Lesson 5",
      track: "inf",
      title: "BCM-Style Cluster Lifecycle",
      subtitle: "Execute a provision → health-gate → in-service → patch (v1→v2) → retire node lifecycle drill and map it to BCM.",
      mode: "concept",
      modeLabel: "Concept + Drill · $0",
      gpuRequired: "No",
      duration: "20 min",
      makefileLoop: "make phase6-drill",
      objectives: [
        "Explain head-node architecture, golden software images, and node categories vs per-node configuration drift.",
        "Run a real Kubernetes state-transition drill modeling provision, health-gate taint, patch reimage, and retire.",
        "Map each generic lifecycle stage accurately to NVIDIA Base Command Manager (BCM) concepts without inventing BCM commands."
      ],
      bigIdea: "Cluster managers like NVIDIA Base Command Manager (BCM) are fleet-level immutability engines: the unit of change is the golden software image plus its node category—never manual SSH edits on individual compute nodes.",
      keyPoints: [
        "<strong>Provision:</strong> Node boots golden image <code>v1</code> with <code>node.lab/lifecycle=provisioning</code> and a <code>NoSchedule</code> health-gate taint.",
        "<strong>Health-gate:</strong> Automated check confirms GPUs are advertised before opening the gate (<code>lifecycle=in-service</code>, taint removed).",
        "<strong>Patch:</strong> Cordon + drain workload → reimage to <code>image-version=v2</code> → re-gate → re-check → reopen → workload reschedules.",
        "<strong>Retire:</strong> Drain running pods and delete the node cleanly from cluster state.",
        "<strong>Scope honesty:</strong> Uses generic Kubernetes transitions mapped conceptually to BCM—zero invented BCM CLI commands."
      ],
      architectureDiagram: `[1. PROVISION]  image=v1, lifecycle=provisioning, taint=health-gate:NoSchedule
       │
       ▼  health-check: allocatable nvidia.com/gpu >= 1 ? PASS
[2. HEALTH-GATE] label lifecycle=in-service, remove health-gate taint
       │
       ▼
[3. IN-SERVICE]  workload-probe binds to node
       │
       ▼  cordon → drain → reimage to image=v2 → re-check → uncordon
[4. PATCH v1→v2] workload-probe evicted & rescheduled on v2
       │
       ▼  cordon → drain → delete node
[5. RETIRE]      cleanly removed from cluster source of truth`,
      proved: [
        "Health-gated provisioning, rolling drain-before-reimage patching, and retirement as real K8s transitions."
      ],
      notProved: [
        "Actual NVIDIA Base Command Manager (BCM) installation, cmsh syntax, or PXE bare-metal imaging."
      ],
      handsOnSteps: [
        {
          title: "Run the automated 5-stage lifecycle drill",
          desc: "Execute make phase6-drill to watch kwok-lifecycle-demo progress from v1 provision through v2 patch to retirement.",
          cmd: "make phase6-drill",
          expected: "Walks all 5 stages cleanly: PROVISION → HEALTH-GATE → IN-SERVICE → PATCH (v1→v2) → RETIRE.",
          why: "Demonstrates fleet immutability mechanics on real Kubernetes API objects."
        },
        {
          title: "Inspect node lifecycle labels & taints",
          desc: "Verify how lifecycle labels and image-version metadata track node state.",
          cmd: "kubectl get nodes -L node.lab/lifecycle,node.lab/image-version",
          expected: "Displays lifecycle and image-version columns across cluster nodes.",
          why: "Cluster operators rely on declarative state labels for fleet-wide rollouts."
        }
      ],
      relatedRunbooks: ["gpu-node-not-ready", "slurm-node-drained"]
    },
    {
      id: "6",
      code: "Lesson 6",
      track: "inf",
      title: "Real GPU Capstone (One-Rental Session)",
      subtitle: "Consolidate all hardware-specific validations into one $5–10 GPU VM rental: runtime path, real DCGM, HAMi isolation, coexistence, and vLLM benchmark.",
      mode: "real",
      modeLabel: "Real GPU · $5–10 Opt",
      gpuRequired: "Optional (1 GPU)",
      duration: "60–120 min",
      makefileLoop: "host-setup.sh → Parts A, D (VM 1) & Parts B/C (VM 2) → capture-evidence.sh → DESTROY VM",
      objectives: [
        "Validate the full hardware runtime path: NVIDIA driver → Container Toolkit → GPU Operator → CUDA pod + real DCGM metrics (Part A).",
        "Prove HAMi multi-pod GPU sharing with enforced memory caps and CUDA malloc refusal past slice limit (Part B).",
        "Configure NVIDIA GPU Operator + HAMi coexistence on one node by disabling the Operator's device plugin (Part C).",
        "Run the Lesson 4 load harness against real vLLM on GPU to measure true continuous-batching throughput and knee (Part D)."
      ],
      bigIdea: "Everything in Lessons 1–5 proved control-plane decisions for free. Lesson 6 proves what simulation can never prove: real CUDA execution, real NVML/DCGM counters, hard HAMi-core memory isolation, and real vLLM throughput—packed into one disciplined rental session with an iron rule: capture evidence, then destroy the VM immediately.",
      keyPoints: [
        "<strong>Hardware:</strong> One entry-level non-MIG GPU works best (RTX A6000 48 GB, L4 24 GB, or L40/L40S). Never need A100/H100.",
        "<strong>Device-plugin ownership rule:</strong> Only ONE device plugin may own <code>nvidia.com/gpu</code> on a node. Parts A+D use GPU Operator's plugin; Part B uses HAMi alone; Part C disables Operator's device plugin so HAMi owns it.",
        "<strong>Iron Rule:</strong> Run <code>capture-evidence.sh</code>, scp the tarball to your laptop, and <strong>destroy the GPU VM + boot volume immediately</strong>."
      ],
      architectureDiagram: `One Rented Entry-Level GPU VM (RTX A6000 / L4 / L40S)
├── Part 0: host-setup.sh (NVIDIA Container Toolkit + k3s)
├── Part A: NVIDIA GPU Operator + CUDA smoke pod + real DCGM_FI_* ✅
├── Part B: Standalone HAMi → 2 pods share 1 GPU + CUDA malloc refused ✅
├── Part C: GPU Operator (devicePlugin.enabled=false) + HAMi coexistence ✅
├── Part D: vLLM serving Qwen2.5-7B + loadgen.py concurrency sweep ✅
└── Part E: Slurm real --gres=gpu enforcement (planned / optional)`,
      proved: [
        "Real CUDA pod execution, real DCGM_FI_* telemetry matching nvidia-smi.",
        "Enforced HAMi-core memory isolation on shared GPU + GPU Operator coexistence.",
        "Real vLLM continuous-batching throughput and end-to-end latency curves."
      ],
      notProved: [
        "Multi-node distributed training scale, NCCL/NVLink/InfiniBand fabric, or hardware MIG partitioning."
      ],
      handsOnSteps: [
        {
          title: "Verify host GPU & k3s readiness gate",
          desc: "Confirm nvidia-smi sees the physical card and k3s node is Ready (simulated check here).",
          cmd: "nvidia-smi",
          expected: "Displays NVIDIA GPU model, driver version, CUDA version, and VRAM usage.",
          why: "Never install Kubernetes GPU operators until host-level nvidia-smi succeeds."
        },
        {
          title: "Review Part A real-GPU guide location",
          desc: "Print the guide path and evidence collection script for Lesson 6 Part A.",
          cmd: "make phase2-guide",
          expected: "Points to portfolio-lab/01-k8s-gpu-platform/gpu-operator-real/README.md and collect-gpu-evidence.sh.",
          why: "Real GPU validation is intentionally guided rather than blind auto-run."
        },
        {
          title: "Verify GPU Operator + HAMi coexistence rule",
          desc: "Inspect the Helm coexistence flags required so both plugins don't fight over nvidia.com/gpu.",
          cmd: "cat coexistence-values.yaml",
          expected: "Shows devicePlugin.enabled: false on GPU Operator while HAMi owns virtual GPU advertisement.",
          why: "Running two active device plugins for nvidia.com/gpu causes node resource flapping."
        }
      ],
      relatedRunbooks: ["k3s-default-runtime-containerd-config", "gpu-operator-driver-pod-failing", "hami-troubleshooting"]
    }
  ];

  /* ------------------------------------------------------------------------
     8 Interactive Labs (Guided & Challenge modes with automated checks)
     ------------------------------------------------------------------------ */
  const LABS = [
    {
      id: "lab-k8s-pending",
      num: 1,
      title: "Diagnose & Fix Pending GPU Pods",
      track: "k8s",
      lessonId: "1",
      duration: "15 min",
      examStyle: true,
      scenario: "lab1-pending",
      brief: "A heterogeneous 5-node (32 GPU) fake fleet is running and four workloads were submitted to namespace gpu-demo. Two pods are stuck Pending for completely different reasons. Triage both failures, fix the misconfigured fleet selector manifest so cuda-needs-b200 schedules onto the a100 pool, and capture evidence.",
      tasks: [
        {
          title: "Inspect the GPU node pools",
          desc: "List cluster nodes with their <code>nvidia.com/gpu.product</code> and <code>gpu-pool</code> labels to see which GPU pools actually exist.",
          hint: "Use kubectl get nodes with -L flags to display both product and pool labels.",
          hintCmds: ["kubectl get nodes -L nvidia.com/gpu.product -L gpu-pool", "kubectl get pods -n gpu-demo -o wide"]
        },
        {
          title: "Triage both Pending pods",
          desc: "Run <code>kubectl describe pod</code> on both <code>cuda-train-16gpu</code> and <code>cuda-needs-b200</code> in <code>gpu-demo</code> to inspect the exact scheduler failure reasons.",
          hint: "Compare Insufficient nvidia.com/gpu against node affinity/selector mismatch.",
          hintCmds: ["kubectl describe pod -n gpu-demo cuda-train-16gpu", "kubectl describe pod -n gpu-demo cuda-needs-b200"]
        },
        {
          title: "Fix cuda-needs-b200 to target an existing pool",
          desc: "Edit <code>workloads/gpu-pod-pending-selector.yaml</code> with <code>vi</code> so <code>gpu-pool</code> targets <code>a100</code> (or <code>h100</code>/<code>l40s</code>) instead of <code>b200</code>, then apply it.",
          hint: "Run vi workloads/gpu-pod-pending-selector.yaml, change b200 to a100, save, and apply.",
          hintCmds: ["vi workloads/gpu-pod-pending-selector.yaml", "kubectl apply -f workloads/gpu-pod-pending-selector.yaml"]
        },
        {
          title: "Verify placement and capture evidence",
          desc: "Confirm <code>cuda-needs-b200</code> is now <code>Running</code> and capture the K8s evidence snapshot.",
          hint: "Check pods in gpu-demo and run make phase1-evidence.",
          hintCmds: ["kubectl get pods -n gpu-demo -o wide", "make phase1-evidence"]
        }
      ],
      checks: [
        {
          label: "Inspected GPU node pool labels",
          fn: (s) => ({
            pass: s.ran.has("k8s:get-nodes-labels"),
            detail: s.ran.has("k8s:get-nodes-labels") ? "Verified a100, h100, and l40s pools." : "Run: kubectl get nodes -L nvidia.com/gpu.product -L gpu-pool"
          })
        },
        {
          label: "Triaged capacity mismatch pod (cuda-train-16gpu)",
          fn: (s) => ({
            pass: s.ran.has("k8s:desc-16gpu"),
            detail: s.ran.has("k8s:desc-16gpu") ? "Observed Insufficient nvidia.com/gpu event." : "Run: kubectl describe pod -n gpu-demo cuda-train-16gpu"
          })
        },
        {
          label: "Triaged selector mismatch pod (cuda-needs-b200)",
          fn: (s) => ({
            pass: s.ran.has("k8s:desc-b200"),
            detail: s.ran.has("k8s:desc-b200") ? "Observed node affinity/selector mismatch." : "Run: kubectl describe pod -n gpu-demo cuda-needs-b200"
          })
        },
        {
          label: "cuda-needs-b200 fixed and Running on a valid pool",
          fn: (s) => {
            const p = s.k8s.pods.find((x) => x.ns === "gpu-demo" && x.name === "cuda-needs-b200");
            const ok = p && p.status === "Running";
            return {
              pass: Boolean(ok),
              detail: ok ? `Running on ${p.node} (${p.pool}).` : "Edit workloads/gpu-pod-pending-selector.yaml (gpu-pool: a100) and kubectl apply -f it."
            };
          }
        },
        {
          label: "Captured K8s validation evidence",
          fn: (s) => ({
            pass: s.ran.has("k8s:evidence"),
            detail: s.ran.has("k8s:evidence") ? "Snapshot saved to portfolio-lab/06-validation-reports/evidence/." : "Run: make phase1-evidence"
          })
        }
      ],
      walkthrough: [
        { cmd: "kubectl get nodes -L nvidia.com/gpu.product -L gpu-pool", note: "Confirm available pools: a100 (2×8), h100 (1×8), l40s (2×4)." },
        { cmd: "kubectl describe pod -n gpu-demo cuda-train-16gpu", note: "Confirm Pending reason: Insufficient nvidia.com/gpu (max node has 8)." },
        { cmd: "kubectl describe pod -n gpu-demo cuda-needs-b200", note: "Confirm Pending reason: node(s) didn't match Pod's node affinity/selector." },
        { cmd: "vi workloads/gpu-pod-pending-selector.yaml", note: "Change gpu-pool: b200 to gpu-pool: a100 and click Save (:wq)." },
        { cmd: "kubectl apply -f workloads/gpu-pod-pending-selector.yaml", note: "Re-apply the fixed pod spec; scheduler immediately binds it to an a100 node." },
        { cmd: "make phase1-evidence", note: "Capture node, pod, and event state as validation proof." }
      ]
    },
    {
      id: "lab-kai-quota",
      num: 2,
      title: "KAI Scheduler Multi-Team Queue Quota",
      track: "k8s",
      lessonId: "1B",
      duration: "15 min",
      examStyle: false,
      scenario: "lab2-kai",
      brief: "Your shared 32-GPU cluster needs multi-team GPU governance. Verify KAI Scheduler is running, bootstrap the ai-factory queue hierarchy (team-research & team-prod, quota 8 GPUs each), execute Exercise A quota enforcement, and verify balanced 8/8 GPU placement.",
      tasks: [
        {
          title: "Verify KAI Scheduler control plane",
          desc: "Check that pods in namespace <code>kai-scheduler</code> are Running.",
          hint: "Inspect pods in the kai-scheduler namespace.",
          hintCmds: ["kubectl -n kai-scheduler get pods"]
        },
        {
          title: "Create and inspect the queue hierarchy",
          desc: "Apply the queue manifests with <code>make queues</code> and list the <code>queues.scheduling.run.ai</code> resources.",
          hint: "Run make queues followed by kubectl get queues.scheduling.run.ai.",
          hintCmds: ["make queues", "kubectl get queues.scheduling.run.ai"]
        },
        {
          title: "Run Exercise A — Quota enforcement",
          desc: "Deploy 8 GPU pods for <code>team-research</code> and 8 GPU pods for <code>team-prod</code> via <code>make demo-quota</code>.",
          hint: "Execute make demo-quota and inspect kai-demo pods.",
          hintCmds: ["make demo-quota", "kubectl get pods -n kai-demo -L kai.scheduler/queue -o wide"]
        }
      ],
      checks: [
        {
          label: "Checked KAI Scheduler pods",
          fn: (s) => ({ pass: s.ran.has("kai:pods"), detail: s.ran.has("kai:pods") ? "kai-scheduler controller & webhook verified." : "Run: kubectl -n kai-scheduler get pods" })
        },
        {
          label: "Created ai-factory queue hierarchy",
          fn: (s) => ({ pass: s.k8s.queues.length >= 3, detail: s.k8s.queues.length >= 3 ? "Queues ai-factory, team-research, team-prod present." : "Run: make queues" })
        },
        {
          label: "Inspected KAI Queue CRDs",
          fn: (s) => ({ pass: s.ran.has("kai:get-queues"), detail: s.ran.has("kai:get-queues") ? "Verified 8-GPU deserved quotas per team." : "Run: kubectl get queues.scheduling.run.ai" })
        },
        {
          label: "Exercise A balanced (8 team-research + 8 team-prod Running)",
          fn: (s) => {
            const res = s.k8s.pods.filter((p) => p.ns === "kai-demo" && p.queue === "team-research" && p.status === "Running").length;
            const prod = s.k8s.pods.filter((p) => p.ns === "kai-demo" && p.queue === "team-prod" && p.status === "Running").length;
            const ok = res >= 8 && prod >= 8;
            return { pass: ok, detail: ok ? `team-research=${res} Running, team-prod=${prod} Running.` : "Run: make demo-quota" };
          }
        }
      ],
      walkthrough: [
        { cmd: "kubectl -n kai-scheduler get pods", note: "Verify KAI scheduler pods are Running." },
        { cmd: "make queues", note: "Create ai-factory parent queue and team-research / team-prod / gang-demo leaf queues." },
        { cmd: "kubectl get queues.scheduling.run.ai", note: "Verify deserved quotas (8 GPUs each)." },
        { cmd: "make demo-quota", note: "Submit 8 single-GPU pods to each team queue." },
        { cmd: "kubectl get pods -n kai-demo -L kai.scheduler/queue -o wide", note: "Confirm 16 pods Running across both queues." }
      ]
    },
    {
      id: "lab-hami-fractional",
      num: 3,
      title: "HAMi Fractional GPU Scheduling & Rejection",
      track: "k8s",
      lessonId: "1C",
      duration: "15 min",
      examStyle: false,
      scenario: "lab3-hami",
      brief: "A fractional GPU simulation cluster with HAMi is online. Verify node registration, schedule a 3000 MiB fractional pod, diagnose an impossible 999999 MiB request failing with CardInsufficientMemory, then fix the over-request manifest to 4096 MiB so it schedules.",
      tasks: [
        {
          title: "Verify HAMi node registration",
          desc: "Run <code>make hami-verify</code> to confirm nodes advertise GPUs and carry <code>hami.io/node-nvidia-register</code>.",
          hint: "Use make hami-verify.",
          hintCmds: ["make hami-verify"]
        },
        {
          title: "Run fractional & over-request exercises",
          desc: "Execute <code>make demo-fractional</code> and <code>make demo-pending</code>, then inspect <code>hami-overrequest</code>.",
          hint: "Run both demos and describe hami-overrequest in namespace hami-demo.",
          hintCmds: ["make demo-fractional", "make demo-pending", "kubectl describe pod -n hami-demo hami-overrequest"]
        },
        {
          title: "Fix hami-overrequest memory slice and apply",
          desc: "Edit <code>hami/02-overrequest-pending.yaml</code> with <code>vi</code>, lower <code>nvidia.com/gpumem</code> from <code>999999</code> to <code>4096</code> (<= 81920 MiB), and apply it.",
          hint: "Edit hami/02-overrequest-pending.yaml and run kubectl apply -f hami/02-overrequest-pending.yaml.",
          hintCmds: ["vi hami/02-overrequest-pending.yaml", "kubectl apply -f hami/02-overrequest-pending.yaml"]
        }
      ],
      checks: [
        {
          label: "Verified HAMi node registration annotation",
          fn: (s) => ({ pass: s.ran.has("hami:verify"), detail: s.ran.has("hami:verify") ? "hami.io/node-nvidia-register verified." : "Run: make hami-verify" })
        },
        {
          label: "Fractional pod placed (FilteringSucceed)",
          fn: (s) => {
            const p = s.k8s.pods.find((x) => x.ns === "hami-demo" && x.name === "hami-fractional-3g");
            return { pass: Boolean(p && p.status === "Running"), detail: p ? `Status: ${p.status} (${p.gpumem} MiB)` : "Run: make demo-fractional" };
          }
        },
        {
          label: "Triaged CardInsufficientMemory rejection",
          fn: (s) => ({ pass: s.ran.has("hami:desc-over"), detail: s.ran.has("hami:desc-over") ? "Confirmed CardInsufficientMemory event." : "Run: kubectl describe pod -n hami-demo hami-overrequest" })
        },
        {
          label: "Patched hami-overrequest memory <= 81920 MiB and Running",
          fn: (s) => {
            const p = s.k8s.pods.find((x) => x.ns === "hami-demo" && x.name === "hami-overrequest");
            const ok = p && p.status === "Running";
            return { pass: Boolean(ok), detail: ok ? `Placed with ${p.gpumem} MiB on ${p.node}.` : "Edit hami/02-overrequest-pending.yaml (gpumem: 4096) and kubectl apply -f it." };
          }
        }
      ],
      walkthrough: [
        { cmd: "make hami-verify", note: "Confirm hami.io/node-nvidia-register is populated." },
        { cmd: "make demo-fractional", note: "Schedule a 3000 MiB / 30% core fractional pod." },
        { cmd: "make demo-pending", note: "Submit the 999999 MiB over-request pod." },
        { cmd: "kubectl describe pod -n hami-demo hami-overrequest", note: "Observe CardInsufficientMemory." },
        { cmd: "vi hami/02-overrequest-pending.yaml", note: "Lower nvidia.com/gpumem to 4096 and save." },
        { cmd: "kubectl apply -f hami/02-overrequest-pending.yaml", note: "Verify FilteringSucceed and Running placement." }
      ]
    },
    {
      id: "lab-volcano-gang",
      num: 4,
      title: "Volcano Fleet Scale & Gang Scheduling",
      track: "k8s",
      lessonId: "1D",
      duration: "15 min",
      examStyle: false,
      scenario: "lab4-volcano",
      brief: "Stand up a topology-driven fake GPU fleet, install Volcano, run the gang-scheduling demo showing fit-gang vs overflow-gang, then right-size overflow-gang in volcano/overflow-gang.yaml (minMember <= 16) so the gang admits atomically.",
      tasks: [
        {
          title: "Stand up scale fleet & Volcano scheduler",
          desc: "Run <code>make phase1d-up</code> and <code>make phase1d-volcano</code>.",
          hint: "Initialize topology/small.json and install Volcano.",
          hintCmds: ["make phase1d-up", "make phase1d-volcano"]
        },
        {
          title: "Run Volcano gang demo and inspect PodGroups",
          desc: "Execute <code>make phase1d-demo</code> and <code>make phase1d-status</code> to observe all-or-nothing gang scheduling.",
          hint: "fit-gang runs (4/4); overflow-gang stays 0/40 Pending.",
          hintCmds: ["make phase1d-demo", "make phase1d-status"]
        },
        {
          title: "Right-size overflow-gang to fit remaining GPUs",
          desc: "Edit <code>volcano/overflow-gang.yaml</code> so <code>minMember</code> is <code>8</code> (within remaining fleet capacity) and apply it.",
          hint: "Use vi volcano/overflow-gang.yaml, set minMember: 8, save, and apply.",
          hintCmds: ["vi volcano/overflow-gang.yaml", "kubectl apply -f volcano/overflow-gang.yaml", "make phase1d-evidence"]
        }
      ],
      checks: [
        { label: "Volcano scheduler installed", fn: (s) => ({ pass: s.k8s.volcanoUp, detail: s.k8s.volcanoUp ? "volcano-scheduler Running." : "Run: make phase1d-volcano" }) },
        { label: "Inspected PodGroup gang status", fn: (s) => ({ pass: s.ran.has("volcano:status"), detail: s.ran.has("volcano:status") ? "Observed fit-gang Running vs overflow-gang Pending." : "Run: make phase1d-status" }) },
        {
          label: "overflow-gang right-sized and admitted (Running)",
          fn: (s) => {
            const pg = s.k8s.podGroups.find((x) => x.name === "overflow-gang");
            const ok = pg && pg.phase === "Running";
            return { pass: Boolean(ok), detail: ok ? `overflow-gang Running (${pg.minMember}/${pg.minMember} members bound).` : "Edit volcano/overflow-gang.yaml (minMember: 8) and apply." };
          }
        },
        { label: "Captured scale-sim evidence", fn: (s) => ({ pass: s.ran.has("volcano:evidence"), detail: s.ran.has("volcano:evidence") ? "Evidence captured." : "Run: make phase1d-evidence" }) }
      ],
      walkthrough: [
        { cmd: "make phase1d-up", note: "Build small.json fake fleet (5 nodes, 32 GPUs)." },
        { cmd: "make phase1d-volcano", note: "Install Volcano scheduler & admission webhook." },
        { cmd: "make phase1d-demo", note: "Deploy fit-gang (4) and overflow-gang (40)." },
        { cmd: "make phase1d-status", note: "Verify fit-gang Running and overflow-gang Pending (0 partial allocation)." },
        { cmd: "vi volcano/overflow-gang.yaml", note: "Change minMember: 40 to minMember: 8 and save." },
        { cmd: "kubectl apply -f volcano/overflow-gang.yaml", note: "All 8 members admit together." },
        { cmd: "make phase1d-evidence", note: "Save Volcano scheduling evidence." }
      ]
    },
    {
      id: "lab-slurm-drain",
      num: 5,
      title: "Slurm GRES Triage & Node Drain/Resume",
      track: "slurm",
      lessonId: "2",
      duration: "20 min",
      examStyle: true,
      scenario: "lab5-slurm",
      brief: "A Slurm-in-Docker cluster (2 compute nodes × 8 fake GRES GPUs = 16 GPUs) has active jobs and pending queue pressure. Inspect node inventory and pending reasons, diagnose the QoS-capped job with scontrol, safely drain node1 for maintenance, then resume node1 and capture evidence.",
      tasks: [
        {
          title: "Inspect Slurm nodes and queue reasons",
          desc: "Run <code>sinfo -N -l</code> and <code>squeue -l</code> to see GRES allocations and why jobs are pending (<code>QOSMaxGRESPerUser</code> vs <code>Resources</code>).",
          hint: "sinfo shows supply; squeue shows demand and pending REASON.",
          hintCmds: ["sinfo -N -l", "squeue -l"]
        },
        {
          title: "Inspect the QoS-blocked job with scontrol",
          desc: "Inspect job <code>102</code> (<code>gpu-qoscap</code>) using <code>scontrol show job 102</code> to verify its requested GRES and QoS limit.",
          hint: "Pass job ID 102 to scontrol show job.",
          hintCmds: ["scontrol show job 102"]
        },
        {
          title: "Drain node1 for maintenance",
          desc: "Set <code>node1</code> to <code>drain</code> state with a maintenance reason using <code>scontrol update</code>, and verify with <code>sinfo -N -l</code>.",
          hint: "scontrol update nodename=node1 state=drain reason=\"lab maintenance\"",
          hintCmds: ["scontrol update nodename=node1 state=drain reason=\"lab maintenance\"", "sinfo -N -l"]
        },
        {
          title: "Resume node1 and capture Slurm evidence",
          desc: "Bring <code>node1</code> back online with <code>state=resume</code>, inspect accounting via <code>sacct -X</code>, and run <code>make phase3-evidence</code>.",
          hint: "Resume node1, check sacct -X, then collect evidence.",
          hintCmds: ["scontrol update nodename=node1 state=resume", "sacct -X", "make phase3-evidence"]
        }
      ],
      checks: [
        { label: "Inspected Slurm nodes (sinfo) and queue (squeue)", fn: (s) => ({ pass: s.ran.has("slurm:sinfo") && s.ran.has("slurm:squeue"), detail: s.ran.has("slurm:sinfo") && s.ran.has("slurm:squeue") ? "Reviewed GRES supply and pending reasons." : "Run both: sinfo -N -l and squeue -l" }) },
        { label: "Diagnosed QoS-capped job 102 via scontrol", fn: (s) => ({ pass: s.ran.has("slurm:scontrol-102"), detail: s.ran.has("slurm:scontrol-102") ? "Confirmed QOSMaxGRESPerUser on job 102." : "Run: scontrol show job 102" }) },
        { label: "Drained node1 during maintenance window", fn: (s) => ({ pass: s.ran.has("slurm:drained-node1"), detail: s.ran.has("slurm:drained-node1") ? "node1 successfully transitioned through drain state." : "Run: scontrol update nodename=node1 state=drain reason=\"maintenance\"" }) },
        {
          label: "Resumed node1 back to active service",
          fn: (s) => {
            const n1 = s.slurm.nodes.find((n) => n.name === "node1");
            const ok = s.ran.has("slurm:drained-node1") && n1 && n1.state !== "drain" && n1.state !== "drng";
            return { pass: Boolean(ok), detail: ok ? `node1 restored to state=${n1.state}.` : "After draining, run: scontrol update nodename=node1 state=resume" };
          }
        },
        { label: "Checked accounting & captured evidence", fn: (s) => ({ pass: s.ran.has("slurm:sacct") && s.ran.has("slurm:evidence"), detail: s.ran.has("slurm:sacct") && s.ran.has("slurm:evidence") ? "sacct reviewed and evidence saved." : "Run: sacct -X and make phase3-evidence" }) }
      ],
      walkthrough: [
        { cmd: "sinfo -N -l", note: "Confirm node1 and node2 each advertise gpu:8." },
        { cmd: "squeue -l", note: "Identify job 102 (QOSMaxGRESPerUser) and qp array jobs (Resources)." },
        { cmd: "scontrol show job 102", note: "Inspect TRES/GRES request causing QoS cap." },
        { cmd: "scontrol update nodename=node1 state=drain reason=\"lab drill\"", note: "Gracefully drain node1 without killing running jobs." },
        { cmd: "sinfo -N -l", note: "Confirm node1 is in drng/drain state." },
        { cmd: "scontrol update nodename=node1 state=resume", note: "Return node1 to scheduling." },
        { cmd: "sacct -X", note: "Review job accounting records." },
        { cmd: "make phase3-evidence", note: "Capture Slurm validation evidence." }
      ]
    },
    {
      id: "lab-dcgm-alerts",
      num: 6,
      title: "DCGM Observability & Break-It Alert Drill",
      track: "obs",
      lessonId: "3",
      duration: "15 min",
      examStyle: true,
      scenario: "lab6-dcgm",
      brief: "The synthetic DCGM exporter and Prometheus alerting stack are deployed. Verify the stranded idle GPU ('money fire') in raw metrics, deliberately trip GPUMemoryPressure and GPUXidErrors via the /scenario endpoint, confirm they fire in Prometheus, then recover back to normal.",
      tasks: [
        {
          title: "Inspect SM_ACTIVE metrics to find the idle GPU",
          desc: "Query <code>localhost:9400/metrics</code> filtered for <code>DCGM_FI_PROF_SM_ACTIVE</code> to spot GPU 3 (L40S) sitting near 0.",
          hint: "Pipe curl localhost:9400/metrics into grep DCGM_FI_PROF_SM_ACTIVE.",
          hintCmds: ["curl -s localhost:9400/metrics | grep DCGM_FI_PROF_SM_ACTIVE"]
        },
        {
          title: "Trip GPUMemoryPressure and verify Prometheus alert",
          desc: "POST <code>name=mem-pressure</code> to <code>localhost:9400/scenario</code> and inspect <code>localhost:9090/api/v1/alerts</code>.",
          hint: "Use curl -X POST to trigger mem-pressure, then query alerts.",
          hintCmds: ["curl -X POST \"localhost:9400/scenario?name=mem-pressure\"", "curl -s localhost:9090/api/v1/alerts"]
        },
        {
          title: "Trip GPUXidErrors and verify critical alert",
          desc: "Inject an XID hardware driver error via <code>name=xid</code> and verify <code>GPUXidErrors</code> fires with its runbook link.",
          hint: "POST name=xid and check Prometheus alerts again.",
          hintCmds: ["curl -X POST \"localhost:9400/scenario?name=xid\"", "curl -s localhost:9090/api/v1/alerts"]
        },
        {
          title: "Restore normal scenario & capture evidence",
          desc: "Reset the exporter back to <code>normal</code> so fault alerts clear, then capture observability evidence.",
          hint: "POST name=normal and run make phase4-evidence.",
          hintCmds: ["curl -X POST \"localhost:9400/scenario?name=normal\"", "make phase4-evidence"]
        }
      ],
      checks: [
        { label: "Inspected DCGM_FI_PROF_SM_ACTIVE metrics", fn: (s) => ({ pass: s.ran.has("obs:dcgm-metrics"), detail: s.ran.has("obs:dcgm-metrics") ? "Spotted GPU 3 (L40S) idle money-fire." : "Run: curl -s localhost:9400/metrics | grep DCGM_FI_PROF_SM_ACTIVE" }) },
        { label: "Tripped GPUMemoryPressure alert", fn: (s) => ({ pass: s.ran.has("obs:tripped-mem"), detail: s.ran.has("obs:tripped-mem") ? "GPUMemoryPressure triggered (>95% FB)." : "Run: curl -X POST \"localhost:9400/scenario?name=mem-pressure\"" }) },
        { label: "Tripped GPUXidErrors critical alert", fn: (s) => ({ pass: s.ran.has("obs:tripped-xid"), detail: s.ran.has("obs:tripped-xid") ? "GPUXidErrors fired with runbook annotation." : "Run: curl -X POST \"localhost:9400/scenario?name=xid\"" }) },
        { label: "Recovered exporter back to normal state", fn: (s) => ({ pass: s.ran.has("obs:tripped-xid") && s.obs.dcgmScenario === "normal", detail: s.obs.dcgmScenario === "normal" ? "Exporter restored to normal." : "Run: curl -X POST \"localhost:9400/scenario?name=normal\"" }) },
        { label: "Captured observability evidence", fn: (s) => ({ pass: s.ran.has("obs:evidence"), detail: s.ran.has("obs:evidence") ? "Prometheus targets/rules/alerts captured." : "Run: make phase4-evidence" }) }
      ],
      walkthrough: [
        { cmd: "curl -s localhost:9400/metrics | grep DCGM_FI_PROF_SM_ACTIVE", note: "Spot GPU 3 (L40S) near 0.01 SM_ACTIVE." },
        { cmd: "curl -X POST \"localhost:9400/scenario?name=mem-pressure\"", note: "Push framebuffer usage to 98%." },
        { cmd: "curl -s localhost:9090/api/v1/alerts", note: "Verify GPUMemoryPressure FIRING." },
        { cmd: "curl -X POST \"localhost:9400/scenario?name=xid\"", note: "Inject XID error event." },
        { cmd: "curl -s localhost:9090/api/v1/alerts", note: "Verify GPUXidErrors FIRING with runbook link." },
        { cmd: "curl -X POST \"localhost:9400/scenario?name=normal\"", note: "Reset metrics to healthy baseline." },
        { cmd: "make phase4-evidence", note: "Capture observability proof." }
      ]
    },
    {
      id: "lab-vllm-slo",
      num: 7,
      title: "Inference SLO Saturation & KV Cache Sizing",
      track: "obs",
      lessonId: "3B",
      duration: "15 min",
      examStyle: false,
      scenario: "lab7-vllm",
      brief: "Inspect the synthetic vLLM metrics exporter, drive the server into KV-cache saturation, confirm token-SLO alerts fire, calculate the KV-cache concurrency limit at 8,192 context using kv-calc.py, and recover the server.",
      tasks: [
        {
          title: "Inspect baseline vLLM metrics",
          desc: "Check <code>localhost:8000/metrics</code> for running/waiting requests and <code>vllm:gpu_cache_usage_perc</code>.",
          hint: "Curl localhost:8000/metrics.",
          hintCmds: ["curl -s localhost:8000/metrics"]
        },
        {
          title: "Trigger saturation and inspect firing SLO alerts",
          desc: "POST <code>name=saturation</code> to <code>localhost:8000/scenario</code> and check Prometheus alerts.",
          hint: "Trigger saturation, then query localhost:9090/api/v1/alerts.",
          hintCmds: ["curl -X POST \"localhost:8000/scenario?name=saturation\"", "curl -s localhost:9090/api/v1/alerts"]
        },
        {
          title: "Size KV cache ceiling at 8,192 context",
          desc: "Run <code>python3 kv-calc.py --context 8192</code> to find the exact concurrency ceiling on a 48 GiB GPU.",
          hint: "Pass --context 8192 to kv-calc.py.",
          hintCmds: ["python3 kv-calc.py --context 8192"]
        },
        {
          title: "Recover vLLM exporter to normal",
          desc: "Reset <code>localhost:8000/scenario?name=normal</code> so queue backlog and preemptions clear.",
          hint: "POST name=normal to port 8000.",
          hintCmds: ["curl -X POST \"localhost:8000/scenario?name=normal\""]
        }
      ],
      checks: [
        { label: "Inspected baseline vLLM metrics", fn: (s) => ({ pass: s.ran.has("vllm:metrics"), detail: s.ran.has("vllm:metrics") ? "Read vllm: gauges and histograms." : "Run: curl -s localhost:8000/metrics" }) },
        { label: "Triggered saturation & verified SLO alerts", fn: (s) => ({ pass: s.ran.has("vllm:sat") && s.ran.has("obs:alerts"), detail: s.ran.has("vllm:sat") ? "Observed QueueBacklog, KVCacheNearFull, Preemptions, TTFTSLO firing." : "Trigger saturation and check alerts." }) },
        { label: "Calculated 8,192-context KV ceiling", fn: (s) => ({ pass: s.ran.has("kv:8192"), detail: s.ran.has("kv:8192") ? "Computed ~75 concurrent requests @ 8,192 ctx." : "Run: python3 kv-calc.py --context 8192" }) },
        { label: "Recovered vLLM server back to normal", fn: (s) => ({ pass: s.ran.has("vllm:sat") && s.obs.vllmScenario === "normal", detail: s.obs.vllmScenario === "normal" ? "Server returned to normal." : "Run: curl -X POST \"localhost:8000/scenario?name=normal\"" }) }
      ],
      walkthrough: [
        { cmd: "curl -s localhost:8000/metrics", note: "Read healthy baseline (~35% KV cache, 0 waiting)." },
        { cmd: "curl -X POST \"localhost:8000/scenario?name=saturation\"", note: "Drive KV cache to 98% and queue to ~90 waiting." },
        { cmd: "curl -s localhost:9090/api/v1/alerts", note: "Verify all 4 saturation alerts firing." },
        { cmd: "python3 kv-calc.py --context 8192", note: "Confirm concurrency halves to ~75 at 8k context." },
        { cmd: "curl -X POST \"localhost:8000/scenario?name=normal\"", note: "Restore healthy serving state." }
      ]
    },
    {
      id: "lab-bcm-lifecycle",
      num: 8,
      title: "BCM-Style Node Provision, Health-Gate & Patch",
      track: "inf",
      lessonId: "5",
      duration: "15 min",
      examStyle: false,
      scenario: "lab8-lifecycle",
      brief: "A freshly provisioned node kwok-lifecycle-demo has booted golden image v1 with lifecycle=provisioning and a NoSchedule health-gate taint. Verify its GPU health, open the gate to in-service, patch it via cordon/drain to image v2, or run the full automated drill.",
      tasks: [
        {
          title: "Inspect the newly provisioned gated node",
          desc: "Check <code>kwok-lifecycle-demo</code> labels (<code>lifecycle=provisioning</code>, <code>image-version=v1</code>).",
          hint: "List nodes with lifecycle and image-version labels.",
          hintCmds: ["kubectl get nodes -L node.lab/lifecycle,node.lab/image-version"]
        },
        {
          title: "Pass health-gate & open node to service",
          desc: "Label <code>kwok-lifecycle-demo</code> as <code>node.lab/lifecycle=in-service</code> and remove the <code>node.lab/health-gate-</code> taint.",
          hint: "Use kubectl label node and kubectl taint node ... -",
          hintCmds: [
            "kubectl label node kwok-lifecycle-demo node.lab/lifecycle=in-service --overwrite",
            "kubectl taint node kwok-lifecycle-demo node.lab/health-gate-"
          ]
        },
        {
          title: "Execute rolling patch to v2 & retire via lifecycle drill",
          desc: "Cordon the node and run <code>make phase6-drill</code> to complete the full v1 → v2 reimage and retirement cycle.",
          hint: "Cordon kwok-lifecycle-demo or run make phase6-drill.",
          hintCmds: ["kubectl cordon kwok-lifecycle-demo", "make phase6-drill"]
        }
      ],
      checks: [
        { label: "Inspected lifecycle & image-version labels", fn: (s) => ({ pass: s.ran.has("lc:get-nodes"), detail: s.ran.has("lc:get-nodes") ? "Verified v1 provisioning state." : "Run: kubectl get nodes -L node.lab/lifecycle,node.lab/image-version" }) },
        { label: "Opened health-gate (in-service + taint removed)", fn: (s) => ({ pass: s.ran.has("lc:in-service") && s.ran.has("lc:untaint"), detail: s.ran.has("lc:in-service") && s.ran.has("lc:untaint") ? "Node admitted to active service." : "Label lifecycle=in-service and remove node.lab/health-gate- taint." }) },
        { label: "Completed v1→v2 patch and retire lifecycle", fn: (s) => ({ pass: s.ran.has("lc:drill"), detail: s.ran.has("lc:drill") ? "Full 5-stage BCM-style lifecycle completed." : "Run: make phase6-drill" }) }
      ],
      walkthrough: [
        { cmd: "kubectl get nodes -L node.lab/lifecycle,node.lab/image-version", note: "Confirm kwok-lifecycle-demo is provisioning at v1." },
        { cmd: "kubectl label node kwok-lifecycle-demo node.lab/lifecycle=in-service --overwrite", note: "Flip lifecycle state after GPU health check passes." },
        { cmd: "kubectl taint node kwok-lifecycle-demo node.lab/health-gate-", note: "Remove NoSchedule gate taint so workloads can bind." },
        { cmd: "kubectl cordon kwok-lifecycle-demo", note: "Prevent new pods before maintenance." },
        { cmd: "make phase6-drill", note: "Execute full provision → health-gate → in-service → patch v2 → retire transitions." }
      ]
    }
  ];

  /* ------------------------------------------------------------------------
     40 English Scenario & Conceptual Questions across all 4 Tracks
     ------------------------------------------------------------------------ */
  const QUESTIONS = [
    // Track 1: K8s GPU Scheduling (14 questions)
    {
      id: "q1", track: "k8s", lessonId: "1",
      prompt: "Why does simulating GPU nodes with KWOK + fake-gpu-operator exercise the exact same default kube-scheduler code path as physical NVIDIA GPUs?",
      options: [
        "Because KWOK emulates CUDA PTX kernels inside Docker containers.",
        "Because kube-scheduler treats nvidia.com/gpu purely as an integer extended resource compared against node allocatable capacity.",
        "Because fake-gpu-operator compiles a virtual NVIDIA kernel module into macOS.",
        "Because kind bypasses the Kubernetes API server and schedules directly onto the host GPU."
      ],
      answer: 1,
      explanation: "The default Kubernetes scheduler never talks to GPU hardware or drivers. It matches integer resource requests against node status.allocatable integers—making fake GPU nodes a legitimate control-plane simulation.",
      distractors: [
        "KWOK creates pure API node objects with no kubelet and executes zero CUDA kernels.",
        "fake-gpu-operator patches Kubernetes API resources and runs synthetic exporters; it never loads kernel drivers.",
        "kind runs a real Kubernetes API server and scheduler; it does not access host GPUs."
      ]
    },
    {
      id: "q2", track: "k8s", lessonId: "1",
      prompt: "In Lesson 1, pod cuda-train-16gpu requests nvidia.com/gpu: 16 on a fleet with 32 total GPUs (2×8 A100, 1×8 H100, 2×4 L40S). What happens?",
      options: [
        "It schedules across two 8-GPU A100 nodes automatically.",
        "It runs with 8 GPUs and throttles the remaining 8.",
        "It stays Pending with FailedScheduling: Insufficient nvidia.com/gpu because no single node has 16 GPUs.",
        "Kubernetes rejects the pod immediately at kubectl apply time."
      ],
      answer: 2,
      explanation: "A single Kubernetes Pod must land on a single Node. Even though the cluster has 32 GPUs total, the largest node only advertises 8 GPUs, causing Insufficient nvidia.com/gpu.",
      distractors: [
        "Kubernetes cannot split a single Pod across two nodes; multi-node training requires multiple pods (e.g., PyTorchJob / PodGroup).",
        "Extended resources like nvidia.com/gpu are indivisible per pod—the scheduler never partially allocates them.",
        "Unlike Slurm (which rejects impossible node configs at submit time), Kubernetes accepts the Pod and leaves it Pending."
      ]
    },
    {
      id: "q3", track: "k8s", lessonId: "1",
      prompt: "Pod cuda-needs-b200 specifies nodeSelector: { gpu-pool: b200 } on the Lesson 1 fleet. Which scheduler event appears in kubectl describe pod?",
      options: [
        "Insufficient nvidia.com/gpu",
        "node(s) didn't match Pod's node affinity/selector",
        "CardInsufficientMemory",
        "Unschedulable: QOSMaxGRESPerUser"
      ],
      answer: 1,
      explanation: "Because no node carries the label gpu-pool=b200, kube-scheduler filters out every node on the selector predicate before even checking GPU counts.",
      distractors: [
        "Insufficient nvidia.com/gpu occurs when candidate nodes match selectors but lack enough free GPUs.",
        "CardInsufficientMemory is a HAMi scheduler rejection when requested gpumem exceeds available device VRAM.",
        "QOSMaxGRESPerUser is a Slurm pending reason, not a Kubernetes event."
      ]
    },
    {
      id: "q4", track: "k8s", lessonId: "1",
      prompt: "What are the complementary roles of KWOK and run.ai's fake-gpu-operator in the Lesson 1 fleet?",
      options: [
        "KWOK runs CUDA workloads; fake-gpu-operator builds Docker images.",
        "KWOK creates lightweight fake Kubernetes nodes; fake-gpu-operator advertises nvidia.com/gpu topology and synthetic DCGM metrics onto those nodes.",
        "They are competing alternatives—you must uninstall KWOK before installing fake-gpu-operator.",
        "KWOK provides Prometheus alerts; fake-gpu-operator provides Slurm accounting."
      ],
      answer: 1,
      explanation: "KWOK manages fake Node/Pod lifecycle objects in the API server, while fake-gpu-operator adds the operator-shaped GPU resource advertisement and synthetic DCGM_FI_* metrics layer.",
      distractors: [
        "Neither tool runs real CUDA kernels or builds container images.",
        "They are explicitly complementary: KWOK = nodes, fake-gpu-operator = GPUs on those nodes.",
        "Prometheus alerting is Lesson 3 and Slurm is Lesson 2."
      ]
    },
    {
      id: "q5", track: "k8s", lessonId: "1B",
      prompt: "Why does Lesson 1B's KAI Scheduler require Lesson 1's fake-gpu-operator rather than bare KWOK nodes with hand-patched nvidia.com/gpu integers?",
      options: [
        "KAI Scheduler reads GPU topology published by a GPU operator rather than scheduling solely against raw hand-patched integers.",
        "KAI Scheduler only runs on physical H100 nodes.",
        "Bare KWOK cannot create namespaces.",
        "fake-gpu-operator installs Slurm inside Kubernetes."
      ],
      answer: 0,
      explanation: "KAI Scheduler's GPU accounting derives from GPU-operator topology metadata, which fake-gpu-operator supplies on the shared Lesson 1 fleet.",
      distractors: [
        "Lesson 1B explicitly validates KAI quota enforcement on the fake-gpu-operator simulation fleet with no physical GPU.",
        "Namespaces are core Kubernetes API objects unrelated to KWOK.",
        "fake-gpu-operator has nothing to do with Slurm."
      ]
    },
    {
      id: "q6", track: "k8s", lessonId: "1B",
      prompt: "Which two manifest fields route a Pod through KAI Scheduler into the team-prod queue?",
      options: [
        "runtimeClassName: nvidia and label team: prod",
        "schedulerName: kai-scheduler and label kai.scheduler/queue: team-prod",
        "nodeSelector: { queue: team-prod } and annotation gpu/kai: true",
        "priorityClassName: team-prod and containerPort: 9400"
      ],
      answer: 1,
      explanation: "Setting spec.schedulerName: kai-scheduler hands scheduling off from default kube-scheduler to KAI, and metadata.labels['kai.scheduler/queue'] binds the pod to its target queue.",
      distractors: [
        "runtimeClassName selects the container runtime (e.g., nvidia container toolkit), not the scheduler queue.",
        "nodeSelector filters nodes, not KAI Queue CRDs.",
        "priorityClassName sets pod priority, not queue membership."
      ]
    },
    {
      id: "q7", track: "k8s", lessonId: "1B",
      prompt: "What problem does gang scheduling (e.g., KAI batch-min-member or Volcano PodGroup) prevent in distributed GPU training?",
      options: [
        "GPU thermal throttling above 90°C.",
        "Partial-allocation deadlocks where multiple distributed jobs each hold some GPUs and wait forever for the rest.",
        "Container image pull rate limiting from Docker Hub.",
        "Memory leaks inside Prometheus TSDB."
      ],
      answer: 1,
      explanation: "Without all-or-nothing gang admission, two 10-GPU jobs on a 16-GPU cluster could each grab 8 GPUs and deadlock forever waiting for 2 more.",
      distractors: [
        "Thermal throttling is a hardware/cooling issue monitored via DCGM_FI_DEV_GPU_TEMP.",
        "Image pull rate limits are registry/containerd concerns.",
        "Prometheus TSDB retention is unrelated to distributed job scheduling."
      ]
    },
    {
      id: "q8", track: "k8s", lessonId: "1C",
      prompt: "You need hard, hardware-enforced memory and compute isolation on an H100 cluster for untrusted multi-tenant workloads. Which GPU sharing mechanism fits best?",
      options: [
        "NVIDIA device plugin Time-Slicing",
        "MIG (Multi-Instance GPU)",
        "Default kube-scheduler integer scheduling",
        "KWOK fake nodes"
      ],
      answer: 1,
      explanation: "MIG partitions supported datacenter GPUs (A100/A30/H100/H200/Blackwell) in hardware, providing strict memory and compute fault isolation.",
      distractors: [
        "Time-slicing provides zero memory or compute isolation—one pod can OOM the entire card.",
        "Default integer scheduling assigns whole GPUs rather than sharing one GPU across tenants.",
        "KWOK is a simulation tool, not a GPU sharing runtime."
      ]
    },
    {
      id: "q9", track: "k8s", lessonId: "1C",
      prompt: "You want to pack three small inference pods onto one rented RTX A6000 or L4 (non-MIG) GPU with enforced per-pod VRAM limits. Which sharing mechanism should you pick?",
      options: [
        "MIG",
        "Time-slicing",
        "HAMi (software GPU virtualization with HAMi-core)",
        "Slurm fake GRES"
      ],
      answer: 2,
      explanation: "RTX A6000 and L4 do not support MIG, and time-slicing has no memory isolation. HAMi advertises virtual GPUs and uses HAMi-core (libvgpu.so) to enforce memory caps at the CUDA API level.",
      distractors: [
        "Ada Lovelace (L4/L40S) and RTX A6000 do not support hardware MIG.",
        "Time-slicing cannot enforce per-pod VRAM limits.",
        "Fake GRES is a simulation mechanism for Slurm scheduling."
      ]
    },
    {
      id: "q10", track: "k8s", lessonId: "1C",
      prompt: "In HAMi's Lesson 1C simulation lab, what does the fake fleet genuinely prove versus what MUST be proved on a real GPU in Lesson 6?",
      options: [
        "Simulation proves CUDA malloc refusal; real GPU proves YAML syntax.",
        "Simulation proves scheduling arithmetic (fractional placement & CardInsufficientMemory rejection); real GPU proves multi-pod co-residency and HAMi-core memory enforcement.",
        "Simulation proves NVLink bandwidth; real GPU proves Prometheus scraping.",
        "Both simulation and real GPU prove identical hardware isolation."
      ],
      answer: 1,
      explanation: "This is the core decision-vs-enforcement boundary: scheduling arithmetic over gpumem/gpucores is control-plane logic (free simulation), while intercepting CUDA allocations via libvgpu.so requires a real GPU.",
      distractors: [
        "CUDA malloc refusal cannot occur without real CUDA execution on physical hardware.",
        "Simulation never proves NVLink bandwidth.",
        "Fake fleets explicitly cannot prove runtime isolation or multi-pod co-residency."
      ]
    },
    {
      id: "q11", track: "k8s", lessonId: "1C",
      prompt: "In HAMi's fractional pod spec, what unit does nvidia.com/gpumem: 3000 represent?",
      options: [
        "3,000 bytes",
        "3,000 MiB of GPU framebuffer memory",
        "3,000 CUDA cores",
        "3,000 milliseconds of time-slice quantum"
      ],
      answer: 1,
      explanation: "In HAMi, 1 unit of nvidia.com/gpumem equals 1 MiB (~3 GiB for 3000), while nvidia.com/gpucores is a percentage (1–100%).",
      distractors: [
        "gpumem is in MiB, not raw bytes.",
        "Compute share is specified via nvidia.com/gpucores (in percent), not gpumem.",
        "HAMi uses memory and core-percentage budgets, not millisecond quantums."
      ]
    },
    {
      id: "q12", track: "k8s", lessonId: "1D",
      prompt: "When switching Lesson 1D's Volcano scale simulation from medium.json (160 nodes) back to small.json (5 nodes), why must stale scale-sim nodes be reconciled and removed?",
      options: [
        "Because Volcano refuses to start if more than 10 nodes exist.",
        "Because leftover fake nodes would give overflow-gang enough GPUs to schedule, silently invalidating the gang-pending demonstration.",
        "Because kind deletes the entire cluster if node counts shrink.",
        "Because jq cannot parse JSON files after medium.json runs."
      ],
      answer: 1,
      explanation: "overflow-gang is sized from the target topology file. If 155 stale nodes from medium.json remain in the cluster, overflow-gang will unexpectedly fit and run instead of proving gang hold behavior.",
      distractors: [
        "Volcano is specifically designed for large fleets (hundreds/thousands of nodes).",
        "kind does not auto-delete clusters when KWOK nodes change.",
        "jq has no state across runs."
      ]
    },
    {
      id: "q13", track: "k8s", lessonId: "1D",
      prompt: "Which two Volcano CRDs work together in Lesson 1D to enforce team boundaries and all-or-nothing distributed job admission?",
      options: [
        "Deployment and HorizontalPodAutoscaler",
        "Queue and PodGroup",
        "ServiceMonitor and PrometheusRule",
        "StorageClass and PersistentVolumeClaim"
      ],
      answer: 1,
      explanation: "Volcano Queue models team/project capacity boundaries while PodGroup defines minMember for all-or-nothing gang scheduling.",
      distractors: [
        "Deployments schedule pods independently without gang semantics.",
        "ServiceMonitor and PrometheusRule belong to Prometheus Operator (Lesson 3).",
        "StorageClass/PVC manage storage, not GPU gang scheduling."
      ]
    },
    {
      id: "q14", track: "k8s", lessonId: "6",
      prompt: "In Lesson 6 Part C (HAMi + NVIDIA GPU Operator coexistence on one node), what must be configured to prevent resource conflicts?",
      options: [
        "Install both device plugins on different TCP ports.",
        "Disable the GPU Operator's device plugin (devicePlugin.enabled=false) so HAMi's device plugin exclusively owns nvidia.com/gpu.",
        "Uninstall the NVIDIA host driver before installing HAMi.",
        "Run Kubernetes without a kubelet."
      ],
      answer: 1,
      explanation: "Only one device plugin may advertise nvidia.com/gpu on a node. In coexistence mode, GPU Operator manages the base stack (driver/toolkit/DCGM) while its device plugin is disabled in favor of HAMi.",
      distractors: [
        "Device plugins register over kubelet Unix sockets by resource name, not independent TCP ports.",
        "HAMi still requires a working NVIDIA driver and container toolkit underneath.",
        "Real GPU nodes require a running kubelet."
      ]
    },

    // Track 2: Slurm GPU Platform (7 questions)
    {
      id: "q15", track: "slurm", lessonId: "2",
      prompt: "How does Slurm handle a job requesting --gres=gpu:16 when every compute node only has 8 GPUs, compared to Kubernetes?",
      options: [
        "Both Slurm and Kubernetes leave the job Pending forever.",
        "Slurm rejects the job immediately at sbatch submit time ('Requested node configuration is not available'), whereas Kubernetes accepts it and leaves it Pending.",
        "Slurm automatically splits the single-node request across two 8-GPU nodes without asking.",
        "Kubernetes rejects it at kubectl apply while Slurm accepts it."
      ],
      answer: 1,
      explanation: "A classic scheduler contrast: Slurm validates static node configuration limits upfront at submit time and refuses impossible single-node GRES requests immediately.",
      distractors: [
        "Slurm fails fast on impossible node GRES configs rather than queueing indefinitely.",
        "Slurm only allocates across multiple nodes if you explicitly request --nodes=2 --gres=gpu:8.",
        "This reverses the actual behavior of the two schedulers."
      ]
    },
    {
      id: "q16", track: "slurm", lessonId: "2",
      prompt: "In Slurm, what is the difference between GRES and TRES?",
      options: [
        "GRES is for CPUs; TRES is only for InfiniBand networks.",
        "GRES (Generic Resource) declares consumable per-node devices like gpu:8; TRES (Trackable Resource) unifies CPU, memory, nodes, and GRES for accounting, fair-share, and QoS limits.",
        "GRES runs inside MariaDB; TRES runs inside kubelet.",
        "They are identical aliases for the same slurm.conf directive."
      ],
      answer: 1,
      explanation: "Nodes advertise devices via GRES (gres.conf / slurm.conf), and slurmdbd/QoS track and cap usage across users/accounts via TRES (e.g., MaxTRESPerUser=gres/gpu=4).",
      distractors: [
        "GRES specifically models generic consumable hardware like GPUs, not standard CPUs.",
        "slurmdbd uses MariaDB for accounting, and kubelet is Kubernetes, not Slurm.",
        "GRES and TRES serve distinct roles (device declaration vs accounting/limit tracking)."
      ]
    },
    {
      id: "q17", track: "slurm", lessonId: "2",
      prompt: "Running squeue -l shows job 102 (gpu-qoscap) in state PD with REASON QOSMaxGRESPerUser. What does this mean?",
      options: [
        "All cluster GPUs are physically broken.",
        "The user's requested GPU count exceeds the per-user GRES cap configured on their Slurm QoS.",
        "The Slurm MariaDB container has run out of disk space.",
        "The node was manually drained by an admin."
      ],
      answer: 1,
      explanation: "QOSMaxGRESPerUser means the job is held by an accounting/policy cap (e.g., max 4 GPUs per user), not necessarily because the cluster is out of physical GPUs.",
      distractors: [
        "Hardware failure would put nodes in down/drain state (ReqNodeNotAvail), not QOSMaxGRESPerUser.",
        "Database disk exhaustion causes accounting errors, not a QoS limit reason.",
        "Drained nodes produce ReqNodeNotAvail or Resources, not QOSMaxGRESPerUser."
      ]
    },
    {
      id: "q18", track: "slurm", lessonId: "2",
      prompt: "Which command gracefully stops Slurm from scheduling new jobs onto node1 while allowing currently running jobs to finish?",
      options: [
        "scontrol delete node=node1",
        "scontrol update nodename=node1 state=drain reason=\"maintenance\"",
        "sbatch --drain node1",
        "kubectl drain node1"
      ],
      answer: 1,
      explanation: "scontrol update nodename=node1 state=drain transitions an allocated node to draining (drng) so running work finishes safely before maintenance.",
      distractors: [
        "scontrol delete is not the maintenance drain workflow.",
        "sbatch submits batch scripts; it does not modify node states.",
        "kubectl drain operates on Kubernetes nodes, not Slurm compute nodes."
      ]
    },
    {
      id: "q19", track: "slurm", lessonId: "2",
      prompt: "Which Slurm component stores historical job records queried by sacct and sreport?",
      options: [
        "slurmd on each compute node",
        "slurmdbd backed by MariaDB/MySQL",
        "munge daemon",
        "kube-state-metrics"
      ],
      answer: 1,
      explanation: "slurmctld forwards accounting events to slurmdbd, which persists job history, TRES usage, and QoS associations in MariaDB/MySQL.",
      distractors: [
        "slurmd launches and supervises processes on compute nodes; it doesn't store historical accounting.",
        "munge provides cryptographic authentication between Slurm daemons.",
        "kube-state-metrics is a Kubernetes Prometheus exporter."
      ]
    },
    {
      id: "q20", track: "slurm", lessonId: "2",
      prompt: "In Lesson 2's Slurm-in-Docker lab, how does slurmd register gpu:8 on compute nodes that have no physical NVIDIA GPUs?",
      options: [
        "By mounting /dev/null as a CUDA runtime.",
        "By creating 8 dummy char-device nodes (mknod, major 195) referenced by File= in gres.conf.",
        "By installing the NVIDIA GPU Operator inside Docker.",
        "By disabling slurmctld."
      ],
      answer: 1,
      explanation: "The container entrypoint creates 8 empty character device files matching gres.conf File= paths so slurmd registers gpu:8 for control-plane scheduling tests without a driver.",
      distractors: [
        "/dev/null is not used to register 8 distinct GPU GRES slots.",
        "GPU Operator is a Kubernetes operator, not part of Slurm-in-Docker.",
        "slurmctld is the active scheduler being tested."
      ]
    },
    {
      id: "q21", track: "slurm", lessonId: "2",
      prompt: "After completing maintenance on a drained Slurm node, how do you return node1 to active scheduling?",
      options: [
        "scontrol update nodename=node1 state=resume",
        "squeue --resume node1",
        "sacct --enable node1",
        "sinfo --online node1"
      ],
      answer: 0,
      explanation: "scontrol update nodename=<node> state=resume clears the drain state and allows slurmctld to schedule jobs onto the node again.",
      distractors: [
        "squeue only inspects the job queue.",
        "sacct queries historical accounting records.",
        "sinfo is read-only node/partition status."
      ]
    },

    // Track 3: GPU & Inference Observability (10 questions)
    {
      id: "q22", track: "obs", lessonId: "3",
      prompt: "Why is DCGM_FI_DEV_GPU_UTIL often called 'the liar' in GPU fleet observability?",
      options: [
        "It always returns 0% on A100 and H100 GPUs.",
        "It reports 100% if any single tiny kernel was resident during the sampling window, even when most SMs are idle.",
        "It measures CPU usage instead of GPU usage.",
        "It cannot be scraped by Prometheus."
      ],
      answer: 1,
      explanation: "DCGM_FI_DEV_GPU_UTIL only measures the fraction of time at least one kernel was active—not how full the GPU was. DCGM_FI_PROF_SM_ACTIVE and SM_OCCUPANCY reveal real compute efficiency.",
      distractors: [
        "It reports non-zero values on A100/H100; the issue is over-reporting utilization.",
        "It measures GPU kernel residency, not CPU usage.",
        "DCGM Exporter exposes it natively in Prometheus format."
      ]
    },
    {
      id: "q23", track: "obs", lessonId: "3",
      prompt: "Which metric combination defines the 'money fire' (GPUAllocatedButIdle) alert in Lesson 3?",
      options: [
        "High GPU temperature (> 90°C) and high SM_ACTIVE (> 0.90)",
        "Very low SM_ACTIVE (< 0.05) while framebuffer memory is allocated (FB_USED / total > 0.02)",
        "Zero PCIe bytes and zero allocated pods",
        "High XID errors and exporter pod scaled to 0"
      ],
      answer: 1,
      explanation: "An allocated-but-idle GPU holds VRAM (blocking other workloads and burning GPU-hour spend) while doing practically zero compute (SM_ACTIVE < 5%).",
      distractors: [
        "High temp + high SM_ACTIVE indicates a heavily working GPU running hot, not an idle one.",
        "Zero allocated pods means the GPU is legitimately free in the pool.",
        "XID errors indicate hardware/driver faults, not idle waste."
      ]
    },
    {
      id: "q24", track: "obs", lessonId: "3",
      prompt: "Applying the USE method (Utilization, Saturation, Errors) to a GPU fleet, where do Saturation signals primarily live?",
      options: [
        "Inside DCGM_FI_DEV_GPU_TEMP",
        "In the schedulers and serving queues (Pending K8s GPU pods, Slurm Resources-pending jobs, vLLM num_requests_waiting)",
        "Inside the NVIDIA host kernel driver version string",
        "In /etc/hosts"
      ],
      answer: 1,
      explanation: "DCGM measures device utilization and hardware errors, but saturation (demand exceeding capacity) lives in control-plane queues—which is why saturation panels work even on $0 simulations.",
      distractors: [
        "GPU temperature is a thermal/health signal, not queue saturation.",
        "Driver version is static inventory metadata.",
        "/etc/hosts has no telemetry."
      ]
    },
    {
      id: "q25", track: "obs", lessonId: "3",
      prompt: "During Lesson 3's break-it drill, scaling fake-dcgm-exporter to 0 replicas trips which Prometheus alert?",
      options: [
        "GPUXidErrors",
        "DCGMExporterAbsent",
        "GPUMemoryPressure",
        "GPUThermalHigh"
      ],
      answer: 1,
      explanation: "DCGMExporterAbsent uses absent(DCGM_FI_DEV_GPU_UTIL) == 1 to detect when DCGM telemetry stops being scraped altogether.",
      distractors: [
        "GPUXidErrors requires DCGM_FI_DEV_XID_ERRORS > 0 to be scraped.",
        "GPUMemoryPressure triggers when FB_USED/total > 95%.",
        "GPUThermalHigh triggers when DCGM_FI_DEV_GPU_TEMP > 90°C."
      ]
    },
    {
      id: "q26", track: "obs", lessonId: "3",
      prompt: "What does a non-zero DCGM_FI_DEV_XID_ERRORS metric indicate on a real GPU cluster?",
      options: [
        "A normal container restart",
        "A driver-reported GPU hardware, memory (ECC), or fatal execution error event requiring immediate triage",
        "A successful vLLM prefix cache hit",
        "A Kubernetes queue quota resize"
      ],
      answer: 1,
      explanation: "XID codes are NVIDIA driver error events (e.g., Xid 79 fallen off bus, Xid 48 double-bit ECC, Xid 31 MMU fault)—the primary hardware-health canary to page on.",
      distractors: [
        "Normal container restarts do not emit GPU XID errors.",
        "Prefix cache hits are tracked by vllm:prefix_cache_hits_total.",
        "Queue resizes are scheduler API updates."
      ]
    },
    {
      id: "q27", track: "obs", lessonId: "3B",
      prompt: "What server-side vLLM metric pattern signals that an inference replica has hit saturation?",
      options: [
        "vllm:num_requests_waiting stays at 0 while generation_tokens_total climbs.",
        "vllm:num_requests_waiting climbs steadily while output tokens/sec (rate(vllm:generation_tokens_total[5m])) flattens.",
        "vllm:prefix_cache_hits_total reaches 90%.",
        "vllm:gpu_cache_usage_perc stays at 0.25."
      ],
      answer: 1,
      explanation: "Rising queue depth with flat output throughput is the server-side mirror of the goodput cliff: the GPU cannot clear work faster, so every new user waits longer.",
      distractors: [
        "Zero waiting with climbing throughput is healthy scaling below the knee.",
        "High prefix cache hit rate improves TTFT and saves KV memory.",
        "25% KV cache usage indicates ample memory headroom."
      ]
    },
    {
      id: "q28", track: "obs", lessonId: "3B",
      prompt: "Which PromQL expression correctly calculates p95 Time-To-First-Token (TTFT) from vLLM's Prometheus histogram?",
      options: [
        "avg(vllm:time_to_first_token_seconds_sum)",
        "histogram_quantile(0.95, sum(rate(vllm:time_to_first_token_seconds_bucket[5m])) by (le))",
        "max(vllm:num_requests_waiting)",
        "rate(vllm:generation_tokens_total[5m]) / 0.95"
      ],
      answer: 1,
      explanation: "Prometheus percentiles require taking rate() over cumulative _bucket series, summing by (le), and passing the result to histogram_quantile(0.95, ...).",
      distractors: [
        "Averaging _sum hides tail latency and isn't a valid rate or quantile.",
        "num_requests_waiting is queue depth, not TTFT seconds.",
        "Dividing throughput by 0.95 is mathematically meaningless for latency."
      ]
    },
    {
      id: "q29", track: "obs", lessonId: "3B",
      prompt: "When vllm:num_preemptions_total starts climbing in production, what is happening inside vLLM?",
      options: [
        "The Kubernetes kubelet is upgrading Docker.",
        "The GPU KV cache filled up, forcing vLLM to evict/swap in-flight requests back to the waiting queue.",
        "The model weights finished quantizing to FP8 automatically.",
        "All users disconnected cleanly."
      ],
      answer: 1,
      explanation: "Preemptions happen when running sequences grow their context until KV cache hits 100%, forcing vLLM to pause and recompute/swap requests—directly degrading latency.",
      distractors: [
        "vLLM preemptions are internal KV-cache memory evictions, not kubelet upgrades.",
        "vLLM does not dynamically quantize weights mid-flight.",
        "User disconnects reduce KV load rather than triggering preemptions."
      ]
    },
    {
      id: "q30", track: "obs", lessonId: "3",
      prompt: "What operational discipline does Lesson 3 enforce on every PrometheusRule alert?",
      options: [
        "Every alert must have a 0s for: duration.",
        "No alert ships without a linked runbook annotation pointing to triage steps.",
        "Alerts should only notify finance, never platform ops.",
        "Alerts must be disabled during simulation."
      ],
      answer: 1,
      explanation: "An alert without a runbook creates pager fatigue. Every rule in manifests/alerts.yaml and inference-alerts.yaml carries a runbook annotation into runbooks/.",
      distractors: [
        "Most alerts use a non-zero for: window (e.g., 30s–2m) to avoid flapping on transient spikes.",
        "Health/SLO alerts page ops; idle-GPU dashboards also inform capacity/finance.",
        "The entire point of the break-it drill is testing alerts actively during simulation."
      ]
    },
    {
      id: "q31", track: "obs", lessonId: "3B",
      prompt: "Why is watching DCGM GPU utilization alone insufficient for operating an LLM inference service?",
      options: [
        "DCGM does not work with Prometheus.",
        "A GPU can appear 90%+ busy while TTFT breaches SLOs, queues grow, and requests get preempted.",
        "vLLM disables DCGM metrics automatically.",
        "Inference workloads never use GPU memory."
      ],
      answer: 1,
      explanation: "DCGM answers 'is the silicon busy/healthy?'; vLLM metrics answer 'are users getting tokens within SLO?'. You need both layers.",
      distractors: [
        "DCGM Exporter integrates natively with Prometheus.",
        "DCGM and vLLM exporters run cleanly side by side.",
        "LLM inference is heavily GPU-memory (weights + KV cache) bound."
      ]
    },

    // Track 4: Inference, KV Cache, Lifecycle & Real GPU (9 questions)
    {
      id: "q32", track: "inf", lessonId: "4A",
      prompt: "In a concurrency sweep, increasing concurrency from 2 to 4 raises throughput from 86 to 91 tok/s, but ttft_p95 jumps from 0.82s to 4.52s (SLO = 1.0s) and goodput drops from 100% to 25%. What is this replica's usable capacity?",
      options: [
        "Concurrency 4, because 91 tok/s is the highest throughput.",
        "Concurrency 2, because it is the highest load that still maintains SLO-passing goodput.",
        "Concurrency 8, to maximize GPU utilization.",
        "Zero, because throughput should decrease with load."
      ],
      answer: 1,
      explanation: "Goodput% is the honest scorecard. Running at concurrency 4 blows the latency promise for 75% of users; to serve more than concurrency 2, you scale out replicas.",
      distractors: [
        "Higher raw tok/s while failing 75% of SLOs is a classic serving trap.",
        "Pushing to concurrency 8 worsens latency and errors further past the knee.",
        "Throughput naturally rises with concurrency until saturation—capacity is bounded by SLO."
      ]
    },
    {
      id: "q33", track: "inf", lessonId: "4A",
      prompt: "In LLM inference, which phase dominates Time-To-First-Token (TTFT) as prompt input length grows, and why?",
      options: [
        "Decode, because it processes one output token per forward pass.",
        "Prefill, because the model must compute attention across the entire input prompt before emitting token 1.",
        "Tokenization on the client browser.",
        "Prefix caching eviction."
      ],
      answer: 1,
      explanation: "Prefill is compute-heavy and scales with input prompt tokens, directly setting TTFT. Decode runs per output token (memory-bandwidth bound), setting TPOT and scaling e2e with output length.",
      distractors: [
        "Decode governs TPOT and output-length growth after token 1 has already arrived.",
        "Client tokenization takes microseconds compared to transformer prefill.",
        "Prefix caching reduces prefill cost rather than defining prefill."
      ]
    },
    {
      id: "q34", track: "inf", lessonId: "4B",
      prompt: "What happens to maximum concurrent requests on a fixed GPU when you double per-request context length from 4,096 to 8,192 tokens (holding model & weights constant)?",
      options: [
        "Maximum concurrency stays the same because context is shared across all users.",
        "Maximum concurrency roughly halves because each in-flight request needs twice as much KV cache.",
        "Maximum concurrency doubles due to PagedAttention.",
        "Model weight memory doubles."
      ],
      answer: 1,
      explanation: "Each in-flight request maintains its own KV cache (KV/token × context_length). Doubling context doubles per-request VRAM and cuts max concurrency in half.",
      distractors: [
        "Context is per-request (except shared cached prefixes), never a single shared pool.",
        "PagedAttention eliminates internal fragmentation, not the fundamental math of storing 2× tokens.",
        "Model weight size depends on parameter count and weight dtype, not context length."
      ]
    },
    {
      id: "q35", track: "inf", lessonId: "4B",
      prompt: "Qwen2.5-7B has 28 attention (query) heads but only 4 key-value heads (GQA). How much smaller is its KV cache compared to standard Multi-Head Attention (28 KV heads)?",
      options: [
        "2× smaller",
        "4× smaller",
        "7× smaller (28 / 4)",
        "28× smaller"
      ],
      answer: 2,
      explanation: "The KV formula multiplies by num_key_value_heads (not query heads). Reducing 28 KV heads to 4 shrinks the KV cache by a factor of 28 / 4 = 7×.",
      distractors: [
        "2× reduction comes from switching KV dtype from fp16 (2 B) to fp8 (1 B).",
        "4 is the number of KV heads, not the reduction ratio.",
        "28× would require Multi-Query Attention (1 KV head)."
      ]
    },
    {
      id: "q36", track: "inf", lessonId: "4A",
      prompt: "Using Little's Law (N = λ × W), an inference service receives λ = 20 req/s with mean latency W = 1.5s. Each replica safely holds 8 concurrent requests. At least how many replicas are needed for concurrency alone?",
      options: [
        "2 replicas",
        "3 replicas",
        "4 replicas (N = 30 in-flight; ceil(30 / 8) = 4)",
        "10 replicas"
      ],
      answer: 2,
      explanation: "N = 20 req/s × 1.5s = 30 requests in flight simultaneously. Dividing by 8 concurrent requests/replica gives 3.75 → ceiling of 4 replicas.",
      distractors: [
        "2 replicas only hold 16 concurrent requests, causing severe queueing.",
        "3 replicas only hold 24 concurrent requests (< 30).",
        "10 replicas heavily over-provisions for 30 in-flight requests."
      ]
    },
    {
      id: "q37", track: "inf", lessonId: "5",
      prompt: "In Lesson 5's BCM-style cluster lifecycle drill, why does a newly provisioned node start with a NoSchedule health-gate taint?",
      options: [
        "To permanently block all GPU pods from ever using the node.",
        "To prevent production workloads from landing before scripted health checks verify drivers/GPUs are healthy.",
        "Because Kubernetes requires every node to be tainted during DNS lookup.",
        "To force Slurm to run on the node instead."
      ],
      answer: 1,
      explanation: "Health-gating ensures broken or half-imaged nodes never silently absorb jobs and cause cascading training failures; the taint is removed only after checks pass.",
      distractors: [
        "The taint is removed immediately once the health gate passes (lifecycle=in-service).",
        "Health-gate taints are an operational lifecycle pattern, not a Kubernetes DNS requirement.",
        "Taints are Kubernetes scheduling controls unrelated to starting Slurm."
      ]
    },
    {
      id: "q38", track: "inf", lessonId: "5",
      prompt: "What is the core operational principle behind BCM-style golden software images and node categories?",
      options: [
        "SSH into each GPU node individually to apt-upgrade drivers.",
        "Fleet-level immutability: update the golden image once, then roll nodes via drain → reimage → health-gate → resume to prevent configuration drift.",
        "Run every training job on the head node.",
        "Disable health checks during patching to speed up upgrades."
      ],
      answer: 1,
      explanation: "Treating the image + category as the unit of change eliminates snowflake nodes and configuration drift across hundreds of GPU servers.",
      distractors: [
        "Per-node manual SSH edits are the exact anti-pattern golden images eliminate.",
        "The head node is the management plane and source of truth, not a compute worker.",
        "Skipping health checks risks re-admitting broken nodes after reimaging."
      ]
    },
    {
      id: "q39", track: "inf", lessonId: "6",
      prompt: "Which of the following claims is supported by NEITHER simulation mode NOR single-node Lesson 6 real-GPU mode in ai-factory-ops-lab?",
      options: [
        "Kubernetes Pending-pod triage workflow",
        "HAMi software memory-cap refusal inside a container",
        "Multi-node NCCL collective bandwidth and NVLink/InfiniBand fabric scaling",
        "Real DCGM_FI_* metrics matching nvidia-smi on one node"
      ],
      answer: 2,
      explanation: "Per fake-vs-real-limitations.md, Lesson 6 is single-node by design—neither mode proves multi-node NCCL, NVLink/NVSwitch topology, GPUDirect RDMA, or MIG.",
      distractors: [
        "Pending-pod triage is validated in Lesson 1 simulation mode.",
        "HAMi memory-cap refusal is validated on one real GPU in Lesson 6 Part B.",
        "Real DCGM telemetry matching nvidia-smi is validated in Lesson 6 Part A."
      ]
    },
    {
      id: "q40", track: "inf", lessonId: "4B",
      prompt: "How does prefix caching (automatic prefix caching in vLLM) improve multi-user LLM serving capacity?",
      options: [
        "It compresses model weights to 1-bit integers.",
        "It stores the KV cache for shared prompt prefixes (e.g., system prompt / few-shot preamble) once in VRAM instead of duplicating it for every request.",
        "It moves all token generation onto the client CPU.",
        "It disables attention layers after token 512."
      ],
      answer: 1,
      explanation: "When 50 requests share a 1,024-token system prompt, prefix caching stores that KV block once instead of 50 times—saving gigabytes of VRAM and skipping redundant prefill compute.",
      distractors: [
        "Prefix caching operates on KV cache blocks, not weight quantization.",
        "Generation still executes on the GPU server.",
        "All attention layers remain active for full quality."
      ]
    }
  ];

  /* ------------------------------------------------------------------------
     Cheat Sheet Commands (~60 verified commands from ai-factory-ops-lab)
     ------------------------------------------------------------------------ */
  const CHEATSHEET = [
    // Make Targets
    { cat: "Make Targets", cmd: "make check", desc: "Verify docker, kind, kubectl, helm, kwok, and jq prerequisites" },
    { cat: "Make Targets", cmd: "make help", desc: "Display full Makefile target index across all lab phases" },
    { cat: "Make Targets", cmd: "make phase1-up", desc: "Create kind cluster + KWOK + fake-gpu-operator + 5 fake GPU nodes (32 GPUs)" },
    { cat: "Make Targets", cmd: "make phase1-demo", desc: "Deploy 4 K8s GPU scenarios (schedulable, 16-GPU, b200, queue-pressure)" },
    { cat: "Make Targets", cmd: "make phase1-evidence", desc: "Capture kubectl node/pod/event evidence snapshot" },
    { cat: "Make Targets", cmd: "make phase1-down", desc: "Delete the ai-factory-lab kind cluster" },
    { cat: "Make Targets", cmd: "make phase1d-up", desc: "Create topology-driven scale fleet (default: topology/small.json)" },
    { cat: "Make Targets", cmd: "make phase1d-volcano", desc: "Install Volcano scheduler into volcano-system" },
    { cat: "Make Targets", cmd: "make phase1d-demo", desc: "Run Volcano Queue & PodGroup gang-scheduling scenarios" },
    { cat: "Make Targets", cmd: "make phase3-up", desc: "Build & start Slurm-in-Docker cluster with fake GRES + accounting" },
    { cat: "Make Targets", cmd: "make phase3-demo", desc: "Submit the 4 Slurm GPU scenarios (small, toobig, qoscap, qp array)" },
    { cat: "Make Targets", cmd: "make phase3-drain", desc: "Run Slurm node drain/resume maintenance drill" },
    { cat: "Make Targets", cmd: "make phase4-up", desc: "Deploy fake-dcgm-exporter + kube-prometheus-stack + dashboards + alerts" },
    { cat: "Make Targets", cmd: "make phase4-break", desc: "Trip DCGMExporterAbsent, GPUMemoryPressure, and GPUXidErrors alerts" },
    { cat: "Make Targets", cmd: "make phase5-serve-cpu", desc: "Start $0 Ollama CPU inference server for harness drills" },
    { cat: "Make Targets", cmd: "make phase5-bench", desc: "Run concurrency sweep (1, 2, 4, 8) measuring TTFT, tok/s, goodput%" },
    { cat: "Make Targets", cmd: "make phase5-capacity", desc: "Run Little's Law & $/1M tokens fleet sizing calculator" },
    { cat: "Make Targets", cmd: "make phase6-drill", desc: "Run interactive 5-stage BCM-style K8s node lifecycle drill" },
    { cat: "Make Targets", cmd: "make web-ui", desc: "Launch this interactive Web UI + optional local execution bridge on :8080" },

    // K8s GPU Triage
    { cat: "K8s GPU Triage", cmd: "kubectl get nodes -L nvidia.com/gpu.product -L gpu-pool", desc: "List fleet nodes with GFD GPU product and pool labels" },
    { cat: "K8s GPU Triage", cmd: "kubectl describe node kwok-gpu-a100-0", desc: "Inspect node allocatable nvidia.com/gpu, taints, and allocated pods" },
    { cat: "K8s GPU Triage", cmd: "kubectl get pods -n gpu-demo -o wide", desc: "See Running vs Pending GPU pods and their assigned nodes" },
    { cat: "K8s GPU Triage", cmd: "kubectl describe pod -n gpu-demo cuda-train-16gpu", desc: "Inspect Events to diagnose Insufficient nvidia.com/gpu" },
    { cat: "K8s GPU Triage", cmd: "kubectl describe pod -n gpu-demo cuda-needs-b200", desc: "Inspect Events to diagnose node affinity/selector mismatch" },
    { cat: "K8s GPU Triage", cmd: "kubectl get events -n gpu-demo --sort-by=.lastTimestamp", desc: "Chronological scheduler reasoning for namespace gpu-demo" },
    { cat: "K8s GPU Triage", cmd: "kubectl get pods -n gpu-demo -l app=queue-pressure | grep -c Running", desc: "Count Running replicas under queue pressure (should match ~32 GPUs)" },

    // KAI & HAMi
    { cat: "KAI & HAMi", cmd: "kubectl -n kai-scheduler get pods", desc: "Verify KAI Scheduler controller and webhook pods are Running" },
    { cat: "KAI & HAMi", cmd: "kubectl get queues.scheduling.run.ai", desc: "List KAI hierarchical queues and GPU quotas" },
    { cat: "KAI & HAMi", cmd: "kubectl get pods -n kai-demo -L kai.scheduler/queue -o wide", desc: "Check pod placement grouped by KAI queue label" },
    { cat: "KAI & HAMi", cmd: "make demo-quota", desc: "Lesson 1B Exercise A: fill team-research (8) & team-prod (8) quotas" },
    { cat: "KAI & HAMi", cmd: "make demo-fractional", desc: "Lesson 1C Exercise 1: place fractional GPU pod (3000 MiB, 30% cores)" },
    { cat: "KAI & HAMi", cmd: "make demo-pending", desc: "Lesson 1C Exercise 2: verify CardInsufficientMemory on 999999 MiB request" },
    { cat: "KAI & HAMi", cmd: "kubectl get nodes -o jsonpath='{.items[*].metadata.annotations.hami\\.io/node-nvidia-register}'", desc: "Inspect HAMi node GPU memory/core registration annotation" },

    // Volcano Scale
    { cat: "Volcano Scale", cmd: "make up TOPOLOGY=topology/medium.json", desc: "Scale Lesson 1D fake fleet up to medium topology (reconciles nodes)" },
    { cat: "Volcano Scale", cmd: "kubectl -n volcano-system get pods", desc: "Verify volcano-scheduler, controllers, and admission webhook" },
    { cat: "Volcano Scale", cmd: "kubectl get podgroups -n gpu-scale", desc: "Check Volcano PodGroup gang phases (Running vs Pending)" },
    { cat: "Volcano Scale", cmd: "kubectl get queues.scheduling.volcano.sh", desc: "List Volcano Queue capacities and allocated resources" },

    // Slurm GRES
    { cat: "Slurm GRES", cmd: "docker compose -f portfolio-lab/02-slurm-gpu-platform/docker/docker-compose.yml exec login bash", desc: "Open interactive shell on the Slurm login container" },
    { cat: "Slurm GRES", cmd: "sinfo -N -l", desc: "Show compute nodes, states (idle/alloc/drain), CPUs, and GRES GPUs" },
    { cat: "Slurm GRES", cmd: "squeue -l", desc: "Inspect job queue with STATE and pending REASON column" },
    { cat: "Slurm GRES", cmd: "scontrol show job <JOBID>", desc: "Detailed job GRES request, assigned node, and exact pending reason" },
    { cat: "Slurm GRES", cmd: "scontrol update nodename=node1 state=drain reason=\"lab drill\"", desc: "Gracefully drain compute node without killing active jobs" },
    { cat: "Slurm GRES", cmd: "scontrol update nodename=node1 state=resume", desc: "Return a drained compute node to active scheduling" },
    { cat: "Slurm GRES", cmd: "sacct -X", desc: "Show historical job accounting records (exit code, elapsed, state)" },

    // DCGM & PromQL
    { cat: "DCGM & PromQL", cmd: "curl -s localhost:9400/metrics | grep DCGM_FI_PROF_SM_ACTIVE", desc: "Inspect true SM compute utilization across simulated GPUs" },
    { cat: "DCGM & PromQL", cmd: "curl -X POST \"localhost:9400/scenario?name=mem-pressure\"", desc: "Drive synthetic DCGM GPU framebuffer to 98% (trips GPUMemoryPressure)" },
    { cat: "DCGM & PromQL", cmd: "curl -X POST \"localhost:9400/scenario?name=xid\"", desc: "Inject synthetic XID error (trips critical GPUXidErrors alert)" },
    { cat: "DCGM & PromQL", cmd: "curl -X POST \"localhost:9400/scenario?name=normal\"", desc: "Reset synthetic DCGM exporter back to healthy baseline" },
    { cat: "DCGM & PromQL", cmd: "DCGM_FI_DEV_FB_USED / (DCGM_FI_DEV_FB_USED + DCGM_FI_DEV_FB_FREE) > 0.95", desc: "PromQL expression for GPUMemoryPressure (>95% VRAM)" },
    { cat: "DCGM & PromQL", cmd: "(DCGM_FI_PROF_SM_ACTIVE < 0.05) and (DCGM_FI_DEV_FB_USED / (DCGM_FI_DEV_FB_USED + DCGM_FI_DEV_FB_FREE) > 0.02)", desc: "PromQL expression for GPUAllocatedButIdle ('money fire')" },
    { cat: "DCGM & PromQL", cmd: "histogram_quantile(0.95, sum(rate(vllm:time_to_first_token_seconds_bucket[5m])) by (le))", desc: "PromQL p95 TTFT SLO query from vLLM histogram" },
    { cat: "DCGM & PromQL", cmd: "curl -X POST \"localhost:8000/scenario?name=saturation\"", desc: "Trip synthetic vLLM QueueBacklog, KVCacheNearFull, Preemptions & TTFT alerts" },

    // Inference & KV
    { cat: "Inference & KV", cmd: "python3 portfolio-lab/04-inference-serving/kv-cache/kv-calc.py", desc: "Compute baseline KV cache per token, per request, and max concurrency" },
    { cat: "Inference & KV", cmd: "python3 kv-calc.py --context 8192", desc: "Observe concurrency halving when context doubles from 4k to 8k" },
    { cat: "Inference & KV", cmd: "python3 kv-calc.py --kv-heads 28", desc: "Turn off GQA (4 → 28 KV heads) to quantify 7× VRAM explosion" },
    { cat: "Inference & KV", cmd: "python3 kv-calc.py --weight-dtype int8", desc: "Quantize model weights to reclaim VRAM for KV cache concurrency" },
    { cat: "Inference & KV", cmd: "make phase5-capacity ARGS=\"--target-tokens-per-s 5000 --replica-tokens-per-s 700 --price-per-hour 1.2\"", desc: "Run Little's Law & $/1M tokens fleet sizing with custom measured numbers" },

    // Lifecycle & Real GPU
    { cat: "Lifecycle & Real GPU", cmd: "kubectl get nodes -L node.lab/lifecycle,node.lab/image-version", desc: "Inspect node lifecycle stage and golden image version" },
    { cat: "Lifecycle & Real GPU", cmd: "kubectl taint node kwok-lifecycle-demo node.lab/health-gate-", desc: "Remove health-gate NoSchedule taint after checks pass" },
    { cat: "Lifecycle & Real GPU", cmd: "sudo PUBLIC_IP=<vm-ip> bash portfolio-lab/real-gpu-session/scripts/host-setup.sh", desc: "Lesson 6 Part 0: configure NVIDIA Container Toolkit + k3s on GPU VM" },
    { cat: "Lifecycle & Real GPU", cmd: "portfolio-lab/real-gpu-session/scripts/install-gpu-operator.sh", desc: "Lesson 6 Part A: install NVIDIA GPU Operator + CUDA smoke pod" },
    { cat: "Lifecycle & Real GPU", cmd: "portfolio-lab/real-gpu-session/scripts/capture-evidence.sh", desc: "Lesson 6: package real-GPU evidence tarball before destroying the VM" }
  ];

  /* ------------------------------------------------------------------------
     All 12 Operational Runbooks from runbooks/
     ------------------------------------------------------------------------ */
  const RUNBOOKS = [
    {
      id: "device-plugin-not-advertising-gpus",
      title: "Device Plugin Not Advertising GPUs",
      category: "Kubernetes / GPU",
      file: "runbooks/device-plugin-not-advertising-gpus.md",
      symptom: "Node is Ready, physical GPUs exist on the host, but kubectl describe node shows nvidia.com/gpu: 0 (or field absent).",
      triageCmds: [
        "kubectl get nodes -o custom-columns=NAME:.metadata.name,GPUS:.status.allocatable.nvidia\\.com/gpu",
        "kubectl -n gpu-operator get pods -l app=nvidia-device-plugin-daemonset",
        "kubectl -n gpu-operator logs -l app=nvidia-device-plugin-daemonset --tail=80",
        "nvidia-smi   # on the GPU host"
      ],
      verification: "kubectl describe node <node> shows Capacity & Allocatable nvidia.com/gpu matching host nvidia-smi -L count.",
      prevention: "Gate newly provisioned nodes with a health-gate taint until nvidia.com/gpu >= expected count; ensure containerd default runtime is set to nvidia."
    },
    {
      id: "hami-troubleshooting",
      title: "HAMi Troubleshooting (GPU Sharing)",
      category: "Kubernetes / GPU",
      file: "runbooks/hami-troubleshooting.md",
      symptom: "Fractional GPU pods stay Pending with 'node unregistered', 'CardInsufficientMemory', or conflict with GPU Operator's device plugin.",
      triageCmds: [
        "kubectl -n kube-system get pods -l app.kubernetes.io/instance=hami",
        "kubectl get nodes -o jsonpath='{.items[*].metadata.annotations.hami\\.io/node-nvidia-register}'",
        "kubectl describe pod <pod> | tail -n 30",
        "kubectl -n gpu-operator get ds nvidia-device-plugin-daemonset  # must be absent in coexistence mode"
      ],
      verification: "Pod receives FilteringSucceed event and hami.io/vgpu-devices-allocated annotation; nvidia-smi inside real-GPU container shows only its slice.",
      prevention: "Pin scheduler.kubeScheduler.imageTag to match cluster K8s version; disable GPU Operator devicePlugin when running HAMi alongside it."
    },
    {
      id: "k3s-default-runtime-containerd-config",
      title: "k3s Default Runtime / containerd Config",
      category: "Kubernetes / GPU",
      file: "runbooks/k3s-default-runtime-containerd-config.md",
      symptom: "CUDA pods fail with 'Failed to initialize NVML' or device plugin crashes on k3s even though nvidia-smi works on the host.",
      triageCmds: [
        "cat /var/lib/rancher/k3s/agent/etc/containerd/config.toml.tmpl",
        "nvidia-ctk runtime configure --runtime=containerd --set-as-default",
        "sudo systemctl restart k3s"
      ],
      verification: "Containerd config lists default_runtime_name = \"nvidia\" and a CUDA smoke pod prints nvidia-smi successfully.",
      prevention: "Always edit config.toml.tmpl (not generated config.toml) in k3s so restarts preserve the NVIDIA runtime configuration."
    },
    {
      id: "gpu-node-not-ready",
      title: "GPU Node NotReady / XID Error / Thermal",
      category: "Kubernetes / GPU",
      file: "runbooks/gpu-node-not-ready.md",
      symptom: "GPUXidErrors or GPUThermalHigh alert fires, or a GPU worker node flips to NotReady.",
      triageCmds: [
        "kubectl describe node <node> | grep -A 15 Conditions",
        "dmesg -T | grep -iE 'NVRM: Xid|nvidia'",
        "nvidia-smi -q -d TEMPERATURE,ECC,PERFORMANCE",
        "kubectl cordon <node>"
      ],
      verification: "Confirm XID severity (fatal bus/ECC errors require cordon + drain + host reset/replacement); temperature returns below throttle threshold.",
      prevention: "Wire DCGM XID & thermal alerts to auto-cordon workflows and run DCGM diagnostics (dcgmi diag) before returning nodes to service."
    },
    {
      id: "gpu-operator-driver-pod-failing",
      title: "GPU Operator Driver Pod Failing",
      category: "Kubernetes / GPU",
      file: "runbooks/gpu-operator-driver-pod-failing.md",
      symptom: "nvidia-driver-daemonset pods are in CrashLoopBackOff or Init:Error during GPU Operator installation.",
      triageCmds: [
        "kubectl -n gpu-operator get pods",
        "kubectl -n gpu-operator logs -l app=nvidia-driver-daemonset -c nvidia-driver-ctr --tail=100",
        "uname -r && ls /lib/modules/$(uname -r)/build"
      ],
      verification: "Either host pre-installed driver is respected (driver.enabled=false) or driver daemonset reaches 1/1 Running.",
      prevention: "Prefer VM images with pre-installed NVIDIA drivers and set --set driver.enabled=false to avoid kernel-header compilation drift."
    },
    {
      id: "cuda-visible-devices-debugging",
      title: "CUDA_VISIBLE_DEVICES Debugging",
      category: "Kubernetes / GPU",
      file: "runbooks/cuda-visible-devices-debugging.md",
      symptom: "Workload sees wrong GPU index, no devices, or all host GPUs instead of its assigned allocation.",
      triageCmds: [
        "kubectl exec <pod> -- env | grep -iE 'CUDA|NVIDIA'",
        "kubectl exec <pod> -- nvidia-smi -L",
        "scontrol show job <JOBID> -d | grep -i gres"
      ],
      verification: "Inside the container/job, visible device count strictly matches the requested nvidia.com/gpu or --gres=gpu count.",
      prevention: "Never hardcode CUDA_VISIBLE_DEVICES=0 in container entrypoints; let the device plugin or Slurm cgroup/GRES set it."
    },
    {
      id: "gpu-memory-pressure",
      title: "GPU Memory Pressure & OOM / KV Full",
      category: "Kubernetes / GPU",
      file: "runbooks/gpu-memory-pressure.md",
      symptom: "GPUMemoryPressure (>95% FB_USED) or InferenceKVCacheNearFull (>95%) fires, causing CUDA OOM or vLLM preemptions.",
      triageCmds: [
        "curl -s localhost:9400/metrics | grep -E 'DCGM_FI_DEV_FB_(USED|FREE)'",
        "curl -s localhost:8000/metrics | grep -E 'gpu_cache_usage_perc|preemptions'",
        "python3 portfolio-lab/04-inference-serving/kv-cache/kv-calc.py --context 8192"
      ],
      verification: "FB_USED drops below 90% and vllm:num_preemptions_total stops incrementing after capping --max-num-seqs or scaling replicas.",
      prevention: "Size KV cache before deployment using kv-calc.py; enforce --max-model-len and --max-num-seqs so excess traffic queues cleanly instead of OOMing."
    },
    {
      id: "gpu-capacity-planning",
      title: "GPU Capacity Planning & Idle Waste",
      category: "Kubernetes / GPU",
      file: "runbooks/gpu-capacity-planning.md",
      symptom: "GPUPodsPendingHigh or GPUAllocatedButIdle ('money fire') alerts fire, signaling queue saturation or stranded GPUs.",
      triageCmds: [
        "kubectl get pods -A --field-selector=status.phase=Pending",
        "curl -s localhost:9400/metrics | grep DCGM_FI_PROF_SM_ACTIVE",
        "make phase5-capacity"
      ],
      verification: "Stranded notebooks/pods reclaimed or right-sized with HAMi; replica count meets max(throughput_replicas, Little's Law concurrency_replicas).",
      prevention: "Track SM_ACTIVE vs allocation joins weekly and enforce queue quotas (KAI/Volcano/Slurm) plus idle-notebook TTL policies."
    },
    {
      id: "dcgm-exporter-no-metrics",
      title: "DCGM Exporter Has No Metrics",
      category: "Observability",
      file: "runbooks/dcgm-exporter-no-metrics.md",
      symptom: "DCGMExporterAbsent alert firing; Prometheus target DOWN or Grafana GPU panels show 'No Data'.",
      triageCmds: [
        "kubectl -n gpu-observability get pods",
        "kubectl -n gpu-observability get servicemonitor -o yaml",
        "curl -s localhost:9400/metrics | head -n 20"
      ],
      verification: "Exporter pod is Running, ServiceMonitor selector labels match Service labels, and Prometheus Status → Targets shows UP.",
      prevention: "Alert on absent(DCGM_FI_DEV_GPU_UTIL) == 1 so telemetry blackouts page before a hardware fault goes unseen."
    },
    {
      id: "kai-scheduler-queue-starvation",
      title: "KAI Scheduler Queue Starvation",
      category: "Scheduling",
      file: "runbooks/kai-scheduler-queue-starvation.md",
      symptom: "High-priority or small team jobs remain Pending indefinitely behind large or low-priority workloads.",
      triageCmds: [
        "kubectl get queues.scheduling.run.ai -o yaml",
        "kubectl get pods -n kai-demo -L kai.scheduler/queue",
        "kubectl get events -n kai-demo --sort-by=.lastTimestamp"
      ],
      verification: "Each leaf queue has explicit deservedQuota and fair-share weights; team pods bind within guaranteed quota.",
      prevention: "Separate interactive/prod and batch/research into distinct leaf queues under a parent queue with guaranteed quotas and gang min-member limits."
    },
    {
      id: "slurm-job-pending-reason-gres",
      title: "Slurm Job Pending on GRES Reason",
      category: "Scheduling",
      file: "runbooks/slurm-job-pending-reason-gres.md",
      symptom: "Slurm GPU job sits in state PD with Reason Resources, QOSMaxGRESPerUser, or ReqNodeNotAvail.",
      triageCmds: [
        "squeue -l",
        "scontrol show job <JOBID>",
        "sinfo -N -l",
        "sacctmgr show qos format=Name,MaxTRESPU"
      ],
      verification: "Root cause classified into supply exhaustion (Resources), policy cap (QOS*), or node outage (ReqNodeNotAvail) and remediated.",
      prevention: "Publish QoS TRES limits clearly to researchers and monitor queue wait times via sacct/sreport."
    },
    {
      id: "slurm-node-drained",
      title: "Slurm Node Drained",
      category: "Scheduling",
      file: "runbooks/slurm-node-drained.md",
      symptom: "Compute node appears as drain/drng in sinfo, shrinking available cluster GPUs.",
      triageCmds: [
        "sinfo -R",
        "scontrol show node <node>",
        "scontrol update nodename=<node> state=resume"
      ],
      verification: "Underlying health check passes and sinfo -N -l shows node back in idle or alloc state.",
      prevention: "Always attach descriptive reason strings when draining nodes and automate post-maintenance GPU health validation before resume."
    }
  ];

  /* ------------------------------------------------------------------------
     Fake vs Real Limitations Ledger (Reference Tab)
     ------------------------------------------------------------------------ */
  const FAKE_VS_REAL = {
    fakeSupports: [
      { claim: "Kubernetes GPU scheduling & placement behavior", why: "Default kube-scheduler compares integers; fake nvidia.com/gpu exercises the identical code path." },
      { claim: "Pending-pod triage workflow", why: "Events and describe output come from the real Kubernetes control plane." },
      { claim: "Heterogeneous fleet modeling (pools, labels, taints)", why: "Pure Kubernetes API-level design." },
      { claim: "Queue pressure, KAI quota, & Volcano gang scheduling", why: "Scheduling policy and PodGroup admission are pure control-plane logic." },
      { claim: "HAMi fractional-GPU scheduling arithmetic", why: "Filtering/scoring gpumem & gpucores budgets is bookkeeping over numbers." },
      { claim: "Observability pipeline design (DCGM & vLLM)", why: "Metric names, PromQL queries, dashboards, and alert→runbook wiring are identical; only values are synthetic." },
      { claim: "Slurm GRES scheduling, QoS caps & drain/resume", why: "slurmctld and slurmdbd execute real scheduling and accounting logic against fake GRES." }
    ],
    realOnly: [
      { claim: "CUDA containers execute on GPU silicon", req: "NVIDIA driver + Container Toolkit + real GPU (Lesson 6 Part A)." },
      { claim: "Real GPU telemetry (temp, power, SM_ACTIVE, XID)", req: "DCGM Exporter on physical hardware (Lesson 6 Part A)." },
      { claim: "Multi-pod sharing with enforced memory caps", req: "HAMi device plugin + HAMi-core intercepting real CUDA malloc calls (Lesson 6 Part B/C)." },
      { claim: "Real Slurm --gres=gpu device confinement", req: "Slurm + cgroups on a physical GPU machine (Lesson 6 Part E)." },
      { claim: "Real LLM inference throughput & continuous-batching curves", req: "vLLM serving a real model on GPU (Lesson 6 Part D)." }
    ],
    neitherSupports: [
      "CUDA kernel / compute performance tuning",
      "Multi-node NCCL collective performance & distributed training at scale",
      "NVLink / NVSwitch topology effects or GPUDirect RDMA networking",
      "Hardware MIG partitioning and isolation (requires A100/H100/B200)",
      "Noisy-neighbor compute throttling accuracy under sustained multi-tenant load",
      "Production-scale fleet operations across hundreds of physical GPUs"
    ]
  };

  return { TRACKS, LESSONS, LABS, QUESTIONS, CHEATSHEET, RUNBOOKS, FAKE_VS_REAL };
})();
