# Urutan Eksekusi AI Factory Ops Lab (macOS)

## 0. Persiapan Awal (Cukup 1x)
Pastikan **Docker Desktop** atau **OrbStack** sudah aktif.
```bash
brew install kind kubectl helm kwok jq
make check
```

---

## 1. Lesson 1: Kubernetes Fake-GPU Scheduling
*(Wajib dijalankan lebih dulu karena cluster-nya dipakai ulang oleh Lesson 1B, 1C, 1D, 3, dan 5)*
```bash
make phase1-up
make phase1-demo
make phase1-evidence
```

---

## 2. Lesson 1B, 1C, 1D: Queueing, Fractional GPU & Scale Sim
Jalankan saat cluster **Lesson 1** masih aktif:
```bash
# Lesson 1B: KAI Scheduler (Queue Quota)
(cd portfolio-lab/01-k8s-gpu-platform/kai-scheduler && make up && make demo-quota)

# Lesson 1C: HAMi (Fractional GPU Scheduling)
(cd portfolio-lab/01-k8s-gpu-platform/hami/hami-scheduling-sim && make up && make demo-fractional)

# Lesson 1D: Volcano (Fleet Scale Simulation)
make phase1d-up
make phase1d-volcano
make phase1d-demo
make phase1d-evidence
make phase1d-down
```

---

## 3. Lesson 3 & Lesson 5: Observability & Lifecycle
Masih menggunakan cluster **Lesson 1**:
```bash
# Lesson 3: Prometheus & Grafana (Synthetic DCGM)
make phase4-up
make phase4-break
make phase4-evidence
make phase4-down

# Lesson 5: BCM-Style Node Lifecycle Drill
make phase6-drill

# Hapus cluster Kubernetes setelah selesai Tahap 1–3 agar hemat RAM
make phase1-down
```

---

## 4. Lesson 2: Slurm GPU Workload Management
Berjalan mandiri menggunakan Docker (terpisah dari Kubernetes):
```bash
make phase3-up
make phase3-demo
make phase3-drain
make phase3-evidence
make phase3-down
```

---

## 5. Lesson 4: Inference Serving & Benchmark (Mode CPU)
```bash
make phase5-serve-cpu
make phase5-bench
make phase5-batching
make phase5-prefill
make phase5-decode
make phase5-overload
make phase5-capacity
make phase5-down
```

---

## 6. Utilitas Tambahan
```bash
# Jalankan dokumentasi web lokal di http://localhost:8001
make docs-serve

# Hapus total seluruh cluster dan sisa artefak lab
make clean
```
