#!/usr/bin/env node
/**
 * Generates 20 category folders × 50 examples with frontend.jsx, api.js, helpers.js
 * and root dataset.json. Run: node scripts/generate_odoo_react_dataset.mjs
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const CATEGORY_THEMES = [
  { key: "sales", title: "Sales", model: "sale.order", dateField: "date_order", sumFields: ["amount_total", "amount_untaxed"], groupOptions: ["state", "user_id", "team_id", "partner_id", "invoice_status"] },
  { key: "crm", title: "CRM", model: "crm.lead", dateField: "create_date", sumFields: ["expected_revenue", "recurring_revenue_monthly"], groupOptions: ["stage_id", "user_id", "team_id", "type", "priority"] },
  { key: "inventory", title: "Inventory", model: "stock.picking", dateField: "scheduled_date", sumFields: [], groupOptions: ["picking_type_id", "state", "partner_id", "user_id"] },
  { key: "accounting", title: "Accounting", model: "account.move", dateField: "date", sumFields: ["amount_total", "amount_residual"], groupOptions: ["state", "move_type", "partner_id", "journal_id"] },
  { key: "hr", title: "Human Resources", model: "hr.employee", dateField: "create_date", sumFields: [], groupOptions: ["department_id", "job_id", "company_id"] },
  { key: "purchase", title: "Purchase", model: "purchase.order", dateField: "date_order", sumFields: ["amount_total", "amount_untaxed"], groupOptions: ["state", "user_id", "partner_id", "company_id"] },
  { key: "mrp", title: "Manufacturing", model: "mrp.production", dateField: "date_start", sumFields: ["product_qty"], groupOptions: ["state", "product_id", "user_id", "picking_type_id"] },
  { key: "project", title: "Project", model: "project.task", dateField: "date_deadline", sumFields: [], groupOptions: ["stage_id", "user_ids", "project_id", "priority"] },
  { key: "helpdesk", title: "Helpdesk", model: "helpdesk.ticket", dateField: "create_date", sumFields: [], groupOptions: ["stage_id", "team_id", "user_id", "priority"] },
  { key: "marketing", title: "Marketing", model: "mailing.mailing", dateField: "schedule_date", sumFields: [], groupOptions: ["state", "user_id", "mailing_type_id"] },
  { key: "subscription", title: "Subscription", model: "sale.order", dateField: "date_order", sumFields: ["amount_total"], groupOptions: ["state", "partner_id", "team_id"], domainExtra: [["is_subscription", "=", true]] },
  { key: "timesheet", title: "Timesheets", model: "account.analytic.line", dateField: "date", sumFields: ["unit_amount", "amount"], groupOptions: ["employee_id", "project_id", "task_id"] },
  { key: "point_of_sale", title: "Point of Sale", model: "pos.order", dateField: "date_order", sumFields: ["amount_total", "amount_tax"], groupOptions: ["state", "user_id", "session_id", "partner_id"] },
  { key: "ecommerce", title: "eCommerce", model: "sale.order", dateField: "date_order", sumFields: ["amount_total"], groupOptions: ["state", "partner_id", "team_id"], domainExtra: [["website_id", "!=", false]] },
  { key: "documents", title: "Documents", model: "documents.document", dateField: "create_date", sumFields: [], groupOptions: ["type_id", "folder_id", "owner_id"] },
  { key: "approvals", title: "Approvals", model: "approval.request", dateField: "create_date", sumFields: ["amount"], groupOptions: ["request_status", "category_id", "request_owner_id"] },
  { key: "maintenance", title: "Maintenance", model: "maintenance.request", dateField: "request_date", sumFields: ["duration"], groupOptions: ["stage_id", "maintenance_team_id", "equipment_id", "user_id"] },
  { key: "fleet", title: "Fleet", model: "fleet.vehicle", dateField: "write_date", sumFields: [], groupOptions: ["model_id", "state_id", "driver_id"] },
  { key: "recruitment", title: "Recruitment", model: "hr.applicant", dateField: "create_date", sumFields: [], groupOptions: ["stage_id", "job_id", "department_id", "user_id"] },
  { key: "expenses", title: "Expenses", model: "hr.expense", dateField: "date", sumFields: ["total_amount", "unit_amount"], groupOptions: ["state", "employee_id", "product_id"] },
];

function hashSeed(catIdx, ex) {
  return crypto.createHash("sha256").update(`${catIdx}:${ex}`).digest().readUInt32BE(0);
}

function pick(arr, seed, i = 0) {
  const x = (seed + i * 7919) >>> 0;
  return arr[x % arr.length];
}

function pickN(arr, seed, n) {
  const out = [];
  const copy = [...arr];
  let s = seed;
  while (out.length < Math.min(n, copy.length)) {
    s = (s * 1103515245 + 12345) >>> 0;
    const idx = s % copy.length;
    out.push(copy.splice(idx, 1)[0]);
  }
  return out;
}

const PALETTES = [
  ["#6366f1", "#10b981", "#f59e0b", "#f43f5e", "#0ea5e9", "#a855f7", "#06b6d4"],
  ["#2563eb", "#22c55e", "#eab308", "#ef4444", "#38bdf8", "#9333ea", "#14b8a6"],
  ["#7c3aed", "#059669", "#d97706", "#e11d48", "#0284c7", "#db2777", "#0d9488"],
  ["#4f46e5", "#16a34a", "#ca8a04", "#dc2626", "#0891b2", "#c026d3", "#0f766e"],
];

function esc(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$/g, "\\$");
}

function buildHelpersFile(theme, catIdx, exIdx, seed) {
  const dateField = theme.dateField;
  const extraDomain = theme.domainExtra ? JSON.stringify(theme.domainExtra) : "[]";
  const stateField = theme.model === "approval.request" ? "request_status" : "state";
  return `import React from "react";

export const DATASET_META = {
  category: ${JSON.stringify(theme.key)},
  example: ${exIdx},
  primaryModel: ${JSON.stringify(theme.model)},
  dateField: ${JSON.stringify(dateField)},
};

const PALETTE = ${JSON.stringify(pick(PALETTES, seed))};

export function getAccent(index) {
  const i = Number(index) || 0;
  return PALETTE[Math.abs(i) % PALETTE.length];
}

export function normalizeMany2One(value) {
  if (Array.isArray(value)) return { id: value[0], label: value[1] != null ? String(value[1]) : String(value[0] ?? "") };
  if (value && typeof value === "object") {
    const id = value.id ?? value[0];
    const label = value.display_name || value.name || String(id ?? "");
    return { id, label };
  }
  return { id: null, label: value == null ? "" : String(value) };
}

export function normalizeMany2Many(value) {
  if (!Array.isArray(value)) return [];
  return value.map((v) => normalizeMany2One(v));
}

export function formatMoney(value, currencyCode) {
  const n = Number(value || 0);
  const code = typeof currencyCode === "string" && currencyCode.length === 3 ? currencyCode : undefined;
  try {
    return new Intl.NumberFormat(undefined, code ? { style: "currency", currency: code, maximumFractionDigits: 2 } : { maximumFractionDigits: 2 }).format(n);
  } catch {
    return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
}

export function formatNumber(value, digits = 0) {
  const n = Number(value || 0);
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

export function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function buildDomain(filters) {
  const domain = [];
  const base = ${extraDomain};
  if (Array.isArray(base) && base.length) domain.push(...base);

  const from = (filters.date_from || "").trim();
  const to = (filters.date_to || "").trim();
  const df = ${JSON.stringify(dateField)};
  if (from) domain.push([df, ">=", \`\${from} 00:00:00\`]);
  if (to) domain.push([df, "<=", \`\${to} 23:59:59\`]);

  const q = (filters.text_search || "").trim();
  if (q) domain.push(["name", "ilike", \`%\${q}%\`]);

  const st = filters.state_filter;
  if (st && st !== "All") domain.push([${JSON.stringify(stateField)}, "=", st]);

  const uid = filters.user_id;
  if (uid) domain.push(["user_id", "=", Number(uid)]);

  const pid = filters.partner_id;
  if (pid) domain.push(["partner_id", "=", Number(pid)]);

  const sid = filters.stage_id;
  if (sid) domain.push(["stage_id", "=", Number(sid)]);

  return domain;
}

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function safeJson(value, space) {
  try {
    return JSON.stringify(value, null, space);
  } catch {
    return String(value);
  }
}
`;
}

function buildApiFile(theme, catIdx, exIdx, seed) {
  const sumField = theme.sumFields[0] || "__count";
  const hasSum = theme.sumFields.length > 0;
  const agg = hasSum ? `${sumField}:sum` : "__count";
  return `/**
 * Odoo JSON-RPC client (XML-RPC style over HTTP). Uses authenticate + execute_kw only.
 * Configure via environment or globalThis.__ODOO_CONFIG__ in your host app.
 */

const DEFAULT_TIMEOUT_MS = ${45000 + (seed % 5000)};

function getConfig() {
  const g = typeof globalThis !== "undefined" ? globalThis.__ODOO_CONFIG__ : undefined;
  return {
    url: (g && g.url) || (typeof process !== "undefined" && process.env && process.env.ODOO_URL) || "",
    db: (g && g.db) || (typeof process !== "undefined" && process.env && process.env.ODOO_DB) || "",
    login: (g && g.login) || (typeof process !== "undefined" && process.env && process.env.ODOO_LOGIN) || "",
    password: (g && g.password) || (typeof process !== "undefined" && process.env && process.env.ODOO_PASSWORD) || "",
  };
}

let uidCache = null;

function jsonRpc(url, service, method, args) {
  const body = JSON.stringify({
    jsonrpc: "2.0",
    method: "call",
    params: { service, method, args },
    id: Date.now(),
  });
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS) : null;
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    signal: controller ? controller.signal : undefined,
  })
    .then((r) => {
      if (timer) clearTimeout(timer);
      if (!r.ok) throw new Error(\`HTTP \${r.status}: \${r.statusText}\`);
      return r.json();
    })
    .then((payload) => {
      if (payload.error) {
        const d = payload.error.data || {};
        const msg = d.message || payload.error.message || JSON.stringify(payload.error);
        throw new Error(msg);
      }
      return payload.result;
    });
}

export async function odooLogin(config) {
  const c = config || getConfig();
  if (!c.url || !c.db) throw new Error("Missing Odoo url/db in configuration.");
  const commonUrl = c.url.replace(/\\/$/, "") + "/jsonrpc";
  uidCache = await jsonRpc(commonUrl, "common", "login", [c.db, c.login, c.password]);
  if (!uidCache) throw new Error("Odoo authentication failed (uid is falsy).");
  return uidCache;
}

export async function executeKw(model, method, args, kwargs) {
  const c = getConfig();
  const objectUrl = c.url.replace(/\\/$/, "") + "/jsonrpc";
  if (uidCache == null) await odooLogin(c);
  return jsonRpc(objectUrl, "object", "execute_kw", [c.db, uidCache, c.password, model, method, args, kwargs || {}]);
}

export async function searchRead(model, domain, fields, options) {
  const kwargs = { ...options };
  return executeKw(model, "search_read", [domain || [], fields || []], kwargs);
}

export async function readGroup(model, domain, fields, groupby, kwargs) {
  return executeKw(model, "read_group", [domain || [], fields || [], groupby || [], kwargs || {}]);
}

export async function searchCount(model, domain) {
  return executeKw(model, "search_count", [domain || []], {});
}

/** High-level: list rows for dashboards */
export async function fetchRecords({ model, domain, fields, limit, order }) {
  return searchRead(model, domain, fields, { limit: limit || 200, order: order || "id desc" });
}

/** High-level: aggregated series for charts */
export async function fetchGrouped({ model, domain, groupby, fields, limit, order }) {
  const fg = fields && fields.length ? fields : [${JSON.stringify(agg)}];
  const gb = Array.isArray(groupby) ? groupby : [groupby];
  return readGroup(model, domain, fg, gb, { limit: limit || 80, orderby: order || "" });
}

export function resetSession() {
  uidCache = null;
}

export const PRIMARY_MODEL = ${JSON.stringify(theme.model)};
export const PRIMARY_SUM_FIELD = ${JSON.stringify(sumField)};
`;
}

function buildFrontendFile(theme, catIdx, exIdx, seed) {
  const model = theme.model;
  const dateField = theme.dateField;
  const sumFields = theme.sumFields;
  const primarySum = sumFields[0] || null;
  const g1 = pick(theme.groupOptions, seed, 0);
  const g2 = pick(theme.groupOptions, seed, 2);
  const chartDefaultA = pick(["bar", "line", "area", "pie"], seed, 0);
  const chartDefaultB = pick(["bar", "line", "area", "pie"], seed, 3);
  const title = `${theme.title} Analytics · ${theme.key} #${exIdx}`;
  const fieldsList = getModelFields(model, seed);

  const readGroupFields = primarySum ? `["${primarySum}:sum", "__count"]` : `["__count"]`;
  const sumAlias = primarySum ? `${primarySum}_sum` : "__count";
  const readGroupOrderBy = `${sumAlias} desc`;

  return `import React from "react";
import {
  buildDomain,
  formatDateTime,
  formatMoney,
  formatNumber,
  getAccent,
  normalizeMany2One,
} from "./helpers.js";
import { fetchGrouped, fetchRecords, getConfig, odooLogin, searchCount } from "./api.js";

const FIELDS = ${JSON.stringify(fieldsList)};
const MODEL = ${JSON.stringify(model)};
const DATE_FIELD = ${JSON.stringify(dateField)};
const SUM_FIELD = ${primarySum ? JSON.stringify(primarySum) : "null"};

const GLOBAL_STYLE = \`
* { box-sizing: border-box; }
@keyframes dashIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
.dash-in { animation: dashIn 0.35s ease both; }
@keyframes skelPulse { 0%,100% { opacity: 1; } 50% { opacity: 0.35; } }
.skel { animation: skelPulse 1.1s ease-in-out infinite; border-radius: 8px; background: #e2e8f0; }
\`;

const C = {
  slate50: "#f8fafc",
  slate100: "#e2e8f0",
  slate200: "#cbd5e1",
  slate400: "#94a3b8",
  slate500: "#64748b",
  slate700: "#334155",
  slate900: "#0f172a",
  white: "#ffffff",
  rose: "#f43f5e",
};

const PIE_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#f43f5e", "#0ea5e9", "#a855f7", "#06b6d4"];

function Tip({ x, y, text }) {
  return (
    <div
      style={{
        position: "absolute",
        left: x + 8,
        top: y,
        background: C.slate900,
        color: C.white,
        fontSize: 11,
        padding: "5px 10px",
        borderRadius: 8,
        pointerEvents: "none",
        whiteSpace: "nowrap",
        boxShadow: "0 4px 14px rgba(0,0,0,.28)",
        zIndex: 999,
      }}
    >
      {text}
    </div>
  );
}

function OdooChart({ rows, chartType, accentColor }) {
  const [tooltip, setTooltip] = React.useState(null);
  if (!rows || rows.length === 0) return null;

  const keys = Object.keys(rows[0]);
  const labelKey =
    keys.find((k) => k === "day") ||
    keys.find((k) => /_id|state|priority|stage|name|type|status/i.test(k) && k !== "__count" && !/:sum$/.test(k)) ||
    keys[0];
  const numKey =
    keys.find((k) => k === "rollup") ||
    keys.find((k) => /:sum|__count|amount|total|revenue|qty|duration|unit_amount/i.test(k)) ||
    keys.find((k) => typeof rows[0][k] === "number") ||
    keys[1] ||
    keys[0];

  const resolveLabel = (raw, idx) => {
    if (raw == null || raw === false) return \`Row \${idx + 1}\`;
    if (Array.isArray(raw) && raw.length === 2) return String(raw[1]).slice(0, 28);
    if (typeof raw === "object" && raw.display_name) return String(raw.display_name).slice(0, 28);
    return String(raw).slice(0, 28) || \`Row \${idx + 1}\`;
  };

  const data = rows.slice(0, 16).map((row, i) => {
    const lv = resolveLabel(row[labelKey], i);
    const rv = row[numKey];
    const nv = typeof rv === "number" && !Number.isNaN(rv) ? rv : Number.isFinite(parseFloat(rv)) ? parseFloat(rv) : 0;
    return { label: lv, value: nv };
  });

  const W = 720;
  const H = 280;
  const PAD = { top: 14, right: 18, bottom: 54, left: 58 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top - PAD.bottom;
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const minVal = Math.min(...data.map((d) => d.value), 0);
  const range = maxVal - minVal || 1;
  const xOf = (i) => PAD.left + (i + 0.5) * (cW / data.length);
  const yOf = (v) => PAD.top + cH - ((v - minVal) / range) * cH;
  const yTicks = Array.from({ length: 5 }, (_, i) => {
    const v = minVal + (range * i) / 4;
    return { y: yOf(v), label: v >= 1000 ? \`\${(v / 1000).toFixed(1)}k\` : v.toFixed(v % 1 === 0 ? 0 : 1) };
  });
  const gradId = \`g_\${accentColor.replace("#", "")}\`;

  const showTip = (e, text) => {
    const svg = e.currentTarget.closest("svg");
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    setTooltip({ x: e.clientX - rect.left, y: e.clientY - rect.top - 38, text });
  };
  const hideTip = () => setTooltip(null);

  const defs = (
    <defs>
      <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={accentColor} stopOpacity="0.88" />
        <stop offset="100%" stopColor={accentColor} stopOpacity="0.06" />
      </linearGradient>
    </defs>
  );

  const grid = yTicks.map((t, i) => (
    <line key={i} x1={PAD.left} y1={t.y} x2={W - PAD.right} y2={t.y} stroke={C.slate200} strokeDasharray="4 3" strokeWidth="1" />
  ));
  const yLabels = yTicks.map((t, i) => (
    <text key={i} x={PAD.left - 8} y={t.y + 4} textAnchor="end" fontSize="10" fill={C.slate400}>
      {t.label}
    </text>
  ));
  const xLabels = data.map((d, i) => (
    <text key={i} x={0} y={0} transform={\`translate(\${xOf(i)},\${PAD.top + cH + 10}) rotate(-36)\`} textAnchor="end" fontSize="9" fill={C.slate400}>
      {d.label}
    </text>
  ));
  const axes = (
    <>
      <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={PAD.top + cH + 1} stroke={C.slate200} strokeWidth="1" />
      <line x1={PAD.left} y1={PAD.top + cH} x2={W - PAD.right} y2={PAD.top + cH} stroke={C.slate200} strokeWidth="1" />
    </>
  );

  if (chartType === "bar") {
    const bw = Math.max(5, (cW / data.length) * 0.52);
    return (
      <div style={{ position: "relative" }}>
        <svg width="100%" viewBox={\`0 0 \${W} \${H}\`} style={{ display: "block" }}>
          {defs}
          {grid}
          {yLabels}
          {xLabels}
          {axes}
          {data.map((d, i) => {
            const bh = ((d.value - minVal) / range) * cH;
            const by = PAD.top + cH - bh;
            return (
              <g key={i} style={{ cursor: "pointer" }} onMouseEnter={(e) => showTip(e, \`\${d.label}: \${d.value.toLocaleString()}\`)} onMouseLeave={hideTip}>
                <rect x={xOf(i) - bw / 2} y={by} width={bw} height={bh} fill={\`url(#\${gradId})\`} rx="4" />
                <rect x={xOf(i) - bw / 2} y={by} width={bw} height={Math.min(4, bh)} fill={accentColor} rx="4" />
              </g>
            );
          })}
        </svg>
        {tooltip && <Tip x={tooltip.x} y={tooltip.y} text={tooltip.text} />}
      </div>
    );
  }

  if (chartType === "line") {
    const pts = data.map((d, i) => \`\${xOf(i)},\${yOf(d.value)}\`).join(" ");
    return (
      <div style={{ position: "relative" }}>
        <svg width="100%" viewBox={\`0 0 \${W} \${H}\`} style={{ display: "block" }}>
          {defs}
          {grid}
          {yLabels}
          {xLabels}
          {axes}
          <polyline points={pts} fill="none" stroke={accentColor} strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" />
          {data.map((d, i) => (
            <circle
              key={i}
              cx={xOf(i)}
              cy={yOf(d.value)}
              r="4.5"
              fill={accentColor}
              stroke={C.white}
              strokeWidth="2"
              style={{ cursor: "pointer" }}
              onMouseEnter={(e) => showTip(e, \`\${d.label}: \${d.value.toLocaleString()}\`)}
              onMouseLeave={hideTip}
            />
          ))}
        </svg>
        {tooltip && <Tip x={tooltip.x} y={tooltip.y} text={tooltip.text} />}
      </div>
    );
  }

  if (chartType === "area") {
    const baseline = PAD.top + cH;
    const areaPath =
      \`M \${xOf(0)},\${baseline} \` + data.map((d, i) => \`L \${xOf(i)},\${yOf(d.value)}\`).join(" ") + \` L \${xOf(data.length - 1)},\${baseline} Z\`;
    const top = data.map((d, i) => \`\${xOf(i)},\${yOf(d.value)}\`).join(" ");
    return (
      <div style={{ position: "relative" }}>
        <svg width="100%" viewBox={\`0 0 \${W} \${H}\`} style={{ display: "block" }}>
          {defs}
          {grid}
          {yLabels}
          {xLabels}
          {axes}
          <path d={areaPath} fill={\`url(#\${gradId})\`} />
          <polyline points={top} fill="none" stroke={accentColor} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
          {data.map((d, i) => (
            <circle
              key={i}
              cx={xOf(i)}
              cy={yOf(d.value)}
              r="3.5"
              fill={accentColor}
              stroke={C.white}
              strokeWidth="2"
              style={{ cursor: "pointer" }}
              onMouseEnter={(e) => showTip(e, \`\${d.label}: \${d.value.toLocaleString()}\`)}
              onMouseLeave={hideTip}
            />
          ))}
        </svg>
        {tooltip && <Tip x={tooltip.x} y={tooltip.y} text={tooltip.text} />}
      </div>
    );
  }

  if (chartType === "pie") {
    const total = data.reduce((s, d) => s + d.value, 0) || 1;
    const cx = 210;
    const cy = 138;
    const r = 108;
    let angle = -Math.PI / 2;
    const slices = data.map((d, i) => {
      const sweep = (d.value / total) * 2 * Math.PI;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      angle += sweep;
      const x2 = cx + r * Math.cos(angle);
      const y2 = cy + r * Math.sin(angle);
      const large = sweep > Math.PI ? 1 : 0;
      return { i, d, x1, y1, x2, y2, large, sweep };
    });
    const legendX = 360;
    const rowH = 20;
    return (
      <div style={{ position: "relative" }}>
        <svg width="100%" viewBox={\`0 0 \${W} \${H}\`} style={{ display: "block" }}>
          {slices.map(({ i, d, x1, y1, x2, y2, large, sweep }) => {
            if (sweep < 0.001) return null;
            const fill = PIE_COLORS[i % PIE_COLORS.length];
            return (
              <path
                key={i}
                d={\`M \${cx},\${cy} L \${x1},\${y1} A \${r},\${r} 0 \${large} 1 \${x2},\${y2} Z\`}
                fill={fill}
                stroke={C.white}
                strokeWidth="2"
                style={{ cursor: "pointer" }}
                onMouseEnter={(e) => showTip(e, \`\${d.label}: \${d.value.toLocaleString()} (\${((d.value / total) * 100).toFixed(1)}%)\`)}
                onMouseLeave={hideTip}
              />
            );
          })}
          {slices.slice(0, 10).map(({ i, d }) => {
            const fill = PIE_COLORS[i % PIE_COLORS.length];
            const ly = 18 + i * rowH;
            const pct = ((d.value / total) * 100).toFixed(1);
            return (
              <g key={\`lg-\${i}\`}>
                <rect x={legendX} y={ly} width="11" height="11" fill={fill} rx="2" />
                <text x={legendX + 16} y={ly + 10} fontSize="10" fill={C.slate700}>
                  {d.label.slice(0, 22)} ({pct}%)
                </text>
              </g>
            );
          })}
        </svg>
        {tooltip && <Tip x={tooltip.x} y={tooltip.y} text={tooltip.text} />}
      </div>
    );
  }

  return null;
}

function aggregateByDay(rows, dateKey, valueKey) {
  const map = new Map();
  for (const o of rows) {
    const raw = o[dateKey];
    if (!raw) continue;
    const day = String(raw).slice(0, 10);
    const v = Number(o[valueKey]) || 0;
    map.set(day, (map.get(day) || 0) + v);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => ({ day: k, rollup: v }));
}

function ChartCard({ title, subtitle, accent, chartType, onChartType, rows, loading, err }) {
  const modes = ["bar", "line", "area", "pie"];
  return (
    <article
      className="dash-in"
      style={{
        background: \`linear-gradient(145deg, \${C.white} 0%, \${C.slate50} 100%)\`,
        borderRadius: 16,
        border: \`1px solid \${C.slate100}\`,
        boxShadow: "0 2px 12px rgba(15,23,42,.08)",
        overflow: "hidden",
      }}
    >
      <header style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: \`1px solid \${C.slate100}\` }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: C.slate900 }}>{title}</h2>
          <p style={{ margin: "4px 0 0", fontSize: 11, color: C.slate500 }}>{subtitle}</p>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onChartType(m)}
              style={{
                border: chartType === m ? \`2px solid \${accent}\` : \`1px solid \${C.slate200}\`,
                background: chartType === m ? \`\${accent}18\` : C.white,
                color: chartType === m ? accent : C.slate500,
                borderRadius: 8,
                padding: "4px 8px",
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {m}
            </button>
          ))}
        </div>
      </header>
      <div style={{ padding: "12px 16px 18px", minHeight: 280 }}>
        {loading ? (
          <div className="skel" style={{ width: "100%", height: 260 }} />
        ) : err ? (
          <div style={{ minHeight: 260, display: "grid", placeItems: "center", color: C.rose, fontWeight: 600, fontSize: 13, textAlign: "center", padding: 16 }}>{err}</div>
        ) : !rows || rows.length === 0 ? (
          <div style={{ minHeight: 260, display: "grid", placeItems: "center", color: C.slate500 }}>No data for current filters.</div>
        ) : (
          <OdooChart rows={rows} chartType={chartType} accentColor={accent} />
        )}
      </div>
    </article>
  );
}

function useDebounced(value, ms) {
  const [d, setD] = React.useState(value);
  React.useEffect(() => {
    const t = setTimeout(() => setD(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return d;
}

export default function Dashboard() {
  const [filters, setFilters] = React.useState({
    date_from: "",
    date_to: "",
    text_search: "",
    state_filter: "All",
    user_id: "",
    partner_id: "",
    stage_id: "",
  });
  const debouncedQ = useDebounced(filters.text_search, ${320 + (seed % 120)});

  const [rows, setRows] = React.useState([]);
  const [rgA, setRgA] = React.useState([]);
  const [rgB, setRgB] = React.useState([]);
  const [timeline, setTimeline] = React.useState([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [err, setErr] = React.useState("");
  const [chartA, setChartA] = React.useState("${chartDefaultA}");
  const [chartB, setChartB] = React.useState("${chartDefaultB}");
  const [chartT, setChartT] = React.useState("area");
  const [selected, setSelected] = React.useState(null);

  const domain = React.useMemo(() => {
    const d = buildDomain({ ...filters, text_search: debouncedQ });
    return d;
  }, [filters.date_from, filters.date_to, filters.state_filter, filters.user_id, filters.partner_id, filters.stage_id, debouncedQ]);

  React.useEffect(() => {
    let alive = true;
    async function run() {
      setLoading(true);
      setErr("");
      try {
        const cfg = getConfig();
        if (!cfg.url) {
          setErr("Set globalThis.__ODOO_CONFIG__ = { url, db, login, password } before loading records.");
          setRows([]);
          setRgA([]);
          setRgB([]);
          setTimeline([]);
          setTotalCount(0);
          return;
        }
        await odooLogin(cfg);
        const order = DATE_FIELD ? \`\${DATE_FIELD} desc\` : "id desc";
        const [list, ga, gb, cnt] = await Promise.all([
          fetchRecords({ model: MODEL, domain, fields: FIELDS, limit: ${280 + (seed % 40)}, order }),
          fetchGrouped({
            model: MODEL,
            domain,
            groupby: ${JSON.stringify(g1)},
            fields: ${readGroupFields},
            limit: 80,
            order: ${JSON.stringify(readGroupOrderBy)},
          }),
          fetchGrouped({
            model: MODEL,
            domain,
            groupby: ${JSON.stringify(g2)},
            fields: ${readGroupFields},
            limit: 80,
            order: ${JSON.stringify(readGroupOrderBy)},
          }),
          searchCount(MODEL, domain),
        ]);
        if (!alive) return;
        setRows(Array.isArray(list) ? list : []);
        setRgA(Array.isArray(ga) ? ga : []);
        setRgB(Array.isArray(gb) ? gb : []);
        setTotalCount(typeof cnt === "number" ? cnt : 0);
        if (SUM_FIELD) {
          setTimeline(aggregateByDay(list, DATE_FIELD, SUM_FIELD));
        } else {
          setTimeline([]);
        }
      } catch (e) {
        if (!alive) return;
        setErr(e instanceof Error ? e.message : String(e));
        setRows([]);
        setRgA([]);
        setRgB([]);
        setTimeline([]);
        setTotalCount(0);
      } finally {
        if (alive) setLoading(false);
      }
    }
    run();
    return () => {
      alive = false;
    };
  }, [domain]);

  const kpis = React.useMemo(() => {
    const n = rows.length;
    let total = 0;
    if (SUM_FIELD) total = rows.reduce((s, r) => s + (Number(r[SUM_FIELD]) || 0), 0);
    const avg = n && SUM_FIELD ? total / n : 0;
    const uniqPartners = new Set(rows.map((r) => normalizeMany2One(r.partner_id).id).filter(Boolean)).size;
    return [
      { k: "Records (page)", v: formatNumber(n, 0), sub: \`model: \${MODEL}\`, color: getAccent(0) },
      { k: "Total (filtered)", v: formatNumber(totalCount, 0), sub: "search_count", color: getAccent(1) },
      SUM_FIELD ? { k: "Sum on page", v: formatMoney(total, "USD"), sub: SUM_FIELD, color: getAccent(2) } : { k: "Avg / row", v: formatNumber(n ? 1 : 0, 2), sub: "info", color: getAccent(2) },
      { k: "Partners", v: formatNumber(uniqPartners, 0), sub: "unique partner_id", color: getAccent(3) },
    ];
  }, [rows, totalCount]);

  const filterActive = !!(filters.date_from || filters.date_to || debouncedQ || filters.state_filter !== "All" || filters.user_id || filters.partner_id || filters.stage_id);

  return (
    <div style={{ minHeight: "100vh", background: \`linear-gradient(165deg, \${C.slate50} 0%, #eef2ff 45%, \${C.slate50} 100%)\`, fontFamily: "Inter, system-ui, sans-serif" }}>
      <style>{GLOBAL_STYLE}</style>
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 40,
          background: "linear-gradient(135deg, #0b1020 0%, #1e1b4b 55%, #312e81 100%)",
          color: C.white,
          boxShadow: "0 4px 24px rgba(0,0,0,.35)",
        }}
      >
        <div style={{ maxWidth: 1400, margin: "0 auto", padding: "12px 20px 10px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", color: "#a5b4fc" }}>ODOO JSON-RPC</div>
              <h1 style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 900 }}>${esc(title)}</h1>
            </div>
            {filterActive && (
              <span style={{ fontSize: 10, fontWeight: 800, padding: "4px 10px", borderRadius: 999, background: "rgba(245,158,11,.25)", border: "1px solid rgba(245,158,11,.5)", color: "#fef3c7" }}>
                Filters active
              </span>
            )}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 10px", alignItems: "center", marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,.12)" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 10, color: "rgba(255,255,255,.55)", fontWeight: 700 }}>
              From
              <input
                type="date"
                value={filters.date_from}
                onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))}
                style={{ borderRadius: 8, border: "1px solid rgba(255,255,255,.22)", background: "rgba(255,255,255,.08)", color: C.white, padding: "6px 8px", fontSize: 12 }}
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 10, color: "rgba(255,255,255,.55)", fontWeight: 700 }}>
              To
              <input
                type="date"
                value={filters.date_to}
                onChange={(e) => setFilters((f) => ({ ...f, date_to: e.target.value }))}
                style={{ borderRadius: 8, border: "1px solid rgba(255,255,255,.22)", background: "rgba(255,255,255,.08)", color: C.white, padding: "6px 8px", fontSize: 12 }}
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 10, color: "rgba(255,255,255,.55)", fontWeight: 700 }}>
              Search
              <input
                type="search"
                value={filters.text_search}
                onChange={(e) => setFilters((f) => ({ ...f, text_search: e.target.value }))}
                placeholder="Name…"
                style={{ borderRadius: 8, border: "1px solid rgba(255,255,255,.22)", background: "rgba(255,255,255,.08)", color: C.white, padding: "6px 8px", fontSize: 12, minWidth: 160 }}
              />
            </label>
            <button
              type="button"
              onClick={() => setFilters({ date_from: "", date_to: "", text_search: "", state_filter: "All", user_id: "", partner_id: "", stage_id: "" })}
              style={{ marginLeft: "auto", border: "none", borderRadius: 8, padding: "8px 12px", fontWeight: 800, fontSize: 11, cursor: "pointer", background: "rgba(244,63,94,.35)", color: C.white }}
            >
              Clear
            </button>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "22px 20px 40px" }}>
        {err && !loading && (
          <div className="dash-in" style={{ marginBottom: 16, padding: 14, borderRadius: 12, background: "rgba(244,63,94,.12)", border: "1px solid rgba(244,63,94,.35)", color: C.rose, fontWeight: 700 }}>
            {err}
          </div>
        )}

        <section style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 12, marginBottom: 18 }}>
          {kpis.map((k) => (
            <div key={k.k} className="dash-in" style={{ background: C.white, borderRadius: 14, padding: "14px 16px", border: \`1px solid \${C.slate100}\`, boxShadow: "0 2px 10px rgba(15,23,42,.06)", borderLeft: \`4px solid \${k.color}\` }}>
              <div style={{ fontSize: 10, color: C.slate500, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em" }}>{k.k}</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: C.slate900, marginTop: 6 }}>{loading ? "…" : k.v}</div>
              <div style={{ fontSize: 11, color: C.slate400, marginTop: 4 }}>{k.sub}</div>
            </div>
          ))}
        </section>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 16, marginBottom: 16 }}>
          <ChartCard
            title="Primary breakdown"
            subtitle={\`read_group · ${g1}\`}
            accent={getAccent(0)}
            chartType={chartA}
            onChartType={setChartA}
            rows={rgA}
            loading={loading}
            err={err}
          />
          <ChartCard
            title="Secondary breakdown"
            subtitle={\`read_group · ${g2}\`}
            accent={getAccent(1)}
            chartType={chartB}
            onChartType={setChartB}
            rows={rgB}
            loading={loading}
            err={err}
          />
        </div>

        {SUM_FIELD ? (
          <div style={{ marginBottom: 16 }}>
            <ChartCard
              title="Timeline rollup"
              subtitle={\`aggregateByDay · \${DATE_FIELD} · \${SUM_FIELD}\`}
              accent={getAccent(4)}
              chartType={chartT}
              onChartType={setChartT}
              rows={timeline.map((r) => ({ day: r.day, ${primarySum ? `${sumAlias}: r.rollup` : `__count: r.rollup`} }))}
              loading={loading}
              err={err}
            />
          </div>
        ) : null}

        <section style={{ background: C.white, borderRadius: 14, border: \`1px solid \${C.slate100}\`, overflow: "hidden", boxShadow: "0 2px 10px rgba(15,23,42,.06)" }}>
          <div style={{ padding: "12px 16px", borderBottom: \`1px solid \${C.slate100}\`, fontWeight: 900, fontSize: 13, color: C.slate900 }}>Recent records</div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ background: C.slate50, color: C.slate500, textAlign: "left" }}>
                  {FIELDS.slice(0, 6).map((h) => (
                    <th key={h} style={{ padding: "10px 12px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                      {h}
                    </th>
                  ))}
                  <th style={{ padding: "10px 12px" }} />
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 30).map((r) => (
                  <tr key={r.id} style={{ borderBottom: \`1px solid \${C.slate100}\` }}>
                    {FIELDS.slice(0, 6).map((h) => (
                      <td key={h} style={{ padding: "10px 12px", color: C.slate700, verticalAlign: "middle", whiteSpace: "nowrap" }}>
                        {Array.isArray(r[h]) ? normalizeMany2One(r[h]).label : r[h] == null ? "—" : String(r[h])}
                      </td>
                    ))}
                    <td style={{ padding: "10px 12px" }}>
                      <button
                        type="button"
                        onClick={() => setSelected(r)}
                        style={{ border: \`1px solid \${getAccent(2)}\`, background: \`\${getAccent(2)}14\`, color: getAccent(2), fontWeight: 800, borderRadius: 10, padding: "6px 10px", cursor: "pointer", fontSize: 11 }}
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {selected ? (
          <aside
            className="dash-in"
            style={{
              position: "fixed",
              right: 16,
              top: 96,
              width: 380,
              maxHeight: "calc(100vh - 120px)",
              overflow: "auto",
              background: C.white,
              borderRadius: 14,
              border: \`1px solid \${C.slate100}\`,
              boxShadow: "0 12px 40px rgba(15,23,42,.18)",
              padding: 16,
              zIndex: 60,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 900, color: getAccent(1), letterSpacing: "0.06em" }}>{MODEL}</div>
                <div style={{ fontSize: 16, fontWeight: 900, color: C.slate900, marginTop: 4 }}>{String(selected.name || selected.id)}</div>
              </div>
              <button type="button" onClick={() => setSelected(null)} style={{ border: "none", background: C.slate100, borderRadius: 10, padding: "8px 10px", cursor: "pointer", fontWeight: 800, fontSize: 12 }}>
                Close
              </button>
            </div>
            <pre style={{ margin: 0, fontSize: 11, color: C.slate700, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{JSON.stringify(selected, null, 2)}</pre>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
`;
}

function getModelFields(model, seed) {
  const base = ["id", "name", "create_date", "write_date"];
  const map = {
    "sale.order": ["name", "partner_id", "user_id", "date_order", "state", "amount_total", "invoice_status"],
    "crm.lead": ["name", "partner_id", "user_id", "stage_id", "expected_revenue", "probability", "type"],
    "stock.picking": ["name", "partner_id", "picking_type_id", "state", "scheduled_date", "user_id"],
    "account.move": ["name", "partner_id", "date", "state", "move_type", "amount_total", "amount_residual"],
    "hr.employee": ["name", "department_id", "job_id", "work_email", "company_id"],
    "purchase.order": ["name", "partner_id", "date_order", "state", "amount_total", "user_id"],
    "mrp.production": ["name", "product_id", "qty_producing", "state", "date_start", "user_id"],
    "project.task": ["name", "project_id", "user_ids", "stage_id", "date_deadline", "priority"],
    "helpdesk.ticket": ["name", "partner_id", "team_id", "stage_id", "priority", "user_id"],
    "mailing.mailing": ["subject", "state", "schedule_date", "user_id", "mailing_type_id", "active"],
    "account.analytic.line": ["name", "date", "employee_id", "project_id", "task_id", "unit_amount", "amount"],
    "pos.order": ["name", "partner_id", "date_order", "amount_total", "state", "user_id", "session_id"],
    "documents.document": ["name", "type_id", "folder_id", "owner_id", "create_date"],
    "approval.request": ["name", "request_status", "category_id", "request_owner_id", "date_confirmed", "amount"],
    "maintenance.request": ["name", "equipment_id", "maintenance_team_id", "stage_id", "request_date", "duration"],
    "fleet.vehicle": ["name", "model_id", "license_plate", "driver_id", "state_id", "odometer"],
    "hr.applicant": ["name", "partner_name", "job_id", "stage_id", "department_id", "user_id"],
    "hr.expense": ["name", "employee_id", "date", "state", "total_amount", "product_id"],
  };
  const f = map[model] || base;
  const extra = pick(["company_id", "currency_id"], seed);
  if (f.includes(extra)) return f;
  return [...f, extra].slice(0, 8);
}

function buildDatasetEntry(theme, catIdx, exIdx) {
  const rel = `category_${catIdx}/example_${exIdx}`;
  const fields = getModelFields(theme.model, hashSeed(catIdx, exIdx));
  const g1 = pick(theme.groupOptions, hashSeed(catIdx, exIdx), 0);
  const g2 = pick(theme.groupOptions, hashSeed(catIdx, exIdx), 2);
  const summary = `React dashboard for ${theme.title} using Odoo ${theme.model} with search_read, read_group, and filters.`;
  const instruction = `Build a ${theme.key} analytics dashboard with KPIs, SVG charts (bar, line, area, pie), filters, and a data table using Odoo JSON-RPC execute_kw on ${theme.model}.`;
  return {
    instruction,
    summary,
    tags: ["react", "odoo", "dashboard", "jsonrpc", "charts", theme.key],
    category: theme.key,
    architecture: {
      models: [theme.model],
      operations: ["authenticate", "execute_kw", "search_read", "read_group", "search_count"],
      features: ["filters", "charts", "kpi", "table", "detail_drawer", "date_range"],
    },
    files: {
      frontend: `${rel}/frontend.jsx`,
      api: `${rel}/api.js`,
      helpers: `${rel}/helpers.js`,
    },
  };
}

function main() {
  const dataset = [];
  for (let c = 1; c <= 20; c++) {
    const theme = CATEGORY_THEMES[c - 1];
    const dir = path.join(ROOT, `category_${c}`);
    fs.mkdirSync(dir, { recursive: true });
    for (let e = 1; e <= 50; e++) {
      const exDir = path.join(dir, `example_${e}`);
      fs.mkdirSync(exDir, { recursive: true });
      const seed = hashSeed(c, e);
      fs.writeFileSync(path.join(exDir, "helpers.js"), buildHelpersFile(theme, c, e, seed), "utf8");
      fs.writeFileSync(path.join(exDir, "api.js"), buildApiFile(theme, c, e, seed), "utf8");
      fs.writeFileSync(path.join(exDir, "frontend.jsx"), buildFrontendFile(theme, c, e, seed), "utf8");
      dataset.push(buildDatasetEntry(theme, c, e));
    }
  }
  fs.writeFileSync(path.join(ROOT, "dataset.json"), JSON.stringify(dataset, null, 2), "utf8");
  console.log(`Wrote ${dataset.length} dataset entries and ${20 * 50 * 3} files.`);
}

main();
