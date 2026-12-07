"use strict";
const { app, BrowserWindow, ipcMain, Menu, shell, Tray, nativeImage, screen } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const koffi = require("koffi");
const scanner = require("./scanner.js");

const COLLAPSED = { width: 208, height: 66 };
const EXPANDED = { width: 440, height: 476 };
const DEFAULT_ANCHOR = { right: 24, bottom: 110 };
const USER_DATA_ROOT = process.env.APPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Roaming");
const DATA_DIR = app.isPackaged
  ? path.join(USER_DATA_ROOT, "QoderContextOverlay")
  : path.join(__dirname, "data");
const SETTINGS_PATH = path.join(DATA_DIR, "settings.json");
const LOG_PATH = path.join(DATA_DIR, "overlay.log");
const SNAPSHOT = process.argv.includes("--snapshot");
const FORCED_SESSION = (() => {
  const index = process.argv.indexOf("--active-session");
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : null;
})();
const APPDATA_ROOT = process.env.APPDATA || "";
const QODER_LOG_ROOTS = (() => {
  const roots = [
    path.join(APPDATA_ROOT, "com.qoder.app.stable", "logs"),
    path.join(APPDATA_ROOT, "Qoder", "logs"),
  ];
  try {
    for (const name of fs.readdirSync(APPDATA_ROOT)) {
      if (!/^com\.qoder/i.test(name) && !/^Qoder/i.test(name)) continue;
      const logs = path.join(APPDATA_ROOT, name, "logs");
      if (fs.existsSync(logs)) roots.push(logs);
    }
  } catch {
    /* ignore */
  }
  return [...new Set(roots)];
})();

fs.mkdirSync(DATA_DIR, { recursive: true });
app.setPath("userData", DATA_DIR);

const user32 = koffi.load("user32.dll");
const RECT = koffi.struct("RECT", { left: "long", top: "long", right: "long", bottom: "long" });
const GetWindowRect = user32.func("bool __stdcall GetWindowRect(intptr_t hWnd, _Out_ RECT* lpRect)");
const IsWindow = user32.func("bool __stdcall IsWindow(intptr_t hWnd)");
const IsIconic = user32.func("bool __stdcall IsIconic(intptr_t hWnd)");
const FindWindowW = user32.func("intptr_t __stdcall FindWindowW(str16 lpClassName, str16 lpWindowName)");
const SetWindowLongPtrW = user32.func(
  "intptr_t __stdcall SetWindowLongPtrW(intptr_t hWnd, int nIndex, intptr_t dwNewLong)"
);
const GetWindowLongPtrW = user32.func("intptr_t __stdcall GetWindowLongPtrW(intptr_t hWnd, int nIndex)");
const GWLP_HWNDPARENT = -8;

let win = null;
let tray = null;
let expanded = false;
let lastData = null;
let pollBusy = false;
let quitting = false;
let qoderHwnd = null;
let qoderRect = null;
let attached = false;
let hiddenByUser = false;
let anchor = { ...DEFAULT_ANCHOR };
let lastPsFind = 0;
let activeSessionId = FORCED_SESSION;
let activeLogPath = null;
let activeLogOffset = 0;
let activeLogPartial = "";
let dragging = false;
let dragOffset = null;
let dragTimer = null;

function log(...parts) {
  try {
    const line = new Date().toISOString() + " " + parts.join(" ") + "\n";
    const stat = fs.existsSync(LOG_PATH) ? fs.statSync(LOG_PATH) : null;
    if (stat && stat.size > 512 * 1024) fs.writeFileSync(LOG_PATH, "");
    fs.appendFileSync(LOG_PATH, line);
  } catch {
    /* ignore */
  }
}

function findLatestRendererLog() {
  let best = null;
  for (const root of QODER_LOG_ROOTS) {
    let dirs = [];
    try {
      dirs = fs.readdirSync(root);
    } catch {
      continue;
    }
    for (const name of dirs) {
      const file = path.join(root, name, "renderer.log");
      try {
        const stat = fs.statSync(file);
        if (!best || stat.mtimeMs > best.mtimeMs) best = { path: file, size: stat.size, mtimeMs: stat.mtimeMs };
      } catch {
        /* not this run */
      }
    }
  }
  return best;
}

function readRange(file, start, end) {
  const length = end - start;
  if (length <= 0) return "";
  const fd = fs.openSync(file, "r");
  try {
    const buffer = Buffer.allocUnsafe(length);
    const read = fs.readSync(fd, buffer, 0, length, start);
    return buffer.subarray(0, read).toString("utf8");
  } finally {
    fs.closeSync(fd);
  }
}

function parseActiveSession(text) {
  let active = null;
  let fallback = null;
  for (const line of text.split("\n")) {
    if (!line.includes("visibility changed")) continue;
    const current = line.match(/"currentSessionId":"([0-9a-fA-F-]{36})"/);
    if (current) fallback = current[1];
    const changed = line.match(/"sessionId":"([0-9a-fA-F-]{36})"/);
    if (changed && current) active = current[1];
  }
  return active || fallback;
}

function resyncActiveSession(force) {
  if (FORCED_SESSION) {
    if (activeSessionId !== FORCED_SESSION) {
      activeSessionId = FORCED_SESSION;
      log("active session", activeSessionId);
      return true;
    }
    return false;
  }
  const info = findLatestRendererLog();
  if (!info) return false;
  if (!force && activeLogPath === info.path) return false;
  const start = Math.max(0, info.size - 1024 * 1024);
  const id = parseActiveSession(readRange(info.path, start, info.size));
  activeLogPath = info.path;
  activeLogOffset = info.size;
  activeLogPartial = "";
  if (id && id !== activeSessionId) {
    activeSessionId = id;
    log("active session", id);
    return true;
  }
  if (id && !activeSessionId) activeSessionId = id;
  return false;
}

function pollActiveSession() {
  if (FORCED_SESSION) return false;
  const info = findLatestRendererLog();
  if (!info) return false;
  if (info.path !== activeLogPath || info.size < activeLogOffset) {
    resyncActiveSession(true);
    return false;
  }
  if (info.size === activeLogOffset) return false;
  const chunk = readRange(activeLogPath, activeLogOffset, info.size);
  activeLogOffset = info.size;
  const text = activeLogPartial + chunk;
  const lastNewline = text.lastIndexOf("\n");
  if (lastNewline < 0) {
    activeLogPartial = text;
    return false;
  }
  activeLogPartial = text.slice(lastNewline + 1);
  const id = parseActiveSession(text.slice(0, lastNewline));
  if (id && id !== activeSessionId) {
    activeSessionId = id;
    log("active session", id);
    return true;
  }
  return false;
}

function refreshActive() {
  resyncActiveSession(true);
  refreshNow(true);
}

function loadSettings() {
  try {
    const saved = JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf8"));
    if (saved && saved.anchor && Number.isFinite(saved.anchor.right) && Number.isFinite(saved.anchor.bottom)) {
      anchor = { right: Math.max(0, saved.anchor.right), bottom: Math.max(0, saved.anchor.bottom) };
    }
  } catch {
    /* defaults */
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify({ anchor }, null, 2));
  } catch (error) {
    log("saveSettings failed", error.message);
  }
}

function findQoder() {
  try {
    const byTitle = FindWindowW(null, "Qoder");
    if (byTitle && IsWindow(byTitle)) return byTitle;
  } catch (error) {
    log("FindWindowW failed", error.message);
  }
  if (Date.now() - lastPsFind < 8000) return null;
  lastPsFind = Date.now();
  try {
    const output = execFileSync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        "$p=Get-Process Qoder -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1; if ($p) { [string]$p.MainWindowHandle }",
      ],
      { encoding: "utf8", windowsHide: true, timeout: 5000 }
    ).trim();
    if (!output) return null;
    const handle = BigInt(output);
    return IsWindow(handle) ? handle : null;
  } catch (error) {
    log("findQoder fallback failed", error.message);
    return null;
  }
}

function qoderBounds() {
  if (!qoderHwnd || !IsWindow(qoderHwnd)) return null;
  const rect = {};
  if (!GetWindowRect(qoderHwnd, rect)) return null;
  return rect;
}

function nativeOverlayHandle() {
  const buffer = win.getNativeWindowHandle();
  return process.arch === "x64" ? buffer.readBigUInt64LE(0) : BigInt(buffer.readUInt32LE(0));
}

function computeBounds(size) {
  const fallback = (() => {
    const display = screen.getPrimaryDisplay().workArea;
    return { left: display.x, top: display.y, right: display.x + display.width, bottom: display.y + display.height };
  })();
  const rect = qoderRect || {};
  const area =
    [rect.left, rect.top, rect.right, rect.bottom].every(Number.isFinite) ? rect : fallback;
  const rightOffset = Number.isFinite(anchor.right) ? anchor.right : DEFAULT_ANCHOR.right;
  const bottomOffset = Number.isFinite(anchor.bottom) ? anchor.bottom : DEFAULT_ANCHOR.bottom;
  const minX = area.left + 4;
  const maxX = area.right - size.width - 4;
  const minY = area.top + 4;
  const maxY = area.bottom - size.height - 4;
  let x = area.right - rightOffset - size.width;
  let y = area.bottom - bottomOffset - size.height;
  x = maxX >= minX ? Math.min(Math.max(x, minX), maxX) : area.left;
  y = maxY >= minY ? Math.min(Math.max(y, minY), maxY) : area.top;
  if (!Number.isFinite(x)) x = minX;
  if (!Number.isFinite(y)) y = minY;
  return { x: Math.round(x), y: Math.round(y), width: size.width, height: size.height };
}

function applyAnchor() {
  if (!win || win.isDestroyed()) return;
  const target = computeBounds(expanded ? EXPANDED : COLLAPSED);
  if (![target.x, target.y, target.width, target.height].every(Number.isFinite)) {
    log("invalid bounds", JSON.stringify(target));
    return;
  }
  const current = win.getBounds();
  if (current.x !== target.x || current.y !== target.y || current.width !== target.width || current.height !== target.height) {
    win.setBounds(target);
  }
}

function setExpanded(next) {
  if (!win || win.isDestroyed() || next === expanded) return;
  if (dragging) return;
  if (next && qoderRect) {
    const width = qoderRect.right - qoderRect.left;
    const height = qoderRect.bottom - qoderRect.top;
    if (width < EXPANDED.width + 30 || height < EXPANDED.height + 30) {
      log("qoder window too small to expand", width, height);
      return;
    }
  }
  expanded = next;
  win.webContents.send("state", { expanded: next });
  applyAnchor();
  log("expanded", String(next));
}

function createWindow() {
  if (win && !win.isDestroyed()) return win;
  const bounds = computeBounds(COLLAPSED);
  win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    skipTaskbar: true,
    focusable: true,
    hasShadow: false,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  win.loadFile(path.join(__dirname, "index.html"));

  win.webContents.on("did-finish-load", () => {
    log("renderer loaded");
    if (lastData && !win.isDestroyed()) win.webContents.send("data", lastData);
    refreshNow(false);
  });

  win.once("ready-to-show", () => {
    if (!win || win.isDestroyed()) return;
    if (attached && qoderHwnd && IsWindow(qoderHwnd) && !IsIconic(qoderHwnd) && !hiddenByUser) {
      applyAnchor();
      win.showInactive();
    }
  });

  win.on("closed", () => {
    log("window closed");
    win = null;
    expanded = false;
    attached = false;
    dragging = false;
    dragOffset = null;
    clearTimeout(dragTimer);
  });

  return win;
}

function attachToQoder() {
  if (!qoderHwnd || !IsWindow(qoderHwnd)) return false;
  const rect = qoderBounds();
  if (!rect) return false;
  qoderRect = rect;
  createWindow();
  if (!win || win.isDestroyed()) return false;

  let ownerBefore = 0;
  let ownerAfter = 0;
  try {
    const overlayHwnd = nativeOverlayHandle();
    ownerBefore = SetWindowLongPtrW(overlayHwnd, GWLP_HWNDPARENT, qoderHwnd);
    ownerAfter = GetWindowLongPtrW(overlayHwnd, GWLP_HWNDPARENT);
  } catch (error) {
    log("set owner failed", error.message);
  }

  attached = true;
  applyAnchor();
  if (!hiddenByUser && !IsIconic(qoderHwnd)) win.showInactive();
  updateTrayMenu();
  log(
    "attached",
    "qoder=" + String(qoderHwnd),
    "ownerBefore=" + String(ownerBefore),
    "ownerAfter=" + String(ownerAfter),
    "rect=" + JSON.stringify(rect),
    "bounds=" + JSON.stringify(win.getBounds())
  );
  resyncActiveSession(true);
  refreshNow(true);
  return true;
}

function detach(reason) {
  log("detached", reason || "");
  attached = false;
  qoderHwnd = null;
  qoderRect = null;
  if (win && !win.isDestroyed()) {
    try {
      win.destroy();
    } catch (error) {
      log("destroy failed", error.message);
    }
  }
  win = null;
  expanded = false;
  dragging = false;
  dragOffset = null;
  clearTimeout(dragTimer);
  updateTrayMenu();
}

function ensureAttached() {
  if (attached) {
    if (!qoderHwnd || !IsWindow(qoderHwnd)) detach("qoder lost");
    return;
  }
  if (!qoderHwnd || !IsWindow(qoderHwnd)) qoderHwnd = findQoder();
  if (qoderHwnd) attachToQoder();
}

function followQoder() {
  if (!attached) return;
  if (!qoderHwnd || !IsWindow(qoderHwnd)) {
    detach("qoder closed");
    return;
  }
  const rect = qoderBounds();
  if (!rect) return;
  qoderRect = rect;

  if (IsIconic(qoderHwnd)) {
    if (win && !win.isDestroyed() && win.isVisible()) win.hide();
    return;
  }
  if (!win || win.isDestroyed()) {
    attachToQoder();
    return;
  }
  if (hiddenByUser) {
    if (win.isVisible()) win.hide();
    return;
  }
  if (dragging) return;
  if (expanded) {
    const width = rect.right - rect.left;
    const height = rect.bottom - rect.top;
    if (width < EXPANDED.width + 30 || height < EXPANDED.height + 30) setExpanded(false);
  }
  applyAnchor();
  if (!win.isVisible()) win.showInactive();
}

function resetAnchor() {
  anchor = { ...DEFAULT_ANCHOR };
  saveSettings();
  applyAnchor();
}

function toggleHidden() {
  if (!attached) return;
  hiddenByUser = !hiddenByUser;
  if (win && !win.isDestroyed()) {
    if (hiddenByUser) win.hide();
    else {
      applyAnchor();
      win.showInactive();
    }
  }
  updateTrayMenu();
}

function autoStartEnabled() {
  try {
    return !!app.getLoginItemSettings({
      path: process.execPath,
      args: app.isPackaged ? [] : [__dirname],
    }).openAtLogin;
  } catch {
    return false;
  }
}

function setAutoStart(enabled) {
  try {
    app.setLoginItemSettings({
      openAtLogin: !!enabled,
      path: process.execPath,
      args: app.isPackaged ? [] : [__dirname],
    });
    log("autostart", enabled ? "on" : "off");
  } catch (error) {
    log("autostart failed", error.message);
  }
  updateTrayMenu();
}

function updateTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: hiddenByUser ? "แสดง Overlay" : "ซ่อน Overlay",
        enabled: attached,
        click: () => toggleHidden(),
      },
      {
        label: "เริ่มพร้อม Windows",
        type: "checkbox",
        checked: autoStartEnabled(),
        click: (item) => setAutoStart(item.checked),
      },
      { label: "รีเฟรชข้อมูล", click: () => refreshActive() },
      { type: "separator" },
      { label: "เปิดโฟลเดอร์แอป", click: () => shell.openPath(__dirname) },
      { type: "separator" },
      { label: "ออก", click: () => app.quit() },
    ])
  );
}

function makeFallbackIcon() {
  const size = 16;
  const buffer = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    buffer[i * 4] = 0x4d;
    buffer[i * 4 + 1] = 0x8d;
    buffer[i * 4 + 2] = 0xf6;
    buffer[i * 4 + 3] = 0xff;
  }
  return nativeImage.createFromBitmap(buffer, { width: size, height: size });
}

async function createTray() {
  try {
    let image = null;
    try {
      image = await app.getFileIcon(process.execPath, { size: "small" });
    } catch (error) {
      log("getFileIcon failed", error.message);
    }
    if (!image || image.isEmpty()) image = makeFallbackIcon();
    tray = new Tray(image);
    tray.setToolTip("Qoder Context Overlay");
    tray.on("click", () => {
      if (attached) toggleHidden();
    });
    updateTrayMenu();
    log("tray created");
  } catch (error) {
    log("tray failed", error.message);
  }
}

function refreshNow(forceGlobal) {
  if (pollBusy) return;
  pollBusy = true;
  try {
    const data = scanner.scanLatest({
      forceGlobal: !!forceGlobal,
      sessionId: activeSessionId || undefined,
    });
    lastData = data;
    if (win && !win.isDestroyed()) win.webContents.send("data", data);
  } catch (error) {
    log("scan failed", error && error.message ? error.message : String(error));
    if (win && !win.isDestroyed()) {
      win.webContents.send("data", { ok: false, error: "SCAN_FAILED", updatedAt: Date.now(), updatedLabel: "" });
    }
  } finally {
    pollBusy = false;
  }
}

function showOverlayMenu() {
  if (!win || win.isDestroyed()) return;
  const menu = Menu.buildFromTemplate([
    { label: "รีเฟรชข้อมูล", click: () => refreshActive() },
    { label: "รีเซ็ตตำแหน่ง", click: () => resetAnchor() },
    {
      label: hiddenByUser ? "แสดง Overlay" : "ซ่อน Overlay",
      click: () => toggleHidden(),
    },
    { type: "separator" },
    { label: "เปิดโฟลเดอร์แอป", click: () => shell.openPath(__dirname) },
    { type: "separator" },
    { label: "ออก", click: () => app.quit() },
  ]);
  menu.popup({ window: win });
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function capture(name) {
  const dir = path.join(__dirname, "snapshots");
  fs.mkdirSync(dir, { recursive: true });
  log("capture start", name);
  const image = await Promise.race([
    win.webContents.capturePage(),
    new Promise((_, reject) => setTimeout(() => reject(new Error("capture timeout")), 5000)),
  ]);
  const file = path.join(dir, name);
  fs.writeFileSync(file, image.toPNG());
  log("snapshot saved", file, image.getSize().width + "x" + image.getSize().height);
}

async function runSnapshot() {
  try {
    log("snapshot start", "attached=" + attached, "win=" + Boolean(win));
    if (!attached || !win) {
      log("snapshot: not attached to Qoder");
      return;
    }
    refreshNow(false);
    log("snapshot data done");
    await wait(900);
    win.webContents.sendInputEvent({ type: "mouseMove", x: 6, y: 6 });
    await wait(100);
    win.webContents.sendInputEvent({ type: "mouseMove", x: 140, y: 30 });
    log("snapshot hover sent");
    await wait(1100);
    if (!expanded) {
      log("snapshot: hover did not expand, forcing");
      setExpanded(true);
      await wait(700);
    }
    log("snapshot expanded=" + expanded);
    await capture("expanded.png");
    setExpanded(false);
    await wait(600);
    await capture("collapsed.png");
    log("snapshot finished");
  } catch (error) {
    log("snapshot error", error && error.stack ? error.stack : String(error));
  } finally {
    log("snapshot exit");
    app.exit(0);
  }
}

function clampDragPosition(pos, size) {
  const rect = qoderHwnd && IsWindow(qoderHwnd) ? qoderBounds() : qoderRect;
  if (!rect) return { x: Math.round(pos.x), y: Math.round(pos.y) };
  qoderRect = rect;
  const minX = rect.left + 4;
  const maxX = rect.right - size.width - 4;
  const minY = rect.top + 4;
  const maxY = rect.bottom - size.height - 4;
  return {
    x: maxX >= minX ? Math.min(Math.max(Math.round(pos.x), minX), maxX) : rect.left,
    y: maxY >= minY ? Math.min(Math.max(Math.round(pos.y), minY), maxY) : rect.top,
  };
}

function updateAnchorFromBounds() {
  if (!win || win.isDestroyed()) return;
  const rect = qoderHwnd && IsWindow(qoderHwnd) ? qoderBounds() : qoderRect;
  if (!rect) return;
  const bounds = win.getBounds();
  anchor = {
    right: Math.max(0, rect.right - (bounds.x + bounds.width)),
    bottom: Math.max(0, rect.bottom - (bounds.y + bounds.height)),
  };
  saveSettings();
}

function finishDrag() {
  clearTimeout(dragTimer);
  if (!dragging) return;
  dragging = false;
  dragOffset = null;
  if (!win || win.isDestroyed()) return;
  updateAnchorFromBounds();
  log("drag end", JSON.stringify(win.getBounds()));
}

ipcMain.on("drag:start", (_event, point) => {
  if (!win || win.isDestroyed() || !point) return;
  dragging = true;
  const bounds = win.getBounds();
  dragOffset = { dx: point.x - bounds.x, dy: point.y - bounds.y };
  clearTimeout(dragTimer);
  dragTimer = setTimeout(finishDrag, 15000);
  log("drag start");
});
ipcMain.on("drag:move", (_event, point) => {
  if (!win || win.isDestroyed() || !dragging || !dragOffset || !point) return;
  const size = expanded ? EXPANDED : COLLAPSED;
  const target = clampDragPosition({ x: point.x - dragOffset.dx, y: point.y - dragOffset.dy }, size);
  win.setBounds({ x: target.x, y: target.y, width: size.width, height: size.height });
});
ipcMain.on("drag:end", () => finishDrag());

ipcMain.on("hover:expand", () => setExpanded(true));
ipcMain.on("hover:collapse", () => setExpanded(false));
ipcMain.on("renderer:ready", () => {
  if (lastData && win && !win.isDestroyed()) win.webContents.send("data", lastData);
  else refreshNow(false);
});
ipcMain.on("refresh", () => refreshActive());
ipcMain.on("menu:show", () => showOverlayMenu());
ipcMain.on("quit", () => app.quit());

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (attached && win && !win.isDestroyed()) {
      hiddenByUser = false;
      applyAnchor();
      win.showInactive();
      updateTrayMenu();
    }
  });

  app.whenReady().then(async () => {
    loadSettings();
    if (SNAPSHOT) {
      ensureAttached();
      if (!attached) {
        log("snapshot: qoder not found");
        app.quit();
        return;
      }
      setTimeout(runSnapshot, 2200);
      return;
    }

    await createTray();
    ensureAttached();
    setInterval(ensureAttached, 1000);
    setInterval(followQoder, 250);
    setInterval(() => {
      if (attached && pollActiveSession()) refreshNow(false);
    }, 1000);
    setInterval(() => {
      if (attached) refreshNow(false);
    }, 2000);

    app.on("activate", () => {
      if (attached && win && !win.isDestroyed() && !win.isVisible()) win.showInactive();
    });
  });

  app.on("window-all-closed", () => {
    if (SNAPSHOT) {
      quitting = true;
      app.quit();
    }
  });

  app.on("before-quit", () => {
    quitting = true;
    if (tray) {
      tray.destroy();
      tray = null;
    }
  });
}
