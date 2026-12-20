"use strict";

const CATEGORIES = [
  { key: "BAIK", label: "Baik", color: "#51AD90" },
  { key: "SEDANG", label: "Sedang", color: "#E7BA55" },
  { key: "TIDAK SEHAT", label: "Tidak sehat", color: "#E47A71" },
  { key: "SANGAT TIDAK SEHAT", label: "Sangat tidak sehat", color: "#9664D1" },
  { key: "BERBAHAYA", label: "Berbahaya", color: "#835166" },
  { key: "TIDAK ADA DATA", label: "Tidak ada data", color: "#CCD1DF" },
];
const categoryByKey = new Map(CATEGORIES.map((category) => [category.key, category]));
const unhealthyKeys = ["TIDAK SEHAT", "SANGAT TIDAK SEHAT", "BERBAHAYA"];
const dayLength = 86_400_000;
const integer = new Intl.NumberFormat("id-ID");
const decimal = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
const longDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" });

const $ = (id) => document.getElementById(id);
const stationSelect = $("station");
const monthSelect = $("month");
const reduceChartMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const trendPresentation = $("presentation");
const syncFilterPickers = [];
const calendarGrid = $("calendar-grid");
const downloadButtons = document.querySelectorAll("[data-download]");
const charts = {};
let dataset;
let selectedRows = [];
let calendarButtons = [];
let lastSelectedMonth;

function dateFromKey(key) {
  return new Date(key + "T00:00:00Z");
}

function summary(rows) {
  const counts = Object.fromEntries(CATEGORIES.map(({ key }) => [key, 0]));
  let sum = 0;
  let readings = 0;

  for (const row of rows) {
    counts[row.category] += 1;
    if (usableIndex(row) !== null) {
      sum += row.ispu;
      readings += 1;
    }
  }

  return {
    counts,
    readings,
    average: readings ? sum / readings : null,
    unhealthy: unhealthyKeys.reduce((total, key) => total + counts[key], 0),
  };
}

function usableIndex(row) {
  return row.category === "TIDAK ADA DATA" ? null : row.ispu;
}

function legendItem(category, className = "legend-item") {
  const item = document.createElement("span");
  item.className = className;
  const dot = document.createElement("i");
  dot.className = "legend-dot";
  dot.setAttribute("aria-hidden", "true");
  dot.style.setProperty("--dot", category.color);
  item.append(dot, category.label);
  return item;
}

function setMetricValues(metrics, total) {
  const good = metrics.counts.BAIK;
  $("average").textContent = metrics.average === null ? "–" : decimal.format(metrics.average);
  $("average-detail").textContent = "Dari " + integer.format(metrics.readings) + " pengukuran valid";
  $("unhealthy").textContent = integer.format(metrics.unhealthy);
  $("unhealthy-detail").textContent = "Tidak sehat atau lebih buruk";
  $("good").textContent = integer.format(good);
  $("good-detail").textContent = "Dari " + integer.format(total) + " hari pengamatan";
}

function chartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#352052",
        titleColor: "#fff",
        bodyColor: "#f7efff",
        padding: 10,
        cornerRadius: 8,
      },
    },
  };
}

function drawChart(name, config) {
  if (charts[name]) {
    charts[name].data = config.data;
    charts[name].options = config.options;
    charts[name].update();
    return;
  }
  charts[name] = new Chart($(name), config);
}

function monthlyBarFill(context) {
  const { chart } = context;
  if (!chart.chartArea) return "#8d62d4";
  const gradient = chart.ctx.createLinearGradient(0, chart.chartArea.top, 0, chart.chartArea.bottom);
  gradient.addColorStop(0, "#6a3cbb");
  gradient.addColorStop(1, "#b596e9");
  return gradient;
}

const dailyStems = {
  id: "dailyStems",
  beforeDatasetsDraw(chart) {
    const { ctx, chartArea } = chart;
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = "rgba(88, 48, 148, .68)";
    ctx.lineWidth = 2.2;
    for (const point of chart.getDatasetMeta(0).data) {
      if (point.skip) continue;
      ctx.moveTo(point.x, chartArea.bottom);
      ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
    ctx.restore();
  },
};

const trendTooltipShadow = {
  id: "trendTooltipShadow",
  beforeTooltipDraw(chart, { tooltip }) {
    const { x, y, width, height, opacity } = tooltip;
    if (!width || !height || typeof chart.ctx.roundRect !== "function") return;

    const { ctx } = chart;
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.shadowColor = "rgba(255, 255, 255, .35)";
    ctx.shadowBlur = 2;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, tooltip.options.cornerRadius);
    ctx.fill();
    ctx.restore();
  },
};

function drawTrend(rows, { animate = false, replay = false } = {}) {
  const monthly = monthSelect.value === "all";
  const view = monthly ? "monthly" : "daily";
  const trendChart = charts["trend-chart"];
  const playAnimation = animate && !reduceChartMotion.matches && trendPresentation.dataset.panel === "ringkasan";
  for (const button of $("trend-view").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
  $("trend-caption").textContent = monthly
    ? "Rata-rata dari ISPU maksimum harian. Pilih batang untuk melihat data harian."
    : "ISPU maksimum per hari";

  let points = rows.map((row) => ({ date: row.date, index: usableIndex(row), category: row.category }));
  if (monthly) {
    const months = new Map();
    for (const row of rows) {
      const key = row.date.slice(0, 7);
      if (!months.has(key)) months.set(key, []);
      const reading = usableIndex(row);
      if (reading !== null) months.get(key).push(reading);
    }
    points = [...months].map(([month, readings]) => ({
      date: month + "-01",
      index: readings.length ? readings.reduce((total, reading) => total + reading, 0) / readings.length : null,
      peak: readings.length ? Math.max(...readings) : null,
      count: readings.length,
    }));
  }

  const options = chartOptions();
  const canvas = $("trend-chart");
  canvas.style.cursor = "";
  canvas.getAnimations().forEach((animation) => animation.cancel());
  trendChart?.stop();
  if (playAnimation) {
    if (replay) trendChart?.reset();
    options.animation = { duration: 1150, easing: "easeOutCubic" };
  }
  options.interaction = { intersect: false, mode: "nearest", axis: "x" };
  if (monthly) {
    const hitOptions = { intersect: true, axis: "xy" };
    options.onHover = (event, _active, chart) => {
      const hits = chart.getElementsAtEventForMode(event, "nearest", hitOptions, false);
      canvas.style.cursor = hits.length ? "pointer" : "";
    };
    options.onClick = (event, _active, chart) => {
      const [bar] = chart.getElementsAtEventForMode(event, "nearest", hitOptions, false);
      if (!bar) return;
      const month = points[bar.index].date.slice(0, 7);
      // Switch datasets after Chart.js finishes handling this click.
      queueMicrotask(() => {
        if (monthSelect.value !== "all") return;
        monthSelect.value = month;
        render({ animateTrend: true });
      });
    };
  }
  options.plugins.dailyStems = monthly ? false : {};
  Object.assign(options.plugins.tooltip, {
    displayColors: false,
    backgroundColor: ({ chart, tooltip }) => {
      if (!Number.isFinite(tooltip?.y) || !tooltip.height) return "#5b2f9f";
      const gradient = chart.ctx.createLinearGradient(0, tooltip.y, 0, tooltip.y + tooltip.height);
      gradient.addColorStop(0, "#4d2588");
      gradient.addColorStop(1, "#763bb5");
      return gradient;
    },
    titleColor: "#fff",
    bodyColor: "#fff",
    borderColor: "rgba(255, 255, 255, .45)",
    borderWidth: .5,
    padding: 12,
    bodySpacing: 4,
    titleMarginBottom: 7,
  });
  options.plugins.tooltip.callbacks = {
    title: ([item]) => (monthly ? monthLabel : longDate).format(dateFromKey(item.label)),
    label: (item) => (monthly ? "Rata-rata ISPU " : "ISPU ") + decimal.format(item.parsed.y),
    afterLabel: (item) => {
      const point = points[item.dataIndex];
      return monthly ? ["Tertinggi: " + integer.format(point.peak), point.count + " hari dengan data"] : categoryByKey.get(point.category).label;
    },
  };
  options.scales = {
    x: {
      offset: true,
      grid: { display: false },
      border: { color: "#957cb2" },
      ticks: {
        maxRotation: 0,
        autoSkipPadding: 14,
        maxTicksLimit: monthly ? 12 : 9,
        color: "#3f2d58",
        font: { size: 12, weight: 750 },
        callback(value) { return (monthly ? monthShort : shortDate).format(dateFromKey(this.getLabelForValue(value))); },
      },
    },
    y: {
      beginAtZero: true,
      suggestedMax: 100,
      grace: "8%",
      ticks: { maxTicksLimit: 5, precision: 0, color: "#3f2d58", font: { size: 12, weight: 750 } },
      border: { display: false, dash: [3, 4] },
      grid: { color: "rgba(97, 68, 135, .28)", drawTicks: false },
    },
  };

  const marks = monthly ? {
    type: "bar",
    backgroundColor: monthlyBarFill,
    hoverBackgroundColor: "#6339b1",
    maxBarThickness: 38,
    borderRadius: 6,
  } : {
    type: "line",
    showLine: false,
    pointRadius: 4.3,
    pointHoverRadius: 6,
    pointHitRadius: 10,
    pointBackgroundColor: "#592aa3",
    pointBorderColor: "#fff",
    pointBorderWidth: 1.8,
  };
  drawChart("trend-chart", {
    type: "bar",
    plugins: [dailyStems, trendTooltipShadow],
    data: {
      labels: points.map(({ date }) => date),
      datasets: [{
        ...marks,
        data: points.map(({ index }) => index),
        label: monthly ? "Rata-rata bulanan" : "ISPU maksimum harian",
      }],
    },
    options,
  });
  if (playAnimation) {
    canvas.animate([{ opacity: .42, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], {
      duration: 900,
      easing: "ease-out",
    });
  }
}

function distributionSegments(categories, counts) {
  return categories.filter(({ key }) => counts[key] > 0).map(({ key, color }) => {
    const segment = document.createElement("span");
    segment.style.flexGrow = counts[key];
    segment.style.backgroundColor = color;
    return segment;
  });
}

function drawComparison(periodRows) {
  const reports = dataset.stations.map((station) => {
    const rows = periodRows.filter((row) => row.station === station.id);
    return { station, days: rows.length, ...summary(rows) };
  });
  const categories = unhealthyKeys.map((key) => categoryByKey.get(key)).filter(
    (category) => reports.some(({ counts }) => counts[category.key] > 0),
  );
  $("comparison-legend").replaceChildren(...categories.map((category) => legendItem(category)));
  const stationList = $("station-list");
  const focusedStation = stationList.contains(document.activeElement) ? document.activeElement.dataset.station : null;
  stationList.replaceChildren(...reports.map(({ station, counts, unhealthy, days }) => {
    const row = document.createElement("li");
    const button = document.createElement("button");
    const name = document.createElement("span");
    const figures = document.createElement("span");
    const percentage = document.createElement("strong");
    const track = document.createElement("span");
    const fill = document.createElement("span");
    const rate = days ? unhealthy / days * 100 : 0;
    button.type = "button";
    button.dataset.station = station.id;
    button.className = "station-row";
    button.setAttribute("aria-pressed", String(station.id === stationSelect.value));
    name.textContent = station.name;
    figures.className = "station-figures";
    percentage.textContent = days ? decimal.format(rate) + "%" : "–";
    figures.append(integer.format(unhealthy) + " hari ", percentage);
    track.className = "station-track";
    track.setAttribute("aria-hidden", "true");
    fill.style.width = rate + "%";
    fill.append(...distributionSegments(categories, counts));
    track.append(fill);
    const breakdown = categories.filter(({ key }) => counts[key] > 0).map(
      ({ key, label }) => label + " " + integer.format(counts[key]) + " hari",
    );
    if (breakdown.length) button.title = breakdown.join(" · ");
    button.append(name, figures, track);
    row.append(button);
    return row;
  }));
  if (focusedStation) {
    [...stationList.querySelectorAll("button")].find(({ dataset }) => dataset.station === focusedStation)?.focus({ preventScroll: true });
  }
}

function drawCategories(counts, total, animate = false) {
  const present = CATEGORIES.filter((category) => counts[category.key] > 0);
  $("total-days").textContent = integer.format(total);
  $("category-legend").replaceChildren(...present.map((category) => {
    const row = document.createElement("li");
    const days = document.createElement("span");
    const percentage = document.createElement("strong");
    days.textContent = integer.format(counts[category.key]) + " hari";
    percentage.textContent = decimal.format(counts[category.key] / total * 100) + "%";
    row.append(legendItem(category), days, percentage);
    return row;
  }));

  const options = chartOptions();
  options.cutout = "73%";
  if (animate && !reduceChartMotion.matches) {
    // Start each station's ring at zero instead of morphing the previous arcs.
    charts["category-chart"]?.destroy();
    delete charts["category-chart"];
    options.animation = { duration: 1150, easing: "easeInOutCubic", animateRotate: true, animateScale: false };
  }
  options.plugins.tooltip.callbacks = {
    label: (item) => item.label + " · " + integer.format(item.raw) + " hari",
  };
  drawChart("category-chart", {
    type: "doughnut",
    data: {
      labels: present.map(({ label }) => label),
      datasets: [{
        data: present.map(({ key }) => counts[key]),
        backgroundColor: present.map(({ color }) => color),
        borderWidth: 0,
        borderRadius: 4,
        spacing: 2,
        hoverOffset: 4,
      }],
    },
    options,
  });
}

function animateComparisonEntry() {
  if (reduceChartMotion.matches || !selectedRows.length) return;
  $("station-list").querySelectorAll(".station-track > span").forEach((bar, index) => {
    bar.getAnimations().forEach((animation) => animation.cancel());
    bar.animate([
      { transformOrigin: "left center", transform: "scaleX(0)" },
      { transformOrigin: "left center", transform: "scaleX(1)" },
    ], { duration: 840, delay: 140 + index * 70, easing: "ease-out", fill: "backwards" });
  });
  drawCategories(summary(selectedRows).counts, selectedRows.length, true);
}

function setCalendarDetail(button) {
  const current = calendarGrid.querySelector('[aria-pressed="true"]');
  if (current) {
    current.setAttribute("aria-pressed", "false");
    current.tabIndex = -1;
  }
  if (calendarButtons[0]) calendarButtons[0].tabIndex = -1;
  button.tabIndex = 0;
  button.setAttribute("aria-pressed", "true");
  $("calendar-selection").textContent = button.getAttribute("aria-label");
}

function animateCalendarEntry() {
  if (reduceChartMotion.matches || !calendarButtons.length) return;
  // Dates are laid out down each week before continuing to the next column.
  const interval = Math.min(24, 1500 / Math.max(1, calendarButtons.length - 1));
  calendarButtons.forEach((button, index) => {
    button.getAnimations().forEach((animation) => animation.cancel());
    button.animate([
      { opacity: 0, transform: "scale(.65)" },
      { opacity: 1, transform: "scale(1)" },
    ], { duration: 220, delay: 80 + index * interval, easing: "ease-out", fill: "backwards" });
  });
}

function drawCalendar(rows) {
  $("calendar-selection").textContent = "Pilih tanggal untuk melihat ISPU.";
  const dates = rows.map((row) => dateFromKey(row.date));
  const firstDay = dates[0].getTime();
  const lastDay = dates.at(-1).getTime();
  const leading = (dates[0].getUTCDay() + 6) % 7;
  const weeks = Math.ceil((leading + 1 + (lastDay - firstDay) / dayLength) / 7);
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const monthHeadings = document.createDocumentFragment();
  const cells = document.createDocumentFragment();
  calendarButtons = [];

  for (let index = 0; index < weeks * 7; index += 1) {
    const day = new Date(firstDay + (index - leading) * dayLength);
    const entry = byDate.get(day.toISOString().slice(0, 10));
    if (entry && (index === leading || day.getUTCDate() === 1)) {
      const label = document.createElement("span");
      label.textContent = monthShort.format(day);
      label.style.gridColumn = String(1 + Math.floor(index / 7));
      monthHeadings.append(label);
    }

    if (!entry) {
      const blank = document.createElement("span");
      blank.className = "calendar-pad";
      blank.setAttribute("aria-hidden", "true");
      cells.append(blank);
      continue;
    }

    const category = categoryByKey.get(entry.category);
    const numeric = usableIndex(entry);
    const detail = longDate.format(day) + " · " + category.label + (numeric === null ? "" : " · ISPU " + numeric);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "calendar-cell";
    button.title = detail;
    button.setAttribute("aria-label", detail);
    button.setAttribute("aria-pressed", "false");
    button.style.setProperty("--cell-color", category.color);
    button.dataset.index = String(calendarButtons.length);
    button.tabIndex = calendarButtons.length === 0 ? 0 : -1;
    calendarButtons.push(button);
    cells.append(button);
  }

  $("calendar-scroll").style.setProperty("--weeks", weeks);
  $("calendar-scroll").style.setProperty("--calendar-min", weeks > 12 ? "720px" : "0px");
  $("calendar-months").replaceChildren(monthHeadings);
  calendarGrid.replaceChildren(cells);
  $("calendar-scroll").scrollLeft = 0;
}

function setupFilterPicker(select) {
  const menu = document.createElement("div");
  if (typeof menu.showPopover !== "function") return;
  const nativeField = select.parentElement;
  const label = nativeField.querySelector("span");
  const trigger = document.createElement("button");
  const value = document.createElement("strong");
  menu.id = select.id + "-menu";
  menu.className = "filter-menu";
  menu.setAttribute("popover", "auto");
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-label", label.textContent);
  trigger.type = "button";
  trigger.id = select.id + "-trigger";
  trigger.className = "filter-picker";
  trigger.setAttribute("popovertarget", menu.id);
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.append(label.cloneNode(true), value);

  for (const option of select.options) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.value = option.value;
    button.setAttribute("role", "option");
    button.textContent = option.textContent;
    menu.append(button);
  }

  function syncSelection() {
    value.textContent = select.selectedOptions[0].textContent;
    for (const button of menu.children) {
      const selected = button.dataset.value === select.value;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
  }

  menu.addEventListener("beforetoggle", (event) => {
    if (event.newState !== "open") return;
    const anchor = trigger.getBoundingClientRect();
    const below = window.innerHeight - anchor.bottom - 16;
    const openUp = below < 240 && anchor.top > below;
    menu.classList.toggle("opens-up", openUp);
    const width = Math.min(Math.max(anchor.width, 198), window.innerWidth - 24);
    menu.style.width = width + "px";
    menu.style.left = Math.min(anchor.left, window.innerWidth - width - 12) + "px";
    menu.style.top = openUp ? "auto" : (anchor.bottom + 6) + "px";
    menu.style.bottom = openUp ? (window.innerHeight - anchor.top + 6) + "px" : "auto";
    menu.style.maxHeight = Math.min(320, openUp ? anchor.top - 16 : below) + "px";
  });
  menu.addEventListener("toggle", (event) => {
    const open = event.newState === "open";
    trigger.setAttribute("aria-expanded", String(open));
    if (open) {
      syncSelection();
      menu.querySelector('[aria-selected="true"]')?.focus();
    }
  });
  menu.addEventListener("click", (event) => {
    const option = event.target.closest("[data-value]");
    if (!option) return;
    select.value = option.dataset.value;
    menu.hidePopover();
    trigger.focus({ preventScroll: true });
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  menu.addEventListener("keydown", (event) => {
    const options = [...menu.children];
    const index = options.indexOf(document.activeElement);
    const destination = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: options.length - 1 }[event.key];
    if (destination === undefined) return;
    event.preventDefault();
    const next = options[Math.max(0, Math.min(destination, options.length - 1))];
    options.forEach((option) => { option.tabIndex = option === next ? 0 : -1; });
    next.focus();
  });
  trigger.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" || menu.matches(":popover-open")) return;
    event.preventDefault();
    menu.showPopover();
  });
  nativeField.after(trigger, menu);
  nativeField.hidden = true;
  syncFilterPickers.push(syncSelection);
}

function render({ animateTrend = false, animateCategory = false } = {}) {
  const station = dataset.stations.find(({ id }) => id === stationSelect.value);
  const month = monthSelect.value;
  syncFilterPickers.forEach((sync) => sync());
  if (month !== "all") lastSelectedMonth = month;
  const periodRows = month === "all" ? dataset.observations : dataset.observations.filter(
    (row) => row.date.startsWith(month),
  );
  selectedRows = periodRows.filter((row) => row.station === station.id);
  const metrics = summary(selectedRows);
  const title = station.name + " · " + (
    month === "all" ? "Seluruh periode" : monthLabel.format(dateFromKey(month + "-01"))
  );
  setMetricValues(metrics, selectedRows.length);
  $("trend-period").textContent = title;
  $("category-station").textContent = title;
  $("comparison-period").textContent = month === "all" ? "Seluruh periode" : monthLabel.format(dateFromKey(month + "-01"));
  $("calendar-period").textContent = title;
  drawTrend(selectedRows, { animate: animateTrend });
  drawComparison(periodRows);
  drawCategories(metrics.counts, selectedRows.length, animateCategory);
  drawCalendar(selectedRows);
}

function downloadSelection() {
  const station = dataset.stations.find(({ id }) => id === stationSelect.value);
  const header = "tanggal,kode_stasiun,stasiun,ispu_max,kategori";
  const rows = selectedRows.map(
    ({ date, ispu, category }) => [date, station.id, station.name, ispu ?? "", category].join(","),
  );
  const url = URL.createObjectURL(new Blob(["\uFEFF" + [header, ...rows].join("\r\n")], {
    type: "text/csv;charset=utf-8",
  }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "ispu-jakarta-" + station.id.toLowerCase() + "-" + monthSelect.value + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function start() {
  try {
    if (typeof Chart !== "function") throw new Error("Chart.js gagal dimuat.");
    const response = await fetch("data/ispu_jakarta_2023.json");
    if (!response.ok) throw new Error("Dataset tidak dapat diakses.");
    dataset = await response.json();
    if (!dataset.observations?.length || !dataset.stations?.length) throw new Error("Dataset kosong.");

    for (const station of dataset.stations) {
      stationSelect.add(new Option(station.name, station.id));
    }
    monthSelect.add(new Option("Semua bulan", "all"));
    const months = new Set(dataset.observations.map((row) => row.date.slice(0, 7)));
    for (const month of [...months].sort()) {
      monthSelect.add(new Option(monthLabel.format(dateFromKey(month + "-01")), month));
    }
    [stationSelect, monthSelect].forEach(setupFilterPicker);

    Chart.defaults.font.family = '"Plus Jakarta Sans", system-ui, sans-serif';
    Chart.defaults.font.size = 11;
    Chart.defaults.color = "#625575";
    const visibleCategories = new Set(dataset.observations.map((row) => row.category));
    $("calendar-legend").replaceChildren(...CATEGORIES.filter(
      (category) => visibleCategories.has(category.key),
    ).map((category) => legendItem(category)));
    document.querySelectorAll("[data-ispu]").forEach((panel) => { panel.hidden = false; });
    if (document.fonts) await document.fonts.ready;
    render({ animateTrend: true });
    if (trendPresentation.dataset.panel === "perbandingan") animateComparisonEntry();
    if (trendPresentation.dataset.panel === "kalender") animateCalendarEntry();
    $("load-status").hidden = true;
    downloadButtons.forEach((button) => { button.disabled = false; });
  } catch (error) {
    document.querySelectorAll("[data-ispu]").forEach((panel) => { panel.hidden = true; });
    $("load-status").classList.add("error");
    $("load-status").textContent = error.message + " Buka dashboard lewat server HTTP dan muat ulang.";
    console.error(error);
  }
}

trendPresentation.addEventListener("panelchange", (event) => {
  if (event.detail.from === "awal" && event.detail.to === "ringkasan" && charts["trend-chart"]) {
    drawTrend(selectedRows, { animate: true, replay: true });
  }
  if (event.detail.to === "perbandingan") animateComparisonEntry();
  if (event.detail.to === "kalender") animateCalendarEntry();
});
stationSelect.addEventListener("change", () => render({ animateTrend: true }));
monthSelect.addEventListener("change", () => render({ animateTrend: true }));
$("station-list").addEventListener("click", (event) => {
  const station = event.target.closest("[data-station]")?.dataset.station;
  if (!station) return;
  if (station === stationSelect.value) {
    drawCategories(summary(selectedRows).counts, selectedRows.length, true);
    return;
  }
  stationSelect.value = station;
  render({ animateCategory: true });
});
$("trend-view").addEventListener("click", (event) => {
  const view = event.target.closest("button")?.dataset.view;
  if (!view || (view === "monthly") === (monthSelect.value === "all")) return;
  monthSelect.value = view === "monthly" ? "all" : (lastSelectedMonth ?? monthSelect.options[monthSelect.length - 1].value);
  render({ animateTrend: true });
});
downloadButtons.forEach((button) => button.addEventListener("click", downloadSelection));
$("reset").addEventListener("click", () => {
  lastSelectedMonth = undefined;
  stationSelect.selectedIndex = 0;
  monthSelect.value = "all";
  render({ animateTrend: true });
});
calendarGrid.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button) setCalendarDetail(button);
});
calendarGrid.addEventListener("keydown", (event) => {
  const offsets = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };
  const offset = offsets[event.key];
  const index = Number(event.target.dataset.index);
  if (offset === undefined || !Number.isInteger(index)) return;
  event.preventDefault();
  const next = calendarButtons[index + offset];
  if (next) {
    setCalendarDetail(next);
    next.focus();
  }
});
start();
