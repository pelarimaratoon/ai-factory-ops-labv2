/* ==========================================================================
   AI Factory Operations Lab — Interactive Web UI Application Controller
   ========================================================================== */

(() => {
  const { TRACKS, LESSONS, LABS, QUESTIONS, CHEATSHEET, RUNBOOKS, FAKE_VS_REAL } = window.AIF_DATA;
  const STORAGE_KEY = "aif_ops_lab_progress_v1";

  const LEVELS = [
    { lvl: 1, name: "Trainee", xp: 0 },
    { lvl: 2, name: "GPU Operator", xp: 200 },
    { lvl: 3, name: "Cluster Engineer", xp: 500 },
    { lvl: 4, name: "Inference SRE", xp: 900 },
    { lvl: 5, name: "AI Factory Architect", xp: 1400 }
  ];

  // Persistent user progress
  function loadProgress() {
    const def = {
      theme: "dark",
      xp: 0,
      streak: 1,
      lastDay: new Date().toISOString().slice(0, 10),
      readLessons: [],
      doneSteps: [],     // "lessonId:stepIdx"
      passedLabs: [],    // labId
      answeredQ: {},     // qId -> { chosen, correct }
      bestExam: null,    // { score, partA, partB, date }
      examAttempts: 0
    };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      const p = Object.assign(def, saved);
      const today = new Date().toISOString().slice(0, 10);
      if (p.lastDay !== today) {
        const prev = new Date(p.lastDay);
        const diffDays = Math.round((new Date(today) - prev) / 86400000);
        p.streak = diffDays === 1 ? (p.streak || 1) + 1 : 1;
        p.lastDay = today;
      }
      return p;
    } catch {
      return def;
    }
  }

  let progress = loadProgress();
  function saveProgress() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); } catch {}
    updateSidebarStats();
  }
  function addXP(amount, reason) {
    progress.xp += amount;
    saveProgress();
    if (reason) toast(`+${amount} XP · ${reason}`);
  }

  // Runtime UI state
  const ui = {
    view: "dashboard",
    lessonId: "1",
    lessonTab: "overview",
    labId: "lab-k8s-pending",
    labMode: "guided",       // "guided" | "challenge"
    labTab: "tasks",         // "tasks" | "check" | "walkthrough"
    openHints: new Set(),
    termMax: false,
    termMode: "sim",         // "sim" | "live"
    liveServer: false,
    liveStatus: null,
    cheatCat: "All",
    cheatQuery: "",
    rbQuery: "",
    refTab: "overview",
    quizTrack: "all",
    quizCount: 10,
    activeQuiz: null,        // { questions, idx, answers, finished }
    lessonQuiz: null,
    exam: null,              // timed assessment state
    calc: {
      preset: "qwen7b",
      layers: 28,
      kvHeads: 4,
      headDim: 128,
      kvDtype: "fp16",
      paramsB: 7,
      wDtype: "fp16",
      gpuMem: 48,
      overhead: 2,
      context: 4096,
      prefixTokens: 1024,
      prefixReqs: 50,
      targetTps: 2000,
      repTps: 550,
      repConc: 8,
      arrivalRate: 20,
      meanLat: 1.5,
      priceHr: 1.2
    }
  };

  // Terminal state & simulator instance
  let termHistory = [];
  let termHistIdx = -1;
  let termLines = [];
  let activeEditorFile = null;
  const sim = new window.AIFSimulator((filePath, content) => openEditorModal(filePath, content));

  // DOM refs
  const mainEl = document.getElementById("mainView");
  const shellEl = document.getElementById("appShell");

  // Helpers
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg) {
    const wrap = document.getElementById("toastWrap");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  function copyText(text, label = "Copied to clipboard") {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(label)).catch(() => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  }
  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); toast(label); } catch {}
    ta.remove();
  }

  function getLevelInfo(xp) {
    let cur = LEVELS[0];
    let next = LEVELS[1];
    for (let i = 0; i < LEVELS.length; i++) {
      if (xp >= LEVELS[i].xp) {
        cur = LEVELS[i];
        next = LEVELS[i + 1] || null;
      }
    }
    const pct = next ? Math.min(100, Math.round(((xp - cur.xp) / (next.xp - cur.xp)) * 100)) : 100;
    return { cur, next, pct };
  }

  function totalHandsOnSteps() {
    return LESSONS.reduce((sum, l) => sum + l.handsOnSteps.length, 0);
  }

  function modeTag(mode, label) {
    const cls = mode === "real" ? "tag-real" : mode === "concept" ? "tag-concept" : "tag-sim";
    return `<span class="tag ${cls}">${esc(label)}</span>`;
  }

  // Theme & Sidebar Controls
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    progress.theme = t;
    const lbl = document.getElementById("themeLabel");
    const ic = document.getElementById("themeIcon");
    if (lbl) lbl.textContent = t === "dark" ? "Light mode" : "Dark mode";
    if (ic) ic.textContent = t === "dark" ? "☀️" : "🌙";
    saveProgress();
  }

  function updateSidebarStats() {
    const readCount = progress.readLessons.length;
    const pct = Math.round((readCount / LESSONS.length) * 100);
    const circ = 2 * Math.PI * 18;
    const ring = document.getElementById("sideRingFg");
    if (ring) ring.style.strokeDashoffset = (circ * (1 - pct / 100)).toFixed(1);
    const pctEl = document.getElementById("sideRingPct");
    if (pctEl) pctEl.textContent = `${pct}%`;
    const subEl = document.getElementById("sideRingSub");
    if (subEl) subEl.textContent = `${readCount} of ${LESSONS.length} lessons`;

    const navPct = document.getElementById("navCoursePct");
    if (navPct) navPct.textContent = `${pct}%`;
    const navLabs = document.getElementById("navLabsCount");
    if (navLabs) navLabs.textContent = `${progress.passedLabs.length}/${LABS.length}`;

    const lv = getLevelInfo(progress.xp);
    const elNum = document.getElementById("xpLevelNum");
    const elName = document.getElementById("xpLevelName");
    const elXp = document.getElementById("xpVal");
    const elStreak = document.getElementById("streakVal");
    const elFill = document.getElementById("xpFill");
    if (elNum) elNum.textContent = lv.cur.lvl;
    if (elName) elName.textContent = lv.cur.name;
    if (elXp) elXp.textContent = progress.xp;
    if (elStreak) elStreak.textContent = `${progress.streak}d`;
    if (elFill) elFill.style.width = `${lv.pct}%`;
  }

  // Optional Local Bridge Detection (when launched via `make web-ui`)
  async function probeLocalServer() {
    if (window.location.protocol === "file:") return;
    try {
      const r = await fetch("/api/health", { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      if (data && data.ok) {
        ui.liveServer = true;
        const pill = document.getElementById("envPill");
        const txt = document.getElementById("envPillText");
        if (pill) pill.classList.add("live");
        if (txt) txt.textContent = "Local Bridge Ready";
        fetchLiveStatus();
      }
    } catch {}
  }

  async function fetchLiveStatus() {
    if (!ui.liveServer) return;
    try {
      const r = await fetch("/api/status", { cache: "no-store" });
      if (r.ok) {
        ui.liveStatus = await r.json();
        if (ui.view === "dashboard") render();
      }
    } catch {}
  }

  // Navigation Guard (when mid-exam)
  function navigate(view, opts = {}) {
    if (ui.exam && !ui.exam.finished && view !== "exam") {
      if (!window.confirm("A timed Lab Challenge is currently in progress. Leave and pause/discard the active attempt?")) {
        return;
      }
      stopExamTimer();
      ui.exam = null;
    }
    ui.view = view;
    if (opts.lessonId) {
      ui.lessonId = opts.lessonId;
      ui.lessonTab = opts.lessonTab || "overview";
      ui.lessonQuiz = null;
      initTerminalForContext(`Lesson ${opts.lessonId}`, "clean");
    }
    if (opts.labId) {
      ui.labId = opts.labId;
      ui.labMode = opts.labMode || "guided";
      ui.labTab = "tasks";
      ui.openHints = new Set();
      const lab = LABS.find((l) => l.id === ui.labId);
      initTerminalForContext(`Lab ${lab.num}: ${lab.title}`, lab.scenario);
    }
    if (view === "sandbox") {
      initTerminalForContext("Interactive Sandbox", "clean");
    }
    ui.termMax = false;
    updateActiveNav();
    render();
    mainEl.scrollTop = 0;
  }

  function updateActiveNav() {
    const map = { lesson: "course", lab: "labs" };
    const active = map[ui.view] || ui.view;
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === active);
    });
  }

  /* ========================================================================
     TERMINAL ENGINE (Simulated + Optional Live Local Bridge)
     ======================================================================== */
  function initTerminalForContext(title, scenario) {
    sim.reset(scenario);
    termLines = [
      { cls: "t-dim", text: `# AI Factory Operations Lab — ${title}` },
      { cls: "t-dim", text: `# Mode: ${ui.termMode === "live" ? "Live Local Shell (repo root)" : `Simulated Cluster (${scenario})`}. Type 'help' or click a command.` }
    ];
  }

  function appendTerm(text, cls = "") {
    if (!text) return;
    termLines.push({ text, cls });
    if (termLines.length > 350) termLines = termLines.slice(-300);
    renderTermOutput();
  }

  function renderTermOutput() {
    const out = document.getElementById("termOut");
    if (!out) return;
    out.innerHTML = termLines
      .map((l) => {
        if (l.isCmd) {
          return `<div class="t-line"><span class="t-prompt">${esc(l.prompt)}</span> <span class="t-cmd">${esc(l.text)}</span></div>`;
        }
        return `<div class="t-line ${l.cls || ""}">${esc(l.text)}</div>`;
      })
      .join("");
    out.scrollTop = out.scrollHeight;
  }

  async function runTerminalCommand(cmd, stepKey = null) {
    const clean = (cmd || "").trim();
    if (!clean) return;
    termHistory.unshift(clean);
    if (termHistory.length > 60) termHistory.pop();
    termHistIdx = -1;

    const prompt = ui.termMode === "live" ? "local@ai-factory-ops-lab $" : "ops@ai-factory-sim:~$";
    termLines.push({ isCmd: true, prompt, text: clean });
    renderTermOutput();

    // Mark lesson hands-on step done if triggered from a step card
    if (stepKey && !progress.doneSteps.includes(stepKey)) {
      progress.doneSteps.push(stepKey);
      addXP(10, "Hands-on step practised");
    }

    if (ui.termMode === "live" && ui.liveServer) {
      if (clean === "clear") {
        termLines = [];
        renderTermOutput();
        return;
      }
      appendTerm("Running locally in ai-factory-ops-lab...", "t-dim");
      try {
        const res = await fetch("/api/exec", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command: clean })
        });
        const data = await res.json();
        termLines.pop(); // remove running indicator
        if (data.error) {
          appendTerm(data.error, "t-err");
        } else {
          if (data.stdout) appendTerm(data.stdout, "");
          if (data.stderr) appendTerm(data.stderr, data.returncode === 0 ? "t-dim" : "t-err");
          appendTerm(`[exit ${data.returncode}]`, data.returncode === 0 ? "t-ok" : "t-err");
        }
      } catch (err) {
        termLines.pop();
        appendTerm(`Local bridge error: ${err.message}`, "t-err");
      }
      return;
    }

    // Simulated mode execution
    const res = sim.exec(clean);
    if (res.clear) {
      termLines = [];
      renderTermOutput();
    } else if (res.text) {
      appendTerm(res.text, res.cls);
    }

    // Re-evaluate live exam Part B or lab check view if active
    if (ui.view === "lab" && ui.labTab === "check") {
      render();
    } else if (ui.view === "exam" && ui.exam && ui.exam.part === "B") {
      updateExamLabChecks();
    } else if (ui.view === "lesson" && stepKey) {
      // Update step checkmark badge and header count without losing terminal scroll
      const card = document.querySelector(`[data-step-key="${stepKey}"]`);
      if (card) {
        card.classList.add("done");
        const numEl = card.querySelector(".step-num");
        if (numEl) numEl.textContent = "✓";
      }
      const lesson = LESSONS.find((l) => l.id === ui.lessonId);
      const cntEl = document.getElementById("handsOnDoneCount");
      if (lesson && cntEl) {
        const doneCnt = lesson.handsOnSteps.filter((_, i) => progress.doneSteps.includes(`${lesson.id}:${i}`)).length;
        cntEl.textContent = `${doneCnt} of ${lesson.handsOnSteps.length}`;
      }
    }
  }

  function renderTerminalHTML(title = "ai-factory-sim") {
    const isLive = ui.termMode === "live" && ui.liveServer;
    const prompt = isLive ? "local@ai-factory-ops-lab $" : "ops@ai-factory-sim:~$";
    return `
      <div class="term-wrap">
        <div class="term-bar">
          <div class="term-left">
            <span class="term-dots" aria-hidden="true"><i class="td r"></i><i class="td y"></i><i class="td g"></i></span>
            <span class="term-title">${esc(title)}</span>
            <span class="term-live-badge ${isLive ? "real" : ""}">● ${isLive ? "LIVE LOCAL" : "SIMULATED"}</span>
          </div>
          <div class="term-actions">
            <div class="term-mode-switch" title="${ui.liveServer ? "Switch between safe Simulated cluster and Live Local Shell" : "Run 'make web-ui' to enable Live Local Shell"}">
              <button class="term-mode-btn ${!isLive ? "active" : ""}" data-term-mode="sim">Sim</button>
              <button class="term-mode-btn ${isLive ? "active" : ""}" data-term-mode="live" ${ui.liveServer ? "" : "disabled"}>Live</button>
            </div>
            <button class="term-btn" id="termClearBtn">Clear</button>
            <button class="term-btn" id="termMaxBtn">${ui.termMax ? "Restore split" : "Maximize"}</button>
          </div>
        </div>
        <div class="term-out" id="termOut"></div>
        <form class="term-in-row" id="termForm" autocomplete="off">
          <span class="term-prompt-label">${esc(prompt)}</span>
          <input class="term-input" id="termInput" type="text" placeholder="Type command (e.g. kubectl get nodes, sinfo -N -l, help)..." spellcheck="false" />
        </form>
      </div>
    `;
  }

  function bindTerminalEvents() {
    renderTermOutput();
    const form = document.getElementById("termForm");
    const input = document.getElementById("termInput");
    if (form && input) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = input.value;
        input.value = "";
        runTerminalCommand(val);
      });
      input.addEventListener("keydown", (e) => {
        if (e.key === "ArrowUp") {
          e.preventDefault();
          if (termHistory.length && termHistIdx < termHistory.length - 1) {
            termHistIdx++;
            input.value = termHistory[termHistIdx];
          }
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          if (termHistIdx > 0) {
            termHistIdx--;
            input.value = termHistory[termHistIdx];
          } else {
            termHistIdx = -1;
            input.value = "";
          }
        }
      });
    }
    const clr = document.getElementById("termClearBtn");
    if (clr) clr.addEventListener("click", () => { termLines = []; renderTermOutput(); });
    const maxBtn = document.getElementById("termMaxBtn");
    if (maxBtn) maxBtn.addEventListener("click", () => { ui.termMax = !ui.termMax; render(); });
    document.querySelectorAll("[data-term-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.termMode;
        if (mode === "live" && !ui.liveServer) return;
        ui.termMode = mode;
        toast(mode === "live" ? "Switched terminal to Live Local Shell (repo root)" : "Switched terminal to Simulated Cluster");
        render();
      });
    });
  }

  // Interactive YAML/Config `vi` Editor Modal
  function openEditorModal(filePath, content) {
    activeEditorFile = filePath;
    document.getElementById("editorFileTitle").textContent = filePath;
    const ta = document.getElementById("editorTextarea");
    ta.value = content;
    document.getElementById("editorModal").hidden = false;
    setTimeout(() => ta.focus(), 40);
  }

  function closeEditorModal(save = false) {
    if (save && activeEditorFile) {
      const content = document.getElementById("editorTextarea").value;
      const msg = sim.saveFile(activeEditorFile, content);
      appendTerm(msg, "t-ok");
      toast(`Saved ${activeEditorFile}`);
    }
    activeEditorFile = null;
    document.getElementById("editorModal").hidden = true;
  }

  /* ========================================================================
     VIEW 1: DASHBOARD
     ======================================================================== */
  function renderDashboard() {
    const readCount = progress.readLessons.length;
    const coursePct = Math.round((readCount / LESSONS.length) * 100);
    const totalSteps = totalHandsOnSteps();
    const doneStepsCount = progress.doneSteps.length;
    const labsPassed = progress.passedLabs.length;
    const answeredTotal = Object.keys(progress.answeredQ).length;
    const correctTotal = Object.values(progress.answeredQ).filter((a) => a.correct).length;
    const lv = getLevelInfo(progress.xp);

    // Next recommended lesson
    const nextLesson = LESSONS.find((l) => !progress.readLessons.includes(l.id)) || LESSONS[0];

    const trackBars = TRACKS.map((t) => {
      const tLessons = LESSONS.filter((l) => l.track === t.id);
      const tRead = tLessons.filter((l) => progress.readLessons.includes(l.id)).length;
      const tPct = Math.round((tRead / tLessons.length) * 100);
      return `
        <div class="track-bar-row">
          <div class="track-bar-head">
            <span class="track-bar-name"><i class="track-dot" style="background:${t.color}"></i>${t.num}. ${esc(t.name)}</span>
            <span style="color:var(--muted);font-weight:700">${tRead}/${tLessons.length} · ${tPct}%</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${tPct}%;background:${t.color}"></div></div>
        </div>
      `;
    }).join("");

    let localCardHTML = "";
    if (ui.liveServer && ui.liveStatus) {
      const tools = Object.entries(ui.liveStatus.tools || {})
        .map(([k, ok]) => `<span class="tag ${ok ? "tag-ok" : "tag-real"}">${ok ? "✓" : "✕"} ${esc(k)}</span>`)
        .join(" ");
      localCardHTML = `
        <div class="card" style="margin-bottom:20px">
          <div class="card-title">
            <span>Local Workstation Bridge (Connected)</span>
            <span class="tag tag-ok">Live Shell Unlocked</span>
          </div>
          <p class="card-sub" style="margin-bottom:12px">Workspace: <code>${esc(ui.liveStatus.repo)}</code> · Evidence captures found: <strong>${ui.liveStatus.evidenceCount}</strong></p>
          <div class="pill-row" style="margin-bottom:0">${tools}</div>
        </div>
      `;
    }

    return `
      <div class="container">
        <section class="hero">
          <div class="hero-inner">
            <div class="hero-kicker">⚡ AI Factory Operations Lab · Interactive Edition</div>
            <h1>Learn GPU Infrastructure Without Owning a GPU</h1>
            <p>Build, break, diagnose, and prove Kubernetes GPU scheduling, KAI queues, HAMi fractional sharing, Volcano gang scheduling, Slurm GRES, DCGM/vLLM observability, KV cache math, and BCM-style cluster lifecycle — all interactively in English.</p>
            <div class="hero-actions">
              <button class="btn btn-pri" data-go-lesson="${nextLesson.id}">▶ Continue: ${esc(nextLesson.code)} · ${esc(nextLesson.title)}</button>
              <button class="btn btn-hero-sec" data-go-lab="lab-k8s-pending">🧪 Start Lab 1</button>
              <button class="btn btn-hero-sec" data-go-view="calculators">🧮 KV &amp; Capacity Workbench</button>
              <button class="btn btn-hero-sec" data-go-view="exam">⏱ Timed Lab Challenge</button>
            </div>
            <div class="hero-pills">
              <span class="hero-pill"><strong>${LESSONS.length}</strong> lessons (0–6)</span>
              <span class="hero-pill"><strong>${totalSteps}</strong> hands-on steps</span>
              <span class="hero-pill"><strong>${LABS.length}</strong> interactive labs</span>
              <span class="hero-pill"><strong>${QUESTIONS.length}</strong> practice questions</span>
              <span class="hero-pill"><strong>12</strong> ops runbooks</span>
              <span class="hero-pill"><strong>$0</strong> laptop simulation tier</span>
            </div>
          </div>
        </section>

        ${localCardHTML}

        <div class="grid-4">
          <div class="card">
            <div class="kpi-ic c1">📖</div>
            <div class="kpi-lbl">Course progress</div>
            <div class="kpi-val">${coursePct}%</div>
            <div class="kpi-sub">${readCount} of ${LESSONS.length} lessons read</div>
          </div>
          <div class="card">
            <div class="kpi-ic c2">⌨️</div>
            <div class="kpi-lbl">Hands-on steps</div>
            <div class="kpi-val">${doneStepsCount}</div>
            <div class="kpi-sub">of ${totalSteps} commands practised</div>
          </div>
          <div class="card">
            <div class="kpi-ic c3">🧪</div>
            <div class="kpi-lbl">Labs passed</div>
            <div class="kpi-val">${labsPassed}</div>
            <div class="kpi-sub">of ${LABS.length} labs (3 exam-style)</div>
          </div>
          <div class="card">
            <div class="kpi-ic c4">🏆</div>
            <div class="kpi-lbl">Quiz &amp; Challenge</div>
            <div class="kpi-val">${progress.bestExam ? `${progress.bestExam.score}%` : answeredTotal ? `${Math.round((correctTotal / answeredTotal) * 100)}%` : "—"}</div>
            <div class="kpi-sub">${progress.bestExam ? `Best challenge (${progress.examAttempts} runs)` : `${answeredTotal}/${QUESTIONS.length} questions seen`}</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-title">
              <span>Progress by Track</span>
              <button class="btn btn-xs btn-ghost" data-go-view="course">Open Course →</button>
            </div>
            ${trackBars}
          </div>

          <div class="card">
            <div class="card-title">
              <span>Operator Rank &amp; Quick Drills</span>
              <span class="tag tag-pri">Level ${lv.cur.lvl} · ${esc(lv.cur.name)}</span>
            </div>
            <p class="card-sub" style="margin-bottom:14px">
              <strong>${progress.xp} XP</strong> earned · ${progress.streak}-day streak ${lv.next ? `· ${lv.next.xp - progress.xp} XP to ${lv.next.name}` : "· Max rank achieved!"}
            </p>
            <div class="bar-track" style="margin-bottom:18px"><div class="bar-fill" style="width:${lv.pct}%;background:linear-gradient(90deg,var(--pri2),var(--pri))"></div></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <button class="btn btn-sm" data-go-view="sandbox">💻 Open Cluster Sandbox</button>
              <button class="btn btn-sm" data-go-view="quiz">✅ Practice Quiz</button>
              <button class="btn btn-sm" data-go-view="cheatsheet">📋 Command Cheat Sheet</button>
              <button class="btn btn-sm" data-go-view="runbooks">📘 Browse 12 Runbooks</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span>Simulation vs Real GPU Discipline</span>
            <button class="btn btn-xs btn-ghost" data-go-view="reference">Full Limitations Ledger →</button>
          </div>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr><th>Mode</th><th>Lessons</th><th>Cost</th><th>What It Proves</th><th>What It Does NOT Prove</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td><span class="tag tag-sim">🟦 Simulation</span></td>
                  <td>0, 1, 1B, 1C, 1D, 2, 3, 3B, 4A, 4B, 5</td>
                  <td><strong>$0</strong> (laptop)</td>
                  <td>Control-plane behavior: GPU scheduling, queueing, fractional placement decisions, Slurm GRES, PromQL alerts, KV cache sizing, lifecycle drills.</td>
                  <td>CUDA kernel execution, driver/toolkit injection, HAMi-core memory enforcement, NVLink/NCCL, MIG, real GPU throughput.</td>
                </tr>
                <tr>
                  <td><span class="tag tag-real">🟥 Real GPU</span></td>
                  <td>6 (One-Rental Capstone)</td>
                  <td><strong>$5–10</strong> (optional)</td>
                  <td>Full driver→toolkit→pod runtime path, real DCGM telemetry, enforced HAMi memory cap &amp; coexistence, real vLLM benchmark on 1 card.</td>
                  <td>Multi-node distributed training at scale, InfiniBand/RDMA fabric, MIG partitioning (on non-MIG cards).</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  /* ========================================================================
     VIEW 2: COURSE MAP
     ======================================================================== */
  function renderCourse() {
    const readCount = progress.readLessons.length;
    const pct = Math.round((readCount / LESSONS.length) * 100);
    const circ = 2 * Math.PI * 28;

    const sections = TRACKS.map((track) => {
      const list = LESSONS.filter((l) => l.track === track.id);
      const cards = list.map((l) => {
        const isRead = progress.readLessons.includes(l.id);
        const stepsDone = l.handsOnSteps.filter((_, i) => progress.doneSteps.includes(`${l.id}:${i}`)).length;
        const lQs = QUESTIONS.filter((q) => q.lessonId === l.id);
        const qDone = lQs.filter((q) => progress.answeredQ[q.id]?.correct).length;
        return `
          <article class="lesson-card" data-go-lesson="${l.id}">
            <div class="lesson-card-top">
              <span class="lesson-code">${esc(l.code)}</span>
              ${modeTag(l.mode, l.modeLabel)}
            </div>
            <h3>${esc(l.title)}</h3>
            <p>${esc(l.subtitle)}</p>
            <div class="lesson-foot">
              <div class="lesson-badges">
                <span class="tag ${isRead ? "tag-ok" : ""}">${isRead ? "✓ Read" : "Unread"}</span>
                <span class="tag">${stepsDone}/${l.handsOnSteps.length} steps</span>
                ${lQs.length ? `<span class="tag">${qDone}/${lQs.length} quiz</span>` : ""}
              </div>
              <span>${esc(l.duration)}</span>
            </div>
          </article>
        `;
      }).join("");

      return `
        <section class="domain-section">
          <div class="domain-head">
            <div>
              <div class="domain-title"><i class="track-dot" style="background:${track.color}"></i>Track ${track.num}: ${esc(track.name)}</div>
              <div class="card-sub">${esc(track.desc)}</div>
            </div>
            <button class="btn btn-sm" data-track-quiz="${track.id}">Track quiz →</button>
          </div>
          <div class="lesson-grid">${cards}</div>
        </section>
      `;
    }).join("");

    return `
      <div class="container">
        <div class="page-head">
          <div>
            <h1>Course Curriculum</h1>
            <p>Follow Lessons 0–5 for free on your laptop, then optionally prove hardware execution in Lesson 6.</p>
          </div>
          <div class="card-flat" style="display:flex;align-items:center;gap:14px;padding:10px 16px">
            <svg class="ring-sm" style="width:52px;height:52px" viewBox="0 0 64 64">
              <circle class="ring-bg" cx="32" cy="32" r="28" style="stroke-width:5" />
              <circle class="ring-fg" cx="32" cy="32" r="28" style="stroke-width:5" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - pct / 100)).toFixed(1)}" />
            </svg>
            <div>
              <div style="font-size:18px;font-weight:800">${pct}% Complete</div>
              <div style="font-size:12px;color:var(--dim)">${readCount} of ${LESSONS.length} lessons read</div>
            </div>
          </div>
        </div>
        ${sections}
      </div>
    `;
  }

  /* ========================================================================
     VIEW 3: LESSON DETAIL (Overview / Hands-on / Lesson Quiz)
     ======================================================================== */
  function renderLesson() {
    const lesson = LESSONS.find((l) => l.id === ui.lessonId) || LESSONS[0];
    const track = TRACKS.find((t) => t.id === lesson.track);
    const isRead = progress.readLessons.includes(lesson.id);
    const lQs = QUESTIONS.filter((q) => q.lessonId === lesson.id);
    const idx = LESSONS.findIndex((l) => l.id === lesson.id);
    const prevL = LESSONS[idx - 1];
    const nextL = LESSONS[idx + 1];

    let tabBody = "";

    if (ui.lessonTab === "overview") {
      const rbChips = (lesson.relatedRunbooks || [])
        .map((id) => RUNBOOKS.find((r) => r.id === id))
        .filter(Boolean)
        .map((r) => `<button class="cmd-pill" data-open-runbook="${r.id}">📘 ${esc(r.title)}</button>`)
        .join("");

      const matchingLab = LABS.find((lb) => lb.lessonId === lesson.id);

      tabBody = `
        <div class="overview-grid">
          <div>
            <div class="card" style="margin-bottom:16px">
              <div class="card-title"><span>🎯 Learning Objectives</span></div>
              <ul class="prose-list">${lesson.objectives.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>
              <div class="callout info" style="margin-top:16px">
                <strong>💡 The Big Idea:</strong> ${esc(lesson.bigIdea)}
              </div>
            </div>

            <div class="card" style="margin-bottom:16px">
              <div class="card-title"><span>Core Concepts &amp; Architecture</span></div>
              <ul class="prose-list">${lesson.keyPoints.map((k) => `<li>${k}</li>`).join("")}</ul>
              <pre class="arch-pre">${esc(lesson.architectureDiagram)}</pre>
              <div class="scope-grid">
                <div class="scope-box proved">
                  <h4>✅ What This Mode Proves</h4>
                  <ul>${lesson.proved.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
                </div>
                <div class="scope-box notproved">
                  <h4>⛔ What This Mode Does NOT Prove</h4>
                  <ul>${lesson.notProved.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
                </div>
              </div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:14px">
            <div class="card">
              <div class="card-title"><span>Lesson Actions</span></div>
              <p class="card-sub" style="margin-bottom:12px">GPU Required: <strong>${esc(lesson.gpuRequired)}</strong> · Est. ${esc(lesson.duration)}</p>
              <button class="btn ${isRead ? "btn-ok" : "btn-pri"} full" style="width:100%;margin-bottom:8px" id="markReadBtn">
                ${isRead ? "✓ Marked as Read" : "+25 XP · Mark Lesson Read"}
              </button>
              <button class="btn full" style="width:100%;margin-bottom:8px" data-lesson-tab="handson">💻 Launch Hands-on Steps (${lesson.handsOnSteps.length})</button>
              ${matchingLab ? `<button class="btn btn-warn full" style="width:100%;margin-bottom:8px" data-go-lab="${matchingLab.id}">🧪 Open Interactive Lab ${matchingLab.num}</button>` : ""}
              ${lQs.length ? `<button class="btn btn-ghost full" style="width:100%" data-lesson-tab="quiz">✅ Take Lesson Quiz (${lQs.length} Qs)</button>` : ""}
            </div>

            <div class="card">
              <div class="card-title"><span>Makefile Loop</span></div>
              <div class="cmd-box" style="margin-bottom:0">
                <code>${esc(lesson.makefileLoop)}</code>
                <button class="btn btn-xs" data-copy="${esc(lesson.makefileLoop)}">Copy</button>
              </div>
            </div>

            ${rbChips ? `
              <div class="card">
                <div class="card-title"><span>Linked Runbooks</span></div>
                <div class="hint-pills" style="margin-top:0">${rbChips}</div>
              </div>
            ` : ""}
          </div>
        </div>
      `;
    } else if (ui.lessonTab === "handson") {
      const doneCnt = lesson.handsOnSteps.filter((_, i) => progress.doneSteps.includes(`${lesson.id}:${i}`)).length;
      const stepsHTML = lesson.handsOnSteps.map((st, i) => {
        const key = `${lesson.id}:${i}`;
        const isDone = progress.doneSteps.includes(key);
        return `
          <div class="step-card ${isDone ? "done" : ""}" data-step-key="${key}">
            <div class="step-head">
              <span class="step-num">${isDone ? "✓" : i + 1}</span>
              <span class="step-title">${esc(st.title)}</span>
            </div>
            <p class="step-desc">${esc(st.desc)}</p>
            <div class="cmd-box">
              <code>${esc(st.cmd)}</code>
              <div class="cmd-acts">
                <button class="btn btn-xs btn-pri" data-run-cmd="${esc(st.cmd)}" data-step="${key}">Type &amp; Run</button>
                <button class="btn btn-xs" data-copy="${esc(st.cmd)}">Copy</button>
              </div>
            </div>
            <div class="step-expected"><strong>Expected:</strong> ${esc(st.expected)}<br/><strong>Why:</strong> ${esc(st.why)}</div>
          </div>
        `;
      }).join("");

      tabBody = `
        <div class="split ${ui.termMax ? "term-max" : ""}">
          <div class="split-left">
            <div class="card-flat" style="display:flex;justify-content:space-between;align-items:center">
              <span><strong id="handsOnDoneCount">${doneCnt} of ${lesson.handsOnSteps.length}</strong> steps practised</span>
              <button class="btn btn-xs btn-ghost" id="resetLessonTermBtn">Reset terminal</button>
            </div>
            ${stepsHTML}
          </div>
          <div>${renderTerminalHTML(`${lesson.code.toLowerCase().replace(/\s+/g, "-")}-terminal`)}</div>
        </div>
      `;
    } else if (ui.lessonTab === "quiz") {
      if (!lQs.length) {
        tabBody = `<div class="card"><p>No dedicated quiz questions for this orientation lesson yet. Try the <button class="btn btn-sm btn-pri" data-go-view="quiz">Practice Quiz</button>.</p></div>`;
      } else {
        if (!ui.lessonQuiz || ui.lessonQuiz.lessonId !== lesson.id) {
          ui.lessonQuiz = { lessonId: lesson.id, questions: lQs, idx: 0, answers: {}, finished: false };
        }
        tabBody = renderQuizRunnerHTML(ui.lessonQuiz, "lesson");
      }
    }

    return `
      <div class="container">
        <div class="breadcrumb">
          <button data-go-view="course">Course</button> <span>›</span>
          <span>Track ${track.num}: ${esc(track.short)}</span> <span>›</span>
          <span>${esc(lesson.code)}</span>
        </div>

        <div class="page-head">
          <div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px">
              <span class="lesson-code">${esc(lesson.code)}</span>
              ${modeTag(lesson.mode, lesson.modeLabel)}
            </div>
            <h1>${esc(lesson.title)}</h1>
            <p>${esc(lesson.subtitle)}</p>
          </div>
          <div style="display:flex;gap:8px">
            ${prevL ? `<button class="btn btn-sm btn-ghost" data-go-lesson="${prevL.id}">← ${esc(prevL.code)}</button>` : ""}
            ${nextL ? `<button class="btn btn-sm" data-go-lesson="${nextL.id}">${esc(nextL.code)} →</button>` : ""}
          </div>
        </div>

        <div class="tabs">
          <button class="tab ${ui.lessonTab === "overview" ? "active" : ""}" data-lesson-tab="overview">Overview</button>
          <button class="tab ${ui.lessonTab === "handson" ? "active" : ""}" data-lesson-tab="handson">Hands-on (${lesson.handsOnSteps.length})</button>
          <button class="tab ${ui.lessonTab === "quiz" ? "active" : ""}" data-lesson-tab="quiz">Knowledge Check (${lQs.length})</button>
        </div>

        ${tabBody}
      </div>
    `;
  }

  /* ========================================================================
     VIEW 4: LABS DIRECTORY
     ======================================================================== */
  function renderLabsList() {
    const cards = LABS.map((lab) => {
      const track = TRACKS.find((t) => t.id === lab.track);
      const passed = progress.passedLabs.includes(lab.id);
      return `
        <div class="card" style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="lesson-code">Lab ${lab.num}</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${lab.examStyle ? `<span class="tag tag-pri">Exam-style</span>` : ""}
              ${passed ? `<span class="tag tag-ok">✓ Passed</span>` : `<span class="tag">${lab.checks.length} checks</span>`}
            </div>
          </div>
          <div>
            <h3 style="font-size:16px;margin-bottom:6px">${esc(lab.title)}</h3>
            <p style="font-size:13px;color:var(--muted);margin:0">${esc(lab.brief)}</p>
          </div>
          <div style="font-size:12px;color:var(--dim);display:flex;gap:12px;flex-wrap:wrap">
            <span>Track: <strong style="color:${track.color}">${esc(track.short)}</strong></span>
            <span>⏱ ${esc(lab.duration)}</span>
            <span>Lesson ${esc(lab.lessonId)}</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:auto;padding-top:6px">
            <button class="btn btn-sm btn-pri" data-launch-lab="${lab.id}" data-mode="guided">Guided mode</button>
            <button class="btn btn-sm" data-launch-lab="${lab.id}" data-mode="challenge">Challenge (no hints)</button>
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="container">
        <div class="page-head">
          <div>
            <h1>Interactive Hands-on Labs</h1>
            <p>Practice real triage, YAML manifest fixes, Slurm drains, DCGM/vLLM alert drills, and automated state verification.</p>
          </div>
          <span class="tag tag-ok" style="padding:7px 13px;font-size:13px">${progress.passedLabs.length} / ${LABS.length} Labs Passed</span>
        </div>
        <div class="grid-2">${cards}</div>
      </div>
    `;
  }

  /* ========================================================================
     VIEW 5: LAB WORKSPACE (Split Pane: Tasks / Check / Walkthrough + Terminal)
     ======================================================================== */
  function evaluateLab(lab) {
    const results = lab.checks.map((c) => {
      const r = c.fn(sim.state);
      return { label: c.label, pass: r.pass, detail: r.detail };
    });
    const passed = results.filter((r) => r.pass).length;
    const pct = Math.round((passed / results.length) * 100);
    return { results, passed, total: results.length, pct, allPass: passed === results.length };
  }

  function renderLabWorkspace() {
    const lab = LABS.find((l) => l.id === ui.labId) || LABS[0];
    const isChallenge = ui.labMode === "challenge";
    let leftBody = "";

    if (ui.labTab === "tasks") {
      const tasksHTML = lab.tasks.map((t, i) => {
        const hintOpen = ui.openHints.has(i);
        return `
          <div class="step-card">
            <div class="step-head">
              <span class="step-num">${i + 1}</span>
              <span class="step-title">${esc(t.title)}</span>
            </div>
            <p class="step-desc task-desc">${t.desc}</p>
            ${!isChallenge ? `
              <button class="btn btn-xs btn-ghost" data-toggle-hint="${i}">${hintOpen ? "Hide hint" : "Show hint"}</button>
              ${hintOpen ? `
                <div class="hint-box">
                  <div>${esc(t.hint)}</div>
                  <div class="hint-pills">
                    ${t.hintCmds.map((c) => `<button class="cmd-pill" data-run-cmd="${esc(c)}">${esc(c)}</button>`).join("")}
                  </div>
                </div>
              ` : ""}
            ` : ""}
          </div>
        `;
      }).join("");

      leftBody = `
        <div class="callout info" style="margin-top:0">${esc(lab.brief)}</div>
        ${tasksHTML}
      `;
    } else if (ui.labTab === "check") {
      const ev = evaluateLab(lab);
      const circ = 2 * Math.PI * 30;
      const strokeColor = ev.allPass ? "var(--ok)" : ev.pct >= 50 ? "var(--warn)" : "var(--bad)";
      leftBody = `
        <div class="score-banner">
          <svg class="ring-lg" viewBox="0 0 72 72">
            <circle class="ring-bg" cx="36" cy="36" r="30" />
            <circle class="ring-fg" cx="36" cy="36" r="30" style="stroke:${strokeColor}" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - ev.pct / 100)).toFixed(1)}" />
          </svg>
          <div>
            <div style="font-size:22px;font-weight:800">${ev.pct}% (${ev.passed}/${ev.total})</div>
            <div style="font-size:13px;color:var(--muted)">${ev.allPass ? "🎉 All lab checks passed! Great operational work." : "Complete the remaining items below in the terminal and re-check."}</div>
          </div>
        </div>
        ${ev.results.map((r) => `
          <div class="check-item ${r.pass ? "pass" : "fail"}">
            <span class="check-dot">${r.pass ? "✓" : "✕"}</span>
            <div>
              <div style="font-weight:700">${esc(r.label)}</div>
              <div style="font-size:12px;color:var(--muted);margin-top:2px">${esc(r.detail)}</div>
            </div>
          </div>
        `).join("")}
      `;
    } else if (ui.labTab === "walkthrough") {
      leftBody = `
        <div class="callout warn" style="margin-top:0">Step-by-step solution commands. Click <strong>Run</strong> on any step to execute it directly in the terminal.</div>
        ${lab.walkthrough.map((w, i) => `
          <div class="step-card">
            <div class="step-head"><span class="step-num">${i + 1}</span><span class="step-title">${esc(w.note)}</span></div>
            <div class="cmd-box" style="margin-bottom:0">
              <code>${esc(w.cmd)}</code>
              <button class="btn btn-xs btn-pri" data-run-cmd="${esc(w.cmd)}">Run</button>
            </div>
          </div>
        `).join("")}
      `;
    }

    return `
      <div class="container">
        <div class="breadcrumb">
          <button data-go-view="labs">Labs</button> <span>›</span>
          <span>Lab ${lab.num}: ${esc(lab.title)}</span>
        </div>

        <div class="page-head" style="margin-bottom:14px">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
              <span class="lesson-code">Lab ${lab.num}</span>
              <span class="tag ${isChallenge ? "tag-warn" : "tag-sim"}">${isChallenge ? "Challenge Mode (No Hints)" : "Guided Mode"}</span>
              ${progress.passedLabs.includes(lab.id) ? `<span class="tag tag-ok">✓ Passed</span>` : ""}
            </div>
            <h1>${esc(lab.title)}</h1>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-sm btn-pri" id="checkLabBtn">✅ Check my work</button>
            <button class="btn btn-sm btn-ghost" id="resetLabBtn">↺ Reset lab</button>
            <button class="btn btn-sm btn-ghost" id="toggleLabModeBtn">Switch to ${isChallenge ? "Guided" : "Challenge"}</button>
          </div>
        </div>

        <div class="split ${ui.termMax ? "term-max" : ""}">
          <div class="split-left">
            <div class="tabs" style="margin-bottom:8px">
              <button class="tab ${ui.labTab === "tasks" ? "active" : ""}" data-lab-tab="tasks">Tasks (${lab.tasks.length})</button>
              <button class="tab ${ui.labTab === "check" ? "active" : ""}" data-lab-tab="check">Check</button>
              ${!isChallenge ? `<button class="tab ${ui.labTab === "walkthrough" ? "active" : ""}" data-lab-tab="walkthrough">Walkthrough</button>` : ""}
            </div>
            ${leftBody}
          </div>
          <div>${renderTerminalHTML(`lab-${lab.num}-${lab.scenario}`)}</div>
        </div>
      </div>
    `;
  }

  /* ========================================================================
     VIEW 6: INTERACTIVE SANDBOX
     ======================================================================== */
  function renderSandbox() {
    const scenarios = [
      { id: "clean", name: "Clean 32-GPU Fleet" },
      ...LABS.map((l) => ({ id: l.scenario, name: `Lab ${l.num}: ${l.title}` }))
    ];

    const quickChips = [
      { group: "Kubernetes & KWOK", cmds: ["make check", "make phase1-up", "make phase1-demo", "kubectl get nodes -L nvidia.com/gpu.product -L gpu-pool", "kubectl get pods -n gpu-demo -o wide", "kubectl describe pod -n gpu-demo cuda-train-16gpu"] },
      { group: "KAI / HAMi / Volcano", cmds: ["make kai-up && make queues && make demo-quota", "kubectl get queues.scheduling.run.ai", "make hami-verify && make demo-fractional && make demo-pending", "make phase1d-up && make phase1d-volcano && make phase1d-demo"] },
      { group: "Slurm GRES", cmds: ["make phase3-up && make phase3-demo", "sinfo -N -l", "squeue -l", "scontrol show job 102", "make phase3-drain"] },
      { group: "DCGM, vLLM & Lifecycle", cmds: ["make phase4-up", "curl -s localhost:9400/metrics | grep DCGM_FI_PROF_SM_ACTIVE", "curl -X POST \"localhost:9400/scenario?name=xid\"", "curl -X POST \"localhost:8000/scenario?name=saturation\"", "curl -s localhost:9090/api/v1/alerts", "make phase6-drill"] }
    ];

    return `
      <div class="container">
        <div class="page-head">
          <div>
            <h1>Cluster Sandbox</h1>
            <p>Load any lab fault scenario into the interactive terminal, or switch to Live Local mode (via <code>make web-ui</code>) to drive real clusters on your laptop.</p>
          </div>
        </div>

        <div class="split ${ui.termMax ? "term-max" : ""}">
          <div class="split-left">
            <div class="card-flat">
              <div class="card-title" style="margin-bottom:8px"><span>Load Scenario Preset</span></div>
              <div class="pill-row" style="margin-bottom:0">
                ${scenarios.map((s) => `<button class="pill ${sim.scenario === s.id ? "active" : ""}" data-load-scenario="${s.id}">${esc(s.name)}</button>`).join("")}
              </div>
            </div>

            ${quickChips.map((g) => `
              <div class="card-flat">
                <div style="font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:8px">${esc(g.group)}</div>
                <div class="hint-pills" style="margin-top:0">
                  ${g.cmds.map((c) => `<button class="cmd-pill" data-run-cmd="${esc(c)}">${esc(c)}</button>`).join("")}
                </div>
              </div>
            `).join("")}
          </div>
          <div>${renderTerminalHTML(`sandbox-${sim.scenario}`)}</div>
        </div>
      </div>
    `;
  }

  /* ========================================================================
     VIEW 7: INTERACTIVE KV CACHE & CAPACITY WORKBENCH (Lessons 4A + 4B)
     ======================================================================== */
  const MODEL_PRESETS = {
    qwen7b: { name: "Qwen2.5-7B (GQA 4 KV)", layers: 28, kvHeads: 4, headDim: 128, paramsB: 7 },
    llama8b: { name: "Llama-3-8B (GQA 8 KV)", layers: 32, kvHeads: 8, headDim: 128, paramsB: 8 },
    mha7b: { name: "7B No-GQA (MHA 28 KV)", layers: 28, kvHeads: 28, headDim: 128, paramsB: 7 },
    llama70b: { name: "Llama-3-70B (GQA 8 KV)", layers: 80, kvHeads: 8, headDim: 128, paramsB: 70 }
  };

  function renderCalculators() {
    const c = ui.calc;
    const dtypeBytes = { fp32: 4, fp16: 2, bf16: 2, fp8: 1, int8: 1, int4: 0.5 };
    const GiB = 1024 ** 3;
    const MiB = 1024 ** 2;

    const kvElem = dtypeBytes[c.kvDtype] || 2;
    const wElem = dtypeBytes[c.wDtype] || 2;
    const perTok = 2 * c.layers * c.kvHeads * c.headDim * kvElem;
    const perReq = perTok * c.context;
    const weightsGiB = (c.paramsB * 1e9 * wElem) / GiB;
    const freeGiB = c.gpuMem - weightsGiB - c.overhead;
    const fits = freeGiB > 0;
    const maxConc = fits ? Math.floor((freeGiB * GiB) / perReq) : 0;

    const wPct = Math.min(100, (weightsGiB / c.gpuMem) * 100);
    const oPct = Math.min(100 - wPct, (c.overhead / c.gpuMem) * 100);
    const kvPct = fits ? Math.max(0, 100 - wPct - oPct) : 0;

    const prefixSavedGiB = ((c.prefixReqs - 1) * c.prefixTokens * perTok) / GiB;
    const prefixExtra = perReq ? Math.floor((prefixSavedGiB * GiB) / perReq) : 0;

    const ctxRows = [1024, 2048, 4096, 8192, 16384, 32768].map((ctx) => {
      const reqMiB = (perTok * ctx) / MiB;
      const conc = fits ? Math.floor((freeGiB * GiB) / (perTok * ctx)) : 0;
      const hl = ctx === c.context ? ` style="background:rgba(139,124,255,.12);font-weight:700"` : "";
      return `<tr${hl}><td>${ctx.toLocaleString()}${ctx === c.context ? " ← selected" : ""}</td><td>${reqMiB.toFixed(1)} MiB</td><td><strong>~${conc.toLocaleString()}</strong></td></tr>`;
    }).join("");

    const cliCmd = `python3 portfolio-lab/04-inference-serving/kv-cache/kv-calc.py --layers ${c.layers} --kv-heads ${c.kvHeads} --head-dim ${c.headDim} --dtype ${c.kvDtype} --params-b ${c.paramsB} --weight-dtype ${c.wDtype} --gpu-mem-gib ${c.gpuMem} --context ${c.context}`;

    // Little's Law & Capacity Planning
    const inFlight = c.arrivalRate * c.meanLat;
    const repConcNeed = Math.ceil(inFlight / Math.max(c.repConc, 1));
    const repTpsNeed = Math.ceil(c.targetTps / Math.max(c.repTps, 1));
    const finalReplicas = Math.max(repConcNeed, repTpsNeed);
    const servedTps = finalReplicas * c.repTps;
    const costPer1M = (finalReplicas * c.priceHr) / ((servedTps * 3600) / 1e6);
    const bottleneck = repConcNeed > repTpsNeed ? "Concurrency (Little's Law)" : repTpsNeed > repConcNeed ? "Output Throughput (tok/s)" : "Balanced";

    return `
      <div class="container">
        <div class="page-head">
          <div>
            <h1>KV Cache &amp; Fleet Capacity Workbench</h1>
            <p>Interactive visual companion to Lesson 4B (<code>kv-calc.py</code>) and Lesson 4A (<code>capacity-plan.py</code>). Move one lever at a time to see how VRAM and Little's Law dictate GPU count.</p>
          </div>
        </div>

        <div class="calc-grid" style="margin-bottom:22px">
          <div class="card">
            <div class="card-title"><span>1. KV Cache Architecture &amp; VRAM Controls</span></div>
            <div class="pill-row">
              ${Object.entries(MODEL_PRESETS).map(([k, p]) => `<button class="pill ${c.preset === k ? "active" : ""}" data-calc-preset="${k}">${esc(p.name)}</button>`).join("")}
            </div>

            <div class="grid-2" style="gap:12px;margin-bottom:10px">
              <div class="field">
                <div class="field-head"><label>GPU VRAM (GiB)</label><span>${c.gpuMem} GiB</span></div>
                <select class="select-in" data-calc="gpuMem">
                  ${[24, 48, 80, 141].map((v) => `<option value="${v}" ${c.gpuMem === v ? "selected" : ""}>${v} GiB (${v === 24 ? "L4 / RTX 4090" : v === 48 ? "RTX A6000 / L40S" : v === 80 ? "A100 / H100" : "H200"})</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <div class="field-head"><label>Context Length</label><span>${c.context.toLocaleString()} tok</span></div>
                <select class="select-in" data-calc="context">
                  ${[1024, 2048, 4096, 8192, 16384, 32768].map((v) => `<option value="${v}" ${c.context === v ? "selected" : ""}>${v.toLocaleString()} tokens</option>`).join("")}
                </select>
              </div>
            </div>

            <div class="grid-2" style="gap:12px;margin-bottom:10px">
              <div class="field">
                <div class="field-head"><label>Weight dtype</label><span>${c.wDtype}</span></div>
                <select class="select-in" data-calc="wDtype">
                  ${["fp16", "bf16", "int8", "fp8", "int4"].map((v) => `<option value="${v}" ${c.wDtype === v ? "selected" : ""}>${v}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <div class="field-head"><label>KV Cache dtype</label><span>${c.kvDtype}</span></div>
                <select class="select-in" data-calc="kvDtype">
                  ${["fp16", "bf16", "fp8", "int8"].map((v) => `<option value="${v}" ${c.kvDtype === v ? "selected" : ""}>${v}</option>`).join("")}
                </select>
              </div>
            </div>

            <div class="field">
              <div class="field-head"><label>KV Heads (GQA lever: lower = smaller cache)</label><span>${c.kvHeads} KV heads</span></div>
              <input class="range" type="range" min="1" max="32" step="1" value="${c.kvHeads}" data-calc="kvHeads" />
            </div>
            <div class="field">
              <div class="field-head"><label>Layers (num_hidden_layers)</label><span>${c.layers} layers</span></div>
              <input class="range" type="range" min="12" max="96" step="2" value="${c.layers}" data-calc="layers" />
            </div>
            <div class="field">
              <div class="field-head"><label>Model Params (Billions)</label><span>${c.paramsB}B</span></div>
              <input class="range" type="range" min="1" max="120" step="1" value="${c.paramsB}" data-calc="paramsB" />
            </div>

            <div class="cmd-box" style="margin-top:12px;margin-bottom:0">
              <code>${esc(cliCmd)}</code>
              <button class="btn btn-xs" data-copy="${esc(cliCmd)}">Copy CLI</button>
            </div>
          </div>

          <div class="card">
            <div class="card-title">
              <span>Live VRAM Budget &amp; Concurrency Ceiling</span>
              <span class="tag ${fits ? "tag-ok" : "tag-real"}">${fits ? `~${maxConc} max concurrent` : "OOM — Does Not Fit"}</span>
            </div>

            <div class="vram-bar">
              ${fits ? `
                <div class="vram-seg vram-w" style="width:${wPct.toFixed(1)}%">${wPct > 12 ? `Weights ${weightsGiB.toFixed(1)}G` : ""}</div>
                <div class="vram-seg vram-o" style="width:${oPct.toFixed(1)}%"></div>
                <div class="vram-seg vram-kv" style="width:${kvPct.toFixed(1)}%">${kvPct > 16 ? `KV ${freeGiB.toFixed(1)}G` : ""}</div>
              ` : `<div class="vram-seg vram-over">Weights (${weightsGiB.toFixed(1)}G) + Overhead (${c.overhead}G) &gt; ${c.gpuMem}G VRAM!</div>`}
            </div>
            <div class="vram-legend" style="margin-bottom:14px">
              <span><i style="background:#6d4aff"></i>Weights: ${weightsGiB.toFixed(2)} GiB</span>
              <span><i style="background:#f59e0b"></i>Overhead: ${c.overhead.toFixed(1)} GiB</span>
              <span><i style="background:#10b981"></i>Free for KV: ${Math.max(0, freeGiB).toFixed(2)} GiB</span>
            </div>

            <div class="grid-3" style="gap:10px;margin-bottom:14px">
              <div class="card-flat" style="padding:12px">
                <div class="kpi-lbl">KV / token</div>
                <div style="font-size:17px;font-weight:800">${(perTok / MiB).toFixed(4)} MiB</div>
                <div class="kpi-sub">${perTok.toLocaleString()} bytes</div>
              </div>
              <div class="card-flat" style="padding:12px">
                <div class="kpi-lbl">KV / request</div>
                <div style="font-size:17px;font-weight:800">${(perReq / MiB).toFixed(1)} MiB</div>
                <div class="kpi-sub">@ ${c.context.toLocaleString()} ctx</div>
              </div>
              <div class="card-flat" style="padding:12px">
                <div class="kpi-lbl">Prefix Savings</div>
                <div style="font-size:17px;font-weight:800">${prefixSavedGiB.toFixed(2)} GiB</div>
                <div class="kpi-sub">+${prefixExtra} slots (50×1k)</div>
              </div>
            </div>

            <div class="tbl-wrap">
              <table class="tbl">
                <thead><tr><th>Context Length</th><th>KV / Request</th><th>Max Concurrent</th></tr></thead>
                <tbody>${ctxRows}</tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span>2. Little's Law &amp; Fleet Sizing Calculator (<code>capacity-plan.py</code>)</span>
            <span class="tag tag-pri">Provision: ${finalReplicas} Replicas · $${costPer1M.toFixed(3)} / 1M tok</span>
          </div>
          <div class="calc-grid">
            <div>
              <div class="grid-2" style="gap:12px;margin-bottom:0">
                <div class="field">
                  <div class="field-head"><label>Target Demand (tok/s)</label><span>${c.targetTps}</span></div>
                  <input class="num-in" type="number" min="100" step="100" value="${c.targetTps}" data-calc="targetTps" />
                </div>
                <div class="field">
                  <div class="field-head"><label>Replica SLO tok/s</label><span>${c.repTps}</span></div>
                  <input class="num-in" type="number" min="50" step="50" value="${c.repTps}" data-calc="repTps" />
                </div>
                <div class="field">
                  <div class="field-head"><label>Arrival Rate λ (req/s)</label><span>${c.arrivalRate}</span></div>
                  <input class="num-in" type="number" min="1" step="1" value="${c.arrivalRate}" data-calc="arrivalRate" />
                </div>
                <div class="field">
                  <div class="field-head"><label>Mean Latency W (sec)</label><span>${c.meanLat}s</span></div>
                  <input class="num-in" type="number" min="0.1" step="0.1" value="${c.meanLat}" data-calc="meanLat" />
                </div>
                <div class="field">
                  <div class="field-head"><label>Replica Concurrency Budget</label><span>${c.repConc}</span></div>
                  <input class="num-in" type="number" min="1" step="1" value="${c.repConc}" data-calc="repConc" />
                </div>
                <div class="field">
                  <div class="field-head"><label>GPU Price ($/hr)</label><span>$${c.priceHr}</span></div>
                  <input class="num-in" type="number" min="0.1" step="0.1" value="${c.priceHr}" data-calc="priceHr" />
                </div>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:10px;justify-content:center">
              <div class="callout ok" style="margin:0">
                <strong>Little's Law (In-flight Concurrency):</strong><br/>
                <code>N = λ × W = ${c.arrivalRate} × ${c.meanLat}s = ${inFlight.toFixed(1)} requests in flight</code><br/>
                Requires <strong>${repConcNeed} replicas</strong> for concurrency alone (at ${c.repConc} concurrent/replica).
              </div>
              <div class="callout info" style="margin:0">
                <strong>Throughput Sizing &amp; Unit Economics:</strong><br/>
                Requires <strong>${repTpsNeed} replicas</strong> for ${c.targetTps.toLocaleString()} tok/s.<br/>
                <strong>Binding Constraint:</strong> ${bottleneck} → Provision <strong>${finalReplicas} replicas</strong> (${servedTps.toLocaleString()} tok/s capacity, <strong>$${costPer1M.toFixed(3)} per 1M output tokens</strong>).
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* ========================================================================
     VIEW 8: CHEAT SHEET
     ======================================================================== */
  function renderCheatSheet() {
    const cats = ["All", ...Array.from(new Set(CHEATSHEET.map((c) => c.cat)))];
    const q = ui.cheatQuery.toLowerCase();
    const filtered = CHEATSHEET.filter((item) => {
      const catOk = ui.cheatCat === "All" || item.cat === ui.cheatCat;
      const qOk = !q || item.cmd.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q) || item.cat.toLowerCase().includes(q);
      return catOk && qOk;
    });

    return `
      <div class="container">
        <div class="page-head">
          <div>
            <h1>Command Cheat Sheet</h1>
            <p>${CHEATSHEET.length} verified commands across Kubernetes GPU scheduling, KAI, HAMi, Volcano, Slurm, DCGM/vLLM PromQL, and KV sizing.</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <input class="search-input" id="cheatSearch" type="search" placeholder="Search commands, flags, PromQL..." value="${esc(ui.cheatQuery)}" />
            <button class="btn btn-sm" onclick="window.print()">🖨 Print</button>
          </div>
        </div>

        <div class="pill-row">
          ${cats.map((cat) => `<button class="pill ${ui.cheatCat === cat ? "active" : ""}" data-cheat-cat="${esc(cat)}">${esc(cat)}</button>`).join("")}
        </div>

        <div class="card" style="padding:0;overflow:hidden">
          <div class="tbl-wrap" style="border:none">
            <table class="tbl">
              <thead><tr><th style="width:155px">Category</th><th>Command / Query</th><th>Purpose</th><th style="width:76px">Copy</th></tr></thead>
              <tbody id="cheatTbody">
                ${filtered.map((row) => `
                  <tr>
                    <td><span class="tag">${esc(row.cat)}</span></td>
                    <td><code>${esc(row.cmd)}</code></td>
                    <td style="color:var(--muted)">${esc(row.desc)}</td>
                    <td><button class="btn btn-xs" data-copy="${esc(row.cmd)}">Copy</button></td>
                  </tr>
                `).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--dim);padding:24px">No matching commands found.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  /* ========================================================================
     VIEW 9: RUNBOOKS
     ======================================================================== */
  function renderRunbooks() {
    const q = ui.rbQuery.toLowerCase();
    const list = RUNBOOKS.filter((r) => !q || r.title.toLowerCase().includes(q) || r.symptom.toLowerCase().includes(q) || r.category.toLowerCase().includes(q));
    return `
      <div class="container">
        <div class="page-head">
          <div>
            <h1>Operational Runbooks</h1>
            <p>All 12 GPU/Slurm/Kubernetes incident playbooks linked directly from Lesson 3 &amp; 3B alerts.</p>
          </div>
          <input class="search-input" id="rbSearch" type="search" placeholder="Search symptoms, XID, GRES, HAMi..." value="${esc(ui.rbQuery)}" />
        </div>
        <div class="grid-3" id="rbGrid">
          ${list.map((r) => `
            <div class="card" style="display:flex;flex-direction:column;gap:10px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;min-width:0">
                <span class="tag tag-sim">${esc(r.category)}</span>
                <code style="font-size:11px;color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(r.file)}">${esc(r.file.replace("runbooks/", ""))}</code>
              </div>
              <h3 style="font-size:15.5px">${esc(r.title)}</h3>
              <p style="font-size:13px;color:var(--muted);margin:0;flex:1">${esc(r.symptom)}</p>
              <button class="btn btn-sm" data-open-runbook="${r.id}">Open Playbook →</button>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function openRunbookModal(id) {
    const r = RUNBOOKS.find((x) => x.id === id);
    if (!r) return;
    document.getElementById("rbModalTitle").textContent = `📘 ${r.title}`;
    document.getElementById("rbModalBody").innerHTML = `
      <div style="margin-bottom:14px">
        <span class="tag tag-sim">${esc(r.category)}</span>
        <code style="margin-left:8px;font-size:12px;color:var(--dim)">${esc(r.file)}</code>
      </div>
      <div class="callout bad" style="margin-top:0"><strong>Symptom:</strong> ${esc(r.symptom)}</div>
      <h4 style="margin:14px 0 8px">Layered Triage Commands</h4>
      ${r.triageCmds.map((c) => `
        <div class="cmd-box">
          <code>${esc(c)}</code>
          <button class="btn btn-xs" data-copy="${esc(c)}">Copy</button>
        </div>
      `).join("")}
      <div class="callout ok"><strong>Verification:</strong> ${esc(r.verification)}</div>
      <div class="callout info"><strong>Prevention:</strong> ${esc(r.prevention)}</div>
    `;
    document.getElementById("runbookModal").hidden = false;
    bindCopyButtons(document.getElementById("rbModalBody"));
  }

  /* ========================================================================
     VIEW 10: PRACTICE QUIZ (Configurator + Shared Quiz Runner)
     ======================================================================== */
  function renderQuiz() {
    if (ui.activeQuiz) {
      return `
        <div class="container">
          <div class="page-head">
            <div>
              <h1>Practice Quiz</h1>
              <p>Use keyboard keys <code>1–4</code> to select an answer and <code>Enter</code> for the next question.</p>
            </div>
            <button class="btn btn-sm btn-ghost" id="exitQuizBtn">← Back to configurator</button>
          </div>
          ${renderQuizRunnerHTML(ui.activeQuiz, "practice")}
        </div>
      `;
    }

    const seenCount = Object.keys(progress.answeredQ).length;
    const trackStats = TRACKS.map((t) => {
      const qs = QUESTIONS.filter((q) => q.track === t.id);
      const ans = qs.filter((q) => progress.answeredQ[q.id]);
      const cor = ans.filter((q) => progress.answeredQ[q.id].correct).length;
      const acc = ans.length ? Math.round((cor / ans.length) * 100) : 0;
      return `
        <div class="track-bar-row">
          <div class="track-bar-head">
            <span class="track-bar-name"><i class="track-dot" style="background:${t.color}"></i>${esc(t.short)}</span>
            <span style="color:var(--muted);font-size:12.5px">${ans.length}/${qs.length} seen · ${ans.length ? `${acc}% acc` : "—"}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${acc}%;background:${t.color}"></div></div>
        </div>
      `;
    }).join("");

    return `
      <div class="container">
        <div class="page-head">
          <div>
            <h1>Practice Quiz</h1>
            <p>Scenario-based questions grounded directly in the AI Factory Operations Lab with distractor explanations.</p>
          </div>
        </div>
        <div class="grid-2">
          <div class="card">
            <div class="card-title"><span>Configure Session</span></div>
            <div style="font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:8px">Topic / Filter</div>
            <div class="pill-row">
              <button class="pill ${ui.quizTrack === "all" ? "active" : ""}" data-q-track="all">All Tracks (${QUESTIONS.length})</button>
              <button class="pill ${ui.quizTrack === "weak" ? "active" : ""}" data-q-track="weak">Weak &amp; Unseen</button>
              ${TRACKS.map((t) => `<button class="pill ${ui.quizTrack === t.id ? "active" : ""}" data-q-track="${t.id}">${esc(t.short)}</button>`).join("")}
            </div>
            <div style="font-size:12.5px;font-weight:700;color:var(--muted);margin:14px 0 8px">Question Count</div>
            <div class="pill-row">
              ${[5, 10, 20, 40].map((n) => `<button class="pill ${ui.quizCount === n ? "active" : ""}" data-q-count="${n}">${n === 40 ? "All" : n}</button>`).join("")}
            </div>
            <button class="btn btn-pri" id="startQuizBtn" style="margin-top:8px">▶ Start Practice Quiz</button>
          </div>

          <div class="card">
            <div class="card-title">
              <span>Accuracy by Track</span>
              <span class="tag">${seenCount} of ${QUESTIONS.length} seen</span>
            </div>
            ${trackStats}
          </div>
        </div>
      </div>
    `;
  }

  function renderQuizRunnerHTML(session, kind) {
    if (session.finished) {
      const total = session.questions.length;
      const correct = session.questions.filter((q) => session.answers[q.id] === q.answer).length;
      const pct = Math.round((correct / total) * 100);
      return `
        <div class="card" style="text-align:center;padding:34px">
          <div style="font-size:44px;font-weight:800;color:${pct >= 75 ? "var(--ok)" : "var(--warn)"}">${pct}%</div>
          <h2 style="margin:6px 0">${correct} of ${total} Correct</h2>
          <p style="color:var(--muted);margin-bottom:20px">${pct >= 80 ? "Strong operational mastery across these scenarios." : "Review the explanations and run the corresponding hands-on labs to lock in these concepts."}</p>
          <button class="btn btn-pri" data-restart-quiz="${kind}">Try Again</button>
        </div>
      `;
    }

    const q = session.questions[session.idx];
    const chosen = session.answers[q.id];
    const answered = chosen !== undefined;
    const track = TRACKS.find((t) => t.id === q.track);
    const letters = ["A", "B", "C", "D"];

    const segs = session.questions.map((item, i) => {
      let cls = "";
      if (i === session.idx) cls = "cur";
      else if (session.answers[item.id] !== undefined) cls = session.answers[item.id] === item.answer ? "ok" : "bad";
      return `<div class="q-seg ${cls}"></div>`;
    }).join("");

    // Map distractors cleanly to the 3 wrong options
    let dIdx = 0;
    const distractorList = q.options.map((opt, oi) => {
      if (oi === q.answer) return "";
      const txt = (q.distractors && q.distractors[dIdx++]) || "";
      return txt ? `<li><strong>Why ${letters[oi]} is wrong:</strong> ${esc(txt)}</li>` : "";
    }).filter(Boolean).join("");

    return `
      <div class="card">
        <div class="q-progress">${segs}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;font-size:12.5px;color:var(--dim)">
          <span>Question ${session.idx + 1} of ${session.questions.length} · <strong style="color:${track.color}">${esc(track.short)}</strong> (Lesson ${esc(q.lessonId)})</span>
          <span>Keys <code>1–4</code> · <code>Enter</code> next</span>
        </div>
        <h3 style="font-size:17px;line-height:1.45;margin-bottom:16px">${esc(q.prompt)}</h3>
        <div>
          ${q.options.map((opt, oi) => {
            let cls = "";
            if (answered) {
              if (oi === q.answer) cls = "correct";
              else if (oi === chosen) cls = "wrong";
            }
            return `
              <button class="q-opt ${cls}" data-quiz-pick="${oi}" data-quiz-kind="${kind}" ${answered ? "disabled" : ""}>
                <span class="q-letter">${letters[oi]}</span>
                <span>${esc(opt)}</span>
              </button>
            `;
          }).join("")}
        </div>
        ${answered ? `
          <div class="expl">
            <h4 style="color:${chosen === q.answer ? "var(--ok)" : "var(--bad)"}">${chosen === q.answer ? "✓ Correct!" : `✕ Incorrect — Correct answer is ${letters[q.answer]}`}</h4>
            <p style="margin:0">${esc(q.explanation)}</p>
            ${distractorList ? `<ul class="expl-wrong-list">${distractorList}</ul>` : ""}
          </div>
          <div style="display:flex;justify-content:flex-end;margin-top:14px">
            <button class="btn btn-pri" data-quiz-next="${kind}">${session.idx + 1 < session.questions.length ? "Next Question →" : "Finish Quiz"}</button>
          </div>
        ` : ""}
      </div>
    `;
  }

  /* ========================================================================
     VIEW 11: TIMED LAB CHALLENGE EXAM (Part A Questions + Part B Live Labs)
     ======================================================================== */
  let examInterval = null;
  function stopExamTimer() {
    if (examInterval) { clearInterval(examInterval); examInterval = null; }
  }

  function startFullExam() {
    const shuffled = [...QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 15);
    const examLabs = LABS.filter((l) => l.examStyle); // 3 exam-style labs
    ui.exam = {
      startedAt: Date.now(),
      remainingSec: 45 * 60,
      part: "A",
      qIdx: 0,
      questions: shuffled,
      answers: {},
      flagged: new Set(),
      labs: examLabs,
      activeLabIdx: 0,
      labStates: {},
      labChecks: {},
      finished: false
    };
    // Initialize isolated simulator snapshots for the 3 Part B labs
    examLabs.forEach((lb) => {
      const s = new window.AIFSimulator();
      s.reset(lb.scenario);
      ui.exam.labStates[lb.id] = s.state;
      ui.exam.labChecks[lb.id] = evaluateLabWithState(lb, s.state);
    });
    stopExamTimer();
    examInterval = setInterval(() => {
      if (!ui.exam || ui.exam.finished) return stopExamTimer();
      ui.exam.remainingSec--;
      const tEl = document.getElementById("examTimerVal");
      if (tEl) {
        tEl.textContent = formatTime(ui.exam.remainingSec);
        if (ui.exam.remainingSec < 300) tEl.parentElement.classList.add("low");
      }
      if (ui.exam.remainingSec <= 0) finishExam();
    }, 1000);
    render();
  }

  function evaluateLabWithState(lab, stateObj) {
    const results = lab.checks.map((c) => {
      const r = c.fn(stateObj);
      return { label: c.label, pass: r.pass, detail: r.detail };
    });
    const passed = results.filter((r) => r.pass).length;
    return { results, passed, total: results.length, pct: Math.round((passed / results.length) * 100) };
  }

  function updateExamLabChecks() {
    if (!ui.exam) return;
    const curLab = ui.exam.labs[ui.exam.activeLabIdx];
    ui.exam.labStates[curLab.id] = sim.state;
    ui.exam.labChecks[curLab.id] = evaluateLabWithState(curLab, sim.state);
    const badge = document.getElementById("examLabScorePill");
    if (badge) {
      const c = ui.exam.labChecks[curLab.id];
      badge.textContent = `${c.passed}/${c.total} checks passing`;
    }
  }

  function finishExam() {
    if (!ui.exam) return;
    stopExamTimer();
    // Save current lab state
    if (ui.exam.part === "B") updateExamLabChecks();

    const qCorrect = ui.exam.questions.filter((q) => ui.exam.answers[q.id] === q.answer).length;
    const partAPct = Math.round((qCorrect / ui.exam.questions.length) * 100);

    let labPassSum = 0;
    let labTotalSum = 0;
    ui.exam.labs.forEach((lb) => {
      const ev = ui.exam.labChecks[lb.id];
      labPassSum += ev.passed;
      labTotalSum += ev.total;
    });
    const partBPct = Math.round((labPassSum / Math.max(labTotalSum, 1)) * 100);
    const overall = Math.round(partAPct * 0.5 + partBPct * 0.5);

    ui.exam.finished = true;
    ui.exam.result = { overall, partAPct, qCorrect, qTotal: ui.exam.questions.length, partBPct, labPassSum, labTotalSum };

    progress.examAttempts = (progress.examAttempts || 0) + 1;
    if (!progress.bestExam || overall > progress.bestExam.score) {
      progress.bestExam = { score: overall, partA: partAPct, partB: partBPct, date: new Date().toISOString().slice(0, 10) };
    }
    addXP(overall >= 70 ? 80 : 30, `Completed Timed Lab Challenge (${overall}%)`);
    render();
  }

  function formatTime(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function renderExam() {
    if (!ui.exam) {
      return `
        <div class="container">
          <div class="page-head">
            <div>
              <h1>Timed Full Lab Challenge</h1>
              <p>Test your readiness under timed conditions — modeled directly on practical AI Operations certification assessments.</p>
            </div>
          </div>

          <div class="grid-2">
            <div class="card">
              <div class="card-title"><span>Full AI Factory Operations Challenge</span><span class="tag tag-pri">45 Minutes</span></div>
              <p class="card-sub" style="margin-bottom:14px">50% Part A (15 scenario MCQs with review flagging) + 50% Part B (3 live-checked hands-on labs with zero hints).</p>
              <ul class="prose-list" style="margin-bottom:18px">
                <li><strong>Part A:</strong> 15 randomized questions across K8s GPU, Slurm, Observability, and Inference/KV Cache.</li>
                <li><strong>Part B:</strong> 3 practical labs (Pending GPU Pod Fix, Slurm Drain/Resume, DCGM Alert Break-It).</li>
                <li>Passing benchmark: <strong>70% overall</strong>.</li>
              </ul>
              <button class="btn btn-pri" id="startExamBtn">⏱ Start Timed Challenge</button>
            </div>

            <div class="card">
              <div class="card-title"><span>Your Best Attempt</span></div>
              ${progress.bestExam ? `
                <div style="font-size:36px;font-weight:800;color:${progress.bestExam.score >= 70 ? "var(--ok)" : "var(--warn)"}">${progress.bestExam.score}%</div>
                <p class="card-sub">Part A: ${progress.bestExam.partA}% · Part B: ${progress.bestExam.partB}% · Attempts: ${progress.examAttempts}</p>
              ` : `<p class="card-sub">No completed attempts yet. Complete a few Guided Labs first, then test yourself without hints!</p>`}
              <div class="callout info" style="margin-top:14px">
                <strong>Tip:</strong> In Part B, every command you run updates your live check state automatically. Use <code>vi &lt;file&gt;</code> when a task requires editing a YAML manifest.
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (ui.exam.finished) {
      const r = ui.exam.result;
      const circ = 2 * Math.PI * 30;
      const pass = r.overall >= 70;
      return `
        <div class="container">
          <div class="page-head">
            <div>
              <h1>Lab Challenge Results</h1>
              <p>50/50 weighted score across Part A (Questions) and Part B (Hands-on Labs).</p>
            </div>
            <button class="btn btn-pri" id="retakeExamBtn">↺ Retake Challenge</button>
          </div>

          <div class="grid-3">
            <div class="card" style="display:flex;align-items:center;gap:16px">
              <svg class="ring-lg" viewBox="0 0 72 72">
                <circle class="ring-bg" cx="36" cy="36" r="30" />
                <circle class="ring-fg" cx="36" cy="36" r="30" style="stroke:${pass ? "var(--ok)" : "var(--bad)"}" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - r.overall / 100)).toFixed(1)}" />
              </svg>
              <div>
                <div class="kpi-lbl">Overall Score</div>
                <div style="font-size:28px;font-weight:800">${r.overall}%</div>
                <span class="tag ${pass ? "tag-ok" : "tag-real"}">${pass ? "PASS (≥ 70%)" : "NEEDS PRACTICE"}</span>
              </div>
            </div>
            <div class="card">
              <div class="kpi-lbl">Part A · Questions (50%)</div>
              <div class="kpi-val">${r.partAPct}%</div>
              <div class="kpi-sub">${r.qCorrect} of ${r.qTotal} correct</div>
            </div>
            <div class="card">
              <div class="kpi-lbl">Part B · Hands-on Labs (50%)</div>
              <div class="kpi-val">${r.partBPct}%</div>
              <div class="kpi-sub">${r.labPassSum} of ${r.labTotalSum} automated checks passed</div>
            </div>
          </div>

          <div class="card">
            <div class="card-title"><span>Part B Lab Breakdown &amp; Solutions</span></div>
            ${ui.exam.labs.map((lb) => {
              const ev = ui.exam.labChecks[lb.id];
              return `
                <details style="margin-bottom:10px;border:1px solid var(--line);border-radius:10px;padding:12px 14px;background:var(--surf2)">
                  <summary style="cursor:pointer;font-weight:700;display:flex;justify-content:space-between;align-items:center">
                    <span>Lab ${lb.num}: ${esc(lb.title)}</span>
                    <span class="tag ${ev.pct === 100 ? "tag-ok" : "tag-warn"}">${ev.passed}/${ev.total} checks (${ev.pct}%)</span>
                  </summary>
                  <div style="margin-top:12px">
                    ${ev.results.map((c) => `<div style="font-size:13px;margin-bottom:4px;color:${c.pass ? "var(--ok)" : "var(--bad)"}">${c.pass ? "✓" : "✕"} ${esc(c.label)} — <span style="color:var(--muted)">${esc(c.detail)}</span></div>`).join("")}
                    <div style="margin-top:10px;font-size:12.5px;color:var(--dim)"><strong>Key walkthrough commands:</strong> ${lb.walkthrough.map((w) => `<code>${esc(w.cmd)}</code>`).join(" → ")}</div>
                  </div>
                </details>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }

    // Active Timed Exam
    const ex = ui.exam;
    const answeredCount = Object.keys(ex.answers).length;
    let body = "";

    if (ex.part === "A") {
      const q = ex.questions[ex.qIdx];
      const chosen = ex.answers[q.id];
      const isFlagged = ex.flagged.has(q.id);
      const letters = ["A", "B", "C", "D"];

      body = `
        <div class="exam-grid">
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
              <span class="tag">Question ${ex.qIdx + 1} of ${ex.questions.length}</span>
              <button class="btn btn-xs ${isFlagged ? "btn-warn" : "btn-ghost"}" id="flagQBtn">${isFlagged ? "⚑ Flagged" : "⚐ Flag for review"}</button>
            </div>
            <h3 style="font-size:17px;line-height:1.45;margin-bottom:16px">${esc(q.prompt)}</h3>
            ${q.options.map((opt, oi) => `
              <button class="q-opt ${chosen === oi ? "selected" : ""}" data-exam-pick="${oi}">
                <span class="q-letter">${letters[oi]}</span>
                <span>${esc(opt)}</span>
              </button>
            `).join("")}
            <div style="display:flex;justify-content:space-between;margin-top:16px">
              <button class="btn btn-sm btn-ghost" id="examPrevQ" ${ex.qIdx === 0 ? "disabled" : ""}>← Previous</button>
              <button class="btn btn-sm btn-pri" id="examNextQ">${ex.qIdx + 1 < ex.questions.length ? "Next →" : "Go to Part B Labs →"}</button>
            </div>
          </div>

          <div class="card">
            <div class="card-title" style="font-size:14px"><span>Navigator (${answeredCount}/${ex.questions.length})</span></div>
            <div class="nav-grid">
              ${ex.questions.map((item, i) => {
                const cls = [
                  i === ex.qIdx ? "cur" : "",
                  ex.answers[item.id] !== undefined ? "ans" : "",
                  ex.flagged.has(item.id) ? "flag" : ""
                ].join(" ");
                return `<button class="nav-num ${cls}" data-exam-jump="${i}">${i + 1}</button>`;
              }).join("")}
            </div>
          </div>
        </div>
      `;
    } else {
      const curLab = ex.labs[ex.activeLabIdx];
      const chk = ex.labChecks[curLab.id];
      body = `
        <div class="pill-row">
          ${ex.labs.map((lb, i) => `<button class="pill ${i === ex.activeLabIdx ? "active" : ""}" data-exam-lab="${i}">Challenge ${i + 1}: ${esc(lb.title)}</button>`).join("")}
          <span class="tag tag-ok" id="examLabScorePill" style="margin-left:auto">${chk.passed}/${chk.total} checks passing</span>
        </div>
        <div class="split ${ui.termMax ? "term-max" : ""}">
          <div class="split-left">
            <div class="callout warn" style="margin-top:0">No hints in Challenge Mode. Each requirement is checked automatically after every command. Use <code>vi &lt;file&gt;</code> to edit manifests.</div>
            <div class="callout info">${esc(curLab.brief)}</div>
            ${curLab.tasks.map((t, i) => `
              <div class="step-card">
                <div class="step-head"><span class="step-num">${i + 1}</span><span class="step-title">${esc(t.title)}</span></div>
                <p class="step-desc task-desc" style="margin-bottom:0">${t.desc}</p>
              </div>
            `).join("")}
          </div>
          <div>${renderTerminalHTML(`exam-challenge-${ex.activeLabIdx + 1}`)}</div>
        </div>
      `;
    }

    return `
      <div class="container">
        <div class="exam-bar">
          <div class="exam-timer">⏱ <span id="examTimerVal">${formatTime(ex.remainingSec)}</span></div>
          <div class="tabs" style="margin-bottom:0">
            <button class="tab ${ex.part === "A" ? "active" : ""}" data-exam-part="A">Part A · Questions (${answeredCount}/${ex.questions.length})</button>
            <button class="tab ${ex.part === "B" ? "active" : ""}" data-exam-part="B">Part B · Labs (3)</button>
          </div>
          <button class="btn btn-sm btn-bad" id="submitExamBtn">Submit Challenge</button>
        </div>
        ${body}
      </div>
    `;
  }

  /* ========================================================================
     VIEW 12: REFERENCE & SCOPE
     ======================================================================== */
  function renderReference() {
    let body = "";
    if (ui.refTab === "overview") {
      body = `
        <div class="card">
          <div class="card-title"><span>About AI Factory Operations Lab</span></div>
          <p style="color:var(--muted)">This interactive Web UI wraps the <code>ai-factory-ops-lab</code> hands-on GPU/HPC infrastructure course so you can study concepts, execute guided &amp; challenge labs in an interactive cluster terminal, calculate KV cache budgets visually, and test yourself with scenario quizzes.</p>
          <div class="callout info">
            <strong>Dual-Mode Execution:</strong> Opening <code>web-ui/index.html</code> directly runs everything in instant <strong>Simulated Mode</strong> (zero prerequisites). Running <code>make web-ui</code> launches a zero-dependency local Python bridge at <code>http://127.0.0.1:8080</code> that also unlocks the <strong>Live Local Shell</strong> toggle in every terminal pane so you can execute real <code>make</code>, <code>kubectl</code>, and <code>docker</code> targets against your downloaded repo.
          </div>
          <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">
            <button class="btn btn-sm btn-bad" id="resetProgressBtn">Reset All Saved Progress</button>
          </div>
        </div>
      `;
    } else if (ui.refTab === "scope") {
      body = `
        <div class="card" style="margin-bottom:16px">
          <div class="card-title"><span>🟦 Claims Simulation Mode Supports</span></div>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead><tr><th>Claim</th><th>Why It Holds</th></tr></thead>
              <tbody>${FAKE_VS_REAL.fakeSupports.map((r) => `<tr><td><strong>${esc(r.claim)}</strong></td><td style="color:var(--muted)">${esc(r.why)}</td></tr>`).join("")}</tbody>
            </table>
          </div>
        </div>
        <div class="card" style="margin-bottom:16px">
          <div class="card-title"><span>🟥 Claims ONLY Real GPU Mode (Lesson 6) Supports</span></div>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead><tr><th>Claim</th><th>Requires</th></tr></thead>
              <tbody>${FAKE_VS_REAL.realOnly.map((r) => `<tr><td><strong>${esc(r.claim)}</strong></td><td style="color:var(--muted)">${esc(r.req)}</td></tr>`).join("")}</tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <div class="card-title"><span>⛔ Claims NEITHER Mode Supports (State Unprompted)</span></div>
          <ul class="prose-list">${FAKE_VS_REAL.neitherSupports.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
        </div>
      `;
    } else if (ui.refTab === "makefile") {
      const makeRows = CHEATSHEET.filter((c) => c.cat === "Make Targets");
      body = `
        <div class="card" style="padding:0;overflow:hidden">
          <div class="tbl-wrap" style="border:none">
            <table class="tbl">
              <thead><tr><th>Target</th><th>Action</th><th>Copy</th></tr></thead>
              <tbody>${makeRows.map((r) => `<tr><td><code>${esc(r.cmd)}</code></td><td style="color:var(--muted)">${esc(r.desc)}</td><td><button class="btn btn-xs" data-copy="${esc(r.cmd)}">Copy</button></td></tr>`).join("")}</tbody>
            </table>
          </div>
        </div>
      `;
    }

    return `
      <div class="container">
        <div class="page-head">
          <div>
            <h1>Reference &amp; Scope Discipline</h1>
            <p>Source of truth for Simulation vs Real GPU boundaries (<code>fake-vs-real-limitations.md</code>) and repository targets.</p>
          </div>
        </div>
        <div class="tabs">
          <button class="tab ${ui.refTab === "overview" ? "active" : ""}" data-ref-tab="overview">Overview &amp; Settings</button>
          <button class="tab ${ui.refTab === "scope" ? "active" : ""}" data-ref-tab="scope">Fake vs Real Matrix</button>
          <button class="tab ${ui.refTab === "makefile" ? "active" : ""}" data-ref-tab="makefile">Makefile Index</button>
        </div>
        ${body}
      </div>
    `;
  }

  /* ========================================================================
     MAIN RENDER & EVENT BINDING
     ======================================================================== */
  function render() {
    let html = "";
    switch (ui.view) {
      case "dashboard": html = renderDashboard(); break;
      case "course": html = renderCourse(); break;
      case "lesson": html = renderLesson(); break;
      case "labs": html = renderLabsList(); break;
      case "lab": html = renderLabWorkspace(); break;
      case "sandbox": html = renderSandbox(); break;
      case "calculators": html = renderCalculators(); break;
      case "cheatsheet": html = renderCheatSheet(); break;
      case "runbooks": html = renderRunbooks(); break;
      case "quiz": html = renderQuiz(); break;
      case "exam": html = renderExam(); break;
      case "reference": html = renderReference(); break;
      default: html = renderDashboard();
    }
    mainEl.innerHTML = html;
    bindViewEvents();
  }

  function bindCopyButtons(root) {
    root.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        copyText(btn.dataset.copy);
      });
    });
  }

  function bindViewEvents() {
    bindCopyButtons(mainEl);

    // Quick navigation buttons
    mainEl.querySelectorAll("[data-go-view]").forEach((el) => {
      el.addEventListener("click", () => navigate(el.dataset.goView));
    });
    mainEl.querySelectorAll("[data-go-lesson]").forEach((el) => {
      el.addEventListener("click", () => navigate("lesson", { lessonId: el.dataset.goLesson }));
    });
    mainEl.querySelectorAll("[data-go-lab]").forEach((el) => {
      el.addEventListener("click", () => navigate("lab", { labId: el.dataset.goLab, labMode: "guided" }));
    });
    mainEl.querySelectorAll("[data-launch-lab]").forEach((el) => {
      el.addEventListener("click", () => navigate("lab", { labId: el.dataset.launchLab, labMode: el.dataset.mode }));
    });
    mainEl.querySelectorAll("[data-open-runbook]").forEach((el) => {
      el.addEventListener("click", () => openRunbookModal(el.dataset.openRunbook));
    });

    // Track quiz shortcut from Course Map
    mainEl.querySelectorAll("[data-track-quiz]").forEach((el) => {
      el.addEventListener("click", () => {
        ui.quizTrack = el.dataset.trackQuiz;
        ui.quizCount = 10;
        startPracticeQuiz();
        navigate("quiz");
      });
    });

    // Lesson tabs & Mark Read
    mainEl.querySelectorAll("[data-lesson-tab]").forEach((el) => {
      el.addEventListener("click", () => {
        ui.lessonTab = el.dataset.lessonTab;
        if (ui.lessonTab === "handson" && termLines.length === 0) {
          initTerminalForContext(`Lesson ${ui.lessonId}`, "clean");
        }
        render();
      });
    });
    const markRead = document.getElementById("markReadBtn");
    if (markRead) {
      markRead.addEventListener("click", () => {
        if (!progress.readLessons.includes(ui.lessonId)) {
          progress.readLessons.push(ui.lessonId);
          addXP(25, `Completed Lesson ${ui.lessonId}`);
          render();
        }
      });
    }
    const resetLessonTerm = document.getElementById("resetLessonTermBtn");
    if (resetLessonTerm) {
      resetLessonTerm.addEventListener("click", () => {
        initTerminalForContext(`Lesson ${ui.lessonId}`, "clean");
        renderTermOutput();
        toast("Terminal reset");
      });
    }

    // Command runner buttons (Hands-on, Hints, Walkthrough, Sandbox chips)
    mainEl.querySelectorAll("[data-run-cmd]").forEach((btn) => {
      btn.addEventListener("click", () => {
        runTerminalCommand(btn.dataset.runCmd, btn.dataset.step || null);
      });
    });

    // Lab tabs, hints, Check, Reset, Mode switch
    mainEl.querySelectorAll("[data-lab-tab]").forEach((el) => {
      el.addEventListener("click", () => { ui.labTab = el.dataset.labTab; render(); });
    });
    mainEl.querySelectorAll("[data-toggle-hint]").forEach((el) => {
      el.addEventListener("click", () => {
        const idx = parseInt(el.dataset.toggleHint, 10);
        if (ui.openHints.has(idx)) ui.openHints.delete(idx); else ui.openHints.add(idx);
        render();
      });
    });
    const checkLabBtn = document.getElementById("checkLabBtn");
    if (checkLabBtn) {
      checkLabBtn.addEventListener("click", () => {
        const lab = LABS.find((l) => l.id === ui.labId);
        const ev = evaluateLab(lab);
        if (ev.allPass && !progress.passedLabs.includes(lab.id)) {
          progress.passedLabs.push(lab.id);
          addXP(ui.labMode === "challenge" ? 75 : 50, `Passed Lab ${lab.num}`);
        }
        ui.labTab = "check";
        render();
      });
    }
    const resetLabBtn = document.getElementById("resetLabBtn");
    if (resetLabBtn) {
      resetLabBtn.addEventListener("click", () => {
        const lab = LABS.find((l) => l.id === ui.labId);
        initTerminalForContext(`Lab ${lab.num}: ${lab.title}`, lab.scenario);
        ui.labTab = "tasks";
        toast(`Lab ${lab.num} reset to initial fault state`);
        render();
      });
    }
    const toggleLabModeBtn = document.getElementById("toggleLabModeBtn");
    if (toggleLabModeBtn) {
      toggleLabModeBtn.addEventListener("click", () => {
        ui.labMode = ui.labMode === "guided" ? "challenge" : "guided";
        if (ui.labMode === "challenge" && ui.labTab === "walkthrough") ui.labTab = "tasks";
        render();
      });
    }

    // Sandbox scenario loader
    mainEl.querySelectorAll("[data-load-scenario]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sc = btn.dataset.loadScenario;
        initTerminalForContext(`Sandbox (${sc})`, sc);
        toast(`Loaded scenario: ${sc}`);
        render();
      });
    });

    // Calculators controls
    mainEl.querySelectorAll("[data-calc-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = MODEL_PRESETS[btn.dataset.calcPreset];
        if (!p) return;
        ui.calc.preset = btn.dataset.calcPreset;
        ui.calc.layers = p.layers;
        ui.calc.kvHeads = p.kvHeads;
        ui.calc.headDim = p.headDim;
        ui.calc.paramsB = p.paramsB;
        render();
      });
    });
    mainEl.querySelectorAll("[data-calc]").forEach((inp) => {
      const evName = inp.tagName === "SELECT" ? "change" : "input";
      inp.addEventListener(evName, () => {
        const k = inp.dataset.calc;
        const val = ["kvDtype", "wDtype"].includes(k) ? inp.value : parseFloat(inp.value);
        if (!Number.isNaN(val) || typeof val === "string") {
          ui.calc[k] = val;
          if (["layers", "kvHeads", "paramsB"].includes(k)) ui.calc.preset = "custom";
          render();
        }
      });
    });

    // Cheat sheet filters (in-place tbody update so search input never loses focus)
    mainEl.querySelectorAll("[data-cheat-cat]").forEach((btn) => {
      btn.addEventListener("click", () => { ui.cheatCat = btn.dataset.cheatCat; render(); });
    });
    const cheatSearch = document.getElementById("cheatSearch");
    if (cheatSearch) {
      cheatSearch.addEventListener("input", () => {
        ui.cheatQuery = cheatSearch.value;
        const tbody = document.getElementById("cheatTbody");
        if (!tbody) return;
        const q = ui.cheatQuery.toLowerCase();
        const filtered = CHEATSHEET.filter((item) => {
          const catOk = ui.cheatCat === "All" || item.cat === ui.cheatCat;
          const qOk = !q || item.cmd.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q) || item.cat.toLowerCase().includes(q);
          return catOk && qOk;
        });
        tbody.innerHTML = filtered.map((row) => `
          <tr>
            <td><span class="tag">${esc(row.cat)}</span></td>
            <td><code>${esc(row.cmd)}</code></td>
            <td style="color:var(--muted)">${esc(row.desc)}</td>
            <td><button class="btn btn-xs" data-copy="${esc(row.cmd)}">Copy</button></td>
          </tr>
        `).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--dim);padding:24px">No matching commands found.</td></tr>`;
        bindCopyButtons(tbody);
      });
    }

    // Runbook search (in-place grid update)
    const rbSearch = document.getElementById("rbSearch");
    if (rbSearch) {
      rbSearch.addEventListener("input", () => {
        ui.rbQuery = rbSearch.value;
        const grid = document.getElementById("rbGrid");
        if (!grid) return;
        const q = ui.rbQuery.toLowerCase();
        const list = RUNBOOKS.filter((r) => !q || r.title.toLowerCase().includes(q) || r.symptom.toLowerCase().includes(q) || r.category.toLowerCase().includes(q));
        grid.innerHTML = list.map((r) => `
          <div class="card" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;min-width:0">
              <span class="tag tag-sim">${esc(r.category)}</span>
              <code style="font-size:11px;color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(r.file)}">${esc(r.file.replace("runbooks/", ""))}</code>
            </div>
            <h3 style="font-size:15.5px">${esc(r.title)}</h3>
            <p style="font-size:13px;color:var(--muted);margin:0;flex:1">${esc(r.symptom)}</p>
            <button class="btn btn-sm" data-open-runbook="${r.id}">Open Playbook →</button>
          </div>
        `).join("") || `<p style="color:var(--dim)">No matching runbooks found.</p>`;
        grid.querySelectorAll("[data-open-runbook]").forEach((el) => {
          el.addEventListener("click", () => openRunbookModal(el.dataset.openRunbook));
        });
      });
    }

    // Practice Quiz Configurator & Runner
    mainEl.querySelectorAll("[data-q-track]").forEach((b) => {
      b.addEventListener("click", () => { ui.quizTrack = b.dataset.qTrack; render(); });
    });
    mainEl.querySelectorAll("[data-q-count]").forEach((b) => {
      b.addEventListener("click", () => { ui.quizCount = parseInt(b.dataset.qCount, 10); render(); });
    });
    const startQuizBtn = document.getElementById("startQuizBtn");
    if (startQuizBtn) startQuizBtn.addEventListener("click", () => { startPracticeQuiz(); render(); });
    const exitQuizBtn = document.getElementById("exitQuizBtn");
    if (exitQuizBtn) exitQuizBtn.addEventListener("click", () => { ui.activeQuiz = null; render(); });

    mainEl.querySelectorAll("[data-quiz-pick]").forEach((btn) => {
      btn.addEventListener("click", () => handleQuizPick(parseInt(btn.dataset.quizPick, 10), btn.dataset.quizKind));
    });
    mainEl.querySelectorAll("[data-quiz-next]").forEach((btn) => {
      btn.addEventListener("click", () => handleQuizNext(btn.dataset.quizNext));
    });
    mainEl.querySelectorAll("[data-restart-quiz]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.restartQuiz === "practice") startPracticeQuiz();
        else ui.lessonQuiz = null;
        render();
      });
    });

    // Timed Exam controls
    const startExamBtn = document.getElementById("startExamBtn");
    if (startExamBtn) startExamBtn.addEventListener("click", startFullExam);
    const retakeExamBtn = document.getElementById("retakeExamBtn");
    if (retakeExamBtn) retakeExamBtn.addEventListener("click", startFullExam);

    mainEl.querySelectorAll("[data-exam-part]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!ui.exam) return;
        if (ui.exam.part === "B") updateExamLabChecks();
        ui.exam.part = btn.dataset.examPart;
        if (ui.exam.part === "B") loadExamLabIntoTerminal(ui.exam.activeLabIdx);
        render();
      });
    });
    mainEl.querySelectorAll("[data-exam-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = ui.exam.questions[ui.exam.qIdx];
        ui.exam.answers[q.id] = parseInt(btn.dataset.examPick, 10);
        render();
      });
    });
    mainEl.querySelectorAll("[data-exam-jump]").forEach((btn) => {
      btn.addEventListener("click", () => { ui.exam.qIdx = parseInt(btn.dataset.examJump, 10); render(); });
    });
    const flagQBtn = document.getElementById("flagQBtn");
    if (flagQBtn) {
      flagQBtn.addEventListener("click", () => {
        const q = ui.exam.questions[ui.exam.qIdx];
        if (ui.exam.flagged.has(q.id)) ui.exam.flagged.delete(q.id); else ui.exam.flagged.add(q.id);
        render();
      });
    }
    const examPrevQ = document.getElementById("examPrevQ");
    if (examPrevQ) examPrevQ.addEventListener("click", () => { if (ui.exam.qIdx > 0) { ui.exam.qIdx--; render(); } });
    const examNextQ = document.getElementById("examNextQ");
    if (examNextQ) {
      examNextQ.addEventListener("click", () => {
        if (ui.exam.qIdx + 1 < ui.exam.questions.length) { ui.exam.qIdx++; render(); }
        else { ui.exam.part = "B"; loadExamLabIntoTerminal(0); render(); }
      });
    }
    mainEl.querySelectorAll("[data-exam-lab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateExamLabChecks();
        const idx = parseInt(btn.dataset.examLab, 10);
        loadExamLabIntoTerminal(idx);
        render();
      });
    });
    const submitExamBtn = document.getElementById("submitExamBtn");
    if (submitExamBtn) {
      submitExamBtn.addEventListener("click", () => {
        const unanswered = ui.exam.questions.length - Object.keys(ui.exam.answers).length;
        const msg = unanswered > 0
          ? `You still have ${unanswered} unanswered question(s) in Part A. Submit challenge anyway?`
          : "Submit your Lab Challenge and calculate your final score?";
        if (window.confirm(msg)) finishExam();
      });
    }

    // Reference tabs & Reset progress
    mainEl.querySelectorAll("[data-ref-tab]").forEach((b) => {
      b.addEventListener("click", () => { ui.refTab = b.dataset.refTab; render(); });
    });
    const resetProg = document.getElementById("resetProgressBtn");
    if (resetProg) {
      resetProg.addEventListener("click", () => {
        if (window.confirm("Reset all XP, lesson progress, lab completions, and quiz stats?")) {
          localStorage.removeItem(STORAGE_KEY);
          progress = loadProgress();
          applyTheme("dark");
          toast("Progress cleared");
          render();
        }
      });
    }

    // Bind embedded terminal if present in current view
    if (document.getElementById("termOut")) {
      bindTerminalEvents();
    }
  }

  function loadExamLabIntoTerminal(idx) {
    ui.exam.activeLabIdx = idx;
    const lb = ui.exam.labs[idx];
    sim.scenario = lb.scenario;
    sim.state = ui.exam.labStates[lb.id];
    termLines = [
      { cls: "t-dim", text: `# Timed Challenge — Part B Lab ${idx + 1}: ${lb.title}` },
      { cls: "t-dim", text: `# Automated checks evaluate live after every command.` }
    ];
  }

  function startPracticeQuiz() {
    let pool = QUESTIONS;
    if (ui.quizTrack === "weak") {
      pool = QUESTIONS.filter((q) => !progress.answeredQ[q.id] || !progress.answeredQ[q.id].correct);
      if (!pool.length) pool = QUESTIONS;
    } else if (ui.quizTrack !== "all") {
      pool = QUESTIONS.filter((q) => q.track === ui.quizTrack);
    }
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, ui.quizCount);
    ui.activeQuiz = { questions: shuffled, idx: 0, answers: {}, finished: false };
  }

  function handleQuizPick(optIdx, kind) {
    const sess = kind === "practice" ? ui.activeQuiz : ui.lessonQuiz;
    if (!sess || sess.finished) return;
    const q = sess.questions[sess.idx];
    if (sess.answers[q.id] !== undefined) return;
    sess.answers[q.id] = optIdx;
    const correct = optIdx === q.answer;
    progress.answeredQ[q.id] = { chosen: optIdx, correct };
    if (correct) addXP(15);
    else saveProgress();
    render();
  }

  function handleQuizNext(kind) {
    const sess = kind === "practice" ? ui.activeQuiz : ui.lessonQuiz;
    if (!sess) return;
    if (sess.idx + 1 < sess.questions.length) sess.idx++;
    else sess.finished = true;
    render();
  }

  // Global Keyboard Shortcuts (Quiz 1-4 / Enter, Editor Esc)
  document.addEventListener("keydown", (e) => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (!document.getElementById("editorModal").hidden) {
      if (e.key === "Escape") closeEditorModal(false);
      return;
    }
    if (!document.getElementById("runbookModal").hidden) {
      if (e.key === "Escape") document.getElementById("runbookModal").hidden = true;
      return;
    }
    if (tag === "input" || tag === "textarea" || tag === "select") return;

    const activeKind = ui.view === "quiz" && ui.activeQuiz ? "practice" : (ui.view === "lesson" && ui.lessonTab === "quiz" && ui.lessonQuiz ? "lesson" : null);
    if (!activeKind) return;
    const sess = activeKind === "practice" ? ui.activeQuiz : ui.lessonQuiz;
    if (!sess || sess.finished) return;
    if (["1", "2", "3", "4"].includes(e.key)) {
      handleQuizPick(parseInt(e.key, 10) - 1, activeKind);
    } else if (e.key === "Enter") {
      const q = sess.questions[sess.idx];
      if (sess.answers[q.id] !== undefined) handleQuizNext(activeKind);
    }
  });

  // Static Shell Listeners
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.view));
  });
  document.getElementById("themeToggleBtn").addEventListener("click", () => {
    applyTheme(progress.theme === "dark" ? "light" : "dark");
  });
  document.getElementById("hideMenuBtn").addEventListener("click", () => shellEl.classList.add("nomenu"));
  document.getElementById("showMenuBtn").addEventListener("click", () => shellEl.classList.remove("nomenu"));
  document.getElementById("fullscreenBtn").addEventListener("click", () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  });
  document.getElementById("editorCancelBtn").addEventListener("click", () => closeEditorModal(false));
  document.getElementById("editorSaveBtn").addEventListener("click", () => closeEditorModal(true));
  document.getElementById("rbCloseBtn").addEventListener("click", () => {
    document.getElementById("runbookModal").hidden = true;
  });
  document.getElementById("runbookModal").addEventListener("click", (e) => {
    if (e.target.id === "runbookModal") document.getElementById("runbookModal").hidden = true;
  });

  // Boot
  applyTheme(progress.theme || "dark");
  updateSidebarStats();
  render();
  probeLocalServer();
})();
