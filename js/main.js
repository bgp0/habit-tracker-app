"use strict";

/* Streakly — habit tracker (vanilla JS, localStorage only) */

var STORAGE_KEY = "streakly.v1";

var COLORS = [
  { id: "violet", value: "#7c3aed", soft: "#ede4ff", ink: "#6d28d9", label: "Violet" },
  { id: "amber", value: "#d97706", soft: "#fef0d3", ink: "#92400e", label: "Amber" },
  { id: "rose", value: "#e11d63", soft: "#ffe0ec", ink: "#9f1239", label: "Rose" },
  { id: "teal", value: "#0f766e", soft: "#d7f3ee", ink: "#115e59", label: "Teal" },
  { id: "sky", value: "#0284c7", soft: "#e0f2fe", ink: "#075985", label: "Sky" },
  { id: "lime", value: "#65a30d", soft: "#ecfccb", ink: "#3f6212", label: "Lime" }
];

/* ---------- Pure date / streak helpers (unit-testable in Node) ---------- */

function pad2(n) { return (n < 10 ? "0" : "") + n; }

/** Local (not UTC) YYYY-MM-DD key for a Date. */
function dateKey(date) {
  return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
}

function parseKey(key) {
  var p = key.split("-");
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function addDays(date, days) {
  var d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

/** Monday of the week containing `date`. */
function startOfWeek(date) {
  var d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  var offset = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  d.setDate(d.getDate() - offset);
  return d;
}

/**
 * Streaks for one habit.
 * @param {Object} days  date-keyed map, e.g. {"2026-12-22": true}
 * @param {string} todayKey  YYYY-MM-DD for "today"
 * Current streak: consecutive days ending today, or yesterday if today is
 * not checked in yet (the day is still open, so the streak is not broken).
 * Best streak: longest consecutive run anywhere in the history.
 */
function calcStreaks(days, todayKey) {
  days = days || {};
  var cursor = parseKey(todayKey);
  if (!days[todayKey]) cursor = addDays(cursor, -1);
  var current = 0;
  while (days[dateKey(cursor)]) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  var keys = Object.keys(days).filter(function (k) { return days[k]; }).sort();
  var best = 0, run = 0, prev = null;
  keys.forEach(function (k) {
    run = (prev && dateKey(addDays(parseKey(prev), 1)) === k) ? run + 1 : 1;
    if (run > best) best = run;
    prev = k;
  });
  return { current: current, best: Math.max(best, current) };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { dateKey: dateKey, parseKey: parseKey, addDays: addDays, startOfWeek: startOfWeek, calcStreaks: calcStreaks };
}

/* ---------- Seed data (first run / reset only) ---------- */

function seedState() {
  var today = new Date();
  // Offsets (days ago) each example habit was completed, so streaks and the
  // chart look alive on first load. 0 = today.
  var defs = [
    { name: "Morning run", category: "Fitness", icon: "🏃", color: "rose", target: 4, reminder: "06:30", done: [1, 2, 3, 5, 6, 8, 9, 10, 12] },
    { name: "Read 20 minutes", category: "Learning", icon: "📚", color: "violet", target: 5, reminder: "21:00", done: [0, 1, 2, 3, 4, 6, 7, 8, 9, 11] },
    { name: "Drink 2L of water", category: "Health", icon: "💧", color: "sky", target: 7, reminder: "", done: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
    { name: "Meditate 10 minutes", category: "Mind", icon: "🧘", color: "teal", target: 5, reminder: "07:00", done: [1, 2, 4, 5, 7, 8, 9] },
    { name: "Write in journal", category: "Personal", icon: "✍️", color: "amber", target: 3, reminder: "22:00", done: [0, 2, 5, 7, 9, 12] },
    { name: "Practice coding", category: "Work", icon: "💻", color: "lime", target: 5, reminder: "", done: [0, 1, 3, 4, 6, 7, 8, 10, 11] }
  ];
  var habits = [], completions = {};
  defs.forEach(function (def, i) {
    var id = "habit-" + (i + 1);
    habits.push({
      id: id, name: def.name, category: def.category, icon: def.icon,
      color: def.color, target: def.target, reminder: def.reminder,
      createdAt: dateKey(addDays(today, -13))
    });
    completions[id] = {};
    def.done.forEach(function (offset) {
      completions[id][dateKey(addDays(today, -offset))] = true;
    });
  });
  return { habits: habits, completions: completions };
}

/* ---------- App (browser only) ---------- */

if (typeof document !== "undefined") {
  var state = loadState();
  var activeCategory = "All";
  var searchText = "";
  var selectedColor = "violet";
  var toastTimer = null;
  var lastFocused = null;

  var els = {};
  ["topDate", "statActive", "statDone", "statBest", "statTodayPct", "searchInput",
   "categoryChips", "habitGrid", "emptyState", "emptyTitle", "emptyText", "weekLabel",
   "weekChart", "chartTotal", "todayPctLabel", "weekPctLabel", "todayBar", "weekBar",
   "todayBarWrap", "weekBarWrap", "todayNote", "weekNote", "modalBackdrop", "modalTitle",
   "habitForm", "fieldId", "fieldName", "fieldCategory", "fieldTarget", "fieldIcon",
   "fieldReminder", "nameError", "swatches", "modalSave", "toast"].forEach(function (id) {
    els[id] = document.getElementById(id);
  });

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        var seeded = seedState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.habits) || typeof parsed.completions !== "object" || !parsed.completions) {
        return { habits: [], completions: {} };
      }
      return parsed;
    } catch (err) {
      return seedState();
    }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (err) { /* storage full/blocked: keep app usable in-memory */ }
  }

  function colorOf(id) {
    for (var i = 0; i < COLORS.length; i++) if (COLORS[i].id === id) return COLORS[i];
    return COLORS[0];
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function isDone(habitId, key) {
    return !!(state.completions[habitId] && state.completions[habitId][key]);
  }

  function toggleDay(habitId, key) {
    if (!state.completions[habitId]) state.completions[habitId] = {};
    if (state.completions[habitId][key]) delete state.completions[habitId][key];
    else state.completions[habitId][key] = true;
    saveState();
    render();
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 2600);
  }

  /* ----- Derived numbers ----- */

  function computeStats() {
    var today = new Date();
    var todayKey = dateKey(today);
    var monday = startOfWeek(today);
    var weekKeys = [];
    for (var i = 0; i < 7; i++) weekKeys.push(dateKey(addDays(monday, i)));

    var doneToday = 0, bestStreak = 0, weekDoneCapped = 0, weekTargetTotal = 0, weekDoneTotal = 0;
    state.habits.forEach(function (habit) {
      if (isDone(habit.id, todayKey)) doneToday += 1;
      var streaks = calcStreaks(state.completions[habit.id], todayKey);
      if (streaks.best > bestStreak) bestStreak = streaks.best;
      var weekDone = weekKeys.filter(function (k) { return isDone(habit.id, k); }).length;
      weekDoneTotal += weekDone;
      weekDoneCapped += Math.min(weekDone, habit.target);
      weekTargetTotal += habit.target;
    });

    var last7 = [];
    for (var d = 6; d >= 0; d--) {
      var day = addDays(today, -d);
      var key = dateKey(day);
      var count = state.habits.filter(function (h) { return isDone(h.id, key); }).length;
      last7.push({ date: day, key: key, count: count });
    }

    return {
      today: today, todayKey: todayKey, monday: monday, weekKeys: weekKeys,
      active: state.habits.length, doneToday: doneToday, bestStreak: bestStreak,
      todayPct: state.habits.length ? Math.round(doneToday / state.habits.length * 100) : 0,
      weekPct: weekTargetTotal ? Math.round(weekDoneCapped / weekTargetTotal * 100) : 0,
      weekDoneTotal: weekDoneTotal, weekTargetTotal: weekTargetTotal, last7: last7
    };
  }

  /* ----- Rendering ----- */

  function renderChips() {
    var cats = ["All"];
    state.habits.forEach(function (h) { if (cats.indexOf(h.category) === -1) cats.push(h.category); });
    if (cats.indexOf(activeCategory) === -1) activeCategory = "All";
    els.categoryChips.innerHTML = cats.map(function (cat) {
      return '<button type="button" class="chip" data-category="' + escapeHtml(cat) +
        '" aria-pressed="' + (cat === activeCategory) + '">' + escapeHtml(cat) + "</button>";
    }).join("");
  }

  function habitCard(habit, stats) {
    var color = colorOf(habit.color);
    var streaks = calcStreaks(state.completions[habit.id], stats.todayKey);
    var doneToday = isDone(habit.id, stats.todayKey);
    var weekDone = stats.weekKeys.filter(function (k) { return isDone(habit.id, k); }).length;
    var weekPct = Math.min(100, Math.round(weekDone / habit.target * 100));
    var dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    var daysHtml = stats.weekKeys.map(function (key, i) {
      var dayDate = addDays(stats.monday, i);
      var done = isDone(habit.id, key);
      var future = key > stats.todayKey;
      var label = dayNames[i] + " " + dayDate.getDate() + (done ? ", completed" : ", not completed") +
        (key === stats.todayKey ? " (today)" : "") + (future ? " (upcoming)" : "");
      return '<button type="button" class="day' + (done ? " done" : "") + (key === stats.todayKey ? " is-today" : "") +
        '" data-action="toggle-day" data-id="' + habit.id + '" data-date="' + key + '"' +
        ' aria-pressed="' + done + '" aria-label="' + escapeHtml(habit.name) + ", " + label + '"' +
        (future ? " disabled" : "") + "><span>" + dayNames[i] + "</span><b>" + dayDate.getDate() + "</b></button>";
    }).join("");

    var meta = [habit.category, habit.target + "× / week"];
    if (habit.reminder) meta.push("⏰ " + habit.reminder);
    meta.push("Best " + streaks.best + (streaks.best === 1 ? " day" : " days"));

    return '<article class="habit" style="--habit:' + color.value + ";--habit-soft:" + color.soft + ";--habit-ink:" + color.ink + '">' +
      '<div class="habit-top">' +
        '<div class="habit-icon" aria-hidden="true">' + escapeHtml(habit.icon) + "</div>" +
        '<div class="habit-head"><h3>' + escapeHtml(habit.name) + '</h3><p class="habit-meta">' + escapeHtml(meta.join(" · ")) + "</p></div>" +
        '<div class="streak" title="Current streak"><strong>🔥 ' + streaks.current + "</strong><span>day streak</span></div>" +
      "</div>" +
      '<button type="button" class="today-btn" data-action="toggle-day" data-id="' + habit.id + '" data-date="' + stats.todayKey +
        '" aria-pressed="' + doneToday + '">' + (doneToday ? "✓ Done today — tap to undo" : "Mark done today") + "</button>" +
      '<div class="week-grid" role="group" aria-label="This week for ' + escapeHtml(habit.name) + '">' + daysHtml + "</div>" +
      '<div class="habit-foot">' +
        '<div class="week-progress"><p>' + weekDone + " of " + habit.target + " target days this week</p>" +
        '<div class="bar" role="progressbar" aria-label="Weekly target progress for ' + escapeHtml(habit.name) +
        '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + weekPct + '"><span style="width:' + weekPct + '%"></span></div></div>' +
        '<div class="card-actions">' +
          '<button type="button" class="small-btn" data-action="edit" data-id="' + habit.id + '">Edit</button>' +
          '<button type="button" class="small-btn danger" data-action="delete" data-id="' + habit.id + '">Delete</button>' +
        "</div>" +
      "</div></article>";
  }

  function render() {
    var stats = computeStats();
    els.topDate.textContent = stats.today.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    els.statActive.textContent = stats.active;
    els.statDone.textContent = stats.doneToday + " / " + stats.active;
    els.statBest.innerHTML = stats.bestStreak + "<span> days</span>";
    els.statTodayPct.textContent = stats.todayPct + "%";

    var sunday = addDays(stats.monday, 6);
    var fmt = function (d) { return d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
    els.weekLabel.textContent = "Week of " + fmt(stats.monday) + " – " + fmt(sunday);

    renderChips();

    var query = searchText.trim().toLowerCase();
    var visible = state.habits.filter(function (h) {
      var inCategory = activeCategory === "All" || h.category === activeCategory;
      var inSearch = !query || h.name.toLowerCase().indexOf(query) !== -1 || h.category.toLowerCase().indexOf(query) !== -1;
      return inCategory && inSearch;
    });

    els.habitGrid.innerHTML = visible.map(function (h) { return habitCard(h, stats); }).join("");
    var isEmpty = visible.length === 0;
    els.emptyState.hidden = !isEmpty;
    if (isEmpty) {
      if (state.habits.length === 0) {
        els.emptyTitle.textContent = "No habits yet";
        els.emptyText.textContent = "Add your first habit and start a streak today.";
      } else {
        els.emptyTitle.textContent = "Nothing matches";
        els.emptyText.textContent = "Try a different search or category filter.";
      }
    }

    els.todayPctLabel.textContent = stats.todayPct + "%";
    els.todayBar.style.width = stats.todayPct + "%";
    els.todayBarWrap.setAttribute("aria-valuenow", stats.todayPct);
    els.todayNote.textContent = stats.active
      ? stats.doneToday + " of " + stats.active + " habits checked in today."
      : "Add a habit to start checking in.";
    els.weekPctLabel.textContent = stats.weekPct + "%";
    els.weekBar.style.width = stats.weekPct + "%";
    els.weekBarWrap.setAttribute("aria-valuenow", stats.weekPct);
    els.weekNote.textContent = stats.active
      ? stats.weekDoneTotal + " check-ins this week against " + stats.weekTargetTotal + " target days."
      : "Weekly progress appears here once you have habits.";

    drawChart(stats);
  }

  function drawChart(stats) {
    var canvas = els.weekChart;
    var dpr = window.devicePixelRatio || 1;
    var cssWidth = canvas.clientWidth || 320;
    var cssHeight = Math.round(cssWidth * 0.56);
    canvas.width = cssWidth * dpr;
    canvas.height = cssHeight * dpr;
    canvas.style.height = cssHeight + "px";
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    var data = stats.last7;
    var total = data.reduce(function (sum, d) { return sum + d.count; }, 0);
    els.chartTotal.textContent = total + (total === 1 ? " check-in" : " check-ins");
    canvas.setAttribute("aria-label", "Bar chart of habit completions per day for the last seven days: " +
      data.map(function (d) {
        return d.date.toLocaleDateString(undefined, { weekday: "long" }) + " " + d.count;
      }).join(", ") + ".");

    var max = Math.max(1, stats.active);
    var padTop = 24, padBottom = 26, padX = 8;
    var chartH = cssHeight - padTop - padBottom;
    var slot = (cssWidth - padX * 2) / data.length;
    var barW = Math.min(38, slot * 0.58);

    // Baseline + faint gridlines
    ctx.strokeStyle = "#ecdcc8";
    ctx.lineWidth = 1;
    [0, 0.5, 1].forEach(function (f) {
      var y = padTop + chartH * (1 - f);
      ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(cssWidth - padX, y); ctx.stroke();
    });

    data.forEach(function (d, i) {
      var h = Math.max(d.count ? 6 : 2, chartH * d.count / max);
      var x = padX + slot * i + (slot - barW) / 2;
      var y = padTop + chartH - h;
      var isToday = d.key === stats.todayKey;
      var grad = ctx.createLinearGradient(0, y, 0, y + h);
      if (isToday) { grad.addColorStop(0, "#f59e0b"); grad.addColorStop(1, "#d97706"); }
      else { grad.addColorStop(0, "#8b5cf6"); grad.addColorStop(1, "#6d28d9"); }
      ctx.fillStyle = d.count ? grad : "#e7dccb";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, barW, h, [7, 7, 2, 2]);
      else ctx.rect(x, y, barW, h);
      ctx.fill();

      ctx.fillStyle = "#2b183f";
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(d.count), x + barW / 2, y - 7);

      ctx.fillStyle = isToday ? "#b45309" : "#7a6a8a";
      ctx.font = (isToday ? "800 " : "600 ") + "12px system-ui, sans-serif";
      ctx.fillText(isToday ? "Today" : d.date.toLocaleDateString(undefined, { weekday: "short" }),
        x + barW / 2, cssHeight - 8);
    });
  }

  /* ----- Modal (add / edit) ----- */

  function renderSwatches() {
    els.swatches.innerHTML = COLORS.map(function (c) {
      return '<button type="button" class="swatch" data-color="' + c.id + '" style="background:' + c.value +
        '" aria-pressed="' + (c.id === selectedColor) + '" aria-label="' + c.label + ' colour"></button>';
    }).join("");
  }

  function openModal(habit) {
    lastFocused = document.activeElement;
    els.habitForm.reset();
    els.nameError.hidden = true;
    if (habit) {
      els.modalTitle.textContent = "Edit habit";
      els.modalSave.textContent = "Save changes";
      els.fieldId.value = habit.id;
      els.fieldName.value = habit.name;
      els.fieldCategory.value = habit.category;
      els.fieldTarget.value = String(habit.target);
      els.fieldIcon.value = habit.icon;
      els.fieldReminder.value = habit.reminder || "";
      selectedColor = habit.color;
    } else {
      els.modalTitle.textContent = "New habit";
      els.modalSave.textContent = "Add habit";
      els.fieldId.value = "";
      els.fieldTarget.value = "5";
      selectedColor = "violet";
    }
    renderSwatches();
    els.modalBackdrop.hidden = false;
    els.fieldName.focus();
  }

  function closeModal() {
    els.modalBackdrop.hidden = true;
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  els.habitForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var name = els.fieldName.value.trim();
    if (!name) {
      els.nameError.hidden = false;
      els.fieldName.focus();
      return;
    }
    var id = els.fieldId.value;
    var values = {
      name: name,
      category: els.fieldCategory.value,
      target: Number(els.fieldTarget.value),
      icon: els.fieldIcon.value,
      reminder: els.fieldReminder.value,
      color: selectedColor
    };
    if (id) {
      state.habits.forEach(function (h) {
        if (h.id === id) Object.assign(h, values);
      });
      showToast("“" + name + "” updated.");
    } else {
      var newId = "habit-" + Date.now().toString(36);
      state.habits.push(Object.assign({ id: newId, createdAt: dateKey(new Date()) }, values));
      state.completions[newId] = {};
      showToast("“" + name + "” added — check in today to start the streak.");
    }
    saveState();
    closeModal();
    render();
  });

  /* ----- Events ----- */

  document.getElementById("addBtn").addEventListener("click", function () { openModal(null); });
  document.getElementById("emptyAddBtn").addEventListener("click", function () { openModal(null); });
  document.getElementById("modalClose").addEventListener("click", closeModal);
  document.getElementById("modalCancel").addEventListener("click", closeModal);
  els.modalBackdrop.addEventListener("click", function (event) {
    if (event.target === els.modalBackdrop) closeModal();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !els.modalBackdrop.hidden) closeModal();
  });

  els.swatches.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-color]");
    if (!btn) return;
    selectedColor = btn.getAttribute("data-color");
    renderSwatches();
  });

  els.searchInput.addEventListener("input", function () {
    searchText = els.searchInput.value;
    render();
  });

  els.categoryChips.addEventListener("click", function (event) {
    var chip = event.target.closest("[data-category]");
    if (!chip) return;
    activeCategory = chip.getAttribute("data-category");
    render();
  });

  els.habitGrid.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-action]");
    if (!btn || btn.disabled) return;
    var id = btn.getAttribute("data-id");
    var action = btn.getAttribute("data-action");
    var habit = state.habits.filter(function (h) { return h.id === id; })[0];
    if (!habit) return;

    if (action === "toggle-day") {
      var key = btn.getAttribute("data-date");
      var wasDone = isDone(id, key);
      toggleDay(id, key);
      showToast(wasDone
        ? "Removed check-in for “" + habit.name + "”."
        : "✓ “" + habit.name + "” checked in. Nice work!");
    } else if (action === "edit") {
      openModal(habit);
    } else if (action === "delete") {
      if (window.confirm("Delete “" + habit.name + "” and its whole history? This cannot be undone.")) {
        state.habits = state.habits.filter(function (h) { return h.id !== id; });
        delete state.completions[id];
        saveState();
        render();
        showToast("“" + habit.name + "” deleted.");
      }
    }
  });

  document.getElementById("resetBtn").addEventListener("click", function () {
    if (window.confirm("Reset Streakly to the example demo habits? Your current habits and history will be replaced.")) {
      state = seedState();
      activeCategory = "All";
      searchText = "";
      els.searchInput.value = "";
      saveState();
      render();
      showToast("Demo data restored — 6 example habits loaded.");
    }
  });

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 150);
  });

  render();
}
