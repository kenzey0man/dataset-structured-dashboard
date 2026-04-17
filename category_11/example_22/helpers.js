import React from "react";

export const DATASET_META = {
  category: "subscription",
  example: 22,
  primaryModel: "sale.order",
  dateField: "date_order",
};

const PALETTE = ["#6366f1","#10b981","#f59e0b","#f43f5e","#0ea5e9","#a855f7","#06b6d4"];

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
  const base = [["is_subscription","=",true]];
  if (Array.isArray(base) && base.length) domain.push(...base);

  const from = (filters.date_from || "").trim();
  const to = (filters.date_to || "").trim();
  const df = "date_order";
  if (from) domain.push([df, ">=", `${from} 00:00:00`]);
  if (to) domain.push([df, "<=", `${to} 23:59:59`]);

  const q = (filters.text_search || "").trim();
  if (q) domain.push(["name", "ilike", `%${q}%`]);

  const st = filters.state_filter;
  if (st && st !== "All") domain.push(["state", "=", st]);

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
