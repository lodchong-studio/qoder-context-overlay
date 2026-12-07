"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("overlay", {
  onData: (callback) => ipcRenderer.on("data", (_event, data) => callback(data)),
  onState: (callback) => ipcRenderer.on("state", (_event, state) => callback(state)),
  ready: () => ipcRenderer.send("renderer:ready"),
  expand: () => ipcRenderer.send("hover:expand"),
  collapse: () => ipcRenderer.send("hover:collapse"),
  refresh: () => ipcRenderer.send("refresh"),
  menu: () => ipcRenderer.send("menu:show"),
  dragStart: (x, y) => ipcRenderer.send("drag:start", { x, y }),
  dragMove: (x, y) => ipcRenderer.send("drag:move", { x, y }),
  dragEnd: () => ipcRenderer.send("drag:end"),
});
