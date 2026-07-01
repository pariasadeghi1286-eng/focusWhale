/* =====================================================
   Focus Whale — Application logic
   All data lives in localStorage so it survives closing
   the browser. No external backend is used.
===================================================== */

/* -----------------------------------------------------
   Storage keys & helpers
----------------------------------------------------- */
const STORAGE_KEYS = {
  sessions: "fw_sessions",
  subjects: "fw_subjects",
  todos: "fw_todos",
  settings: "fw_settings",
};

const DEFAULT_SETTINGS = { notifications: true };

const SUBJECT_COLORS = [
  "#FF8A65", // coral
  "#4CAF7D", // green
  "#3D6F9C", // ocean blue
  "#9B7EDE", // violet
  "#F2C94C", // amber
  "#EF6C9B", // pink
  "#5FB3B3", // teal
  "#8D6E63", // brown
  "#7A8B99", // slate
  "#E1604F", // red
];

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (err) {
    console.error("Failed to read", key, err);
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error("Failed to save", key, err);
    showToast("Storage is full or unavailable.");
  }
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* -----------------------------------------------------
   In-memory app state, hydrated from localStorage
----------------------------------------------------- */
let sessions = loadJSON(STORAGE_KEYS.sessions, []);
let subjects = loadJSON(STORAGE_KEYS.subjects, []);
let todos = loadJSON(STORAGE_KEYS.todos, []);
let settings = { ...DEFAULT_SETTINGS, ...loadJSON(STORAGE_KEYS.settings, {}) };

function persistSessions() { saveJSON(STORAGE_KEYS.sessions, sessions); }
function persistSubjects() { saveJSON(STORAGE_KEYS.subjects, subjects); }
function persistTodos() { saveJSON(STORAGE_KEYS.todos, todos); }
function persistSettings() { saveJSON(STORAGE_KEYS.settings, settings); }

/* =====================================================
   Navigation between pages
===================================================== */
const pages = document.querySelectorAll(".page");
const navItems = document.querySelectorAll(".nav-item");

function goToPage(pageName) {
  pages.forEach((p) => p.classList.toggle("active", p.id === `page-${pageName}`));
  navItems.forEach((n) => n.classList.toggle("active", n.dataset.page === pageName));
  if (pageName === "stats") renderStats();
}

navItems.forEach((item) => {
  item.addEventListener("click", () => goToPage(item.dataset.page));
});

/* =====================================================
   Toast (simple text notification, no sound/vibration)
===================================================== */
let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
}

/* =====================================================
   Generic modal (confirm dialogs + subject form)
===================================================== */
const modalOverlay = document.getElementById("modal-overlay");
const modalMessage = document.getElementById("modal-message");
const modalBodyExtra = document.getElementById("modal-body-extra");
const modalButtons = document.getElementById("modal-buttons");

function closeModal() {
  modalOverlay.classList.remove("visible");
  modalBodyExtra.innerHTML = "";
  modalButtons.innerHTML = "";
}

function showConfirm(message, { confirmLabel = "Yes", cancelLabel = "Cancel", danger = false } = {}) {
  return new Promise((resolve) => {
    modalMessage.textContent = message;
    modalBodyExtra.innerHTML = "";
    modalButtons.innerHTML = "";

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "btn btn-ghost";
    cancelBtn.textContent = cancelLabel;
    cancelBtn.onclick = () => { closeModal(); resolve(false); };

    const confirmBtn = document.createElement("button");
    confirmBtn.className = danger ? "btn btn-danger" : "btn btn-primary";
    confirmBtn.textContent = confirmLabel;
    confirmBtn.onclick = () => { closeModal(); resolve(true); };

    modalButtons.append(cancelBtn, confirmBtn);
    modalOverlay.classList.add("visible");
  });
}

/* =====================================================
   TIMER PAGE
===================================================== */
const timerDisplay = document.getElementById("timer-display");
const timerSubjectLabel = document.getElementById("timer-subject-label");
const subjectSelect = document.getElementById("subject-select");
const durationInput = document.getElementById("duration-input");
const durationFieldGroup = document.getElementById("duration-field-group");
const ringProgress = document.getElementById("ring-progress");
const RING_CIRCUMFERENCE = 2 * Math.PI * 108;

const btnStart = document.getElementById("btn-start");
const btnPause = document.getElementById("btn-pause");
const btnReset = document.getElementById("btn-reset");
const btnSaveSession = document.getElementById("btn-save-session");
const modeButtons = document.querySelectorAll(".mode-btn");

let timerMode = "countdown"; // "countdown" | "stopwatch"
let timerState = "idle"; // idle | running | paused
let totalSeconds = 45 * 60; // only meaningful in countdown mode
let elapsedSeconds = 0;
let intervalId = null;

function formatHMS(totalSecs) {
  const s = Math.max(0, Math.round(totalSecs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

function updateTimerDisplay() {
  let fraction;
  if (timerMode === "countdown") {
    const remaining = Math.max(0, totalSeconds - elapsedSeconds);
    timerDisplay.textContent = formatHMS(remaining);
    fraction = totalSeconds > 0 ? elapsedSeconds / totalSeconds : 0;
  } else {
    // Stopwatch: no fixed target, so the ring gently loops every minute
    // to show time is passing rather than tracking toward a goal.
    timerDisplay.textContent = formatHMS(elapsedSeconds);
    fraction = (elapsedSeconds % 60) / 60;
  }
  ringProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - fraction));
  ringProgress.classList.toggle("stopwatch-mode", timerMode === "stopwatch");
}

function setMode(mode) {
  if (timerState !== "idle") return; // don't allow switching mid-session
  timerMode = mode;
  modeButtons.forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));
  durationFieldGroup.style.display = mode === "countdown" ? "" : "none";
  resetTimerState();
}

modeButtons.forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

function populateSubjectSelect() {
  const previousValue = subjectSelect.value;
  subjectSelect.innerHTML = '<option value="">— Select a subject —</option>';
  subjects.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.name;
    subjectSelect.appendChild(opt);
  });
  if (subjects.some((s) => s.id === previousValue)) {
    subjectSelect.value = previousValue;
  }
  updateSubjectLabel();
}

function updateSubjectLabel() {
  const subj = subjects.find((s) => s.id === subjectSelect.value);
  timerSubjectLabel.textContent = subj ? subj.name : "Pick a subject";
}
subjectSelect.addEventListener("change", updateSubjectLabel);

function setControlsForState() {
  const idle = timerState === "idle";
  const running = timerState === "running";
  const paused = timerState === "paused";

  btnStart.disabled = running;
  btnStart.innerHTML = paused
    ? '<i class="fa-solid fa-play"></i> Resume'
    : '<i class="fa-solid fa-play"></i> Start';
  btnPause.disabled = !running;
  btnReset.disabled = idle;
  btnSaveSession.disabled = idle || elapsedSeconds <= 0;

  subjectSelect.disabled = !idle;
  durationInput.disabled = !idle;
  modeButtons.forEach((btn) => { btn.disabled = !idle; });
}

function startTimer() {
  if (timerState === "idle") {
    if (!subjectSelect.value) {
      showToast("Please choose a subject first.");
      return;
    }
    if (timerMode === "countdown") {
      const mins = parseFloat(durationInput.value);
      if (!mins || mins <= 0) {
        showToast("Please enter a valid duration.");
        return;
      }
      totalSeconds = Math.round(mins * 60);
    }
    elapsedSeconds = 0;
  }
  timerState = "running";
  clearInterval(intervalId);
  intervalId = setInterval(tick, 1000);
  setControlsForState();
  updateTimerDisplay();
}

function tick() {
  elapsedSeconds += 1;
  if (timerMode === "countdown" && elapsedSeconds >= totalSeconds) {
    elapsedSeconds = totalSeconds;
    updateTimerDisplay();
    completeTimer();
    return;
  }
  updateTimerDisplay();
  setControlsForState();
}

function completeTimer() {
  clearInterval(intervalId);
  const subj = subjects.find((s) => s.id === subjectSelect.value);
  const minutes = Math.round(totalSeconds / 60);
  addSession(subjectSelect.value, minutes);

  if (settings.notifications) {
    showToast(`Session complete! ${subj ? subj.name : ""} · ${minutes} min 🐋`);
  }
  resetTimerState();
}

function pauseTimer() {
  if (timerState !== "running") return;
  clearInterval(intervalId);
  timerState = "paused";
  setControlsForState();
}

function resetTimerState() {
  clearInterval(intervalId);
  timerState = "idle";
  elapsedSeconds = 0;
  if (timerMode === "countdown") {
    const mins = parseFloat(durationInput.value) || 45;
    totalSeconds = Math.round(mins * 60);
  }
  updateTimerDisplay();
  setControlsForState();
}

async function handleSaveSession() {
  if (elapsedSeconds <= 0) return;

  const doSave = () => {
    const minutes = Math.max(1, Math.round(elapsedSeconds / 60));
    addSession(subjectSelect.value, minutes);
    showToast(`Session saved · ${minutes} min`);
    resetTimerState();
  };

  if (timerState === "running") {
    const confirmed = await showConfirm("Are you sure you want to save this session?", {
      confirmLabel: "Save",
    });
    if (confirmed) doSave();
  } else {
    // paused (or otherwise) — save without asking
    doSave();
  }
}

function addSession(subjectId, minutes) {
  sessions.push({
    id: uid(),
    subject: subjectId || "",
    duration: minutes,
    date: Date.now(),
  });
  persistSessions();
}

btnStart.addEventListener("click", startTimer);
btnPause.addEventListener("click", pauseTimer);
btnReset.addEventListener("click", async () => {
  if (timerState === "idle") return;
  const confirmed = await showConfirm("Reset the current timer? Unsaved progress will be lost.", {
    confirmLabel: "Reset",
    danger: true,
  });
  if (confirmed) resetTimerState();
});
btnSaveSession.addEventListener("click", handleSaveSession);
durationInput.addEventListener("input", () => {
  if (timerState === "idle" && timerMode === "countdown") {
    const mins = parseFloat(durationInput.value) || 45;
    totalSeconds = Math.round(mins * 60);
    elapsedSeconds = 0;
    updateTimerDisplay();
  }
});

/* =====================================================
   STATS PAGE
===================================================== */
const statsTabs = document.querySelectorAll(".stats-tab");
const statsTotalLabel = document.getElementById("stats-total-label");
const statsTotalValue = document.getElementById("stats-total-value");
const statTopSubject = document.getElementById("stat-top-subject");
const statDailyAvg = document.getElementById("stat-daily-avg");
const statBestDay = document.getElementById("stat-best-day");
const barChartCard = document.getElementById("bar-chart-card");
const barChartTitle = document.getElementById("bar-chart-title");
const pieEmptyHint = document.getElementById("pie-empty-hint");
const sessionHistoryList = document.getElementById("session-history-list");
const sessionHistoryEmptyHint = document.getElementById("session-history-empty-hint");

let currentRange = "daily";
let pieChartInstance = null;
let barChartInstance = null;

statsTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    currentRange = tab.dataset.range;
    statsTabs.forEach((t) => t.classList.toggle("active", t === tab));
    renderStats();
  });
});

function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function minutesToLabel(mins) {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h <= 0) return `${m}m`;
  return `${h}h ${m}m`;
}

/** Returns the list of day-start timestamps covered by a range, oldest first. */
function getRangeDays(range) {
  const todayStart = startOfDay(Date.now());
  const days = [];
  if (range === "daily") {
    days.push(todayStart);
  } else if (range === "weekly") {
    for (let i = 6; i >= 0; i--) days.push(todayStart - i * 86400000);
  } else if (range === "monthly") {
    for (let i = 29; i >= 0; i--) days.push(todayStart - i * 86400000);
  }
  return days;
}

function getRangeSessions(range) {
  const days = getRangeDays(range);
  const rangeStart = days[0];
  const rangeEnd = days[days.length - 1] + 86400000; // exclusive
  return sessions.filter((s) => s.date >= rangeStart && s.date < rangeEnd);
}

function renderStats() {
  const rangeSessions = getRangeSessions(currentRange);
  const days = getRangeDays(currentRange);

  // Totals
  const totalMinutes = rangeSessions.reduce((sum, s) => sum + s.duration, 0);
  statsTotalLabel.textContent =
    currentRange === "daily" ? "Today" : currentRange === "weekly" ? "This week" : "This month";
  statsTotalValue.textContent = minutesToLabel(totalMinutes);

  // By-subject aggregation (pie)
  const bySubject = {};
  rangeSessions.forEach((s) => {
    bySubject[s.subject] = (bySubject[s.subject] || 0) + s.duration;
  });

  // By-day aggregation (bar)
  const byDay = {};
  days.forEach((d) => { byDay[dayKey(d)] = 0; });
  rangeSessions.forEach((s) => {
    const key = dayKey(s.date);
    if (key in byDay) byDay[key] += s.duration;
  });

  // Mini stats
  let topSubjectName = "—";
  let topMinutes = 0;
  Object.entries(bySubject).forEach(([subjId, mins]) => {
    if (mins > topMinutes) {
      topMinutes = mins;
      const subj = subjects.find((sub) => sub.id === subjId);
      topSubjectName = subj ? subj.name : "Unknown";
    }
  });
  statTopSubject.textContent = topSubjectName;

  const dayCount = days.length;
  statDailyAvg.textContent = dayCount ? minutesToLabel(totalMinutes / dayCount) : "—";

  const bestDayMinutes = Math.max(0, ...Object.values(byDay));
  statBestDay.textContent = bestDayMinutes > 0 ? minutesToLabel(bestDayMinutes) : "—";

  // Session history and totals must always render, even if Chart.js
  // failed to load (e.g. a slow/restricted network) or a chart draw
  // call throws — so we do this before touching the charts.
  renderSessionHistory(rangeSessions);

  try {
    renderPieChart(bySubject);
  } catch (err) {
    console.error("Pie chart failed to render:", err);
    pieEmptyHint.textContent = "Charts couldn't load. Your data is safe — try refreshing.";
    pieEmptyHint.classList.add("visible");
  }

  if (currentRange === "daily") {
    barChartCard.style.display = "none";
  } else {
    barChartCard.style.display = "";
    barChartTitle.textContent =
      currentRange === "weekly" ? "Study time per day (this week)" : "Study time per day (last 30 days)";
    try {
      renderBarChart(days, byDay);
    } catch (err) {
      console.error("Bar chart failed to render:", err);
    }
  }
}

function renderPieChart(bySubject) {
  if (typeof Chart === "undefined") {
    throw new Error("Chart.js did not load");
  }
  const labels = [];
  const data = [];
  const colors = [];
  Object.entries(bySubject).forEach(([subjId, mins]) => {
    if (mins <= 0) return;
    const subj = subjects.find((s) => s.id === subjId);
    labels.push(subj ? subj.name : "Unknown");
    data.push(Math.round(mins));
    colors.push(subj ? subj.color : "#B0C4D4");
  });

  const canvas = document.getElementById("pie-chart");
  const hasData = data.length > 0;
  canvas.style.display = hasData ? "block" : "none";
  pieEmptyHint.classList.toggle("visible", !hasData);
  if (!hasData) {
    if (pieChartInstance) { pieChartInstance.destroy(); pieChartInstance = null; }
    return;
  }

  if (pieChartInstance) pieChartInstance.destroy();
  pieChartInstance = new Chart(canvas.getContext("2d"), {
    type: "pie",
    data: {
      labels,
      datasets: [{ data, backgroundColor: colors, borderColor: "#ffffff", borderWidth: 2 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.label}: ${minutesToLabel(ctx.parsed)}`,
          },
        },
      },
    },
  });
}

function formatSessionDateTime(ts) {
  const d = new Date(ts);
  const today = startOfDay(Date.now());
  const dayStart = startOfDay(ts);
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  if (dayStart === today) return `Today · ${time}`;
  const yesterday = today - 86400000;
  if (dayStart === yesterday) return `Yesterday · ${time}`;
  const dateStr = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${dateStr} · ${time}`;
}

function renderSessionHistory(rangeSessions) {
  const sorted = [...rangeSessions].sort((a, b) => b.date - a.date);
  sessionHistoryList.innerHTML = "";
  sessionHistoryEmptyHint.classList.toggle("visible", sorted.length === 0);

  sorted.forEach((session) => {
    const subj = subjects.find((s) => s.id === session.subject);

    const li = document.createElement("li");
    li.className = "session-history-item";

    const dot = document.createElement("span");
    dot.className = "session-history-dot";
    dot.style.background = subj ? subj.color : "#B0C4D4";

    const info = document.createElement("div");
    info.className = "session-history-info";
    const subjName = document.createElement("span");
    subjName.className = "session-history-subject";
    subjName.textContent = subj ? subj.name : "Unknown subject";
    const meta = document.createElement("span");
    meta.className = "session-history-meta";
    meta.textContent = formatSessionDateTime(session.date);
    info.append(subjName, meta);

    const duration = document.createElement("span");
    duration.className = "session-history-duration";
    duration.textContent = minutesToLabel(session.duration);

    const delBtn = document.createElement("button");
    delBtn.className = "session-history-delete";
    delBtn.setAttribute("aria-label", "Delete session");
    delBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
    delBtn.onclick = () => deleteSession(session.id);

    li.append(dot, info, duration, delBtn);
    sessionHistoryList.appendChild(li);
  });
}

async function deleteSession(sessionId) {
  const confirmed = await showConfirm("Delete this session? This cannot be undone.", {
    confirmLabel: "Delete",
    danger: true,
  });
  if (!confirmed) return;
  sessions = sessions.filter((s) => s.id !== sessionId);
  persistSessions();
  renderStats();
  showToast("Session deleted.");
}


function renderBarChart(days, byDay) {
  if (typeof Chart === "undefined") {
    throw new Error("Chart.js did not load");
  }
  const isWeekly = currentRange === "weekly";
  const labels = days.map((d) => {
    const date = new Date(d);
    return isWeekly
      ? date.toLocaleDateString("en-US", { weekday: "short" })
      : String(date.getDate());
  });
  const data = days.map((d) => Math.round(byDay[dayKey(d)] || 0));

  const canvas = document.getElementById("bar-chart");
  // Give monthly view extra scrollable width, one bar per day
  canvas.style.width = isWeekly ? "100%" : `${days.length * 32}px`;
  canvas.style.height = "100%";

  if (barChartInstance) barChartInstance.destroy();
  barChartInstance = new Chart(canvas.getContext("2d"), {
    type: "bar",
    data: {
      labels,
      datasets: [{ data, backgroundColor: "#3D6F9C", borderRadius: 4, maxBarThickness: 22 }],
    },
    options: {
      responsive: !isWeekly ? false : true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: (ctx) => minutesToLabel(ctx.parsed.y) },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
        y: { beginAtZero: true, ticks: { font: { size: 10 } } },
      },
    },
  });
}

/* =====================================================
   TODO PAGE
===================================================== */
const todoInput = document.getElementById("todo-input");
const btnAddTodo = document.getElementById("btn-add-todo");
const todoListEl = document.getElementById("todo-list");
const todoEmptyHint = document.getElementById("todo-empty-hint");

function renderTodos() {
  todoListEl.innerHTML = "";
  todoEmptyHint.classList.toggle("visible", todos.length === 0);

  todos.forEach((todo) => {
    const li = document.createElement("li");
    li.className = "todo-item" + (todo.completed ? " completed" : "");

    const checkbox = document.createElement("button");
    checkbox.className = "todo-checkbox" + (todo.completed ? " checked" : "");
    checkbox.setAttribute("aria-label", "Toggle task complete");
    checkbox.innerHTML = '<i class="fa-solid fa-check"></i>';
    checkbox.onclick = () => {
      todo.completed = !todo.completed;
      persistTodos();
      renderTodos();
    };

    const text = document.createElement("span");
    text.className = "todo-text";
    text.textContent = todo.text;

    const del = document.createElement("button");
    del.className = "todo-delete";
    del.setAttribute("aria-label", "Delete task");
    del.innerHTML = '<i class="fa-solid fa-trash"></i>';
    del.onclick = () => {
      todos = todos.filter((t) => t.id !== todo.id);
      persistTodos();
      renderTodos();
    };

    li.append(checkbox, text, del);
    todoListEl.appendChild(li);
  });
}

function addTodo() {
  const text = todoInput.value.trim();
  if (!text) return;
  todos.push({ id: uid(), text, completed: false });
  persistTodos();
  todoInput.value = "";
  renderTodos();
}

btnAddTodo.addEventListener("click", addTodo);
todoInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") addTodo();
});

/* =====================================================
   SUBJECTS PAGE
===================================================== */
const subjectListEl = document.getElementById("subject-list");
const subjectEmptyHint = document.getElementById("subject-empty-hint");
const btnAddSubject = document.getElementById("btn-add-subject");
const MAX_SUBJECTS = 50;

function renderSubjects() {
  subjectListEl.innerHTML = "";
  subjectEmptyHint.classList.toggle("visible", subjects.length === 0);

  subjects.forEach((subj) => {
    const li = document.createElement("li");
    li.className = "subject-item";

    const dot = document.createElement("span");
    dot.className = "subject-dot";
    dot.style.background = subj.color;

    const name = document.createElement("span");
    name.className = "subject-name";
    name.textContent = subj.name;

    const actions = document.createElement("div");
    actions.className = "subject-actions";

    const editBtn = document.createElement("button");
    editBtn.innerHTML = '<i class="fa-solid fa-pen"></i>';
    editBtn.setAttribute("aria-label", "Edit subject");
    editBtn.onclick = () => openSubjectForm(subj);

    const delBtn = document.createElement("button");
    delBtn.className = "subject-delete-btn";
    delBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
    delBtn.setAttribute("aria-label", "Delete subject");
    delBtn.onclick = () => deleteSubject(subj);

    actions.append(editBtn, delBtn);
    li.append(dot, name, actions);
    subjectListEl.appendChild(li);
  });

  populateSubjectSelect();
}

async function deleteSubject(subj) {
  const confirmed = await showConfirm(`Delete "${subj.name}"? This cannot be undone.`, {
    confirmLabel: "Delete",
    danger: true,
  });
  if (!confirmed) return;
  subjects = subjects.filter((s) => s.id !== subj.id);
  persistSubjects();
  renderSubjects();
}

function openSubjectForm(existingSubject) {
  const isEdit = Boolean(existingSubject);
  if (!isEdit && subjects.length >= MAX_SUBJECTS) {
    showToast(`You can add up to ${MAX_SUBJECTS} subjects.`);
    return;
  }

  let selectedColor = existingSubject ? existingSubject.color : SUBJECT_COLORS[subjects.length % SUBJECT_COLORS.length];

  modalMessage.textContent = isEdit ? "Edit subject" : "Add subject";
  modalBodyExtra.innerHTML = "";
  modalButtons.innerHTML = "";

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "text-input";
  nameInput.placeholder = "Subject name";
  nameInput.maxLength = 40;
  nameInput.value = existingSubject ? existingSubject.name : "";
  modalBodyExtra.appendChild(nameInput);

  const swatchGrid = document.createElement("div");
  swatchGrid.className = "swatch-grid";
  SUBJECT_COLORS.forEach((color) => {
    const swatch = document.createElement("button");
    swatch.type = "button";
    swatch.className = "swatch" + (color === selectedColor ? " selected" : "");
    swatch.style.background = color;
    swatch.setAttribute("aria-label", `Choose color ${color}`);
    swatch.onclick = () => {
      selectedColor = color;
      swatchGrid.querySelectorAll(".swatch").forEach((sw) => sw.classList.remove("selected"));
      swatch.classList.add("selected");
    };
    swatchGrid.appendChild(swatch);
  });
  modalBodyExtra.appendChild(swatchGrid);

  const cancelBtn = document.createElement("button");
  cancelBtn.className = "btn btn-ghost";
  cancelBtn.textContent = "Cancel";
  cancelBtn.onclick = closeModal;

  const saveBtn = document.createElement("button");
  saveBtn.className = "btn btn-primary";
  saveBtn.textContent = isEdit ? "Save changes" : "Add subject";
  saveBtn.onclick = () => {
    const name = nameInput.value.trim();
    if (!name) {
      showToast("Please enter a subject name.");
      return;
    }
    if (isEdit) {
      existingSubject.name = name;
      existingSubject.color = selectedColor;
    } else {
      subjects.push({ id: uid(), name, color: selectedColor });
    }
    persistSubjects();
    renderSubjects();
    closeModal();
  };

  modalButtons.append(cancelBtn, saveBtn);
  modalOverlay.classList.add("visible");
  nameInput.focus();
}

btnAddSubject.addEventListener("click", () => openSubjectForm(null));

/* =====================================================
   SETTINGS PAGE
===================================================== */
const toggleNotifications = document.getElementById("toggle-notifications");
const btnFactoryReset = document.getElementById("btn-factory-reset");

toggleNotifications.checked = settings.notifications;
toggleNotifications.addEventListener("change", () => {
  settings.notifications = toggleNotifications.checked;
  persistSettings();
});

/* -----------------------------------------------------
   Export / Import — real file-based backup
   Lets the person save a .json file to their device
   (e.g. Downloads folder) and restore from it later,
   independent of the browser's internal storage.
----------------------------------------------------- */
const btnExportData = document.getElementById("btn-export-data");
const btnImportData = document.getElementById("btn-import-data");
const importFileInput = document.getElementById("import-file-input");

function exportData() {
  const backup = {
    app: "FocusWhale",
    exportedAt: new Date().toISOString(),
    sessions,
    subjects,
    todos,
    settings,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const dateStr = new Date().toISOString().slice(0, 10);
  const a = document.createElement("a");
  a.href = url;
  a.download = `focus-whale-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  showToast("Backup file saved.");
}

async function importDataFromFile(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);

    if (!data || typeof data !== "object") throw new Error("Invalid file");

    const confirmed = await showConfirm(
      "Importing will replace all current sessions, subjects, and tasks with the data from this file. Continue?",
      { confirmLabel: "Import", danger: true }
    );
    if (!confirmed) return;

    sessions = Array.isArray(data.sessions) ? data.sessions : [];
    subjects = Array.isArray(data.subjects) ? data.subjects : [];
    todos = Array.isArray(data.todos) ? data.todos : [];
    settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };

    persistSessions();
    persistSubjects();
    persistTodos();
    persistSettings();

    toggleNotifications.checked = settings.notifications;
    resetTimerState();
    renderSubjects();
    renderTodos();
    renderStats();
    showToast("Backup restored successfully.");
  } catch (err) {
    console.error("Import failed:", err);
    showToast("Couldn't read that file. Please choose a valid backup.");
  }
}

btnExportData.addEventListener("click", exportData);
btnImportData.addEventListener("click", () => importFileInput.click());
importFileInput.addEventListener("change", () => {
  const file = importFileInput.files[0];
  if (file) importDataFromFile(file);
  importFileInput.value = ""; // allow re-selecting the same file later
});

btnFactoryReset.addEventListener("click", async () => {
  const confirmed = await showConfirm(
    "This will permanently delete all sessions, subjects, and tasks. This cannot be undone.",
    { confirmLabel: "Erase everything", danger: true }
  );
  if (!confirmed) return;

  sessions = [];
  subjects = [];
  todos = [];
  settings = { ...DEFAULT_SETTINGS };
  persistSessions();
  persistSubjects();
  persistTodos();
  persistSettings();

  toggleNotifications.checked = settings.notifications;
  resetTimerState();
  renderSubjects();
  renderTodos();
  renderStats();
  showToast("All data cleared.");
});

/* =====================================================
   Service worker registration (offline support)
===================================================== */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch((err) => {
      console.warn("Service worker registration failed:", err);
    });
  });
}

/* =====================================================
   Initial render
===================================================== */
function init() {
  populateSubjectSelect();
  renderSubjects();
  renderTodos();
  resetTimerState();
  goToPage("timer");
}

init();
