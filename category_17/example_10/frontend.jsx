import React from "react";
import {
  buildDomain,
  formatDateTime,
  formatMoney,
  formatNumber,
  getAccent,
  normalizeMany2One,
} from "./helpers.js";
import { fetchGrouped, fetchRecords, getConfig, odooLogin, searchCount } from "./api.js";

const FIELDS = ["name","equipment_id","maintenance_team_id","stage_id","request_date","duration","currency_id"];
const MODEL = "maintenance.request";
const DATE_FIELD = "request_date";
const SUM_FIELD = "duration";

const GLOBAL_STYLE = `
* { box-sizing: border-box; }
@keyframes dashIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
.dash-in { animation: dashIn 0.35s ease both; }
@keyframes skelPulse { 0%,100% { opacity: 1; } 50% { opacity: 0.35; } }
.skel { animation: skelPulse 1.1s ease-in-out infinite; border-radius: 8px; background: #e2e8f0; }
`;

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
    if (raw == null || raw === false) return `Row ${idx + 1}`;
    if (Array.isArray(raw) && raw.length === 2) return String(raw[1]).slice(0, 28);
    if (typeof raw === "object" && raw.display_name) return String(raw.display_name).slice(0, 28);
    return String(raw).slice(0, 28) || `Row ${idx + 1}`;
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
    return { y: yOf(v), label: v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(v % 1 === 0 ? 0 : 1) };
  });
  const gradId = `g_${accentColor.replace("#", "")}`;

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
    <text key={i} x={0} y={0} transform={`translate(${xOf(i)},${PAD.top + cH + 10}) rotate(-36)`} textAnchor="end" fontSize="9" fill={C.slate400}>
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
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: "block" }}>
          {defs}
          {grid}
          {yLabels}
          {xLabels}
          {axes}
          {data.map((d, i) => {
            const bh = ((d.value - minVal) / range) * cH;
            const by = PAD.top + cH - bh;
            return (
              <g key={i} style={{ cursor: "pointer" }} onMouseEnter={(e) => showTip(e, `${d.label}: ${d.value.toLocaleString()}`)} onMouseLeave={hideTip}>
                <rect x={xOf(i) - bw / 2} y={by} width={bw} height={bh} fill={`url(#${gradId})`} rx="4" />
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
    const pts = data.map((d, i) => `${xOf(i)},${yOf(d.value)}`).join(" ");
    return (
      <div style={{ position: "relative" }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: "block" }}>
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
              onMouseEnter={(e) => showTip(e, `${d.label}: ${d.value.toLocaleString()}`)}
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
      `M ${xOf(0)},${baseline} ` + data.map((d, i) => `L ${xOf(i)},${yOf(d.value)}`).join(" ") + ` L ${xOf(data.length - 1)},${baseline} Z`;
    const top = data.map((d, i) => `${xOf(i)},${yOf(d.value)}`).join(" ");
    return (
      <div style={{ position: "relative" }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: "block" }}>
          {defs}
          {grid}
          {yLabels}
          {xLabels}
          {axes}
          <path d={areaPath} fill={`url(#${gradId})`} />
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
              onMouseEnter={(e) => showTip(e, `${d.label}: ${d.value.toLocaleString()}`)}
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
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: "block" }}>
          {slices.map(({ i, d, x1, y1, x2, y2, large, sweep }) => {
            if (sweep < 0.001) return null;
            const fill = PIE_COLORS[i % PIE_COLORS.length];
            return (
              <path
                key={i}
                d={`M ${cx},${cy} L ${x1},${y1} A ${r},${r} 0 ${large} 1 ${x2},${y2} Z`}
                fill={fill}
                stroke={C.white}
                strokeWidth="2"
                style={{ cursor: "pointer" }}
                onMouseEnter={(e) => showTip(e, `${d.label}: ${d.value.toLocaleString()} (${((d.value / total) * 100).toFixed(1)}%)`)}
                onMouseLeave={hideTip}
              />
            );
          })}
          {slices.slice(0, 10).map(({ i, d }) => {
            const fill = PIE_COLORS[i % PIE_COLORS.length];
            const ly = 18 + i * rowH;
            const pct = ((d.value / total) * 100).toFixed(1);
            return (
              <g key={`lg-${i}`}>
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
        background: `linear-gradient(145deg, ${C.white} 0%, ${C.slate50} 100%)`,
        borderRadius: 16,
        border: `1px solid ${C.slate100}`,
        boxShadow: "0 2px 12px rgba(15,23,42,.08)",
        overflow: "hidden",
      }}
    >
      <header style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: `1px solid ${C.slate100}` }}>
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
                border: chartType === m ? `2px solid ${accent}` : `1px solid ${C.slate200}`,
                background: chartType === m ? `${accent}18` : C.white,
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
  const debouncedQ = useDebounced(filters.text_search, 357);

  const [rows, setRows] = React.useState([]);
  const [rgA, setRgA] = React.useState([]);
  const [rgB, setRgB] = React.useState([]);
  const [timeline, setTimeline] = React.useState([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [err, setErr] = React.useState("");
  const [chartA, setChartA] = React.useState("line");
  const [chartB, setChartB] = React.useState("area");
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
        const order = DATE_FIELD ? `${DATE_FIELD} desc` : "id desc";
        const [list, ga, gb, cnt] = await Promise.all([
          fetchRecords({ model: MODEL, domain, fields: FIELDS, limit: 317, order }),
          fetchGrouped({
            model: MODEL,
            domain,
            groupby: "maintenance_team_id",
            fields: ["duration:sum", "__count"],
            limit: 80,
            order: "duration_sum desc",
          }),
          fetchGrouped({
            model: MODEL,
            domain,
            groupby: "user_id",
            fields: ["duration:sum", "__count"],
            limit: 80,
            order: "duration_sum desc",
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
      { k: "Records (page)", v: formatNumber(n, 0), sub: `model: ${MODEL}`, color: getAccent(0) },
      { k: "Total (filtered)", v: formatNumber(totalCount, 0), sub: "search_count", color: getAccent(1) },
      SUM_FIELD ? { k: "Sum on page", v: formatMoney(total, "USD"), sub: SUM_FIELD, color: getAccent(2) } : { k: "Avg / row", v: formatNumber(n ? 1 : 0, 2), sub: "info", color: getAccent(2) },
      { k: "Partners", v: formatNumber(uniqPartners, 0), sub: "unique partner_id", color: getAccent(3) },
    ];
  }, [rows, totalCount]);

  const filterActive = !!(filters.date_from || filters.date_to || debouncedQ || filters.state_filter !== "All" || filters.user_id || filters.partner_id || filters.stage_id);

  return (
    <div style={{ minHeight: "100vh", background: `linear-gradient(165deg, ${C.slate50} 0%, #eef2ff 45%, ${C.slate50} 100%)`, fontFamily: "Inter, system-ui, sans-serif" }}>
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
              <h1 style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 900 }}>Maintenance Analytics · maintenance #10</h1>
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
            <div key={k.k} className="dash-in" style={{ background: C.white, borderRadius: 14, padding: "14px 16px", border: `1px solid ${C.slate100}`, boxShadow: "0 2px 10px rgba(15,23,42,.06)", borderLeft: `4px solid ${k.color}` }}>
              <div style={{ fontSize: 10, color: C.slate500, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em" }}>{k.k}</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: C.slate900, marginTop: 6 }}>{loading ? "…" : k.v}</div>
              <div style={{ fontSize: 11, color: C.slate400, marginTop: 4 }}>{k.sub}</div>
            </div>
          ))}
        </section>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 16, marginBottom: 16 }}>
          <ChartCard
            title="Primary breakdown"
            subtitle={`read_group · maintenance_team_id`}
            accent={getAccent(0)}
            chartType={chartA}
            onChartType={setChartA}
            rows={rgA}
            loading={loading}
            err={err}
          />
          <ChartCard
            title="Secondary breakdown"
            subtitle={`read_group · user_id`}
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
              subtitle={`aggregateByDay · ${DATE_FIELD} · ${SUM_FIELD}`}
              accent={getAccent(4)}
              chartType={chartT}
              onChartType={setChartT}
              rows={timeline.map((r) => ({ day: r.day, duration_sum: r.rollup }))}
              loading={loading}
              err={err}
            />
          </div>
        ) : null}

        <section style={{ background: C.white, borderRadius: 14, border: `1px solid ${C.slate100}`, overflow: "hidden", boxShadow: "0 2px 10px rgba(15,23,42,.06)" }}>
          <div style={{ padding: "12px 16px", borderBottom: `1px solid ${C.slate100}`, fontWeight: 900, fontSize: 13, color: C.slate900 }}>Recent records</div>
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
                  <tr key={r.id} style={{ borderBottom: `1px solid ${C.slate100}` }}>
                    {FIELDS.slice(0, 6).map((h) => (
                      <td key={h} style={{ padding: "10px 12px", color: C.slate700, verticalAlign: "middle", whiteSpace: "nowrap" }}>
                        {Array.isArray(r[h]) ? normalizeMany2One(r[h]).label : r[h] == null ? "—" : String(r[h])}
                      </td>
                    ))}
                    <td style={{ padding: "10px 12px" }}>
                      <button
                        type="button"
                        onClick={() => setSelected(r)}
                        style={{ border: `1px solid ${getAccent(2)}`, background: `${getAccent(2)}14`, color: getAccent(2), fontWeight: 800, borderRadius: 10, padding: "6px 10px", cursor: "pointer", fontSize: 11 }}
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
              border: `1px solid ${C.slate100}`,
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
