"use strict";
// Reads local Qoder session logs and returns context / usage stats for the overlay.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const HOME = process.env.USERPROFILE || os.homedir();
const QHOME = path.join(HOME, ".qoder");
const IMG_TOKENS = 1100;
const DAY_MS = 86400000;

function estTokens(text) {
  if (!text) return 0;
  let ascii = 0;
  let nonAscii = 0;
  for (const ch of String(text)) {
    if (ch.codePointAt(0) < 128) ascii += 1;
    else nonAscii += 1;
  }
  return Math.ceil(ascii / 4 + nonAscii / 1.5);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function readText(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

function timeLabel(ts) {
  return new Intl.DateTimeFormat("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts || Date.now()));
}

function findNewestSession() {
  const projectsRoot = path.join(QHOME, "projects");
  let best = null;
  let dirs = [];
  try {
    dirs = fs.readdirSync(projectsRoot);
  } catch {
    return null;
  }
  for (const name of dirs) {
    const dir = path.join(projectsRoot, name);
    let dirStat;
    try {
      dirStat = fs.statSync(dir);
    } catch {
      continue;
    }
    if (!dirStat.isDirectory()) continue;
    let files = [];
    try {
      files = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const f of files) {
      if (!f.endsWith(".jsonl")) continue;
      const file = path.join(dir, f);
      let stat;
      try {
        stat = fs.statSync(file);
      } catch {
        continue;
      }
      if (!best || stat.mtimeMs > best.mtimeMs) {
        best = { path: file, mtimeMs: stat.mtimeMs, size: stat.size, project: name };
      }
    }
  }
  return best;
}

function parseRecords(file) {
  const out = [];
  for (const line of readText(file).split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      /* partial tail line while Qoder is writing */
    }
  }
  return out;
}

function usageOf(rec) {
  const usage = rec && rec.message && rec.message.usage;
  if (!usage) return null;
  const id = rec.message.id || usage.request_id;
  if (!id) return null;
  return {
    id,
    ts: Date.parse(rec.timestamp || "") || 0,
    ratio: Number(usage.context_usage_ratio) || 0,
    credits: Number(usage.credits) || 0,
    model: rec.message.model || "",
  };
}

let globalCache = { at: 0, list: [] };

function globalUsage(force) {
  if (!force && Date.now() - globalCache.at < 120000) return globalCache.list;
  const projectsRoot = path.join(QHOME, "projects");
  const results = [];
  let dirs = [];
  try {
    dirs = fs.readdirSync(projectsRoot);
  } catch {
    return results;
  }
  const cutoff = Date.now() - 9 * DAY_MS;
  for (const name of dirs) {
    const dir = path.join(projectsRoot, name);
    let dirStat;
    try {
      dirStat = fs.statSync(dir);
    } catch {
      continue;
    }
    if (!dirStat.isDirectory()) continue;
    let files = [];
    try {
      files = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const f of files) {
      if (!f.endsWith(".jsonl")) continue;
      const file = path.join(dir, f);
      let stat;
      try {
        stat = fs.statSync(file);
      } catch {
        continue;
      }
      if (stat.mtimeMs < cutoff) continue;
      const seen = new Set();
      for (const line of readText(file).split("\n")) {
        if (!line.includes('"usage"')) continue;
        let rec;
        try {
          rec = JSON.parse(line);
        } catch {
          continue;
        }
        const usage = usageOf(rec);
        if (!usage || seen.has(usage.id)) continue;
        seen.add(usage.id);
        results.push({ ...usage, project: name });
      }
    }
  }
  globalCache = { at: Date.now(), list: results };
  return results;
}

function limitFor(model) {
  const known = { dfmodel: 1000000 };
  if (known[model]) return { limit: known[model], source: "model catalog" };
  const settings = readJson(path.join(QHOME, "settings.json")) || {};
  for (const provider of Object.values(settings.providers || {})) {
    for (const m of provider.models || []) {
      if (m.model === model || m.displayName === model) {
        const value = Number(m.contextWindow);
        if (value > 0) return { limit: value, source: "provider config" };
      }
    }
  }
  return { limit: 200000, source: "default" };
}

function displayModel(model) {
  if (model === "dfmodel") return "DeepSeek-Flash";
  const settings = readJson(path.join(QHOME, "settings.json")) || {};
  for (const provider of Object.values(settings.providers || {})) {
    for (const m of provider.models || []) {
      if (m.model === model && m.displayName) return m.displayName;
    }
  }
  return model || "Qoder model";
}

let sessionCache = { key: "", base: null };

function parseSession(sessionPath, stat, projectName) {
  const key = sessionPath + "|" + stat.mtimeMs + "|" + stat.size;
  if (sessionCache.key === key && sessionCache.base) return sessionCache.base;

  const records = parseRecords(sessionPath);
  const runtime = records.find((r) => r && r.type === "runtime-config") || {};
  const workspaceRecord = records.find((r) => r && r.type === "workspace-directories");
  const sessionId = path.basename(sessionPath, ".jsonl");
  const projectDir = path.dirname(sessionPath);

  const tokens = {
    assistant: 0,
    userInput: 0,
    checkpoint: 0,
    systemTools: 0,
    skills: 0,
    toolResults: 0,
    subagent: 0,
    systemPrompt: 0,
    mcpTools: 0,
    userRules: 0,
  };
  const images = { user: 0, toolResult: 0 };
  let toolCalls = 0;
  const attachments = { skills: 0, mcp: 0, agents: 0, hook: 0 };

  for (const rec of records) {
    if (!rec || typeof rec !== "object") continue;

    if (rec.type === "attachment" && rec.attachment) {
      const a = rec.attachment;
      if (a.type === "skill_listing") attachments.skills = Math.max(attachments.skills, estTokens(a.content));
      else if (a.type === "mcp_lazy_tools_delta") attachments.mcp = Math.max(attachments.mcp, estTokens(a.content));
      else if (a.type === "agent_listing_delta") attachments.agents = Math.max(attachments.agents, estTokens((a.addedLines || []).join("\n")));
      else if (a.type === "hook_output") attachments.hook += estTokens(a.output);
      continue;
    }

    if (rec.type === "user" && rec.message && Array.isArray(rec.message.content)) {
      for (const block of rec.message.content) {
        if (!block) continue;
        if (block.type === "tool_result") {
          if (typeof block.content === "string") tokens.toolResults += estTokens(block.content);
          else if (Array.isArray(block.content)) {
            for (const inner of block.content) {
              if (!inner) continue;
              if (inner.type === "text") tokens.toolResults += estTokens(inner.text || "");
              else if (inner.type === "image") images.toolResult += 1;
            }
          }
        } else if (block.type === "text") {
          tokens.userInput += estTokens(block.text || "");
        } else if (block.type === "image") {
          images.user += 1;
        }
      }
      continue;
    }

    if (rec.type === "assistant" && rec.message && Array.isArray(rec.message.content)) {
      const key = rec.isSidechain ? "subagent" : "assistant";
      for (const block of rec.message.content) {
        if (!block) continue;
        if (block.type === "text") tokens[key] += estTokens(block.text || "");
        else if (block.type === "thinking") tokens[key] += estTokens(block.thinking || "");
        else if (block.type === "tool_use") {
          tokens[key] += estTokens(JSON.stringify(block.input || {}));
          if (!rec.isSidechain) toolCalls += 1;
        } else if (block.type === "image") {
          tokens[key] += IMG_TOKENS;
        }
      }
    }
  }

  tokens.skills += attachments.skills;
  tokens.mcpTools += attachments.mcp;
  tokens.systemTools += attachments.agents;
  tokens.systemPrompt += attachments.hook;
  tokens.userInput += images.user * IMG_TOKENS;
  tokens.toolResults += images.toolResult * IMG_TOKENS;

  const workspacePath = (workspaceRecord && workspaceRecord.directories && workspaceRecord.directories[0]) || "";
  const ruleFiles = [
    path.join(workspacePath || "", "QODER.md"),
    path.join(workspacePath || "", "AGENTS.md"),
    path.join(projectDir, "memory", "MEMORY.md"),
    path.join(QHOME, "memory", "MEMORY.md"),
  ];
  try {
    const rulesDir = path.join(workspacePath || "", ".qoder", "rules");
    for (const f of fs.readdirSync(rulesDir)) {
      if (f.endsWith(".md")) ruleFiles.push(path.join(rulesDir, f));
    }
  } catch {
    /* no rules dir */
  }
  let rulesText = "";
  for (const f of ruleFiles) rulesText += readText(f);
  tokens.userRules += estTokens(rulesText);

  const usageList = [];
  const seenUsage = new Set();
  for (const rec of records) {
    const usage = usageOf(rec);
    if (!usage || seenUsage.has(usage.id)) continue;
    seenUsage.add(usage.id);
    usageList.push(usage);
  }
  usageList.sort((a, b) => a.ts - b.ts);

  const model = runtime.model || (usageList.length ? usageList[usageList.length - 1].model : "");
  const { limit, source: limitSource } = limitFor(model);
  const latest = usageList.length ? usageList[usageList.length - 1] : null;
  const ratio = latest ? latest.ratio : 0;
  const totalTokens = Math.round(ratio * limit);
  const sessionCredits = usageList.reduce((sum, u) => sum + u.credits, 0);

  const categories = [
    { key: "assistant", label: "Assistant", color: "#3b82f6" },
    { key: "userInput", label: "User Input", color: "#8b5cf6" },
    { key: "checkpoint", label: "Checkpoint", color: "#eab308" },
    { key: "systemTools", label: "System Tools", color: "#f97316" },
    { key: "skills", label: "Skills", color: "#22c55e" },
    { key: "toolResults", label: "Tool Results", color: "#06b6d4" },
    { key: "subagent", label: "Subagent", color: "#d946ef" },
    { key: "systemPrompt", label: "System Prompt", color: "#14b8a6" },
    { key: "mcpTools", label: "MCP Tools", color: "#ec4899" },
    { key: "userRules", label: "User Rules", color: "#ef4444" },
  ].map((c) => ({
    label: c.label,
    color: c.color,
    tokens: Math.round(tokens[c.key]),
    estimated: c.key !== "checkpoint" && c.key !== "subagent",
  }));

  let measuredTokens = categories.reduce((sum, c) => sum + c.tokens, 0);
  let residualTokens = Math.max(0, totalTokens - measuredTokens);
  let normalized = false;
  if (totalTokens > 0 && measuredTokens > totalTokens * 1.02) {
    const scale = totalTokens / measuredTokens;
    for (const category of categories) category.tokens = Math.round(category.tokens * scale);
    measuredTokens = categories.reduce((sum, c) => sum + c.tokens, 0);
    residualTokens = Math.max(0, totalTokens - measuredTokens);
    normalized = true;
  }

  const status = readJson(path.join(QHOME, ".qoder-app-status.json")) || {};
  const sessionsInProject = (() => {
    try {
      return fs.readdirSync(projectDir).filter((f) => f.endsWith(".jsonl")).length;
    } catch {
      return 0;
    }
  })();

  const base = {
    ok: true,
    sessionPath,
    sessionShort: sessionId.slice(0, 8),
    projectName,
    projectDir,
    workspacePath,
    workspace: path.basename(workspacePath || projectDir) || projectName,
    account: status.name || "Qoder",
    model,
    modelDisplay: displayModel(model),
    limitTokens: limit,
    limitSource,
    ratioPct: Number((ratio * 100).toFixed(1)),
    usedTokens: totalTokens,
    measuredTokens,
    residualTokens,
    normalized,
    categories,
    sessionCredits: Number(sessionCredits.toFixed(4)),
    sessionRequests: usageList.length,
    sessionsInProject,
    toolCalls,
    fileMtime: stat.mtimeMs,
    fileSize: stat.size,
  };
  sessionCache = { key, base };
  return base;
}

function findSessionById(sessionId) {
  const projectsRoot = path.join(QHOME, "projects");
  let dirs = [];
  try {
    dirs = fs.readdirSync(projectsRoot);
  } catch {
    return null;
  }
  const file = (name) => path.join(projectsRoot, name, sessionId + ".jsonl");
  for (const name of dirs) {
    try {
      const stat = fs.statSync(file(name));
      return { path: file(name), mtimeMs: stat.mtimeMs, size: stat.size, project: name };
    } catch {
      /* not this project */
    }
  }
  return null;
}

function scanLatest(options = {}) {
  const target = options.sessionId ? findSessionById(options.sessionId) : findNewestSession();
  if (!target) {
    return {
      ok: false,
      error: options.sessionId ? "ACTIVE_SESSION_NOT_FOUND" : "NO_SESSION",
      activeSessionId: options.sessionId || null,
      updatedAt: Date.now(),
      updatedLabel: timeLabel(),
    };
  }
  const base = parseSession(target.path, { mtimeMs: target.mtimeMs, size: target.size }, target.project);
  const all = globalUsage(!!options.forceGlobal);
  const now = Date.now();
  const w5 = all.filter((u) => u.ts >= now - 5 * 3600000);
  const w7 = all.filter((u) => u.ts >= now - 7 * DAY_MS);
  const projectW7 = w7.filter((u) => u.project === base.projectName);
  const sum = (arr) => arr.reduce((total, u) => total + u.credits, 0);
  return {
    ...base,
    credits5h: Number(sum(w5).toFixed(4)),
    requests5h: w5.length,
    credits7d: Number(sum(w7).toFixed(4)),
    requests7d: w7.length,
    creditsProject7d: Number(sum(projectW7).toFixed(4)),
    requestsProject7d: projectW7.length,
    updatedAt: now,
    updatedLabel: timeLabel(now),
  };
}

module.exports = { scanLatest, findNewestSession, findSessionById };
