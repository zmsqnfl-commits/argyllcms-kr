/* 한글 ArgyllCMS 웹 GUI (ArgyllWeb_KR) — 초보자 마법사 + 전문가 모드 */

const TAB_IDS = [
  "home",
  "printer_profile",
  "display_cal",
  "display_profile",
  "printer_cal",
  "input_profile",
  "custom_patches",
  "settings",
];

const APP = {
  config: null,
  paths: {},
  choices: {},
  presets: { recommended: {}, user: {} },
  argyllOk: false,
  driverStatus: null,
  promptedDriverInstall: false,
  currentTab: 0,
  consoleLinesSeen: 0,
  consoleDockManual: false,
  runnerState: { running: false, step_index: 0, step_total: 0, step_label: "", exit_code: null },
  printerWizStep: 1,
  printerPrintChecks: [false, false, false, false],
  monitorWizStep: 1,
  workflowStatus: null,
  customPatches: [],
  customProfile: "",
  saveTimer: null,
  statusTimer: null,
};

async function apiGet(url) {
  const res = await fetch(url, {headers: {"X-SenaCore":"local"}});
  return await res.json();
}

async function apiPost(url, body = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "X-SenaCore":"local", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return await res.json();
}

async function apiDelete(url) {
  const res = await fetch(url, {method:"DELETE", headers:{"X-SenaCore":"local"}});
  return await res.json();
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add("hidden"), 2800);
}

function showModal(title, body, actions) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").textContent = body;
  const actBox = document.getElementById("modal-actions");
  actBox.innerHTML = "";
  actions.forEach((a) => {
    const btn = document.createElement("button");
    btn.className = "btn " + (a.primary ? "btn-primary" : a.danger ? "btn-danger" : "");
    btn.textContent = a.label;
    btn.onclick = () => {
      hideModal();
      if (a.onClick) a.onClick();
    };
    actBox.appendChild(btn);
  });
  document.getElementById("modal-backdrop").classList.remove("hidden");
}

function hideModal() {
  document.getElementById("modal-backdrop").classList.add("hidden");
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getTabState(tabId) {
  if (!APP.config.tab_states) APP.config.tab_states = {};
  if (!APP.config.tab_states[tabId]) APP.config.tab_states[tabId] = {};
  return APP.config.tab_states[tabId];
}

function replaceState(st, newState) {
  Object.keys(st).forEach((k) => delete st[k]);
  Object.assign(st, newState || {});
}

function scheduleSaveSettings() {
  clearTimeout(APP.saveTimer);
  APP.saveTimer = setTimeout(async () => {
    await apiPost("/api/settings", {
      last_tab: APP.currentTab,
      expert_mode: APP.config.expert_mode,
      theme: APP.config.theme,
      font_size: APP.config.font_size,
      auto_check_i1studio_driver: APP.config.auto_check_i1studio_driver,
      console_expanded: APP.config.console_expanded,
      tab_states: APP.config.tab_states,
    });
  }, 300);
}

function applyThemeAndFont() {
  document.documentElement.setAttribute("data-theme", APP.config.theme || "light");
  const px = Math.max(12, Math.min(18, Number(APP.config.font_size || 10) + 4));
  document.documentElement.style.setProperty("--font-size", `${px}px`);
}

function syncModeUI() {
  const isExpert = !!APP.config.expert_mode;
  document.getElementById("btn-mode-beginner").classList.toggle("active", !isExpert);
  document.getElementById("btn-mode-expert").classList.toggle("active", isExpert);

  document.getElementById("btn-mode-beginner").setAttribute("aria-pressed", String(!isExpert));
  document.getElementById("btn-mode-expert").setAttribute("aria-pressed", String(isExpert));
  const dock = document.getElementById("console-dock");
  const showDock = isExpert || APP.consoleDockManual;
  dock.classList.toggle("hidden", !showDock);

  const sidebarLogBtn = document.getElementById("btn-sidebar-log");
  if (sidebarLogBtn) sidebarLogBtn.classList.toggle("hidden", isExpert);

  document.querySelectorAll(".expert-only").forEach((el) => el.classList.toggle("hidden", !isExpert));
}

function syncTopBar(argyllStatus) {
  const b = document.getElementById("badge-argyll");
  const ok = argyllStatus?.ok;
  APP.argyllOk = !!ok;
  b.textContent = ok ? "ArgyllCMS 연결됨" : "Argyll 경로 확인";
  b.title = argyllStatus?.message || "";
  b.className = "badge " + (ok ? "badge-ok" : "badge-warn");

  const wd = document.getElementById("top-work-dir");
  wd.textContent = APP.config.working_folder || "-";
  wd.title = APP.config.working_folder || "";
  syncModeUI();
}

function syncDriverUI(payload, autoPrompt = false) {
  const res = payload?.result;
  if (!res) return;
  APP.driverStatus = res;

  const badge = document.getElementById("badge-i1studio");
  const btnTop = document.getElementById("btn-top-install-driver");
  const map = {
    present: ["i1Studio 감지", "badge-muted"],
    ok: ["i1Studio 준비됨", "badge-ok"],
    driver_missing: ["i1Studio 확인 필요", "badge-warn"],
    not_connected: ["i1Studio 미연결", "badge-muted"],
    multiple_devices: ["i1Studio 다중 연결", "badge-warn"],
    script_missing: ["설치 스크립트 없음", "badge-err"],
    error: ["드라이버 확인 오류", "badge-err"],
  };
  const [text, cls] = map[res.status] || ["i1Studio", "badge-muted"];
  badge.textContent = text;
  badge.title = res.message;
  badge.className = "badge " + cls;
  btnTop.classList.toggle("hidden", res.status !== "driver_missing");

  if (res.status === "ok" || res.status === "not_connected") {
    APP.promptedDriverInstall = false;
  }

  // 홈/설정/마법사 내 드라이버 배너 동기화
  const homeLbl = document.getElementById("home-i1-status");
  if (homeLbl) {
    homeLbl.textContent = res.message;
    homeLbl.className = "badge " + cls;
  }
  const wizBanner = document.getElementById("wiz-driver-banner");
  if (wizBanner) {
    wizBanner.outerHTML = renderDriverBannerHtml();
    bindDriverBannerButtons();
  }

}

function renderDriverBannerHtml() {
  const res = APP.driverStatus;
  if (!res) {
    return `<div id="wiz-driver-banner" class="status-banner info"><span>🔌 i1Studio 연결 상태를 확인하는 중입니다...</span></div>`;
  }
  if (res.status === "present") {
    return `<div id="wiz-driver-banner" class="status-banner ok"><span>i1Studio 감지 · 측정 전에 ArgyllCMS 드라이버 호환성을 확인하세요.</span><button type="button" class="btn btn-sm" id="btn-wiz-recheck-drv">다시 확인</button></div>`;
  }
  if (res.status === "driver_missing") {
    return `<div id="wiz-driver-banner" class="status-banner warn"><span>⚠️ <strong>Windows 장치 관리자에서 i1Studio 상태를 확인하세요.</strong></span><div class="row-inline"><button type="button" class="btn btn-sm btn-primary" id="btn-wiz-install-drv">드라이버 안내 ↗</button><button type="button" class="btn btn-sm" id="btn-wiz-recheck-drv">다시 확인</button></div></div>`;
  }
  return `<div id="wiz-driver-banner" class="status-banner warn"><span>🔌 ${esc(res.message)} (USB 케이블을 연결한 뒤 다시 확인해 주세요)</span><button type="button" class="btn btn-sm" id="btn-wiz-recheck-drv">연결 다시 확인</button></div>`;
}

function bindDriverBannerButtons() {
  const rec = document.getElementById("btn-wiz-recheck-drv");
  if (rec) rec.onclick = () => checkDriverStatus(true, true);
  const inst = document.getElementById("btn-wiz-install-drv");
  if (inst) inst.onclick = openDriverGuide;
}

async function checkDriverStatus(refresh = false, autoPrompt = false) {
  try {
    const data = await apiGet(`/api/driver/status?refresh=${refresh ? "1" : "0"}`);
    syncDriverUI(data, autoPrompt);
  } catch (err) {
    console.error(err);
  }
}

function openDriverGuide() {
  window.open("https://www.argyllcms.com/doc/Installing_MSWindows.html", "_blank", "noopener,noreferrer");
}

/* ---- 명령 실행 & 콘솔 ---- */
function setConsoleExpanded(expanded) {
  const pre = document.getElementById("console-output");
  const btn = document.getElementById("btn-toggle-console");
  pre.classList.toggle("hidden", !expanded);
  btn.textContent = expanded ? "▼ 실행 로그 콘솔 닫기" : "▲ 실행 로그 콘솔 열기";
  APP.config.console_expanded = expanded;
}

async function pollConsole() {
  try {
    const data = await apiGet(`/api/runner/status?since=${APP.consoleLinesSeen}`);
    const pre = document.getElementById("console-output");
    if (data.text) {
      pre.textContent += data.text;
      pre.scrollTop = pre.scrollHeight;
    }
    APP.consoleLinesSeen = data.total_lines;

    const wasRunning = APP.runnerState.running;
    APP.runnerState = {
      running: !!data.running,
      step_index: data.step_index || 0,
      step_total: data.step_total || 0,
      step_label: data.step_label || "",
      exit_code: data.exit_code,
    };

    const status = document.getElementById("console-status");
    const stopBtn = document.getElementById("btn-stop-proc");
    stopBtn.disabled = !data.running;
    if (data.running) {
      status.textContent = data.step_label
        ? `실행 중 (${data.step_index}/${data.step_total}): ${data.step_label}`
        : `실행 중: ${(data.current_cmd || "").split(" ")[0]}`;
    } else if (data.exit_code !== null && data.exit_code !== undefined) {
      status.textContent = data.exit_code === 0 ? "완료 (종료 코드 0)" : `종료 (코드 ${data.exit_code})`;
    } else {
      status.textContent = "대기 중";
    }

    updateInlineProgressUI();
    if (wasRunning && !data.running) {
      await refreshWorkflowStatus();
      refreshWorkingTifs();
      if (!APP.config.expert_mode && (APP.currentTab === 1 || APP.currentTab === 2)) {
        renderCurrentTab();
      }
    }
  } catch (_) {}
}

function updateInlineProgressUI() {
  const box = document.getElementById("wiz-inline-progress");
  if (!box) return;
  const rs = APP.runnerState;
  if (rs.running) {
    box.classList.remove("hidden");
    const pct = rs.step_total > 0 ? Math.max(15, Math.round(((rs.step_index - 0.3) / rs.step_total) * 100)) : 50;
    box.innerHTML = `
      <div class="row-inline" style="justify-content:space-between;">
        <strong>⏳ ${esc(rs.step_label || "작업을 처리하고 있습니다...")}</strong>
        <button type="button" class="btn btn-sm btn-danger" id="btn-wiz-stop">중단</button>
      </div>
      <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${pct}%"></div></div>
      <div class="muted small">완료될 때까지 잠시만 기다려 주세요. (약 10~30초 소요)</div>`;
    const stopBtn = document.getElementById("btn-wiz-stop");
    if (stopBtn) stopBtn.onclick = () => apiPost("/api/runner/stop");
  } else if (rs.exit_code !== null && rs.exit_code !== undefined && rs.exit_code !== 0) {
    box.classList.remove("hidden");
    const logText = document.getElementById("console-output")?.textContent || "";
    const lines = logText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("[결과:"));
    const errLine = [...lines].reverse().find((l) => /error|오류|unable|failed/i.test(l)) || lines[lines.length - 1] || "";
    const detailHtml = errLine ? `<div class="muted small" style="margin-top:4px;word-break:break-all;">${esc(errLine)}</div>` : "";
    box.innerHTML = `<div class="status-banner warn"><div><span>⚠️ 작업이 종료 코드 ${rs.exit_code}(으)로 중단되었습니다.</span>${detailHtml}</div><button type="button" class="btn btn-sm" id="btn-wiz-open-log">상세 로그 보기</button></div>`;
    const openLogBtn = document.getElementById("btn-wiz-open-log");
    if (openLogBtn) {
      openLogBtn.onclick = () => {
        APP.consoleDockManual = true;
        syncModeUI();
        setConsoleExpanded(true);
      };
    }
  } else {
    box.classList.add("hidden");
  }
}

async function runCommand(cmd, interactive = false, force = false) {
  const trimmed = (cmd || "").trim();
  if (!trimmed) {
    showToast("실행할 명령어를 확인해 주세요.");
    return false;
  }
  const res = await apiPost("/api/run", { command: trimmed, interactive, force });
  if (res.needs_driver_warning) {
    showModal(
      "i1Studio 기기 상태 확인",
      res.message + "\n이 상태로 측정을 실행하면 장비를 찾지 못할 수 있습니다.",
      [
        { label: "취소" },
        { label: "그냥 실행", danger: true, onClick: () => runCommand(trimmed, interactive, true) },
        { label: "원본 설치 안내 ↗", primary: true, onClick: openDriverGuide },
      ]
    );
    return false;
  }
  if (!res.ok) {
    showToast(res.error || "실행 오류");
    return false;
  }
  if (interactive) {
    showToast("측정용 콘솔 창을 열었습니다. 창 안내에 따라 측정을 진행하세요.");
  } else {
    if (APP.config.expert_mode) setConsoleExpanded(true);
    pollConsole();
  }
  return true;
}

async function runSequence(steps) {
  const res = await apiPost("/api/run_sequence", { steps });
  if (!res.ok) {
    showToast(res.error || "실행 오류");
    return false;
  }
  pollConsole();
  return true;
}

async function refreshWorkflowStatus() {
  if (APP.currentTab !== 1 && APP.currentTab !== 2) return;
  const tid = APP.currentTab === 1 ? "printer_profile" : "display_cal";
  const st = getTabState(tid);
  const name = st.base_name || st.project_name || (tid === "printer_profile" ? "a44" : "MyMonitor");
  const outIcc = st.output_icc || "";
  try {
    const prevTi3 = APP.workflowStatus?.ti3_exists;
    const prevIcc = APP.workflowStatus?.icc_exists;
    const res = await apiGet(
      `/api/workflow/status?name=${encodeURIComponent(name)}&output_icc=${encodeURIComponent(outIcc)}`
    );
    APP.workflowStatus = res;
    if (!APP.config.expert_mode) {
      if ((prevTi3 === false && res.ti3_exists) || (prevIcc === false && res.icc_exists)) {
        renderCurrentTab();
      }
    }
  } catch (_) {}
}

/* =========================================================================
 * 탭 0: 홈 · 빠른 시작
 * ========================================================================= */
function renderHomeTab(root) {
  const drv = APP.driverStatus;
  const drvOk = drv?.status === "ok";
  const drvMissing = drv?.status === "driver_missing";
  const isExpert = !!APP.config.expert_mode;

  const expertToolsHtml = isExpert
    ? `
      <div class="card">
        <div class="step-title" style="margin-bottom:8px;">추가 전문 도구</div>
        <div class="home-grid">
          <button type="button" class="btn" data-nav="3">모니터 정밀 LUT 프로파일링</button>
          <button type="button" class="btn" data-nav="4">프린터 선형화 (.cal)</button>
          <button type="button" class="btn" data-nav="5">카메라 · 스캐너 입력 프로파일</button>
          <button type="button" class="btn" data-nav="6">커스텀 패치 추가 (.ti1)</button>
        </div>
      </div>`
    : "";

  const task = (key, label, steps, title, description, action) => `
    <button type="button" class="studio-task" id="hero-go-${key}">
      <span class="task-meta">${label}<span>${isExpert ? "전문가 모드" : steps + "단계"}</span></span>
      <span class="device-art" aria-hidden="true"></span>
      <strong>${title}</strong>
      <span class="task-desc">${description}</span>
      <span class="task-action">${isExpert ? "전문가 설정 열기" : action} <span aria-hidden="true">→</span></span>
    </button>`;
  root.innerHTML = `
    <div class="wizard-shell studio-home">
      <div class="page-header">
        <h1>어떤 작업을 시작할까요?</h1>
        <p>${isExpert ? "프리셋을 불러오거나 측정 옵션과 명령어를 직접 조정하세요." : "차트는 측정기 없이 만들 수 있어요. 실제 색을 측정할 때 기기를 연결하세요."}</p>
      </div>
      ${APP.argyllOk ? "" : `<div class="status-banner warn"><span>처음 사용하시나요? ArgyllCMS 3.5.0을 별도로 풀고 환경 설정에서 bin 폴더를 선택하세요.</span><button type="button" class="btn" data-nav="7">환경 설정 →</button></div>`}
      <div class="studio-tasks">
        ${task("printer", "PRINT", 4, "프린터 프로파일 만들기",
          "용지와 잉크에 맞춰 차트를 인쇄하고 측정해 ICC 프로파일을 만듭니다.", "프린터 마법사 시작")}
        ${task("monitor", "DISPLAY", 3, "모니터 색감 맞추기",
          "목표 색온도와 밝기를 선택하고 측정기로 화면을 교정합니다.", "모니터 마법사 시작")}
      </div>
      <section class="meter-panel">
        <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 2v4"/><rect x="5" y="6" width="14" height="16" rx="6"/><circle cx="12" cy="14" r="3"/></svg>
        <div><strong>측정기 연결</strong>
          <span id="home-i1-status" role="status" class="badge ${drvOk ? "badge-ok" : drvMissing ? "badge-warn" : "badge-muted"}">${esc(drv?.message || "i1Studio 확인 중")}</span>
          <p>기기를 찾지 못하면 X-Rite 프로그램을 종료한 뒤 다시 확인하세요.</p>
        </div>
        <button type="button" class="btn" id="btn-home-check-i1">연결 확인</button>
        ${drvMissing ? `<button type="button" class="btn btn-primary" id="btn-home-install-i1">드라이버 안내 ↗</button>` : ""}
      </section>
      ${expertToolsHtml}
    </div>`;

  document.getElementById("hero-go-printer").onclick = () => selectTab(1);
  document.getElementById("hero-go-monitor").onclick = () => selectTab(2);
  document.getElementById("btn-home-check-i1").onclick = () => checkDriverStatus(true, true);
  const inst = document.getElementById("btn-home-install-i1");
  if (inst) inst.onclick = openDriverGuide;
  root.querySelectorAll("[data-nav]").forEach((b) =>
    b.addEventListener("click", () => selectTab(Number(b.getAttribute("data-nav"))))
  );
}

/* =========================================================================
 * 탭 1 (초보자 마법사): 프린터 프로파일 만들기 (4단계)
 * ========================================================================= */
const PRINTER_WIZ_CARDS = [
  {
    idx: 0,
    tag: "추천",
    title: "RGB · A4 · 1,291패치",
    desc: "일반 사진용 잉크젯 프린터에 사용합니다. sRGB.icm을 적용합니다.",
  },
  {
    idx: 1,
    tag: "CMYK / RIP",
    title: "CMYK · A4 · 1,291패치",
    desc: "CMYK 입력을 받는 RIP용입니다. 잉크량을 280%로 제한합니다.",
  },
  {
    idx: 2,
    tag: "빠른 테스트",
    title: "RGB · A4 · 210패치",
    desc: "빠르게 테스트용 프로파일을 만들고 싶을 때 좋습니다. 인쇄 전에 생성된 전체 시트 수를 확인하세요.",
  },
  {
    idx: 3,
    tag: "표준",
    title: "RGB · A4 · 420패치",
    desc: "420개 패치를 사용합니다. 생성된 모든 시트를 인쇄하세요.",
  },
];

function ensurePrinterWizardDefaults(st) {
  if (!st.base_name) {
    const rec = APP.presets.recommended.printer_profile?.[0]?.state;
    if (rec) Object.assign(st, rec);
  }
  if (st._wiz_card === undefined) st._wiz_card = 0;
}

function renderPrinterWizard(root) {
  const tid = "printer_profile";
  const st = getTabState(tid);
  ensurePrinterWizardDefaults(st);

  const stem = (st.base_name || st.project_name || "a44").replace(/\.[^.]+$/, "");
  const wf = APP.workflowStatus || {};
  const chartsReady = wf.stem === stem && (wf.chart_files || []).length > 0 && wf.ti2_exists;
  const ti3Ready = wf.stem === stem && wf.ti3_exists;
  const iccReady = wf.stem === stem && wf.icc_exists;
  const step = APP.printerWizStep;

  const stepsMeta = [
    { num: 1, label: "차트 선택 · 생성", done: chartsReady },
    { num: 2, label: "인쇄 · 건조", done: chartsReady && APP.printerPrintChecks.every(Boolean) },
    { num: 3, label: "i1Studio 측정", done: ti3Ready },
    { num: 4, label: "프로파일 완성", done: iccReady },
  ];

  const stepperHtml = `<div class="wizard-stepper">${stepsMeta
    .map(
      (s, i) => `
      <button type="button" class="wiz-step ${step === s.num ? "active" : ""} ${s.done ? "done" : ""}" data-wiz-step="${s.num}">
        <span class="wiz-num">${s.done && step !== s.num ? "✓" : s.num}</span>
        <span>${s.label}</span>
      </button>${i < stepsMeta.length - 1 ? '<div class="wiz-line"></div>' : ""}`
    )
    .join("")}</div>`;

  let bodyHtml = "";

  if (step === 1) {
    const cardsHtml = PRINTER_WIZ_CARDS.map(
      (c) => `
      <button type="button" class="choice-card ${Number(st._wiz_card) === c.idx ? "selected" : ""}" data-wiz-card="${c.idx}">
        <span class="choice-tag">${c.tag}</span>
        <span class="choice-title">${c.title}</span>
        <span class="choice-desc">${c.desc}</span>
      </button>`
    ).join("");

    bodyHtml = `
      <div class="card">
        <div class="step-header"><span class="step-badge">1단계</span><span class="step-title">작업 정보와 차트 선택</span></div>
        <p class="muted small">작업 이름은 패치 데이터와 인쇄용 파일에 함께 사용됩니다.</p>

        <div class="form-grid">
          <label>작업 이름 (영문 권장):</label>
          <input type="text" id="wiz-p-name" value="${esc(stem)}" placeholder="예: Epson18050_Glossy" />
          <label>프린터 제조사 / 모델 (선택):</label>
          <div class="row-inline">
            <input type="text" id="wiz-p-mfg" value="${esc(st.manufacturer || "")}" placeholder="예: EPSON" />
            <input type="text" id="wiz-p-model" value="${esc(st.model || "")}" placeholder="예: L18050" />
          </div>
          <label>저장 위치:</label>
          <div class="row-inline">
            <span class="path-box">${esc(APP.config.working_folder)}</span>
            <button type="button" class="btn btn-sm" id="btn-wiz-workdir">폴더 변경</button>
          </div>
        </div>

        <div style="margin-top:16px;font-weight:700;">차트 구성 선택</div>
        <div class="choice-grid">${cardsHtml}</div>

        ${
          chartsReady
            ? `<div class="status-banner ok">
                 <span><strong>${esc(stem)}</strong> 이름으로 저장된 차트가 ${wf.chart_files.length}장 있습니다. 설정을 바꿨다면 새 작업 이름으로 차트를 만드세요.</span>
               </div>`
            : ""
        }

        <div id="wiz-inline-progress" class="progress-card hidden"></div>

        <div class="wizard-actions">
          <span class="muted small">차트 생성에는 약 10~25초가 걸립니다.</span>
          <div class="row-inline">
            <button type="button" class="btn btn-lg ${chartsReady ? "" : "btn-primary"}" id="btn-wiz-build-chart" ${APP.runnerState.running ? "disabled" : ""}>
              ${chartsReady ? "차트 다시 만들기" : "테스트 차트 만들기 →"}
            </button>
            ${chartsReady ? `<button type="button" class="btn btn-lg btn-primary" id="btn-wiz-next-2">기존 차트 인쇄 단계로 →</button>` : ""}
          </div>
        </div>
      </div>`;
  } else if (step === 2) {
    const filesHtml =
      (wf.chart_files || []).length > 0
        ? wf.chart_files
            .map(
              (f) => `
          <li>
            <span><strong>📄 ${esc(f)}</strong></span>
            <button type="button" class="btn btn-sm btn-primary" data-open-wf="${esc(f)}">이미지 열기</button>
          </li>`
            )
            .join("")
        : `<li class="muted small">'${esc(stem)}' 이름으로 생성된 차트 이미지가 아직 없습니다. 1단계에서 먼저 차트를 만들어 주세요.</li>`;

    const checks = [
      "Adobe Color Printer Utility 또는 포토샵('프린터로 색상 관리 안 함')으로 인쇄 준비",
      "용지 크기 맞추기(축소/확대)를 끄고 반드시 '원본 100% 크기'로 설정",
      "프린터 드라이버에서 용지 종류/품질을 고정하고 [색상 관리 / ICM / 자동 보정] 끄기",
      "인쇄 후 잉크가 완전히 마르도록 최소 30분 이상(안료 잉크는 반나절) 충분히 건조",
    ];
    const checkHtml = checks
      .map(
        (txt, i) => `
      <label class="checklist-item ${APP.printerPrintChecks[i] ? "checked" : ""}">
        <input type="checkbox" data-print-chk="${i}" ${APP.printerPrintChecks[i] ? "checked" : ""} />
        <span>${txt}</span>
      </label>`
      )
      .join("");

    bodyHtml = `
      <div class="card">
        <div class="step-header"><span class="step-badge">2단계</span><span class="step-title">색상 보정을 끄고 차트를 인쇄하세요</span></div>
        <p class="muted small">생성된 차트 이미지를 열어 프린터 색상 보정을 끈 상태로 인쇄한 뒤 잉크를 완전히 말려주세요.</p>

        <div class="row-inline" style="justify-content:space-between;margin-top:10px;">
          <strong>생성된 인쇄용 차트 (${(wf.chart_files || []).length}개)</strong>
          <div class="row-inline">
            <button type="button" class="btn btn-sm" id="btn-wiz-refresh-files">새로고침</button>
            <button type="button" class="btn btn-sm" id="btn-wiz-open-dir">저장 폴더 열기</button>
          </div>
        </div>
        <ul class="file-list">${filesHtml}</ul>

        <div style="margin-top:16px;font-weight:700;">인쇄 전·후 필수 체크리스트</div>
        <div class="checklist">${checkHtml}</div>

        <div class="wizard-actions">
          <button type="button" class="btn" id="btn-wiz-prev-1">← 1단계로 돌아가기</button>
          <button type="button" class="btn btn-lg btn-primary" id="btn-wiz-next-3">건조 완료! 측색기 측정하기 →</button>
        </div>
      </div>`;
  } else if (step === 3) {
    bodyHtml = `
      <div class="card">
        <div class="step-header"><span class="step-badge">3단계</span><span class="step-title">i1Studio로 인쇄된 차트를 측정하세요</span></div>
        ${renderDriverBannerHtml()}

        <div class="guide-box">
          <strong>📡 쉬운 측정 순서 (측정 콘솔 창이 열립니다)</strong>
          <ol class="small" style="margin:8px 0 0 18px;padding:0;line-height:1.7;">
            <li>아래 <strong>[차트 측정 시작하기]</strong> 버튼을 누르면 측정 전용 창이 열립니다.</li>
            <li>안내에 따라 i1Studio를 흰색 교정 위치에 올려 <strong>영점 보정(Enter/장치 버튼)</strong>을 진행합니다.</li>
            <li>종이 첫 줄부터 측색기 버튼을 누른 채 천천히 줄을 스캔합니다. (줄 오류가 나면 키보드 <code>d</code>로 재측정)</li>
            <li>모든 줄 측정이 끝나면 자동으로 저장됩니다. (중간 저장/종료는 <code>q</code>)</li>
          </ol>
        </div>

        ${
          ti3Ready
            ? `<div class="status-banner ok" style="margin-top:14px;">
                 <span>✅ <strong>측정 데이터(${esc(stem)}.ti3)가 감지되었습니다!</strong> 바로 최종 프로파일을 만들 수 있습니다.</span>
                 <button type="button" class="btn btn-sm btn-success" id="btn-wiz-go-4">4단계로 이동 →</button>
               </div>`
            : `<div class="status-banner info" style="margin-top:14px;">
                 <span>⏳ 측정이 완료되면 자동으로 감지해 다음 단계를 안내합니다.</span>
               </div>`
        }

        <div class="wizard-actions">
          <button type="button" class="btn" id="btn-wiz-prev-2">← 2단계로</button>
          <div class="row-inline">
            <button type="button" class="btn btn-lg btn-primary" id="btn-wiz-chartread">📡 i1Studio 차트 측정 시작하기</button>
            <button type="button" class="btn btn-lg ${ti3Ready ? "btn-success" : ""}" id="btn-wiz-next-4">다음: 프로파일 완성 →</button>
          </div>
        </div>
      </div>`;
  } else {
    const curSgm = (st.src_gamut_ps || "").toLowerCase();
    const sgmMode = curSgm.endsWith("cmyk.icm") ? "cmyk" : curSgm.endsWith("clayrgb1998.icm") ? "adobe" : "srgb";
    const curQ = st.quality || "u";
    const outName = st.output_icc || `${stem}.icc`;
    const descVal = st.description || stem;

    bodyHtml = `
      <div class="card">
        <div class="step-header"><span class="step-badge">4단계</span><span class="step-title">최종 ICC 프로파일을 완성하세요</span></div>
        <p class="muted small">측정한 색 데이터를 바탕으로 프린터 <span class="nowrap">프로파일(.icc)을</span> 생성합니다.</p>

        ${
          !ti3Ready
            ? `<div class="status-banner warn">
                 <span>⚠️ 아직 <strong>${esc(stem)}.ti3</strong> 측정 파일이 보이지 않습니다. 3단계에서 차트 측정을 먼저 완료해 주세요.</span>
                 <button type="button" class="btn btn-sm" id="btn-wiz-back-3">3단계로 이동</button>
               </div>`
            : `<div class="status-banner ok"><span>✅ 측정 데이터 <strong>${esc(stem)}.ti3</strong> 준비됨</span></div>`
        }

        <div class="form-grid">
          <label>만들어질 프로파일 파일명:</label>
          <input type="text" id="wiz-p-outicc" value="${esc(outName)}" />
          <label>포토샵/Windows 표시 이름:</label>
          <input type="text" id="wiz-p-desc" value="${esc(descVal)}" />
          <label>기준 색공간 (자동 적용):</label>
          <div class="pill-group">
            <button type="button" class="pill-btn ${sgmMode === "srgb" ? "active" : ""}" data-wiz-sgm="srgb">sRGB 사진용 (sRGB.icm)</button>
            <button type="button" class="pill-btn ${sgmMode === "cmyk" ? "active" : ""}" data-wiz-sgm="cmyk">CMYK 인쇄용 (cmyk.icm)</button>
            <button type="button" class="pill-btn ${sgmMode === "adobe" ? "active" : ""}" data-wiz-sgm="adobe">AdobeRGB (ClayRGB1998)</button>
          </div>
          <label>프로파일 정밀도:</label>
          <div class="pill-group">
            <button type="button" class="pill-btn ${curQ === "m" ? "active" : ""}" data-wiz-q="m">빠르게 (보통)</button>
            <button type="button" class="pill-btn ${curQ === "h" ? "active" : ""}" data-wiz-q="h">고품질 (권장)</button>
            <button type="button" class="pill-btn ${curQ === "u" ? "active" : ""}" data-wiz-q="u">초고정밀 (Ultra)</button>
          </div>
        </div>

        <div id="wiz-inline-progress" class="progress-card hidden"></div>

        ${
          iccReady
            ? `<div class="success-card">
                 <h3>🎉 프로파일이 완성되었습니다! (${esc(wf.icc_name)})</h3>
                 <p class="small" style="margin:4px 0 12px 0;">탐색기에서 완성된 <code>.icc</code> 파일을 마우스 오른쪽 버튼 클릭 → <strong>[프로파일 설치]</strong>를 누르면 포토샵·인쇄 프로그램에서 바로 사용할 수 있습니다.</p>
                 <div class="row-inline">
                   <button type="button" class="btn btn-primary" id="btn-wiz-select-icc">📂 완성 파일 위치 열기</button>
                   <button type="button" class="btn" id="btn-wiz-colorcpl">🎨 Windows 색상 관리 열기</button>
                 </div>
               </div>`
            : ""
        }

        <div class="wizard-actions">
          <button type="button" class="btn" id="btn-wiz-prev-3">← 3단계로</button>
          <button type="button" class="btn btn-lg btn-primary" id="btn-wiz-colprof" ${APP.runnerState.running ? "disabled" : ""}>
            🎨 최종 ICC 프로파일 생성하기
          </button>
        </div>
      </div>`;
  }

  root.innerHTML = `
    <div class="wizard-shell">
      <div class="page-header">
        <h1>프린터 프로파일 만들기</h1>
        <p>인쇄부터 측정까지 같은 용지와 프린터 설정을 유지하세요.</p>
      </div>
      ${stepperHtml}
      ${bodyHtml}
    </div>`;

  root.querySelector(".wiz-step.active")?.scrollIntoView({ block: "nearest", inline: "center" });

  // 이벤트 바인딩
  root.querySelectorAll("[data-wiz-step]").forEach((b) =>
    b.addEventListener("click", () => {
      APP.printerWizStep = Number(b.getAttribute("data-wiz-step"));
      renderCurrentTab();
      refreshWorkflowStatus();
    })
  );

  if (step === 1) {
    const nameEl = document.getElementById("wiz-p-name");
    const mfgEl = document.getElementById("wiz-p-mfg");
    const modelEl = document.getElementById("wiz-p-model");
    const syncNames = () => {
      const clean = (nameEl.value || "").trim().replace(/\.[^.]+$/, "") || "a44";
      Object.assign(st, {
        project_name: clean,
        base_name: clean,
        s2_ti1: `${clean}.ti1`,
        s4_ti2: `${clean}.ti2`,
        s5_ti3: `${clean}.ti3`,
        output_icc: `${clean}.icc`,
        description: clean,
        manufacturer: mfgEl.value.trim(),
        model: modelEl.value.trim(),
      });
      scheduleSaveSettings();
    };
    nameEl.oninput = syncNames;
    mfgEl.oninput = syncNames;
    modelEl.oninput = syncNames;

    document.getElementById("btn-wiz-workdir").onclick = async () => {
      const res = await apiPost("/api/browse", { mode: "dir", title: "저장 폴더 선택" });
      if (res.ok && !res.cancelled) {
        const upd = await apiPost("/api/settings", { working_folder: res.path });
        APP.config = upd.config;
        syncTopBar(upd.argyll_status);
        await refreshWorkflowStatus();
        renderCurrentTab();
      }
    };

    root.querySelectorAll("[data-wiz-card]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const cardIdx = Number(btn.getAttribute("data-wiz-card"));
        const preset = APP.presets.recommended.printer_profile?.[cardIdx];
        if (preset) {
          const keepName = (nameEl.value || "").trim().replace(/\.[^.]+$/, "");
          const keepMfg = mfgEl.value.trim();
          const keepModel = modelEl.value.trim();
          replaceState(st, preset.state);
          st._wiz_card = cardIdx;
          if (keepName) {
            st.project_name = keepName;
            st.base_name = keepName;
            st.s2_ti1 = `${keepName}.ti1`;
            st.s4_ti2 = `${keepName}.ti2`;
            st.s5_ti3 = `${keepName}.ti3`;
            st.output_icc = `${keepName}.icc`;
            st.description = keepName;
          }
          if (keepMfg) st.manufacturer = keepMfg;
          if (keepModel) st.model = keepModel;
          scheduleSaveSettings();
          renderCurrentTab();
        }
      })
    );

    const next2 = document.getElementById("btn-wiz-next-2");
    if (next2) next2.onclick = () => { APP.printerWizStep = 2; renderCurrentTab(); };

    document.getElementById("btn-wiz-build-chart").onclick = async () => {
      syncNames();
      const [c1, c2] = await Promise.all([
        apiPost("/api/build_command", { tool: "printer_targen", params: st }),
        apiPost("/api/build_command", { tool: "printtarg", params: { ...st, base_name: st.s2_ti1 } }),
      ]);
      await runSequence([
        { label: "1/2 색상 패치 값 계산 중...", command: c1.command },
        { label: "2/2 인쇄용 차트 이미지 만드는 중...", command: c2.command },
      ]);
    };
    updateInlineProgressUI();
  } else if (step === 2) {
    root.querySelectorAll("[data-open-wf]").forEach((b) =>
      b.addEventListener("click", () =>
        apiPost("/api/open_path", { kind: "working_file", path: b.getAttribute("data-open-wf") })
      )
    );
    root.querySelectorAll("[data-print-chk]").forEach((chk) =>
      chk.addEventListener("change", () => {
        const idx = Number(chk.getAttribute("data-print-chk"));
        APP.printerPrintChecks[idx] = chk.checked;
        renderCurrentTab();
      })
    );
    document.getElementById("btn-wiz-refresh-files").onclick = async () => {
      await refreshWorkflowStatus();
      renderCurrentTab();
    };
    document.getElementById("btn-wiz-open-dir").onclick = () => apiPost("/api/open_path", { kind: "working_dir" });
    document.getElementById("btn-wiz-prev-1").onclick = () => { APP.printerWizStep = 1; renderCurrentTab(); };
    document.getElementById("btn-wiz-next-3").onclick = () => {
      APP.printerWizStep = 3;
      checkDriverStatus(true, false);
      renderCurrentTab();
    };
  } else if (step === 3) {
    bindDriverBannerButtons();
    document.getElementById("btn-wiz-prev-2").onclick = () => { APP.printerWizStep = 2; renderCurrentTab(); };
    const go4 = document.getElementById("btn-wiz-go-4");
    if (go4) go4.onclick = () => { APP.printerWizStep = 4; renderCurrentTab(); };
    document.getElementById("btn-wiz-next-4").onclick = () => { APP.printerWizStep = 4; renderCurrentTab(); };
    document.getElementById("btn-wiz-chartread").onclick = async () => {
      const r = await apiPost("/api/build_command", {
        tool: "chartread",
        params: { ...st, base_name: st.s4_ti2 || `${stem}.ti2` },
      });
      runCommand(r.command, true);
    };
  } else if (step === 4) {
    const outEl = document.getElementById("wiz-p-outicc");
    const descEl = document.getElementById("wiz-p-desc");
    outEl.oninput = () => { st.output_icc = outEl.value.trim(); scheduleSaveSettings(); };
    descEl.oninput = () => { st.description = descEl.value.trim(); scheduleSaveSettings(); };

    root.querySelectorAll("[data-wiz-sgm]").forEach((b) =>
      b.addEventListener("click", () => {
        const mode = b.getAttribute("data-wiz-sgm");
        st.src_gamut_ps =
          mode === "cmyk"
            ? APP.paths.ref_cmyk
            : mode === "adobe"
            ? APP.paths.ref_adobergb
            : APP.paths.ref_srgb;
        scheduleSaveSettings();
        renderCurrentTab();
      })
    );
    root.querySelectorAll("[data-wiz-q]").forEach((b) =>
      b.addEventListener("click", () => {
        st.quality = b.getAttribute("data-wiz-q");
        scheduleSaveSettings();
        renderCurrentTab();
      })
    );
    const back3 = document.getElementById("btn-wiz-back-3");
    if (back3) back3.onclick = () => { APP.printerWizStep = 3; renderCurrentTab(); };
    document.getElementById("btn-wiz-prev-3").onclick = () => { APP.printerWizStep = 3; renderCurrentTab(); };
    document.getElementById("btn-wiz-colprof").onclick = async () => {
      st.output_icc = outEl.value.trim() || `${stem}.icc`;
      st.description = descEl.value.trim() || stem;
      const r = await apiPost("/api/build_command", {
        tool: "printer_colprof",
        params: { ...st, base_name: st.s5_ti3 || `${stem}.ti3` },
      });
      await runSequence([{ label: "최종 ICC 프로파일을 생성하는 중...", command: r.command }]);
    };
    const selIcc = document.getElementById("btn-wiz-select-icc");
    if (selIcc) selIcc.onclick = () => apiPost("/api/open_path", { kind: "select_file", path: wf.icc_path });
    const cpl = document.getElementById("btn-wiz-colorcpl");
    if (cpl) cpl.onclick = () => apiPost("/api/open_path", { kind: "colorcpl" });
    updateInlineProgressUI();
  }
}

/* =========================================================================
 * 탭 2 (초보자 마법사): 모니터 색감 맞추기 (3단계)
 * ========================================================================= */
function renderMonitorWizard(root) {
  const tid = "display_cal";
  const st = getTabState(tid);
  if (!st.base_name) {
    const rec = APP.presets.recommended.display_cal?.[0]?.state;
    if (rec) Object.assign(st, rec);
    st.base_name = "MyMonitor";
    st._mon_card = 0;
  }
  if (st._mon_card === undefined) st._mon_card = 0;

  const stem = (st.base_name || "MyMonitor").replace(/\.[^.]+$/, "");
  const wf = APP.workflowStatus || {};
  const iccReady = wf.stem === stem && wf.icc_exists;
  const step = APP.monitorWizStep;

  const stepsMeta = [
    { num: 1, label: "목표 색감 선택", done: step > 1 || iccReady },
    { num: 2, label: "화면 측정", done: iccReady },
    { num: 3, label: "모니터에 적용", done: iccReady && step === 3 },
  ];
  const stepperHtml = `<div class="wizard-stepper">${stepsMeta
    .map(
      (s, i) => `
      <button type="button" class="wiz-step ${step === s.num ? "active" : ""} ${s.done ? "done" : ""}" data-mwiz-step="${s.num}">
        <span class="wiz-num">${s.done && step !== s.num ? "✓" : s.num}</span>
        <span>${s.label}</span>
      </button>${i < stepsMeta.length - 1 ? '<div class="wiz-line"></div>' : ""}`
    )
    .join("")}</div>`;

  const targets = [
    { idx: 0, tag: "추천", title: "사진과 웹", desc: "6500 K · 120 cd/m² · 감마 2.2" },
    { idx: 1, tag: "인쇄 매칭", title: "인쇄물 비교", desc: "5000 K · 100 cd/m² · 감마 2.2" },
    { idx: 2, tag: "sRGB 기준", title: "sRGB 톤 커브", desc: "6500 K · 120 cd/m² · sRGB" },
  ];

  let bodyHtml = "";
  if (step === 1) {
    bodyHtml = `
      <div class="card">
        <div class="step-header"><span class="step-badge">1단계</span><span class="step-title">화면을 사용할 환경 선택</span></div>
        <div class="form-grid">
          <label>모니터 프로파일 이름:</label>
          <input type="text" id="mwiz-name" value="${esc(stem)}" placeholder="예: Dell_U2720Q_D65" />
        </div>
        <div class="choice-grid display-targets">
          ${targets
            .map(
              (t) => `
            <button type="button" class="choice-card ${Number(st._mon_card) === t.idx ? "selected" : ""}" data-mwiz-card="${t.idx}">
              <span class="choice-tag">${t.tag}</span>
              <span class="choice-title">${t.title}</span>
              <span class="choice-desc">${t.desc}</span>
            </button>`
            )
            .join("")}
        </div>
        <div class="wizard-actions">
          <span></span>
          <button type="button" class="btn btn-lg btn-primary" id="btn-mwiz-next-2">측정 준비로 이동 →</button>
        </div>
      </div>`;
  } else if (step === 2) {
    bodyHtml = `
      <div class="card">
        <div class="step-header"><span class="step-badge">2단계</span><span class="step-title">i1Studio를 모니터 화면 중앙에 올려 측정하세요</span></div>
        ${renderDriverBannerHtml()}
        <div class="guide-box">
          <strong>🖥️ 쉬운 측정 안내</strong>
          <ol class="small" style="margin:8px 0 0 18px;padding:0;line-height:1.7;">
            <li>아래 버튼을 누르면 캘리브레이션 콘솔 창과 화면 중앙 패치 창이 열립니다.</li>
            <li>모니터 버튼(OSD) 조절 메뉴가 나오면 <code>1~5</code>로 밝기/RGB를 맞추고, <code>7</code>을 누르면 자동 측정이 시작됩니다.</li>
            <li>완료 후 작업 폴더의 .icc 또는 .icm 파일을 확인하세요.</li>
          </ol>
        </div>
        <div class="wizard-actions">
          <button type="button" class="btn" id="btn-mwiz-prev-1">← 1단계로</button>
          <div class="row-inline">
            <button type="button" class="btn btn-lg btn-primary" id="btn-mwiz-start">📡 모니터 캘리브레이션 시작</button>
            <button type="button" class="btn btn-lg" id="btn-mwiz-next-3">3단계: 적용하기 →</button>
          </div>
        </div>
      </div>`;
  } else {
    bodyHtml = `
      <div class="card">
        <div class="step-header"><span class="step-badge">3단계</span><span class="step-title">교정 곡선 적용 · Windows 기본 프로파일 등록은 별도 확인</span></div>
        ${
          iccReady
            ? `<div class="status-banner ok"><span>✅ <strong>${esc(wf.icc_name)}</strong> 파일이 준비되어 있습니다.</span></div>`
            : `<div class="status-banner info"><span>작업 폴더에 프로파일이 없습니다. 측정 단계와 파일명을 확인하세요.</span></div>`
        }
        <div class="row-inline" style="margin-top:12px;">
          <button type="button" class="btn btn-lg btn-primary" id="btn-mwiz-apply" ${iccReady ? "" : "disabled"}>교정 곡선 불러오기</button>
          <button type="button" class="btn" id="btn-mwiz-clear">기존 LUT 초기화</button>
          <button type="button" class="btn" id="btn-mwiz-dir">저장 폴더 열기</button>
        </div>
        <div class="wizard-actions">
          <button type="button" class="btn" id="btn-mwiz-prev-2">← 2단계로</button>
          <span></span>
        </div>
      </div>`;
  }

  root.innerHTML = `
    <div class="wizard-shell">
      <div class="page-header">
        <h1>모니터 색감 맞추기</h1>
        <p>목표 색온도와 밝기를 선택하고 측색기로 화면을 교정합니다.</p>
      </div>
      ${stepperHtml}
      ${bodyHtml}
    </div>`;

  root.querySelector(".wiz-step.active")?.scrollIntoView({ block: "nearest", inline: "center" });

  root.querySelectorAll("[data-mwiz-step]").forEach((b) =>
    b.addEventListener("click", () => {
      APP.monitorWizStep = Number(b.getAttribute("data-mwiz-step"));
      renderCurrentTab();
      refreshWorkflowStatus();
    })
  );

  if (step === 1) {
    const inp = document.getElementById("mwiz-name");
    inp.oninput = () => {
      const clean = inp.value.trim().replace(/\.[^.]+$/, "") || "MyMonitor";
      st.base_name = clean;
      st.description = clean;
      scheduleSaveSettings();
    };
    root.querySelectorAll("[data-mwiz-card]").forEach((b) =>
      b.addEventListener("click", () => {
        const idx = Number(b.getAttribute("data-mwiz-card"));
        const p = APP.presets.recommended.display_cal?.[idx];
        if (p) {
          const curName = (inp.value || "").trim() || "MyMonitor";
          Object.assign(st, p.state);
          st._mon_card = idx;
          st.base_name = curName;
          st.description = curName;
          scheduleSaveSettings();
          renderCurrentTab();
        }
      })
    );
    document.getElementById("btn-mwiz-next-2").onclick = () => {
      APP.monitorWizStep = 2;
      checkDriverStatus(true, false);
      renderCurrentTab();
    };
  } else if (step === 2) {
    bindDriverBannerButtons();
    document.getElementById("btn-mwiz-prev-1").onclick = () => { APP.monitorWizStep = 1; renderCurrentTab(); };
    document.getElementById("btn-mwiz-next-3").onclick = () => { APP.monitorWizStep = 3; refreshWorkflowStatus(); renderCurrentTab(); };
    document.getElementById("btn-mwiz-start").onclick = async () => {
      const r = await apiPost("/api/build_command", { tool: "dispcal", params: st });
      runCommand(r.command, true);
    };
  } else {
    document.getElementById("btn-mwiz-prev-2").onclick = () => { APP.monitorWizStep = 2; renderCurrentTab(); };
    document.getElementById("btn-mwiz-apply").onclick = async () => {
      const icc = wf.icc_path || `${stem}.icc`;
      const r = await apiPost("/api/build_command", { tool: "dispwin_set", params: { icc_path: icc } });
      runCommand(r.command, false);
    };
    document.getElementById("btn-mwiz-clear").onclick = () => {
      if (confirm("모니터의 비디오 카드 LUT를 초기화하시겠습니까?")) runCommand("dispwin -c", false);
    };
    document.getElementById("btn-mwiz-dir").onclick = () => apiPost("/api/open_path", { kind: "working_dir" });
  }
}

/* =========================================================================
 * 공용 전문가 모드 헬퍼 & 나머지 탭 (3~7)
 * ========================================================================= */
function makeSelectHtml(choicesKey, currentVal, attrs = "") {
  const list = APP.choices[choicesKey] || [];
  const opts = list
    .map((o) => `<option value="${esc(o.value)}" ${String(currentVal || "") === o.value ? "selected" : ""}>${esc(o.label)}</option>`)
    .join("");
  return `<select ${attrs}>${opts}</select>`;
}

function makePathField(tabId, key, opts = {}) {
  const st = getTabState(tabId);
  const val = st[key] || "";
  const refBtn = opts.quickDir
    ? `<button type="button" class="btn btn-sm" data-browse-key="${key}" data-quick="${opts.quickDir}">참조</button>`
    : "";
  return `
    <div class="row-inline">
      <input type="text" data-field="${key}" value="${esc(val)}" placeholder="${esc(opts.placeholder || "")}" />
      ${refBtn}
      <button type="button" class="btn btn-sm" data-browse-key="${key}">찾아보기</button>
    </div>`;
}

function makePresetBarHtml(tabId) {
  const recs = APP.presets.recommended[tabId] || [];
  const users = APP.presets.user[tabId] || [];
  const recOpts = ['<option value="">-- 추천 프리셋 선택 --</option>']
    .concat(recs.map((r, i) => `<option value="${i}" title="${esc(r.desc)}">${esc(r.name)}</option>`))
    .join("");
  const userOpts = users.map((u) => `<option value="${esc(u)}">${esc(u)}</option>`).join("");

  return `
    <div class="card">
      <div class="row-inline preset-controls">
        <label for="rec-preset-select">추천 프리셋</label>
        <select id="rec-preset-select" style="flex:2;">${recOpts}</select>
        <button type="button" class="btn btn-sm" id="btn-apply-rec">추천 적용</button>
        <label for="user-preset-select">내 프리셋</label>
        <select id="user-preset-select" style="flex:1;">${userOpts}</select>
        <button type="button" class="btn btn-sm" id="btn-load-preset">불러오기</button>
        <button type="button" class="btn btn-sm" id="btn-save-preset">저장</button>
        <button type="button" class="btn btn-sm" id="btn-del-preset">삭제</button>
      </div>
      <div id="rec-preset-desc" class="muted small hidden" style="margin-top:6px;"></div>
    </div>`;
}

function makeProjectBarHtml(tabId) {
  const st = getTabState(tabId);
  return `
    <div class="card">
      <div class="row-inline">
        <strong>작업(프로파일) 이름:</strong>
        <input type="text" id="project-name-input" value="${esc(st.project_name || "")}" placeholder="예: Epson_Glossy_2026" />
        <button type="button" class="btn btn-sm btn-primary" id="btn-sync-project">모든 단계 파일명 자동 채우기</button>
      </div>
    </div>`;
}

function makeCmdBarHtml(cmdId, interactive = false) {
  const label = interactive ? "대화형 콘솔 창에서 실행" : "실행";
  return `
    <div class="cmd-bar">
      <span class="muted small">실행 명령:</span>
      <input type="text" class="cmd-input" id="cmd-${cmdId}" />
      <button type="button" class="btn btn-sm" data-copy-cmd="${cmdId}">복사</button>
      <button type="button" class="btn btn-sm btn-primary" data-run-cmd="${cmdId}" data-interactive="${interactive ? "1" : "0"}">${label}</button>
    </div>`;
}

function makeStepperHtml(steps) {
  return `<div class="stepper">${steps
    .map((s, i) => `<button type="button" class="stepper-btn" data-step-target="step-card-${i + 1}">${i + 1}. ${esc(s)}</button>`)
    .join('<span class="muted">→</span>')}</div>`;
}

function bindCommonTabEvents(tabId, refreshFn, syncProjectFn, browseConfigs) {
  const root = document.getElementById("tab-content");
  const st = getTabState(tabId);

  root.querySelectorAll("[data-field]").forEach((el) => {
    const key = el.getAttribute("data-field");
    if (el.type === "checkbox") {
      el.checked = !!st[key];
      el.addEventListener("change", () => {
        st[key] = el.checked;
        refreshFn();
        scheduleSaveSettings();
      });
    } else if (el.type === "radio") {
      if ((st[key] || el.getAttribute("data-default")) === el.value) el.checked = true;
      el.addEventListener("change", () => {
        if (el.checked) {
          st[key] = el.value;
          refreshFn();
          scheduleSaveSettings();
        }
      });
    } else {
      if (st[key] !== undefined && st[key] !== null) el.value = st[key];
      const evt = el.tagName === "SELECT" ? "change" : "input";
      el.addEventListener(evt, () => {
        st[key] = el.value;
        refreshFn();
        scheduleSaveSettings();
      });
    }
  });

  root.querySelectorAll("[data-step-target]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.getAttribute("data-step-target"));
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    })
  );

  root.querySelectorAll(".adv-toggle").forEach((btn) => {
    const body = btn.nextElementSibling;
    const isExp = !!APP.config.expert_mode;
    body.classList.toggle("hidden", !isExp);
    btn.textContent = isExp ? "▼ 고급 옵션 접기" : "▶ 고급 옵션 펼치기 (전문가용 세부 설정)";
    btn.addEventListener("click", () => {
      const open = body.classList.toggle("hidden");
      btn.textContent = !open ? "▼ 고급 옵션 접기" : "▶ 고급 옵션 펼치기 (전문가용 세부 설정)";
    });
  });

  root.querySelectorAll("[data-copy-cmd]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const inp = document.getElementById("cmd-" + btn.getAttribute("data-copy-cmd"));
      navigator.clipboard?.writeText(inp.value);
      showToast("명령어를 클립보드에 복사했습니다.");
    })
  );
  root.querySelectorAll("[data-run-cmd]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const inp = document.getElementById("cmd-" + btn.getAttribute("data-run-cmd"));
      runCommand(inp.value, btn.getAttribute("data-interactive") === "1");
    })
  );

  root.querySelectorAll("[data-browse-key]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const key = btn.getAttribute("data-browse-key");
      const quick = btn.getAttribute("data-quick") || "";
      const cfg = browseConfigs[key] || { mode: "file" };
      const res = await apiPost("/api/browse", {
        mode: cfg.mode || "file",
        title: cfg.title || "파일 선택",
        relative: !!cfg.relative,
        stem_only: !!cfg.stem_only,
        quick_dir: quick,
        filetypes: cfg.filetypes || [["모든 파일", "*.*"]],
      });
      if (res.ok && !res.cancelled) {
        const inp = root.querySelector(`[data-field="${key}"]`);
        if (inp) {
          inp.value = res.path;
          st[key] = res.path;
          refreshFn();
          scheduleSaveSettings();
        }
      }
    })
  );

  const projInp = document.getElementById("project-name-input");
  const syncBtn = document.getElementById("btn-sync-project");
  if (projInp && syncBtn) {
    projInp.addEventListener("input", () => { st.project_name = projInp.value; scheduleSaveSettings(); });
    syncBtn.addEventListener("click", () => {
      const name = projInp.value.trim();
      if (!name) return showToast("먼저 작업(프로파일) 이름을 입력해 주세요.");
      syncProjectFn(name);
      renderCurrentTab();
      scheduleSaveSettings();
    });
  }

  const recSel = document.getElementById("rec-preset-select");
  const recDesc = document.getElementById("rec-preset-desc");
  if (recSel) {
    recSel.addEventListener("change", () => {
      const idx = recSel.value;
      const list = APP.presets.recommended[tabId] || [];
      if (idx !== "" && list[Number(idx)]) {
        recDesc.textContent = "ℹ️ " + list[Number(idx)].desc;
        recDesc.classList.remove("hidden");
      } else {
        recDesc.classList.add("hidden");
      }
    });
    document.getElementById("btn-apply-rec").addEventListener("click", () => {
      const idx = recSel.value;
      const list = APP.presets.recommended[tabId] || [];
      if (idx === "" || !list[Number(idx)]) return;
      const keepProject = st.project_name || "";
      replaceState(st, list[Number(idx)].state);
      if (!st.project_name && keepProject) st.project_name = keepProject;
      renderCurrentTab();
      scheduleSaveSettings();
      showToast(`'${list[Number(idx)].name}' 추천 설정을 적용했습니다.`);
    });
    document.getElementById("btn-save-preset").addEventListener("click", async () => {
      const name = prompt("저장할 프리셋 이름을 입력하세요:");
      if (!name || !name.trim()) return;
      const res = await apiPost(`/api/presets/${tabId}`, { name: name.trim(), state: st });
      if (res.ok) {
        APP.presets.user[tabId] = res.presets;
        renderCurrentTab();
        showToast("프리셋을 저장했습니다.");
      }
    });
    document.getElementById("btn-load-preset").addEventListener("click", async () => {
      const name = document.getElementById("user-preset-select").value;
      if (!name) return;
      const res = await apiGet(`/api/presets/${tabId}/${encodeURIComponent(name)}`);
      if (res.ok) {
        APP.config.tab_states[tabId] = res.state;
        renderCurrentTab();
        scheduleSaveSettings();
      }
    });
    document.getElementById("btn-del-preset").addEventListener("click", async () => {
      const name = document.getElementById("user-preset-select").value;
      if (!name || !confirm(`'${name}' 프리셋을 삭제하시겠습니까?`)) return;
      const res = await apiDelete(`/api/presets/${tabId}/${encodeURIComponent(name)}`);
      if (res.ok) {
        APP.presets.user[tabId] = res.presets;
        renderCurrentTab();
      }
    });
  }
}

async function updateCmd(cmdId, tool, params) {
  const res = await apiPost("/api/build_command", { tool, params });
  const el = document.getElementById("cmd-" + cmdId);
  if (el && res.command !== undefined) el.value = res.command;
}

async function refreshWorkingTifs() {
  const ul = document.getElementById("printer-tif-list");
  if (!ul) return;
  const res = await apiGet("/api/working_files");
  if (!res.files || res.files.length === 0) {
    ul.innerHTML = `<li class="muted small">작업 폴더에 생성된 차트 파일(.tif/.ps)이 없습니다.</li>`;
    return;
  }
  ul.innerHTML = res.files
    .map((f) => `<li><span>${esc(f)}</span><button type="button" class="btn btn-sm" data-open-wf="${esc(f)}">파일 열기</button></li>`)
    .join("");
  ul.querySelectorAll("[data-open-wf]").forEach((b) => {
    b.onclick = () => apiPost("/api/open_path", { kind: "working_file", path: b.getAttribute("data-open-wf") });
  });
}

async function drawSpectrumCanvas() {
  const canvas = document.getElementById("sp-canvas");
  if (!canvas) return;
  const st = getTabState("printer_profile");
  const dVal = Number(st.sp_d || 55);
  const uv = Number(st.sp_uv ?? 1.0);
  const res = await apiPost("/api/spectrum/preview", { illuminant: dVal, uv });
  if (!res.ok) return;

  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  const padL = 34, padR = 12, padT = 18, padB = 22;
  const pw = w - padL - padR, ph = h - padT - padB;
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(139, 92, 246, 0.22)";
  ctx.fillRect(padL, padT, pw * (100 / 530), ph);

  ctx.strokeStyle = "#334155";
  ctx.setLineDash([3, 3]);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "11px Consolas, monospace";
  [300, 400, 500, 600, 700, 800].forEach((nm) => {
    const x = padL + (pw * (nm - 300)) / 530;
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + ph);
    ctx.stroke();
    ctx.fillText(String(nm), x - 10, h - 6);
  });
  ctx.setLineDash([]);

  const maxV = Math.max(...res.values, 120);
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  res.wavelengths.forEach((wl, idx) => {
    const x = padL + (pw * (wl - 300)) / 530;
    const y = padT + ph * (1 - Math.min(Math.max(res.values[idx], 0), maxV) / maxV);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText(`${res.code} (${res.tc}K) · UV ${Math.round(uv * 100)}%`, padL + 6, padT - 4);
}

/* =========================================================================
 * 탭 1 (전문가 모드): 프린터 프로파일링 전체 옵션
 * ========================================================================= */
function renderPrinterExpertTab(root) {
  const tid = "printer_profile";
  const st = getTabState(tid);
  if (st.dpi === undefined) st.dpi = "300";
  if (st.sp_d === undefined) st.sp_d = 55;
  if (st.sp_uv === undefined) st.sp_uv = 1.0;

  root.innerHTML = `
    <div class="wizard-shell">
      <div class="page-header">
        <h1>프린터 프로파일링 (전문가 모드)</h1>
        <p>ArgyllCMS 옵션, CMYK 흑판 곡선, .sp 광원 생성기 및 명령어 직접 편집을 지원합니다.</p>
      </div>
      ${makeStepperHtml(["패치 생성", "차트 이미지 생성", "색보정 끄고 인쇄", "측색기로 측정", "ICC 프로파일 생성"])}
      ${makePresetBarHtml(tid)}
      ${makeProjectBarHtml(tid)}

      <div class="card" id="step-card-1">
        <div class="step-header"><span class="step-badge">1단계</span><span class="step-title">테스트 패치 값 생성</span><span class="tool-tag">targen</span></div>
        <div class="form-grid">
          <label>잉크/색공간 조합 (-d):</label>${makeSelectHtml("colorant_combinations", st.colorant, 'data-field="colorant"')}
          <label>전체 패치 수 (-f):</label><input type="text" data-field="full_spread" placeholder="예: 1291 또는 210" />
          <label>생성할 .ti1 이름:</label>${makePathField(tid, "base_name", { placeholder: "예: a44" })}
        </div>
        <button type="button" class="adv-toggle"></button>
        <div class="adv-body">
          <div class="form-grid">
            <label>보조 잉크 추가/제거 (-D):</label>${makeSelectHtml("add_colorants", st.add_colorant, 'data-field="add_colorant"')}
            <label>중성축 / 그레이축 (-n / -g):</label><div class="row-inline"><input type="text" data-field="neutral_steps" placeholder="-n" /><input type="text" data-field="gray_steps" placeholder="-g (예: 240)" /></div>
            <label>중성/어두운 영역 가중치:</label><div class="row-inline"><label><input type="checkbox" data-field="use_neutral_emphasis" /> -N</label><input type="number" step="0.1" data-field="neutral_emphasis" value="${st.neutral_emphasis ?? 0.5}" /><label><input type="checkbox" data-field="use_dark_emphasis" /> -V</label><input type="number" step="0.1" data-field="dark_emphasis" value="${st.dark_emphasis ?? 1.0}" /></div>
            <label>흰색 / 검정 패치 (-e / -B):</label><div class="row-inline"><input type="text" data-field="white_patches" placeholder="8" /><input type="text" data-field="black_patches" placeholder="8" /></div>
            <label>단일/다차원/BCC (-s/-m/-b):</label><div class="row-inline"><input type="text" data-field="single_steps" placeholder="-s" /><input type="text" data-field="multid_steps" placeholder="-m" /><input type="text" data-field="bcc_steps" placeholder="-b" /></div>
            <label>패치 분포 알고리즘:</label>${makeSelectHtml("ofps_overrides", st.ofps_override, 'data-field="ofps_override"')}
            <label>총 잉크 제한 % (-l):</label><input type="text" data-field="ink_limit" placeholder="예: 280" />
            <label>사전 컨디셔닝 프로파일 (-c):</label>${makePathField(tid, "precond_profile", { quickDir: "ref" })}
          </div>
        </div>
        ${makeCmdBarHtml("p_s1", false)}
      </div>

      <div class="card" id="step-card-2">
        <div class="step-header"><span class="step-badge">2단계</span><span class="step-title">인쇄용 테스트 차트 이미지 만들기</span><span class="tool-tag">printtarg</span></div>
        <div class="form-grid">
          <label>측색기 모델 (-i):</label>${makeSelectHtml("print_instruments", st.instrument, 'data-field="instrument"')}
          <label>용지 크기 (-p):</label>${makeSelectHtml("paper_sizes", st.page_size, 'data-field="page_size"')}
          <label id="lbl-custom-paper" class="${st.page_size === "custom:" ? "" : "hidden"}">사용자 용지 규격:</label>
          <div id="box-custom-paper" class="row-inline ${st.page_size === "custom:" ? "" : "hidden"}">
            <input type="text" data-field="custom_width" placeholder="가로" /><span>×</span><input type="text" data-field="custom_height" placeholder="세로" />
            <label><input type="radio" name="punit" data-field="page_unit" data-default="mm" value="mm" /> mm</label>
            <label><input type="radio" name="punit" data-field="page_unit" value="in" /> inch</label>
          </div>
          <label>출력 파일 형식:</label>
          <select data-field="output_type">
            <option value="">PostScript (.ps)</option>
            <option value="-e">EPS (-e)</option>
            <option value="-t">8비트 TIFF (-t)</option>
            <option value="-T">16비트 TIFF (-T)</option>
          </select>
          <label>TIFF 해상도 (DPI):</label>
          <div class="row-inline">
            <input type="text" data-field="dpi" placeholder="300" />
            <label><input type="checkbox" data-field="no_compression" /> 무압축 (-C)</label>
            <label><input type="checkbox" data-field="alpha_channels" /> 알파 채널 (-N)</label>
          </div>
          <label>입력 .ti1 파일:</label>${makePathField(tid, "s2_ti1")}
        </div>
        <button type="button" class="adv-toggle"></button>
        <div class="adv-body">
          <div class="form-grid">
            <label>용지 여백 (-m):</label>
            <div class="row-inline"><input type="text" data-field="margin" placeholder="6" /><label><input type="radio" name="munit" data-field="margin_unit" data-default="mm" value="mm" /> mm</label><label><input type="radio" name="munit" data-field="margin_unit" value="in" /> inch</label></div>
            <label>패치 크기 배율 (-a):</label><input type="text" data-field="patch_scale" placeholder="예: 0.8" />
            <label>패치 시작 번호 (-R):</label><input type="text" data-field="start_number" />
            <label>추가 옵션:</label><div class="row-inline"><label><input type="checkbox" data-field="double_density" /> 2배 고밀도 (-h)</label><label><input type="checkbox" data-field="no_randomize" /> 섞기 끄기 (-r)</label></div>
            <label>캘리브레이션 (.cal -K):</label>${makePathField(tid, "cal_file")}
          </div>
        </div>
        ${makeCmdBarHtml("p_s2", false)}
      </div>

      <div class="card" id="step-card-3">
        <div class="step-header"><span class="step-badge">3단계</span><span class="step-title">차트 인쇄 (색상 관리 끄기)</span><span class="tool-tag">외부 인쇄</span></div>
        <div class="row-inline">
          <button type="button" class="btn btn-sm" id="btn-refresh-tifs">차트(.tif) 새로고침</button>
          <button type="button" class="btn btn-sm" id="btn-open-wf-dir">작업 폴더 열기</button>
        </div>
        <ul id="printer-tif-list" class="file-list"></ul>
      </div>

      <div class="card" id="step-card-4">
        <div class="step-header"><span class="step-badge">4단계</span><span class="step-title">차트 측정</span><span class="tool-tag">chartread</span></div>
        <div class="form-grid">
          <label>측정값 저장 형식:</label>
          <select data-field="save_cie"><option value="">XYZ만 저장</option><option value="-l">Lab (-l)</option><option value="-L">XYZ+Lab (-L)</option></select>
          <label>입력 .ti2 파일:</label>${makePathField(tid, "s4_ti2")}
        </div>
        <button type="button" class="adv-toggle"></button>
        <div class="adv-body">
          <div class="form-grid">
            <label>측색기 번호 (-c):</label><div class="row-inline"><label><input type="checkbox" data-field="use_instrument_num" /> 지정</label><input type="number" min="1" max="9" data-field="instrument_num" value="${st.instrument_num ?? 1}" /></div>
            <label>광학 필터 (-F):</label>${makeSelectHtml("chartread_filters", st.filter, 'data-field="filter"')}
            <label>스트립 허용 오차 배율 (-T):</label><input type="text" data-field="tolerance" placeholder="0.4" />
            <label>캘리브레이션 재정의 (-I):</label>${makePathField(tid, "override_cal")}
            <label>측정 옵션:</label><div class="row-inline"><label><input type="checkbox" data-field="patch_by_patch" /> -p</label><label><input type="checkbox" data-field="high_res" /> -H</label><label><input type="checkbox" data-field="resume" /> -r</label></div>
          </div>
        </div>
        ${makeCmdBarHtml("p_s4", true)}
      </div>

      <div class="card" id="step-card-5">
        <div class="step-header"><span class="step-badge">5단계</span><span class="step-title">ICC 프로파일 생성</span><span class="tool-tag">colprof</span></div>
        <div class="form-grid">
          <label>입력 .ti3 파일:</label>${makePathField(tid, "s5_ti3")}
          <label>출력 .icc 파일명 (-O):</label><input type="text" data-field="output_icc" />
          <label>프로파일 설명 (-D):</label><input type="text" data-field="description" />
          <label>품질 (-q) / 인텐트 (-Z):</label><div class="row-inline">${makeSelectHtml("colprof_quality_levels", st.quality, 'data-field="quality"')}${makeSelectHtml("rendering_intents", st.intent, 'data-field="intent"')}</div>
          <label>조명 광원 (-i):</label>${makeSelectHtml("illuminants", st.illuminant, 'data-field="illuminant"')}
          <label>광원 .sp 파일 (-i):</label>${makePathField(tid, "illuminant_sp", { quickDir: "illuminants" })}
          <label>FWA 보정 (-f):</label>${makeSelectHtml("fwa_illuminants", st.fwa, 'data-field="fwa"')}
          <label>FWA .sp 파일 (-f):</label>${makePathField(tid, "fwa_sp", { quickDir: "illuminants" })}
          <label>소스 색역 프로파일 (-S):</label>
          <div>
            <div class="row-inline">${makePathField(tid, "src_gamut_ps", { quickDir: "ref" })}<input type="text" data-field="src_expand_pct" placeholder="확장%" style="max-width:90px;" /></div>
            <div class="row-inline" style="margin-top:4px;">
              <button type="button" class="btn btn-sm" id="btn-ref-srgb">sRGB.icm 자동 적용</button>
              <button type="button" class="btn btn-sm" id="btn-ref-cmyk">cmyk.icm 자동 적용</button>
              <button type="button" class="btn btn-sm" id="btn-ref-adobergb">AdobeRGB 적용</button>
            </div>
          </div>
        </div>
        <button type="button" class="adv-toggle"></button>
        <div class="adv-body">
          <div class="form-grid">
            <label>제조사 / 모델 / 저작권:</label><div class="row-inline"><input type="text" data-field="manufacturer" placeholder="-A" /><input type="text" data-field="model" placeholder="-M" /><input type="text" data-field="copyright" placeholder="-C" /></div>
            <label>평균 편차 % (-r):</label><input type="text" data-field="avg_deviation" placeholder="0.5" />
            <label>소스 색역 (지각적 -s):</label><div class="row-inline">${makePathField(tid, "src_gamut_p", { quickDir: "ref" })}<input type="text" data-field="src_compress_pct" placeholder="압축%" style="max-width:90px;" /></div>
            <label>입력/출력 관찰 조건:</label><div class="row-inline">${makeSelectHtml("viewing_conditions_in", st.viewing_in, 'data-field="viewing_in"')}${makeSelectHtml("viewing_conditions_out", st.viewing_out, 'data-field="viewing_out"')}</div>
          </div>
          <div class="guide-box">
            <label class="switch-label"><input type="checkbox" data-field="use_cmyk_options" /> CMYK 전용 흑판(K) · 잉크 제한 (-k/-K/-l/-L)</label>
            <div class="form-grid">
              <label>흑색(K) 생성 방식:</label><div class="row-inline">${makeSelectHtml("black_ink_generation", st.black_gen, 'data-field="black_gen"')}<label><input type="checkbox" data-field="proportional_black" /> -K</label></div>
              <label>사용자 K 곡선 (-kp):</label><div class="row-inline"><input type="number" step="0.1" data-field="k_stle" value="${st.k_stle ?? 0}" /><input type="number" step="0.1" data-field="k_stpo" value="${st.k_stpo ?? 0}" /><input type="number" step="0.1" data-field="k_enpo" value="${st.k_enpo ?? 1}" /><input type="number" step="0.1" data-field="k_enle" value="${st.k_enle ?? 1}" /><input type="number" step="0.1" data-field="k_shape" value="${st.k_shape ?? 1}" /></div>
              <label>총/흑색 잉크 제한 %:</label><div class="row-inline"><input type="text" data-field="total_ink_limit" placeholder="-l" /><input type="text" data-field="black_ink_limit" placeholder="-L" /></div>
            </div>
          </div>
          <div class="guide-box">
            <strong>🌈 사용자 광원 스펙트럼 (.sp) 생성기</strong>
            <div class="row-inline" style="margin-top:6px;">
              <span>색온도 D:</span><input type="number" min="40" max="100" data-field="sp_d" value="${st.sp_d ?? 55}" style="max-width:90px;" />
              <span>UV 비율:</span><input type="number" step="0.1" min="0" max="3" data-field="sp_uv" value="${st.sp_uv ?? 1}" style="max-width:90px;" />
              <button type="button" class="btn btn-sm btn-primary" id="btn-gen-sp">.sp 생성 및 적용</button>
              <span id="lbl-sp-res" class="muted small"></span>
            </div>
            <canvas id="sp-canvas" class="spectrum-canvas" width="640" height="150"></canvas>
          </div>
        </div>
        ${makeCmdBarHtml("p_s5", false)}
      </div>
    </div>`;

  const refresh = async () => {
    const s = getTabState(tid);
    const customOn = s.page_size === "custom:";
    document.getElementById("lbl-custom-paper").classList.toggle("hidden", !customOn);
    document.getElementById("box-custom-paper").classList.toggle("hidden", !customOn);
    await Promise.all([
      updateCmd("p_s1", "printer_targen", s),
      updateCmd("p_s2", "printtarg", { ...s, base_name: s.s2_ti1 || "" }),
      updateCmd("p_s4", "chartread", { ...s, base_name: s.s4_ti2 || "" }),
      updateCmd("p_s5", "printer_colprof", { ...s, base_name: s.s5_ti3 || "" }),
    ]);
    drawSpectrumCanvas();
  };

  bindCommonTabEvents(
    tid,
    refresh,
    (name) => {
      const stem = name.replace(/\.[^.]+$/, "");
      Object.assign(st, { base_name: stem, s2_ti1: `${stem}.ti1`, s4_ti2: `${stem}.ti2`, s5_ti3: `${stem}.ti3`, output_icc: `${stem}.icc`, description: st.description || stem });
    },
    { base_name: { mode: "save_file", relative: true, stem_only: true }, s2_ti1: { relative: true }, s4_ti2: { relative: true }, s5_ti3: { relative: true }, precond_profile: { relative: true }, cal_file: { relative: true }, override_cal: { relative: true }, src_gamut_p: { relative: true }, src_gamut_ps: { relative: true } }
  );

  document.getElementById("btn-refresh-tifs").onclick = refreshWorkingTifs;
  document.getElementById("btn-open-wf-dir").onclick = () => apiPost("/api/open_path", { kind: "working_dir" });
  const setSrcGamut = (path, label) => {
    if (!path) return showToast(`${label} 파일을 찾지 못했습니다.`);
    st.src_gamut_ps = path;
    const inp = root.querySelector('[data-field="src_gamut_ps"]');
    if (inp) inp.value = path;
    refresh();
    scheduleSaveSettings();
    showToast(`${label} 적용 완료`);
  };
  document.getElementById("btn-ref-srgb").onclick = () => setSrcGamut(APP.paths.ref_srgb, "sRGB.icm");
  document.getElementById("btn-ref-cmyk").onclick = () => setSrcGamut(APP.paths.ref_cmyk, "cmyk.icm");
  document.getElementById("btn-ref-adobergb").onclick = () => setSrcGamut(APP.paths.ref_adobergb, "ClayRGB1998.icm");

  const colorantSel = root.querySelector('[data-field="colorant"]');
  if (colorantSel) {
    colorantSel.addEventListener("change", () => {
      const cur = (st.src_gamut_ps || "").trim().toLowerCase();
      if (cur && !(cur.endsWith("srgb.icm") || cur.endsWith("cmyk.icm"))) return;
      const val = Number(colorantSel.value);
      const nextPath = val >= 4 ? APP.paths.ref_cmyk : colorantSel.value === "2" ? APP.paths.ref_srgb : "";
      if (nextPath) setSrcGamut(nextPath, val >= 4 ? "cmyk.icm" : "sRGB.icm");
    });
  }
  document.getElementById("btn-gen-sp").onclick = async () => {
    const res = await apiPost("/api/spectrum/generate", { illuminant: st.sp_d || 55, uv: st.sp_uv ?? 1.0 });
    if (res.ok) {
      st.illuminant = "file.sp:";
      st.illuminant_sp = res.path;
      renderCurrentTab();
      scheduleSaveSettings();
    }
  };
  refreshWorkingTifs();
  refresh();
}

/* =========================================================================
 * 탭 2 (전문가 모드): 모니터 캘리브레이션
 * ========================================================================= */
function renderDisplayExpertTab(root) {
  const tid = "display_cal";
  const st = getTabState(tid);
  root.innerHTML = `
    <div class="wizard-shell">
      <div class="page-header"><h1>모니터 캘리브레이션 (전문가 모드)</h1><p>dispwin, iccdump, dispcal 모든 옵션을 직접 제어합니다.</p></div>
      ${makePresetBarHtml(tid)}
      ${makeProjectBarHtml(tid)}
      <div class="card" id="step-card-1">
        <div class="step-header"><span class="step-badge">1단계</span><span class="step-title">프로파일 적용 / 초기화</span><span class="tool-tag">dispwin</span></div>
        <div class="form-grid"><label>ICC 프로파일 경로:</label>${makePathField(tid, "icc_path", { quickDir: "ref" })}</div>
        <div class="row-inline" style="margin-top:8px;">
          <button type="button" class="btn btn-sm" id="btn-dw-set">적용 (dispwin)</button>
          <button type="button" class="btn btn-sm" id="btn-dw-clear">초기화 (-c)</button>
          <button type="button" class="btn btn-sm" id="btn-dw-check">접근 테스트 (-r)</button>
          <button type="button" class="btn btn-sm" id="btn-dw-dump">속성 (iccdump)</button>
        </div>
        ${makeCmdBarHtml("dc_s1", false)}
      </div>
      <div class="card" id="step-card-2">
        <div class="step-header"><span class="step-badge">2단계</span><span class="step-title">캘리브레이션 실행</span><span class="tool-tag">dispcal</span></div>
        <div class="form-grid">
          <label>색온도 K (-t) / 밝기 cd/m² (-b):</label><div class="row-inline"><input type="text" data-field="white_point" placeholder="6500" /><input type="text" data-field="brightness" placeholder="120" /></div>
          <label>감마 (-g):</label><div class="row-inline"><select data-field="gamma_id"><option value="">직접 입력</option><option value="s">sRGB [s]</option><option value="l">Lab [l]</option></select><input type="text" data-field="gamma_text" placeholder="2.2" /></div>
          <label>품질 (-q) / 종류 (-y):</label><div class="row-inline">${makeSelectHtml("quality_levels", st.quality, 'data-field="quality"')}${makeSelectHtml("display_types", st.display_type, 'data-field="display_type"')}</div>
          <label>출력 이름 (.cal/.icc):</label>${makePathField(tid, "base_name")}
          <label>단일 ICC 생성 (-o):</label><label class="switch-label"><input type="checkbox" data-field="create_icc" /> 함께 생성</label>
          <label>프로파일 설명 (-O):</label><input type="text" data-field="description" />
        </div>
        <button type="button" class="adv-toggle"></button>
        <div class="adv-body">
          <div class="form-grid">
            <label>모니터/측색기 번호:</label><div class="row-inline"><label><input type="checkbox" data-field="use_display_num" /> -d</label><input type="number" min="1" max="9" data-field="display_num" value="${st.display_num ?? 1}" style="max-width:70px;" /><label><input type="checkbox" data-field="use_instrument_num" /> -c</label><input type="number" min="1" max="9" data-field="instrument_num" value="${st.instrument_num ?? 1}" style="max-width:70px;" /></div>
            <label>측정 옵션:</label><div class="row-inline"><label><input type="checkbox" data-field="instrument_cal" /> -K</label><label><input type="checkbox" data-field="high_res" /> -H</label><label><input type="checkbox" data-field="skip_controls" /> -m</label><label><input type="checkbox" data-field="update_cal" /> -u</label></div>
            <label>.ccmx / .ccss (-X):</label><div class="row-inline">${makePathField(tid, "ccmx_path", { quickDir: "ref" })}${makePathField(tid, "ccss_path", { quickDir: "ref" })}</div>
          </div>
        </div>
        ${makeCmdBarHtml("dc_s2", true)}
      </div>
    </div>`;

  const refresh = () => {
    const s = getTabState(tid);
    updateCmd("dc_s1", "dispwin_set", s);
    updateCmd("dc_s2", "dispcal", s);
  };
  bindCommonTabEvents(tid, refresh, (n) => { st.base_name = n.replace(/\.[^.]+$/, ""); }, { base_name: { mode: "save_file", relative: true, stem_only: true } });
  document.getElementById("btn-dw-set").onclick = () => runCommand(document.getElementById("cmd-dc_s1").value, false);
  document.getElementById("btn-dw-clear").onclick = () => runCommand("dispwin -c", false);
  document.getElementById("btn-dw-check").onclick = () => runCommand("dispwin -r", false);
  document.getElementById("btn-dw-dump").onclick = async () => { await updateCmd("dc_s1", "iccdump", st); runCommand(document.getElementById("cmd-dc_s1").value, false); };
  refresh();
}

/* =========================================================================
 * 탭 3~6: 모니터 정밀 / 프린터 선형화 / 입력 프로파일 / 커스텀 패치
 * ========================================================================= */
function renderDisplayProfileTab(root) {
  const tid = "display_profile";
  const st = getTabState(tid);
  root.innerHTML = `
    <div class="wizard-shell">
      <div class="page-header"><h1>모니터 정밀 프로파일링</h1><p>targen → dispread → colprof 순서로 고정밀 모니터 LUT 프로파일을 생성합니다.</p></div>
      ${makePresetBarHtml(tid)}${makeProjectBarHtml(tid)}
      <div class="card"><div class="step-header"><span class="step-badge">1단계</span><span class="step-title">패치 생성</span><span class="tool-tag">targen</span></div>
        <div class="form-grid"><label>패치 수 (-f):</label><input type="text" data-field="full_spread" placeholder="400" /><label>이름:</label>${makePathField(tid, "base_name")}</div>
        ${makeCmdBarHtml("dp_s1", false)}
      </div>
      <div class="card"><div class="step-header"><span class="step-badge">2단계</span><span class="step-title">화면 측정</span><span class="tool-tag">dispread</span></div>
        <div class="form-grid"><label>디스플레이 (-y):</label>${makeSelectHtml("display_types", st.display_type, 'data-field="display_type"')}<label>.cal (-k):</label>${makePathField(tid, "cal_file")}<label>.ti1 입력:</label>${makePathField(tid, "s2_ti1")}</div>
        ${makeCmdBarHtml("dp_s2", true)}
      </div>
      <div class="card"><div class="step-header"><span class="step-badge">3단계</span><span class="step-title">ICC 생성</span><span class="tool-tag">colprof</span></div>
        <div class="form-grid"><label>.ti3 입력:</label>${makePathField(tid, "s3_ti3")}<label>출력 .icc (-O):</label><input type="text" data-field="output_icc" /><label>품질 / 알고리즘:</label><div class="row-inline">${makeSelectHtml("colprof_quality_levels", st.quality, 'data-field="quality"')}${makeSelectHtml("colprof_algorithms", st.algorithm, 'data-field="algorithm"')}</div></div>
        ${makeCmdBarHtml("dp_s3", false)}
      </div>
    </div>`;
  const refresh = () => {
    const s = getTabState(tid);
    updateCmd("dp_s1", "display_targen", s);
    updateCmd("dp_s2", "dispread", { ...s, base_name: s.s2_ti1 || "" });
    updateCmd("dp_s3", "display_colprof", { ...s, base_name: s.s3_ti3 || "" });
  };
  bindCommonTabEvents(tid, refresh, (n) => { const s = n.replace(/\.[^.]+$/, ""); Object.assign(st, { base_name: s, s2_ti1: `${s}.ti1`, s3_ti3: `${s}.ti3`, output_icc: `${s}.icc` }); }, { base_name: { mode: "save_file", relative: true, stem_only: true }, cal_file: { relative: true }, s2_ti1: { relative: true }, s3_ti3: { relative: true } });
  refresh();
}

function renderPrinterCalTab(root) {
  const tid = "printer_cal";
  const st = getTabState(tid);
  root.innerHTML = `
    <div class="wizard-shell">
      <div class="page-header"><h1>프린터 선형화 / 캘리브레이션</h1><p>단일 채널 선형화(.cal)를 만들고 기존 ICC 프로파일에 반영합니다.</p></div>
      ${makePresetBarHtml(tid)}${makeProjectBarHtml(tid)}
      <div class="card"><div class="step-header"><span class="step-badge">1단계</span><span class="step-title">단일 채널 패치 생성</span><span class="tool-tag">targen -f0</span></div>
        <div class="form-grid"><label>잉크 조합 (-d):</label>${makeSelectHtml("colorant_combinations", st.colorant, 'data-field="colorant"')}<label>단계 수 (-s):</label><input type="text" data-field="single_steps" placeholder="21" /><label>이름:</label>${makePathField(tid, "base_name")}</div>
        ${makeCmdBarHtml("pc_s1", false)}
      </div>
      <div class="card"><div class="step-header"><span class="step-badge">2단계</span><span class="step-title">.cal 생성</span><span class="tool-tag">printcal</span></div>
        <div class="form-grid"><label>모드:</label><select data-field="mode"><option value="">선택</option><option value="-i">-i 최초</option><option value="-r">-r 재캘리브레이션</option><option value="-e">-e 검증</option></select><label>이전 .cal:</label>${makePathField(tid, "prev_cal")}<label>.ti3 입력:</label>${makePathField(tid, "s3_ti3")}</div>
        ${makeCmdBarHtml("pc_s3", false)}
      </div>
      <div class="card"><div class="step-header"><span class="step-badge">3단계</span><span class="step-title">ICC에 적용</span><span class="tool-tag">applycal</span></div>
        <div class="form-grid"><label>작업 모드:</label><select data-field="apply_mode"><option value="">선택</option><option value="-a">-a 적용</option><option value="-u">-u 제거</option><option value="-c">-c 확인</option></select><label>.cal 파일:</label>${makePathField(tid, "apply_cal")}<label>원본 ICC:</label>${makePathField(tid, "in_icc")}<label>출력 ICC:</label>${makePathField(tid, "out_icc")}</div>
        ${makeCmdBarHtml("pc_s4", false)}
      </div>
    </div>`;
  const refresh = () => {
    const s = getTabState(tid);
    updateCmd("pc_s1", "printer_cal_targen", s);
    updateCmd("pc_s3", "printcal", { ...s, base_name: s.s3_ti3 || "" });
    updateCmd("pc_s4", "applycal", { mode: s.apply_mode || "", cal_file: s.apply_cal || "", in_icc: s.in_icc || "", out_icc: s.out_icc || "" });
  };
  bindCommonTabEvents(tid, refresh, (n) => { const s = n.replace(/\.[^.]+$/, ""); Object.assign(st, { base_name: s, s3_ti3: `${s}.ti3`, apply_cal: `${s}.cal`, out_icc: `${s}_cal.icc` }); }, { base_name: { mode: "save_file", relative: true, stem_only: true }, prev_cal: { relative: true, stem_only: true }, s3_ti3: { relative: true }, apply_cal: { relative: true }, in_icc: { relative: true }, out_icc: { mode: "save_file", relative: true } });
  refresh();
}

function renderInputProfileTab(root) {
  const tid = "input_profile";
  const st = getTabState(tid);
  root.innerHTML = `
    <div class="wizard-shell">
      <div class="page-header"><h1>카메라 · 스캐너 입력 프로파일</h1><p>ColorChecker / IT8 타겟 TIFF 이미지에서 입력 ICC 프로파일을 생성합니다.</p></div>
      ${makePresetBarHtml(tid)}${makeProjectBarHtml(tid)}
      <div class="card"><div class="step-header"><span class="step-badge">1단계</span><span class="step-title">타겟 색상 추출</span><span class="tool-tag">scanin</span></div>
        <div class="form-grid"><label>타겟 .tif:</label>${makePathField(tid, "target_tif")}<label>차트 .cht:</label>${makePathField(tid, "cht_file", { quickDir: "ref" })}<label>기준 .cie:</label>${makePathField(tid, "cie_file", { quickDir: "ref" })}<label>감마 (-G):</label><input type="text" data-field="gamma" placeholder="1.0" /><label>출력 .ti3:</label>${makePathField(tid, "out_base")}</div>
        ${makeCmdBarHtml("in_s2", false)}
      </div>
      <div class="card"><div class="step-header"><span class="step-badge">2단계</span><span class="step-title">ICC 생성</span><span class="tool-tag">colprof</span></div>
        <div class="form-grid"><label>.ti3 입력:</label>${makePathField(tid, "s3_ti3")}<label>출력 .icc (-O):</label><input type="text" data-field="output_icc" /><label>품질 / 알고리즘:</label><div class="row-inline">${makeSelectHtml("colprof_quality_levels", st.quality, 'data-field="quality"')}${makeSelectHtml("colprof_algorithms", st.algorithm, 'data-field="algorithm"')}</div><label>자동 WP (-u):</label><label class="switch-label"><input type="checkbox" data-field="auto_scale_wp" /> 사용</label></div>
        ${makeCmdBarHtml("in_s3", false)}
      </div>
    </div>`;
  const refresh = () => {
    const s = getTabState(tid);
    updateCmd("in_s2", "scanin", s);
    updateCmd("in_s3", "input_colprof", { ...s, base_name: s.s3_ti3 || "" });
  };
  bindCommonTabEvents(tid, refresh, (n) => { const s = n.replace(/\.[^.]+$/, ""); Object.assign(st, { out_base: s, s3_ti3: `${s}.ti3`, output_icc: `${s}.icc` }); }, { target_tif: { relative: true }, out_base: { mode: "save_file", relative: true, stem_only: true }, s3_ti3: { relative: true } });
  refresh();
}

function renderCustomPatchesTab(root) {
  const tid = "custom_patches";
  const st = getTabState(tid);
  if (!st.space) st.space = "LCh";
  root.innerHTML = `
    <div class="wizard-shell">
      <div class="page-header"><h1>커스텀 패치 생성기 (.ti1 병합)</h1><p>흑백 계조(LCh/Lab) 패치를 계산해 기존 RGB .ti1 파일에 합칩니다.</p></div>
      <div class="card">
        <div class="row-inline" style="margin-bottom:10px;">
          <button type="button" class="btn btn-sm ${st.space === "LCh" ? "btn-primary" : ""}" id="btn-sp-lch">LCh 동심원</button>
          <button type="button" class="btn btn-sm ${st.space === "Lab" ? "btn-primary" : ""}" id="btn-sp-lab">Lab 격자</button>
        </div>
        <div class="form-grid">
          <label>L 시작 / 끝 / 단계:</label><div class="row-inline"><input type="number" id="cp-l0" value="0" /><input type="number" id="cp-l1" value="100" /><input type="number" id="cp-ls" value="101" /></div>
          <label>${st.space === "LCh" ? "C 최대 / 단계" : "a / b 범위 (±1)"}:</label><div class="row-inline"><input type="number" id="cp-p1" value="1" /><input type="number" id="cp-p2" value="2" /></div>
          <label>기준 RGB ICC:</label>${makePathField(tid, "profile", { quickDir: "ref", placeholder: "sRGB.icm" })}
        </div>
        <div class="row-inline" style="margin-top:10px;">
          <button type="button" class="btn btn-primary" id="btn-cp-gen">패치 생성</button>
          <span id="cp-count-lbl" class="muted small">생성: ${APP.customPatches.length}개</span>
        </div>
        <div class="split-preview"><div id="cp-swatch" class="swatch-grid"></div><pre id="cp-table" class="mono-box"></pre></div>
      </div>
      <div class="card">
        <div class="form-grid"><label>대상 .ti1 파일:</label>${makePathField(tid, "ti1_path")}<label>접미사:</label><input type="text" data-field="suffix" placeholder="_modified" /></div>
        <div class="row-inline" style="margin-top:10px;"><button type="button" class="btn btn-primary" id="btn-cp-merge">새 .ti1 생성</button><span id="cp-merge-lbl" class="muted small"></span></div>
      </div>
    </div>`;
  bindCommonTabEvents(tid, () => {}, () => {}, { profile: { relative: true }, ti1_path: { relative: true } });
  document.getElementById("btn-sp-lch").onclick = () => { st.space = "LCh"; renderCurrentTab(); };
  document.getElementById("btn-sp-lab").onclick = () => { st.space = "Lab"; renderCurrentTab(); };
  document.getElementById("btn-cp-gen").onclick = async () => {
    const profile = getTabState(tid).profile;
    const res = await apiPost("/api/custom_patches/generate", {
      space: st.space,
      profile,
      l0: Number(document.getElementById("cp-l0").value),
      l1: Number(document.getElementById("cp-l1").value),
      ls: Number(document.getElementById("cp-ls").value),
      c1: Number(document.getElementById("cp-p1").value),
      cs: Number(document.getElementById("cp-p2").value),
      h0: 0,
      h1: 360,
    });
    if (!res.ok) return showToast(res.error);
    APP.customPatches = res.patches;
    APP.customProfile = profile;
    document.getElementById("cp-count-lbl").textContent = `생성: ${res.count}개`;
    document.getElementById("cp-swatch").innerHTML = res.patches.map((p) => `<div class="swatch-cell" style="background:rgb(${Math.round(p[3] * 255)},${Math.round(p[4] * 255)},${Math.round(p[5] * 255)})"></div>`).join("");
    document.getElementById("cp-table").textContent = res.patches.map((p) => `${p[0].toFixed(1)}, ${p[1].toFixed(1)}, ${p[2].toFixed(1)}`).join("\n");
  };
  document.getElementById("btn-cp-merge").onclick = async () => {
    const res = await apiPost("/api/custom_patches/merge", { ti1_path: getTabState(tid).ti1_path, profile: APP.customProfile || getTabState(tid).profile, suffix: getTabState(tid).suffix || "_modified", patches: APP.customPatches });
    if (res.ok) document.getElementById("cp-merge-lbl").textContent = `✅ 저장: ${res.path}`;
    else showToast(res.error);
  };
}

/* =========================================================================
 * 탭 7: 환경 설정
 * ========================================================================= */
function renderSettingsTab(root) {
  const c = APP.config;
  root.innerHTML = `
    <div class="wizard-shell">
      <div class="page-header"><h1>환경 설정</h1><p>ArgyllCMS 경로, 기본 저장 폴더, i1Studio USB 연결 확인 및 화면 테마를 관리합니다.</p></div>
      <div class="card">
        <div class="step-title">🔌 i1Studio 드라이버 관리</div>
        <div class="row-inline" style="margin-top:10px;">
          <span id="home-i1-status" class="badge badge-muted">${esc(APP.driverStatus?.message || "확인 대기 중")}</span>
          <button class="btn btn-sm" id="btn-set-check-i1">상태 확인</button>
          <button class="btn btn-sm btn-primary" id="btn-set-install-i1">드라이버 안내 ↗</button>
          <button class="btn btn-sm" id="btn-set-usb">USB 드라이버 폴더</button>
        </div>
        <label class="switch-label" style="margin-top:10px;">
          <input type="checkbox" id="chk-set-auto-i1" ${c.auto_check_i1studio_driver ? "checked" : ""} />
          <span>i1Studio 연결 시 USB 연결 상태 자동 확인</span>
        </label>
      </div>
      <div class="card">
        <div class="step-title">⚙️ 경로 및 화면 설정</div>
        <div class="form-grid">
          <label>Argyll/bin 폴더:</label><div class="row-inline"><input type="text" id="set-bin" value="${esc(c.argyll_bin)}" /><button class="btn btn-sm" id="btn-set-browse-bin">찾아보기</button><button class="btn btn-sm" id="btn-set-auto-bin">자동 탐색</button></div>
          <label>기본 저장 폴더:</label><div class="row-inline"><input type="text" id="set-wf" value="${esc(c.working_folder)}" /><button class="btn btn-sm" id="btn-set-browse-wf">찾아보기</button><button class="btn btn-sm" id="btn-set-open-wf">열기</button></div>
          <label>화면 테마:</label><select id="set-theme"><option value="light" ${c.theme === "light" ? "selected" : ""}>라이트 모드</option><option value="dark" ${c.theme === "dark" ? "selected" : ""}>다크 모드</option></select>
          <label>글꼴 크기 (pt):</label><input type="number" id="set-font" min="9" max="16" value="${Number(c.font_size || 10)}" />
        </div>
        <div class="row-inline" style="margin-top:14px;">
          <button class="btn btn-sm" id="btn-set-data">설정/로그 폴더 열기</button>
          <button class="btn btn-sm btn-danger" id="btn-set-reset">모든 입력값 초기화</button>
        </div>
      </div>
    </div>`;

  if (APP.driverStatus) syncDriverUI({ result: APP.driverStatus }, false);
  document.getElementById("btn-set-check-i1").onclick = () => checkDriverStatus(true, true);
  document.getElementById("btn-set-install-i1").onclick = openDriverGuide;
  document.getElementById("btn-set-usb").onclick = () => apiPost("/api/open_path", { kind: "usb_dir" });
  document.getElementById("chk-set-auto-i1").onchange = async (e) => {
    APP.config.auto_check_i1studio_driver = e.target.checked;
    await apiPost("/api/settings", { auto_check_i1studio_driver: e.target.checked });
  };
  const save = async () => {
    const res = await apiPost("/api/settings", {
      argyll_bin: document.getElementById("set-bin").value,
      working_folder: document.getElementById("set-wf").value,
      theme: document.getElementById("set-theme").value,
      font_size: Number(document.getElementById("set-font").value),
    });
    APP.config = res.config;
    if (res.paths) APP.paths = res.paths;
    syncTopBar(res.argyll_status);
    if (res.argyll_status.ok && APP.binLoaded !== APP.config.argyll_bin) {
      const boot = await apiGet("/api/bootstrap");
      APP.presets = boot.presets;
      APP.binLoaded = APP.config.argyll_bin;
      showToast("ArgyllCMS 연결됨 · 기존 작업은 추천 프리셋을 다시 선택하세요.");
    }
    applyThemeAndFont();
  };
  ["set-bin", "set-wf", "set-theme", "set-font"].forEach((id) => (document.getElementById(id).onchange = save));
  document.getElementById("btn-set-auto-bin").onclick = async () => {
    const res = await apiPost("/api/settings", { action: "auto_detect_argyll" });
    APP.config = res.config;
    document.getElementById("set-bin").value = APP.config.argyll_bin;
    if (res.ok) await save();
    syncTopBar(res.argyll_status);
  };
  document.getElementById("btn-set-browse-bin").onclick = async () => {
    const r = await apiPost("/api/browse", { mode: "dir" });
    if (r.ok && !r.cancelled) { document.getElementById("set-bin").value = r.path; await save(); }
  };
  document.getElementById("btn-set-browse-wf").onclick = async () => {
    const r = await apiPost("/api/browse", { mode: "dir" });
    if (r.ok && !r.cancelled) { document.getElementById("set-wf").value = r.path; await save(); }
  };
  document.getElementById("btn-set-open-wf").onclick = () => apiPost("/api/open_path", { kind: "working_dir" });
  document.getElementById("btn-set-data").onclick = () => apiPost("/api/open_path", { kind: "data_dir" });
  document.getElementById("btn-set-reset").onclick = async () => {
    if (!confirm("모든 탭 입력값을 초기화하시겠습니까?")) return;
    const r = await apiPost("/api/settings", { action: "reset_tabs" });
    APP.config = r.config;
    showToast("초기화했습니다.");
  };
}

function renderCurrentTab() {
  const root = document.getElementById("tab-content");
  const idx = APP.currentTab;
  const isExpert = !!APP.config.expert_mode;
  if (idx === 0) renderHomeTab(root);
  else if (idx === 1) (isExpert ? renderPrinterExpertTab(root) : renderPrinterWizard(root));
  else if (idx === 2) (isExpert ? renderDisplayExpertTab(root) : renderMonitorWizard(root));
  else if (idx === 3) renderDisplayProfileTab(root);
  else if (idx === 4) renderPrinterCalTab(root);
  else if (idx === 5) renderInputProfileTab(root);
  else if (idx === 6) renderCustomPatchesTab(root);
  else if (idx === 7) renderSettingsTab(root);
  root.querySelectorAll(".choice-card").forEach((el) => {
    el.setAttribute("aria-pressed", String(el.classList.contains("selected")));
  });
  root.querySelectorAll(".form-grid > label").forEach((label) => {
    const field = label.nextElementSibling;
    if (field?.matches("input[id],select[id]")) label.htmlFor = field.id;
  });
  root.querySelector(".wiz-step.active")?.setAttribute("aria-current", "step");
}

function setSidebarOpen(open) {
  if (open && window.innerWidth > 959) return;
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const toggleBtn = document.getElementById("btn-toggle-sidebar");
  if (!sidebar || !backdrop) return;
  sidebar.classList.toggle("open", open);
  backdrop.classList.toggle("hidden", !open);
  if (toggleBtn) toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
}

function selectTab(idx) {
  APP.currentTab = Math.max(0, Math.min(TAB_IDS.length - 1, idx));
  document.querySelectorAll(".nav-item").forEach((b) => {
    b.classList.toggle("active", Number(b.getAttribute("data-tab")) === APP.currentTab);
  });
  setSidebarOpen(false);
  document.getElementById("tab-content").scrollTop = 0;
  window.scrollTo(0, 0);
  refreshWorkflowStatus().then(renderCurrentTab);
  scheduleSaveSettings();
}

async function init() {
  const boot = await apiGet("/api/bootstrap");
  APP.config = boot.config;
  APP.paths = boot.paths;
  APP.choices = boot.choices;
  APP.presets = boot.presets;

  applyThemeAndFont();
  syncTopBar(boot.argyll_status);
  setConsoleExpanded(!!APP.config.console_expanded);

  document.querySelectorAll(".nav-item").forEach((btn) =>
    btn.addEventListener("click", () => selectTab(Number(btn.getAttribute("data-tab"))))
  );

  const btnSidebarToggle = document.getElementById("btn-toggle-sidebar");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  if (btnSidebarToggle) {
    btnSidebarToggle.onclick = () => {
      const isOpen = document.getElementById("sidebar")?.classList.contains("open");
      setSidebarOpen(!isOpen);
    };
  }
  if (sidebarBackdrop) sidebarBackdrop.onclick = () => setSidebarOpen(false);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setSidebarOpen(false);
  });

  const setMode = (expert) => {
    APP.config.expert_mode = expert;
    syncModeUI();
    if (!expert && APP.currentTab >= 3 && APP.currentTab <= 6) {
      selectTab(0);
      showToast("초보자 마법사 모드로 전환했습니다.");
    } else {
      renderCurrentTab();
      scheduleSaveSettings();
    }
  };
  document.getElementById("btn-mode-beginner").onclick = () => setMode(false);
  document.getElementById("btn-mode-expert").onclick = () => setMode(true);

  document.getElementById("btn-sidebar-log").onclick = () => {
    APP.consoleDockManual = !APP.consoleDockManual;
    syncModeUI();
    if (APP.consoleDockManual) setConsoleExpanded(true);
  };

  document.getElementById("btn-toggle-theme").onclick = () => {
    APP.config.theme = APP.config.theme === "dark" ? "light" : "dark";
    applyThemeAndFont();
    scheduleSaveSettings();
  };

  document.getElementById("btn-top-workdir").onclick = async () => {
    const res = await apiPost("/api/browse", { mode: "dir", title: "저장 폴더 선택" });
    if (res.ok && !res.cancelled) {
      const upd = await apiPost("/api/settings", { working_folder: res.path });
      APP.config = upd.config;
      syncTopBar(upd.argyll_status);
      await refreshWorkflowStatus();
      renderCurrentTab();
    }
  };
  document.getElementById("btn-top-open-workdir").onclick = () => apiPost("/api/open_path", { kind: "working_dir" });
  document.getElementById("btn-top-install-driver").onclick = openDriverGuide;

  document.getElementById("btn-toggle-console").onclick = () => {
    setConsoleExpanded(!APP.config.console_expanded);
    scheduleSaveSettings();
  };
  document.getElementById("btn-stop-proc").onclick = () => apiPost("/api/runner/stop");
  document.getElementById("btn-clear-console").onclick = async () => {
    await apiPost("/api/runner/clear");
    document.getElementById("console-output").textContent = "";
  };
  document.getElementById("btn-open-logfile").onclick = () => apiPost("/api/open_path", { kind: "log_file" });

  let initialTab = Number(APP.config.last_tab || 0);
  if (!APP.config.expert_mode && initialTab >= 3 && initialTab <= 6) {
    initialTab = 0;
  }
  selectTab(initialTab);

  setInterval(pollConsole, 400);
  setInterval(() => {
    if (!APP.config.expert_mode && (APP.currentTab === 1 || APP.currentTab === 2)) {
      refreshWorkflowStatus();
    }
  }, 2500);
  pollConsole();

  if (APP.config.auto_check_i1studio_driver) checkDriverStatus(true, true);
  setInterval(() => {
    if (APP.config.auto_check_i1studio_driver) checkDriverStatus(true, true);
  }, 6000);
}

window.addEventListener("DOMContentLoaded", init);
