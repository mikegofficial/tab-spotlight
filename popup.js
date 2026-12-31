const searchInput = document.getElementById("searchInput");
const shortcutHintBtn = document.getElementById("shortcutHint");
const tabListEl = document.getElementById("tabList");
const actionsMenuEl = document.getElementById("actionsMenu");
const actionsBtn = document.getElementById("actionsBtn");
const tabCountEl = document.getElementById("tabCount");
const dupAllCountEl = document.getElementById("dupAllCount");
const dupWinCountEl = document.getElementById("dupWinCount");
const muteLabelEl = document.getElementById("muteLabel");

const FALLBACK_COLORS = [
  "#4f46e5", "#0ea5e9", "#10b981", "#f59e0b",
  "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"
];

let allTabs = [];
let currentWindowId = null;
let allDupIds = new Set();
let winDupIds = new Set();
let currentItems = [];
let selectedIdx = -1; // -1 when search is empty so ↓ lands directly on index 0
let menuOpen = false;
let menuFocusedIdx = 0;

function normalizeUrl(raw) {
  if (!raw) return "";
  try {
    const u = new URL(raw);
    u.hash = "";
    let pathname = u.pathname;
    if (pathname.length > 1 && pathname.endsWith("/")) {
      pathname = pathname.slice(0, -1);
    }
    return u.origin + pathname + u.search;
  } catch {
    return raw.split("#")[0].replace(/\/$/, "");
  }
}

function getDomain(raw) {
  if (!raw) return "";
  try {
    const u = new URL(raw);
    if (u.protocol === "chrome:" || u.protocol === "chrome-extension:") {
      return `${u.protocol}//${u.hostname}`;
    }
    return u.hostname.replace(/^www\./, "");
  } catch {
    return raw;
  }
}

function colorForDomain(domain) {
  let hash = 0;
  for (let i = 0; i < domain.length; i++) {
    hash = (hash * 31 + domain.charCodeAt(i)) | 0;
  }
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

function computeDuplicateIds(tabs) {
  const groups = new Map();
  for (const tab of tabs) {
    const raw = tab.url || tab.pendingUrl || "";
    const key = normalizeUrl(raw);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tab);
  }
  const dupIds = new Set();
  for (const list of groups.values()) {
    if (list.length <= 1) continue;
    const sorted = [...list].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      const accessDiff = (b.lastAccessed || 0) - (a.lastAccessed || 0);
      if (accessDiff !== 0) return accessDiff;
      return (b.id || 0) - (a.id || 0);
    });
    for (let i = 1; i < sorted.length; i++) {
      dupIds.add(sorted[i].id);
    }
  }
  return dupIds;
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function fuzzyMatch(text, query) {
  const safeText = text || "";
  if (!query) {
    return { matched: true, html: escapeHtml(safeText), score: 0 };
  }
  const t = safeText.toLowerCase();
  const q = query.toLowerCase();
  let qi = 0;
  let score = 0;
  let consecutive = 0;
  let html = "";

  for (let i = 0; i < safeText.length; i++) {
    if (qi < q.length && t[i] === q[qi]) {
      html += `<mark>${escapeHtml(safeText[i])}</mark>`;
      consecutive++;
      const boundary =
        i === 0 ||
        safeText[i - 1] === " " ||
        safeText[i - 1] === "/" ||
        safeText[i - 1] === "-" ||
        safeText[i - 1] === ".";
      score += 1 + consecutive * 2 + (boundary ? 3 : 0);
      qi++;
    } else {
      html += escapeHtml(safeText[i]);
      consecutive = 0;
    }
  }

  if (qi < q.length) {
    return { matched: false, html: escapeHtml(safeText), score: -1 };
  }
  return { matched: true, html, score };
}

function getTargetTab() {
  const entry = currentItems[selectedIdx];
  if (entry && entry.type === "tab") {
    return entry.tab;
  }
  return (
    allTabs.find((t) => t.windowId === currentWindowId && t.active) ||
    allTabs[0] ||
    null
  );
}

function createFaviconEl(tab, domain) {
  const url = tab.favIconUrl;
  const fallbackLetter = (domain || tab.title || "?").charAt(0).toUpperCase();
  const fallbackBg = colorForDomain(domain || tab.title || "tab");

  const makeFallback = () => {
    const div = document.createElement("div");
    div.className = "favicon-fallback";
    div.style.background = fallbackBg;
    div.textContent = fallbackLetter;
    return div;
  };

  if (url && (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:"))) {
    const img = document.createElement("img");
    img.className = "favicon-img";
    img.src = url;
    img.alt = "";
    img.addEventListener("error", () => {
      img.replaceWith(makeFallback());
    }, { once: true });
    return img;
  }
  return makeFallback();
}

function updateMenuState() {
  dupAllCountEl.textContent = String(allDupIds.size);
  dupAllCountEl.classList.toggle("zero", allDupIds.size === 0);

  dupWinCountEl.textContent = String(winDupIds.size);
  dupWinCountEl.classList.toggle("zero", winDupIds.size === 0);

  const target = getTargetTab();
  const allBtn = actionsMenuEl.querySelector('[data-action="close-dups-all"]');
  const winBtn = actionsMenuEl.querySelector('[data-action="close-dups-window"]');
  const closeBtn = actionsMenuEl.querySelector('[data-action="close-highlighted"]');
  const copyBtn = actionsMenuEl.querySelector('[data-action="copy-url"]');
  const muteBtn = actionsMenuEl.querySelector('[data-action="toggle-mute"]');

  allBtn.disabled = allDupIds.size === 0;
  winBtn.disabled = winDupIds.size === 0;
  closeBtn.disabled = !target;
  copyBtn.disabled = !target || !(target.url || target.pendingUrl);
  muteBtn.disabled = !target;

  if (target) {
    const isMuted = Boolean(target.mutedInfo && target.mutedInfo.muted);
    muteLabelEl.textContent = isMuted ? "Unmute tab" : "Mute tab";
  } else {
    muteLabelEl.textContent = "Mute / Unmute tab";
  }
}

function getEnabledMenuItems() {
  return Array.from(actionsMenuEl.querySelectorAll(".menu-item:not(:disabled)"));
}

function updateMenuFocus() {
  const items = actionsMenuEl.querySelectorAll(".menu-item");
  items.forEach((el) => el.classList.remove("focused"));
  const enabled = getEnabledMenuItems();
  if (enabled.length === 0) return;
  if (menuFocusedIdx >= enabled.length) menuFocusedIdx = 0;
  if (menuFocusedIdx < 0) menuFocusedIdx = enabled.length - 1;
  enabled[menuFocusedIdx].classList.add("focused");
}

function setMenuOpen(open) {
  menuOpen = open;
  if (open) {
    updateMenuState();
    menuFocusedIdx = 0;
    updateMenuFocus();
  }
  actionsMenuEl.classList.toggle("open", open);
  actionsBtn.setAttribute("aria-expanded", String(open));
  if (!open) {
    searchInput.focus();
  }
}

function render(query) {
  const trimmed = query.trim();
  const showQuickAction = !trimmed && allDupIds.size > 0;

  const filtered = allTabs
    .map((tab) => {
      const title = tab.title || tab.url || "Untitled";
      const url = tab.url || tab.pendingUrl || "";
      const domain = getDomain(url);
      const tm = fuzzyMatch(title, trimmed);
      const um = fuzzyMatch(url, trimmed);
      const dm = fuzzyMatch(domain, trimmed);
      const matched = !trimmed || tm.matched || um.matched;
      const score = Math.max(tm.score, um.score * 0.7);
      return { tab, title, url, domain, tm, dm, matched, score };
    })
    .filter((x) => x.matched);

  if (trimmed) {
    filtered.sort((a, b) => b.score - a.score);
  } else {
    filtered.sort((a, b) => {
      const aCur = a.tab.windowId === currentWindowId;
      const bCur = b.tab.windowId === currentWindowId;
      if (aCur !== bCur) return aCur ? -1 : 1;
      return (b.tab.lastAccessed || 0) - (a.tab.lastAccessed || 0);
    });
  }

  currentItems = [];
  if (showQuickAction) {
    currentItems.push({ type: "close-dups" });
  }
  for (const item of filtered) {
    currentItems.push({ type: "tab", ...item });
  }

  if (selectedIdx >= currentItems.length) {
    selectedIdx = Math.max(0, currentItems.length - 1);
  }

  tabCountEl.textContent = `${filtered.length} tab${filtered.length === 1 ? "" : "s"}`;

  tabListEl.innerHTML = "";

  if (!showQuickAction && filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = trimmed
      ? `No open tabs match “${trimmed}”`
      : "No open tabs found";
    tabListEl.appendChild(empty);
    return;
  }

  let navIdx = 0;

  if (showQuickAction) {
    const label = document.createElement("div");
    label.className = "group-label";
    label.innerHTML = "<span>Quick Actions</span><span>↓ then ↵</span>";
    tabListEl.appendChild(label);

    const row = document.createElement("div");
    row.className = "quick-action-row" + (navIdx === selectedIdx ? " selected" : "");
    row.dataset.idx = String(navIdx);
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", String(navIdx === selectedIdx));

    const icon = document.createElement("div");
    icon.className = "quick-action-icon";
    icon.textContent = "×";

    const titleWrap = document.createElement("div");
    titleWrap.className = "quick-action-title";
    titleWrap.textContent = "Close duplicate tabs";

    const sub = document.createElement("span");
    sub.className = "quick-action-sub";
    sub.textContent = `${allDupIds.size} found across windows`;
    titleWrap.appendChild(sub);

    const kbd = document.createElement("kbd");
    kbd.className = "kbd";
    kbd.textContent = "↵";

    row.append(icon, titleWrap, kbd);
    row.addEventListener("click", () => {
      selectedIdx = 0;
      activateSelected();
    });
    tabListEl.appendChild(row);
    navIdx++;
  }

  let lastGroup = null;
  for (const item of filtered) {
    if (!trimmed) {
      const group =
        item.tab.windowId === currentWindowId ? "Current Window" : "Other Windows";
      if (group !== lastGroup) {
        const label = document.createElement("div");
        label.className = "group-label";
        label.innerHTML = `<span>${group}</span>`;
        tabListEl.appendChild(label);
        lastGroup = group;
      }
    }

    const rowIdx = navIdx;
    const isSelected = rowIdx === selectedIdx;
    const row = document.createElement("div");
    row.className = "tab-row" + (isSelected ? " selected" : "");
    row.dataset.idx = String(rowIdx);
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", String(isSelected));

    const fav = createFaviconEl(item.tab, item.domain);

    const body = document.createElement("div");
    body.className = "row-body";

    const titleEl = document.createElement("div");
    titleEl.className = "row-title";
    titleEl.innerHTML = item.tm.html;

    const domainEl = document.createElement("div");
    domainEl.className = "row-domain";
    domainEl.innerHTML = item.dm.html;

    body.append(titleEl, domainEl);
    row.append(fav, body);

    row.addEventListener("click", () => {
      selectedIdx = rowIdx;
      activateSelected();
    });

    tabListEl.appendChild(row);
    navIdx++;
  }

  const selectedEl = tabListEl.querySelector(".selected");
  if (selectedEl) {
    selectedEl.scrollIntoView({ block: "nearest" });
  }
}

async function closeDuplicates(dupIdSet) {
  if (dupIdSet.size === 0) return;
  await chrome.tabs.remove(Array.from(dupIdSet));
  window.close();
}

async function switchToTab(tab) {
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
  window.close();
}

async function activateSelected() {
  const entry = currentItems[selectedIdx];
  if (!entry) return;
  if (entry.type === "close-dups") {
    await closeDuplicates(allDupIds);
  } else {
    await switchToTab(entry.tab);
  }
}

async function runAction(action) {
  const target = getTargetTab();
  switch (action) {
    case "close-dups-all":
      await closeDuplicates(allDupIds);
      break;
    case "close-dups-window":
      await closeDuplicates(winDupIds);
      break;
    case "close-highlighted":
      if (target) {
        await chrome.tabs.remove(target.id);
        window.close();
      }
      break;
    case "copy-url":
      if (target) {
        const url = target.url || target.pendingUrl || "";
        if (url) {
          try {
            await navigator.clipboard.writeText(url);
          } catch {
            const ta = document.createElement("textarea");
            ta.value = url;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
          }
        }
        window.close();
      }
      break;
    case "toggle-mute":
      if (target) {
        const isMuted = Boolean(target.mutedInfo && target.mutedInfo.muted);
        await chrome.tabs.update(target.id, { muted: !isMuted });
        window.close();
      }
      break;
  }
}

actionsBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  setMenuOpen(!menuOpen);
});

shortcutHintBtn.addEventListener("click", () => {
  const ua = navigator.userAgent;
  if (ua.includes("Firefox")) {
    shortcutHintBtn.textContent = "about:addons → Shortcuts";
    shortcutHintBtn.title = "Open about:addons → gear icon → Manage Extension Shortcuts";
    return;
  }
  const shortcutsUrl = ua.includes("Edg/")
    ? "edge://extensions/shortcuts"
    : "chrome://extensions/shortcuts";
  chrome.tabs.create({ url: shortcutsUrl });
  window.close();
});

actionsMenuEl.querySelectorAll(".menu-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.disabled) return;
    runAction(btn.dataset.action);
  });
});

document.addEventListener("click", (e) => {
  if (menuOpen && !e.target.closest("#actionsMenu") && !e.target.closest("#actionsBtn")) {
    setMenuOpen(false);
  }
});

searchInput.addEventListener("input", () => {
  selectedIdx = searchInput.value.trim() ? 0 : -1;
  render(searchInput.value);
});

document.addEventListener("keydown", (e) => {
  if (menuOpen) {
    const enabled = getEnabledMenuItems();
    if (e.key === "ArrowDown") {
      e.preventDefault();
      menuFocusedIdx++;
      updateMenuFocus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      menuFocusedIdx--;
      updateMenuFocus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (enabled[menuFocusedIdx]) {
        runAction(enabled[menuFocusedIdx].dataset.action);
      }
    } else if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      setMenuOpen(false);
    }
    return;
  }

  if (e.key === "ArrowDown") {
    e.preventDefault();
    if (currentItems.length > 0) {
      selectedIdx = Math.min(currentItems.length - 1, selectedIdx + 1);
      render(searchInput.value);
    }
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    const minIdx = searchInput.value.trim() ? 0 : -1;
    selectedIdx = Math.max(minIdx, selectedIdx - 1);
    render(searchInput.value);
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (selectedIdx === -1 && searchInput.value.trim() && currentItems.length > 0) {
      selectedIdx = 0;
    }
    activateSelected();
  } else if (e.key === "Tab" || (e.ctrlKey && e.key.toLowerCase() === "e")) {
    e.preventDefault();
    setMenuOpen(true);
  } else if (e.key === "Escape") {
    window.close();
  }
});

async function init() {
  const [tabs, currentWin, commands] = await Promise.all([
    chrome.tabs.query({}),
    chrome.windows.getCurrent(),
    chrome.commands.getAll()
  ]);
  const execCmd = commands.find((c) => c.name === "_execute_action");
  if (execCmd && execCmd.shortcut) {
    shortcutHintBtn.textContent = execCmd.shortcut;
  } else {
    shortcutHintBtn.textContent = "Set shortcut";
  }
  allTabs = tabs;
  currentWindowId = currentWin.id;
  allDupIds = computeDuplicateIds(allTabs);
  winDupIds = computeDuplicateIds(
    allTabs.filter((t) => t.windowId === currentWindowId)
  );
  updateMenuState();
  render("");
  searchInput.focus();
}

init();
