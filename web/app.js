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
const calendarGrid = $("calendar-grid");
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

function trendFill(context) {
  const { chart } = context;
  if (!chart.chartArea) return "rgba(118, 71, 209, .12)";
  const gradient = chart.ctx.createLinearGradient(0, chart.chartArea.top, 0, chart.chartArea.bottom);
  gradient.addColorStop(0, "rgba(118, 71, 209, .28)");
  gradient.addColorStop(1, "rgba(118, 71, 209, .025)");
  return gradient;
}

function drawTrend(rows) {
  const monthly = monthSelect.value === "all";
  const view = monthly ? "monthly" : "daily";
  for (const button of $("trend-view").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
  $("trend-caption").textContent = monthly ? "Rata-rata dari ISPU maksimum harian" : "ISPU maksimum per hari";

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
  options.interaction = { intersect: false, mode: "nearest", axis: "x" };
  options.plugins.tooltip.displayColors = false;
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
      grid: { display: false },
      border: { color: "#E8E4F1" },
      ticks: {
        maxRotation: 0,
        autoSkipPadding: 14,
        maxTicksLimit: monthly ? 12 : 9,
        font: { size: 12, weight: 600 },
        callback(value) { return (monthly ? monthShort : shortDate).format(dateFromKey(this.getLabelForValue(value))); },
      },
    },
    y: {
      beginAtZero: true,
      suggestedMax: 100,
      grace: "8%",
      ticks: { maxTicksLimit: 5, precision: 0, font: { size: 12, weight: 600 } },
      border: { display: false },
      grid: { color: "#EFEDF5", drawTicks: false },
    },
  };

  drawChart("trend-chart", {
    type: "line",
    data: {
      labels: points.map(({ date }) => date),
      datasets: [{
        data: points.map(({ index }) => index),
        label: monthly ? "Rata-rata bulanan" : "ISPU maksimum harian",
        borderColor: "#683AB7",
        borderWidth: monthly ? 2.5 : 1.65,
        backgroundColor: trendFill,
        pointRadius: monthly ? 3.5 : 2.5,
        pointHoverRadius: 5,
        pointHitRadius: 9,
        pointBackgroundColor: "#7647D1",
        pointHoverBorderColor: "#fff",
        pointHoverBorderWidth: 2,
        fill: monthly,
        spanGaps: false,
      }],
    },
    options,
  });
}

function drawComparison(periodRows) {
  const stationSummaries = dataset.stations.map((station) => summary(
    periodRows.filter((row) => row.station === station.id),
  ));
  const categories = unhealthyKeys.map((key) => categoryByKey.get(key)).filter(
    (category) => category.key !== "BERBAHAYA" || stationSummaries.some(({ counts }) => counts[category.key] > 0),
  );
  $("comparison-legend").replaceChildren(...categories.map((category) => legendItem(category)));

  const options = chartOptions();
  options.indexAxis = "y";
  options.interaction = { mode: "index", axis: "y", intersect: false };
  options.scales = {
    x: {
      stacked: true,
      beginAtZero: true,
      suggestedMax: 5,
      border: { display: false },
      grid: { color: "#EFEDF5", drawTicks: false },
      ticks: { precision: 0, maxTicksLimit: 7, padding: 5 },
    },
    y: { stacked: true, grid: { display: false }, border: { display: false }, ticks: { padding: 8 } },
  };
  options.plugins.tooltip.callbacks = {
    label: (item) => " " + item.dataset.label + " · " + integer.format(item.parsed.x) + " hari",
    footer: (items) => "Total · " + integer.format(stationSummaries[items[0].dataIndex].unhealthy) + " hari",
  };
  options.onClick = (_event, elements) => {
    if (!elements.length) return;
    stationSelect.value = dataset.stations[elements[0].index].id;
    render();
  };
  options.onHover = (event, elements) => { event.native.target.style.cursor = elements.length ? "pointer" : ""; };

  $("comparison-chart").setAttribute("aria-label", dataset.stations.map(
    (station, index) => station.name + ": " + stationSummaries[index].unhealthy + " hari tidak sehat.",
  ).join(" "));
  drawChart("comparison-chart", {
    type: "bar",
    data: {
      labels: dataset.stations.map((station) => station.name),
      datasets: categories.map((category) => ({
        label: category.label,
        data: stationSummaries.map(({ counts }) => counts[category.key]),
        backgroundColor: category.color,
        borderRadius: 5,
        borderSkipped: false,
        maxBarThickness: 17,
      })),
    },
    options,
  });
}

function drawCategories(counts, total) {
  const present = CATEGORIES.filter((category) => counts[category.key] > 0);
  const options = chartOptions();
  options.cutout = "72%";
  options.plugins.tooltip.callbacks = {
    label: (item) => " " + item.label + " · " + integer.format(item.raw) + " hari",
  };
  $("total-days").textContent = integer.format(total);
  $("category-legend").replaceChildren(...present.map((category) => {
    const row = document.createElement("li");
    const percentage = document.createElement("strong");
    percentage.textContent = decimal.format(counts[category.key] / total * 100) + "%";
    percentage.title = integer.format(counts[category.key]) + " hari";
    row.append(legendItem(category), percentage);
    return row;
  }));

  drawChart("category-chart", {
    type: "doughnut",
    data: {
      labels: present.map(({ label }) => label),
      datasets: [{
        data: present.map(({ key }) => counts[key]),
        backgroundColor: present.map(({ color }) => color),
        borderColor: "#fff",
        borderWidth: 2,
        borderRadius: 5,
        hoverOffset: 4,
      }],
    },
    options,
  });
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

function render() {
  const station = dataset.stations.find(({ id }) => id === stationSelect.value);
  const month = monthSelect.value;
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
  drawTrend(selectedRows);
  drawComparison(periodRows);
  drawCategories(metrics.counts, selectedRows.length);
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

    Chart.defaults.font.family = '"Plus Jakarta Sans", system-ui, sans-serif';
    Chart.defaults.font.size = 11;
    Chart.defaults.color = "#625575";
    const visibleCategories = new Set(dataset.observations.map((row) => row.category));
    $("calendar-legend").replaceChildren(...CATEGORIES.filter(
      (category) => visibleCategories.has(category.key),
    ).map((category) => legendItem(category)));
    document.querySelectorAll("[data-ispu]").forEach((panel) => { panel.hidden = false; });
    if (document.fonts) await document.fonts.ready;
    render();
    $("load-status").hidden = true;
    $("download").disabled = false;
  } catch (error) {
    document.querySelectorAll("[data-ispu]").forEach((panel) => { panel.hidden = true; });
    $("load-status").classList.add("error");
    $("load-status").textContent = error.message + " Buka dashboard lewat server HTTP dan muat ulang.";
    console.error(error);
  }
}

stationSelect.addEventListener("change", render);
monthSelect.addEventListener("change", render);
$("trend-view").addEventListener("click", (event) => {
  const view = event.target.closest("button")?.dataset.view;
  if (!view || (view === "monthly") === (monthSelect.value === "all")) return;
  monthSelect.value = view === "monthly" ? "all" : (lastSelectedMonth ?? monthSelect.options[monthSelect.length - 1].value);
  render();
});
$("download").addEventListener("click", downloadSelection);
$("reset").addEventListener("click", () => {
  lastSelectedMonth = undefined;
  stationSelect.selectedIndex = 0;
  monthSelect.value = "all";
  render();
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
