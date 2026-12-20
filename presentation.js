"use strict";

const presentation = document.querySelector("#presentation");
const panels = [...presentation.querySelectorAll(".presentation-panel")];
const panelNavigation = presentation.querySelector(".panel-nav");
const panelLinks = [...panelNavigation.querySelectorAll("a")];
const downloadButton = document.querySelector("#download");
const heroDownload = document.querySelector("#hero-download");
const dockDownload = document.querySelector("#dock-download");
const reducePresentationMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let activePanel = -1;

function panelFromHash() {
  const id = location.hash.slice(1);
  const section = document.getElementById(id)?.closest(".presentation-panel");
  const panel = panels.indexOf(section);
  return panel < 0 ? 0 : panel;
}

function showPanel(index, historyMethod) {
  if (index < 0 || index >= panels.length || index === activePanel) return;
  const focusedDownload = document.activeElement === downloadButton;
  const focusedPanel = !focusedDownload && panels[activePanel]?.contains(document.activeElement);
  const incoming = panels[index];
  const downloadSlot = incoming.id === "awal" ? heroDownload : dockDownload;
  const movesDownload = downloadButton.parentElement !== downloadSlot;
  const previousButton = movesDownload && activePanel !== -1 && !reducePresentationMotion.matches
    ? downloadButton.getBoundingClientRect() : null;
  presentation.dataset.direction = index < activePanel ? "backward" : "forward";
  activePanel = index;
  presentation.dataset.panel = incoming.id;

  panels.forEach((panel, position) => { panel.inert = position !== index; });
  if (movesDownload) {
    downloadButton.getAnimations().forEach((animation) => animation.cancel());
    dockDownload.hidden = downloadSlot !== dockDownload;
    downloadSlot.append(downloadButton);
    if (focusedDownload) downloadButton.focus({ preventScroll: true });
    if (previousButton) {
      const next = downloadButton.getBoundingClientRect();
      const x = previousButton.left + previousButton.width / 2 - next.left - next.width / 2;
      const y = previousButton.top + previousButton.height / 2 - next.top - next.height / 2;
      downloadButton.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "translate(0, 0)" }], {
        duration: 540,
        easing: "cubic-bezier(.24,.7,.26,1)",
      });
    }
  }
  panelLinks.forEach((link, position) => {
    if (position === index) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });

  if (historyMethod) history[historyMethod](null, "", "#" + incoming.id);
  if (focusedPanel) incoming.focus({ preventScroll: true });
}

function canScroll(panel, direction, top = panel.scrollTop) {
  return direction < 0 ? top > 2 : top + panel.clientHeight < panel.scrollHeight - 2;
}

let lastWheel = -Infinity;
let wheelTravel = 0;
let wheelAction;
window.addEventListener("wheel", (event) => {
  if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || event.target.closest?.("select:focus")) return;

  const time = performance.now();
  if (time - lastWheel > 165) {
    wheelTravel = 0;
    wheelAction = undefined;
  }
  lastWheel = time;

  const direction = Math.sign(event.deltaY);
  if (wheelAction !== "panel" && canScroll(panels[activePanel], direction)) {
    wheelAction = "content";
    return;
  }
  event.preventDefault();
  if (wheelAction) return;

  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
  wheelTravel += event.deltaY * unit;
  if (Math.abs(wheelTravel) < 26) return;
  wheelAction = "panel";
  showPanel(activePanel + Math.sign(wheelTravel), "replaceState");
}, { passive: false });

let swipe;
window.addEventListener("touchstart", (event) => {
  if (event.touches.length !== 1) {
    swipe = null;
    return;
  }
  const [{ clientX: x, clientY: y }] = event.touches;
  swipe = { x, y, panel: activePanel, top: panels[activePanel].scrollTop };
}, { passive: true });

window.addEventListener("touchend", (event) => {
  if (!swipe || event.touches.length || activePanel !== swipe.panel) return;
  const [{ clientX: x, clientY: y }] = event.changedTouches;
  const travel = swipe.y - y;
  const direction = Math.sign(travel);
  const startedAtEdge = !canScroll(panels[activePanel], direction, swipe.top);
  if (startedAtEdge && Math.abs(travel) > Math.max(48, Math.abs(swipe.x - x) * 1.4)) {
    showPanel(activePanel + direction, "replaceState");
  }
  swipe = null;
}, { passive: true });

window.addEventListener("touchcancel", () => { swipe = null; }, { passive: true });

window.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.("select, input, textarea, [contenteditable], .calendar-grid")) return;
  const direction = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[event.key];
  if (!direction || canScroll(panels[activePanel], direction)) return;
  event.preventDefault();
  if (!event.repeat) showPanel(activePanel + direction, "replaceState");
});

panelLinks.forEach((link, index) => {
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showPanel(index, "pushState");
  });
});

window.addEventListener("hashchange", () => showPanel(panelFromHash()));
showPanel(panelFromHash());
panelNavigation.hidden = false;
