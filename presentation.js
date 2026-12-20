"use strict";

const presentation = document.querySelector("#presentation");
const panels = [...presentation.querySelectorAll(".presentation-panel")];
const sectionNav = presentation.querySelector(".section-nav");
const sectionLinks = [...sectionNav.querySelectorAll("a")];
let activePanel = -1;

// The lens reveals white text only where it passes over the real links.
const navLens = document.createElement("span");
navLens.className = "nav-lens";
navLens.setAttribute("aria-hidden", "true");
for (const link of sectionLinks) {
  const label = document.createElement("span");
  label.textContent = link.textContent;
  navLens.append(label);
}
sectionNav.append(navLens);

function positionNavLens(animate = false) {
  const selected = sectionNav.querySelector("[aria-current]").getBoundingClientRect();
  const first = sectionLinks[0].getBoundingClientRect();
  const last = sectionLinks.at(-1).getBoundingClientRect();
  navLens.classList.toggle("is-sliding", animate);
  navLens.style.setProperty("--lens-left", (selected.left - first.left) + "px");
  navLens.style.setProperty("--lens-right", (last.right - selected.right) + "px");
}

function panelFromHash() {
  const id = location.hash.slice(1);
  const section = document.getElementById(id)?.closest(".presentation-panel");
  const panel = panels.indexOf(section);
  return panel < 0 ? 0 : panel;
}

function showPanel(index, historyMethod) {
  if (index < 0 || index >= panels.length || index === activePanel) return;
  const previousId = presentation.dataset.panel;
  const focusedPanel = panels[activePanel]?.contains(document.activeElement);
  const incoming = panels[index];
  const returningFromDownload = incoming.id === "awal" && document.activeElement.matches(".header-download");
  if (typeof HTMLElement.prototype.hidePopover === "function") {
    document.querySelector(".filter-menu:popover-open")?.hidePopover();
  }
  presentation.dataset.direction = index < activePanel ? "backward" : "forward";
  activePanel = index;
  presentation.dataset.panel = incoming.id;

  panels.forEach((panel, position) => { panel.inert = position !== index; });
  sectionLinks.forEach((link) => {
    if (link.hash === "#" + incoming.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  positionNavLens(Boolean(previousId));

  if (historyMethod) history[historyMethod](null, "", "#" + incoming.id);
  if (returningFromDownload) incoming.querySelector("[data-download]").focus({ preventScroll: true });
  else if (focusedPanel) incoming.focus({ preventScroll: true });
  presentation.dispatchEvent(new CustomEvent("panelchange", { detail: { from: previousId, to: incoming.id } }));
}

function canScroll(panel, direction, top = panel.scrollTop) {
  return direction < 0 ? top > 2 : top + panel.clientHeight < panel.scrollHeight - 2;
}

let lastWheel = -Infinity;
let wheelTravel = 0;
let wheelAction;
window.addEventListener("wheel", (event) => {
  if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || event.target.closest?.("select:focus, .filter-menu")) return;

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
  if (event.touches.length !== 1 || event.target.closest?.(".filter-menu")) {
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
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.("select, input, textarea, [contenteditable], .calendar-grid, .filter-picker, .filter-menu")) return;
  const direction = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[event.key];
  if (!direction || canScroll(panels[activePanel], direction)) return;
  event.preventDefault();
  if (!event.repeat) showPanel(activePanel + direction, "replaceState");
});

sectionLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    showPanel(panels.findIndex((panel) => "#" + panel.id === link.hash), "pushState");
  });
});

window.addEventListener("hashchange", () => showPanel(panelFromHash()));
showPanel(panelFromHash());

// Re-align without sliding on viewport changes and after the web font loads.
const navResize = new ResizeObserver(() => positionNavLens());
sectionLinks.forEach((link) => navResize.observe(link));
