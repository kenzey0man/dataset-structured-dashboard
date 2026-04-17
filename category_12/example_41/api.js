/**
 * Odoo JSON-RPC client (XML-RPC style over HTTP). Uses authenticate + execute_kw only.
 * Configure via environment or globalThis.__ODOO_CONFIG__ in your host app.
 */

const DEFAULT_TIMEOUT_MS = 46026;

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
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${r.statusText}`);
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
  const commonUrl = c.url.replace(/\/$/, "") + "/jsonrpc";
  uidCache = await jsonRpc(commonUrl, "common", "login", [c.db, c.login, c.password]);
  if (!uidCache) throw new Error("Odoo authentication failed (uid is falsy).");
  return uidCache;
}

export async function executeKw(model, method, args, kwargs) {
  const c = getConfig();
  const objectUrl = c.url.replace(/\/$/, "") + "/jsonrpc";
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
  const fg = fields && fields.length ? fields : ["unit_amount:sum"];
  const gb = Array.isArray(groupby) ? groupby : [groupby];
  return readGroup(model, domain, fg, gb, { limit: limit || 80, orderby: order || "" });
}

export function resetSession() {
  uidCache = null;
}

export const PRIMARY_MODEL = "account.analytic.line";
export const PRIMARY_SUM_FIELD = "unit_amount";
