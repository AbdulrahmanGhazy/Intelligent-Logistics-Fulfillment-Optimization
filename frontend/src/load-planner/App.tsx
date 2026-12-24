import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, eligibleVans, money, type Catalog, type Run, type Summary } from "../api";
import CargoScene from "./CargoScene";
import { buildRouteNameMap, routeName } from "./names";
import {
  DEMAND_SOURCES,
  categoryColor,
  categoryLabel,
  findArea,
  packRunInto3D,
  type PackedItem,
} from "./types";

type Tab = "load" | "table" | "history";
type PanelMode = "summary" | "categories" | "unallocated";

const card = "rounded-2xl border border-gray-200 bg-white p-3";
const btn =
  "rounded-lg border border-gray-200 px-3 py-1.5 text-sm transition hover:border-orange-500 disabled:opacity-50 disabled:cursor-not-allowed";
const on = "!border-orange-600 !bg-orange-600 text-white";
const field =
  "mt-1 w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-orange-500 focus:outline-none";
const fmt = (v: number) => v.toLocaleString("en");

export default function App() {
  const [tab, setTab] = useState<Tab>("load");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [runs, setRuns] = useState<Summary[]>([]);
  const [activeRun, setActiveRun] = useState<Run | null>(null);

  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingRunId, setLoadingRunId] = useState<number | null>(null);
  const [initError, setInitError] = useState("");

  // Scenario form state
  const [route, setRoute] = useState("");
  const [date, setDate] = useState("");
  const [windowDays, setWindowDays] = useState("30");
  const [volumeLimit, setVolumeLimit] = useState("");
  const [itemLimit, setItemLimit] = useState("");
  const [optimizing, setOptimizing] = useState(false);
  const [formError, setFormError] = useState("");

  // 3D & table UI state
  const [selected, setSelected] = useState<string>();
  const [query, setQuery] = useState("");
  const [unallocatedOnly, setUnallocatedOnly] = useState(false);
  const [xray, setXray] = useState(false);
  const [viewTick, setViewTick] = useState(0);
  const [mode, setMode] = useState<PanelMode>("summary");

  async function refreshRuns() {
    const list = await api<Summary[]>("/api/runs");
    setRuns(list);
    return list;
  }

  async function openRun(id: number, switchToLoad = true) {
    setLoadingRunId(id);
    setFormError("");
    try {
      const run = await api<Run>(`/api/runs/${id}`);
      setActiveRun(run);
      setSelected(undefined);
      if (switchToLoad) setTab("load");
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setLoadingRunId(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cat, list] = await Promise.all([
          api<Catalog>("/api/catalog"),
          api<Summary[]>("/api/runs"),
        ]);
        if (cancelled) return;
        setCatalog(cat);
        setRuns(list);

        const routeIds = [...new Set(cat.assignments.map((r) => r.route_id))].sort();
        const defaultRoute =
          routeIds.find((id) => eligibleVans(cat, id, cat.suggestedDate).length > 0) ||
          routeIds[0] ||
          "";
        setRoute(defaultRoute);
        setDate(cat.suggestedDate);

        if (list.length > 0) {
          const latest = await api<Run>(`/api/runs/${list[0].id}`);
          if (!cancelled) setActiveRun(latest);
        }
      } catch (e) {
        if (!cancelled) setInitError((e as Error).message);
      } finally {
        if (!cancelled) setLoadingInit(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const routeNameMap = useMemo(
    () => (catalog ? buildRouteNameMap(catalog.assignments) : new Map<string, string>()),
    [catalog],
  );
  const getRouteLabel = (id: string, area?: string) =>
    routeNameMap.get(id) ?? routeName(id, area);

  const routes = useMemo(
    () =>
      catalog
        ? [...new Set(catalog.assignments.map((r) => r.route_id))].sort((a, b) =>
            getRouteLabel(a).localeCompare(getRouteLabel(b)),
          )
        : [],
    [catalog, routeNameMap],
  );
  const [assignedVan] = catalog && route && date ? eligibleVans(catalog, route, date) : [];
  const vanCap = catalog?.vans.find((v) => v.van_id === assignedVan);
  const formArea = findArea(catalog, route, assignedVan ?? "", date);

  const packed = useMemo(
    () => (activeRun ? packRunInto3D(activeRun, catalog) : null),
    [activeRun, catalog],
  );
  const metaMap = useMemo(
    () => new Map((catalog?.products ?? []).map((p) => [p.product_id, p])),
    [catalog],
  );
  const evidenceMap = useMemo(
    () => new Map((activeRun?.result.scenario.products ?? []).map((p) => [p.product_id, p])),
    [activeRun],
  );

  const q = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!packed) return new Set<string>();
    return new Set(
      packed.items
        .filter((i) => !q || `${i.product_id} ${i.category} ${i.brand}`.toLowerCase().includes(q))
        .map((i) => i.id),
    );
  }, [packed, q]);

  const selectedItem = packed?.items.find((i) => i.id === selected);

  async function submitScenario(e: FormEvent) {
    e.preventDefault();
    if (!assignedVan) return;
    setOptimizing(true);
    setFormError("");
    try {
      const created = await api<Run>("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          route,
          van: assignedVan,
          date,
          window: Number(windowDays),
          volume: volumeLimit === "" ? null : Number(volumeLimit),
          items: itemLimit === "" ? null : Number(itemLimit),
        }),
      });
      setActiveRun(created);
      setSelected(undefined);
      setMode("summary");
      setTab("load");
      await refreshRuns();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setOptimizing(false);
    }
  }

  const renderDetails = (i: PackedItem) => {
    const rows: [string, string][] = [
      ["Product / Brand", `${i.product_id} · ${i.brand}`],
      ["Category", categoryLabel(i.category)],
      ["Estimated demand", `${fmt(i.estimated_demand)} units`],
      ["Allocated to load", `${fmt(i.allocated_quantity)} units`],
      ["Unallocated demand", `${fmt(i.unallocated_demand)} units`],
      ["Unit volume", `${fmt(i.unitVolumeCm3)} cm³`],
      ["Total volume used", `${fmt(i.used_volume_cm3)} cm³`],
      ["Unit margin", money(i.unitMarginMinor)],
      ["Total margin", money(i.estimated_margin_minor)],
      ["Bay section", i.section === 1 ? "1 (front)" : "2 (rear)"],
      ["Demand source", DEMAND_SOURCES[i.demandSource] ?? i.demandSource],
    ];
    return (
      <div className="text-xs">
        <dl className="grid grid-cols-2 gap-x-2 gap-y-1 tabular-nums">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-gray-500">{k}</dt>
              <dd className="text-right font-medium text-gray-900">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 rounded-lg bg-gray-50 p-2 text-gray-600">
          {i.observationCount > 0
            ? `${i.observedUnits} units sold across ${i.observationCount} observed route-days. Rounded average: ${i.estimated_demand} units.`
            : "No sales observations in this window. Demand estimate is zero."}
        </p>
        <div className="mt-2 flex gap-1.5">
          <button
            type="button"
            className={btn}
            onClick={() => {
              setSelected(i.id);
              setViewTick((v) => v + 1);
            }}
          >
            Locate in 3D
          </button>
        </div>
      </div>
    );
  };

  const scenario = activeRun?.result.scenario;
  const plan = activeRun?.result.plan;
  const volPct = plan ? Math.min(100, Math.max(0, plan.volume_utilization_pct)) : 0;

  const tableRows = useMemo(() => {
    if (!plan) return [];
    return plan.products.filter((row) => {
      const meta = metaMap.get(row.product_id);
      const hay = `${row.product_id} ${meta?.category ?? ""} ${meta?.brand ?? ""}`.toLowerCase();
      return (!q || hay.includes(q)) && (!unallocatedOnly || row.unallocated_demand > 0);
    });
  }, [plan, metaMap, q, unallocatedOnly]);

  const unallocatedRows = useMemo(
    () => (plan ? plan.products.filter((row) => row.unallocated_demand > 0) : []),
    [plan],
  );

  return (
    <div className="min-h-screen bg-[#F4F5F7] p-3 font-[Inter,sans-serif] tabular-nums text-gray-900">
      <header className={`${card} flex flex-wrap items-center gap-2`}>
        <b className="mr-3 text-xl">
          Fleet<span className="text-orange-600">Planner</span>
        </b>
        {(
          [
            ["load", "Vehicle Load"],
            ["table", "Allocation table"],
            ["history", "Run history"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`${btn} ${tab === id ? on : ""}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}

        <input
          className={`${btn} ml-auto w-56`}
          placeholder="Search product, brand, category"
          aria-label="Search products"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {activeRun && (
          <a
            className={`${btn} border-orange-200 bg-orange-50 font-medium text-orange-700 hover:bg-orange-100`}
            href={`/api/runs/${activeRun.id}/export`}
          >
            Export CSV
          </a>
        )}
        <span
          className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
          title="Connected to ASP.NET Core API, Python forecaster, C++ solver and SQL Server LocalDB"
        >
          ● Live API
        </span>
      </header>

      {initError && (
        <div role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Failed to connect to backend API: {initError}
        </div>
      )}

      {tab === "load" && (
        <main className="mt-3 grid gap-3 lg:grid-cols-[270px_minmax(0,1fr)_310px]">
          {/* Left sidebar: Live scenario form + saved runs */}
          <aside className="space-y-3 lg:max-h-[calc(100vh-92px)] lg:overflow-auto">
            <form onSubmit={submitScenario} className={card}>
              <h2 className="text-base font-semibold">Optimize a delivery</h2>
              <p className="mt-0.5 text-xs text-gray-500">
                Runs the Python forecaster + C++ solver and saves to SQL Server.
              </p>
              <fieldset disabled={optimizing || loadingInit || !catalog} className="mt-2.5 space-y-2.5 text-xs">
                <label className="block font-medium text-gray-700">
                  Delivery route
                  <select
                    className={field}
                    value={route}
                    onChange={(e) => {
                      setRoute(e.target.value);
                      setVolumeLimit("");
                      setItemLimit("");
                    }}
                  >
                    {routes.map((id) => (
                      <option key={id} value={id}>
                        {getRouteLabel(id)} ({id})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block font-medium text-gray-700">
                  Forecast date
                  <input
                    className={field}
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </label>

                <div className="rounded-xl border border-gray-100 bg-gray-50 px-2.5 py-2">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">Assigned van</span>
                    <b className="text-gray-900">{assignedVan || "None"}</b>
                  </div>
                  {assignedVan && vanCap ? (
                    <div className="mt-1 flex items-center justify-between text-[11px] text-gray-500">
                      <span>{formArea || "—"}</span>
                      <span>
                        {fmt(Number(vanCap.max_volume_cm3))} cm³ · {fmt(Number(vanCap.max_items))} items
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-amber-700">
                      Choose a date with an active van assignment.
                    </p>
                  )}
                </div>

                <label className="block font-medium text-gray-700">
                  Sales history (days)
                  <input
                    className={field}
                    type="number"
                    min="1"
                    required
                    value={windowDays}
                    onChange={(e) => setWindowDays(e.target.value)}
                  />
                </label>

                <details className="rounded-xl border border-gray-200 px-2.5 py-2">
                  <summary className="cursor-pointer font-medium text-gray-700">
                    Simulate lower capacity
                  </summary>
                  <div className="mt-2 space-y-2">
                    <label className="block text-gray-600">
                      Volume limit (cm³)
                      <input
                        className={field}
                        type="number"
                        min="0"
                        max={vanCap?.max_volume_cm3}
                        placeholder={vanCap?.max_volume_cm3}
                        value={volumeLimit}
                        onChange={(e) => setVolumeLimit(e.target.value)}
                      />
                    </label>
                    <label className="block text-gray-600">
                      Item limit
                      <input
                        className={field}
                        type="number"
                        min="0"
                        max={vanCap?.max_items}
                        placeholder={vanCap?.max_items}
                        value={itemLimit}
                        onChange={(e) => setItemLimit(e.target.value)}
                      />
                    </label>
                  </div>
                </details>

                <button
                  type="submit"
                  className={`${btn} ${on} w-full py-2 font-medium`}
                  disabled={!assignedVan || optimizing}
                >
                  {optimizing ? "Running C++ solver…" : "Generate & save plan"}
                </button>
              </fieldset>
              {formError && (
                <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">
                  {formError}
                </p>
              )}
            </form>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold">Saved runs ({runs.length})</h2>
                <button
                  type="button"
                  className="text-xs font-medium text-orange-600 hover:underline"
                  onClick={() => setTab("history")}
                >
                  View all
                </button>
              </div>
              {runs.slice(0, 8).map((r) => {
                const isActive = activeRun?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => openRun(r.id)}
                    className={`${card} block w-full text-left text-xs transition hover:border-orange-400 ${
                      isActive ? "!border-orange-500 bg-orange-50/40" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <b className="text-sm">Plan #{r.id}</b>
                      <span className="font-semibold text-orange-700">{money(r.marginMinor)}</span>
                    </div>
                    <div className="mt-0.5 text-gray-500">
                      {getRouteLabel(r.route)} · {r.van} · {r.forecastDate}
                    </div>
                  </button>
                );
              })}
              {!loadingInit && runs.length === 0 && (
                <p className={`${card} text-xs text-gray-500`}>
                  No saved runs yet. Generate a plan above to run the C++ optimizer.
                </p>
              )}
            </div>
          </aside>

          {/* Center stage: Active run header + 3D CargoScene + KPI mode panels */}
          <section className="min-w-0 space-y-3">
            {activeRun && scenario && plan && packed ? (
              <>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-3xl font-semibold tracking-tight">
                        Loading plan #{activeRun.id}
                      </h1>
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                        {plan.status} · {plan.execution_ms.toFixed(2)} ms
                      </span>
                      {loadingRunId === activeRun.id && (
                        <span className="text-xs text-gray-500">Loading…</span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500">
                      {getRouteLabel(scenario.route_id, packed.area)} ({scenario.route_id}) ·{" "}
                      {scenario.van_id} · {scenario.forecast_date} ·{" "}
                      {fmt(plan.total_items)} of {fmt(scenario.max_items)} items ·{" "}
                      {fmt(plan.used_volume_cm3)} / {fmt(scenario.max_volume_cm3)} cm³
                    </p>
                  </div>
                  <div className="w-48 text-right">
                    <b className="text-3xl">{plan.volume_utilization_pct.toFixed(0)}%</b> volume
                    <div
                      className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-gray-200"
                      role="progressbar"
                      aria-valuenow={Math.round(volPct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full rounded-full bg-orange-500 transition-all"
                        style={{ width: `${volPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className={`${card} relative h-[460px]`}>
                  {packed.items.length > 0 ? (
                    <CargoScene
                      key={`${activeRun.id}-${viewTick}`}
                      plan={packed}
                      selected={selected}
                      matches={matches}
                      xray={xray}
                      onSelect={setSelected}
                    />
                  ) : (
                    <div className="grid h-full place-items-center text-center text-sm text-gray-500">
                      <div>
                        <p className="font-semibold text-gray-800">0 units allocated in this plan</p>
                        <p className="mt-1 max-w-sm">
                          Either no sales history was found in the {scenario.window_days}-day window
                          before {scenario.forecast_date}, or capacity limits were set to zero.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Category legend */}
                  <div className="absolute bottom-3 left-3 flex flex-wrap gap-2 rounded-lg border border-gray-200 bg-white/95 px-2.5 py-1.5 text-[11px]">
                    {packed.categoryStats.map((c) => (
                      <span key={c.category} className="inline-flex items-center gap-1">
                        <span
                          className="inline-block size-2.5 rounded-sm"
                          style={{ backgroundColor: categoryColor(c.category) }}
                        />
                        {categoryLabel(c.category)}
                      </span>
                    ))}
                  </div>

                  {/* 3D controls */}
                  <div className="absolute bottom-3 right-3 flex gap-1">
                    <button
                      type="button"
                      className={`${btn} bg-white ${xray ? on : ""}`}
                      aria-pressed={xray}
                      onClick={() => setXray(!xray)}
                    >
                      X-ray
                    </button>
                    <button
                      type="button"
                      className={`${btn} bg-white`}
                      onClick={() => setViewTick((v) => v + 1)}
                    >
                      Reset view
                    </button>
                  </div>

                  {/* Selected SKU floating inspector */}
                  {selectedItem && (
                    <div className={`${card} absolute left-3 top-3 max-h-[385px] w-72 overflow-auto shadow-xl`}>
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <b className="flex items-center gap-1.5 text-sm leading-tight">
                            <span
                              className="inline-block size-3 shrink-0 rounded-sm"
                              style={{ backgroundColor: categoryColor(selectedItem.category) }}
                            />
                            <span className="truncate">{selectedItem.product_id}</span>
                          </b>
                          <p className="mt-0.5 pl-4 text-[11px] text-gray-500">
                            {selectedItem.brand} · {categoryLabel(selectedItem.category)}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="Close"
                          className="shrink-0 text-gray-500 hover:text-gray-900"
                          onClick={() => setSelected(undefined)}
                        >
                          ✕
                        </button>
                      </div>
                      {renderDetails(selectedItem)}
                    </div>
                  )}
                </div>

                {/* Mode switcher */}
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["summary", "Plan summary"],
                      ["categories", `By category (${packed.categoryStats.length})`],
                      ["unallocated", `Unallocated (${packed.unallocatedCount})`],
                    ] as [PanelMode, string][]
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      className={`${btn} ${mode === m ? on : "bg-white"}`}
                      onClick={() => setMode(m)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {mode === "summary" && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className={card}>
                      <p className="text-xs text-gray-500">Expected margin</p>
                      <b className="text-2xl text-orange-700">
                        {money(plan.estimated_margin_minor)}
                      </b>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {plan.constraints_valid ? "Constraints verified" : "Check constraints"}
                      </p>
                    </div>
                    <div className={card}>
                      <p className="text-xs text-gray-500">Items loaded</p>
                      <b className="text-2xl">{fmt(plan.total_items)}</b>
                      <p className="mt-0.5 text-xs text-gray-500">
                        of {fmt(scenario.max_items)} ({plan.item_utilization_pct.toFixed(1)}%)
                      </p>
                    </div>
                    <div className={card}>
                      <p className="text-xs text-gray-500">Volume used</p>
                      <b className="text-2xl">{plan.volume_utilization_pct.toFixed(1)}%</b>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {fmt(plan.used_volume_cm3)} / {fmt(scenario.max_volume_cm3)} cm³
                      </p>
                    </div>
                  </div>
                )}

                {mode === "categories" && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {packed.categoryStats.map((c) => (
                      <div key={c.category} className={card}>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <span
                            className="inline-block size-2.5 rounded-sm"
                            style={{ backgroundColor: categoryColor(c.category) }}
                          />
                          {categoryLabel(c.category)} · {c.skus} SKUs
                        </div>
                        <b className="mt-1 block text-xl">{money(c.marginMinor)}</b>
                        <p className="text-xs text-gray-500">
                          {fmt(c.units)} units · {fmt(c.volumeCm3)} cm³
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {mode === "unallocated" && (
                  <div className={card}>
                    {unallocatedRows.length === 0 ? (
                      <p className="text-sm text-emerald-700">
                        This plan covers all estimated demand ({fmt(plan.total_items)} units loaded).
                      </p>
                    ) : (
                      <div className="max-h-56 overflow-auto">
                        <table className="w-full text-right text-xs">
                          <thead>
                            <tr className="border-b text-gray-500">
                              <th className="py-1.5 text-left">Product</th>
                              <th className="py-1.5">Demand</th>
                              <th className="py-1.5">Loaded</th>
                              <th className="py-1.5">Left off</th>
                              <th className="py-1.5">Volume/unit</th>
                            </tr>
                          </thead>
                          <tbody>
                            {unallocatedRows.map((row) => {
                              const ev = evidenceMap.get(row.product_id);
                              return (
                                <tr key={row.product_id} className="border-b last:border-0">
                                  <td className="py-1.5 text-left font-medium">{row.product_id}</td>
                                  <td>{row.estimated_demand}</td>
                                  <td>{row.allocated_quantity}</td>
                                  <td className="font-semibold text-orange-700">
                                    {row.unallocated_demand}
                                  </td>
                                  <td>{ev?.volume_cm3 ? `${fmt(ev.volume_cm3)} cm³` : "—"}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {Object.entries(scenario.warnings).map(([code, count]) => (
                  <p
                    key={code}
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
                  >
                    {code === "product_master.margin_above_price"
                      ? `Data notice: ${count} source products have a unit margin above price.`
                      : `${code}: ${count}`}
                  </p>
                ))}
              </>
            ) : (
              <div className={`${card} grid h-[520px] place-items-center text-center text-sm text-gray-500`}>
                {loadingInit
                  ? "Loading catalog and saved plans from backend…"
                  : "Select a saved run on the left or click Generate & save plan to run the C++ optimizer."}
              </div>
            )}
          </section>

          {/* Right sidebar: Active run summary card + allocated products */}
          <aside className="space-y-2 lg:max-h-[calc(100vh-92px)] lg:overflow-auto">
            {activeRun && scenario && plan && packed && (
              <div className="rounded-2xl bg-[#141517] p-4 text-sm text-white">
                <div className="flex items-center justify-between">
                  <b>{scenario.van_id}</b>
                  <span className="text-xs font-medium text-emerald-400">
                    ● {plan.status}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-gray-400">
                  {getRouteLabel(scenario.route_id, packed.area)}
                  {packed.area ? ` · ${packed.area}` : ""} · {scenario.forecast_date}
                </p>
                <svg viewBox="0 0 260 48" className="my-2" aria-label="Route indicator">
                  <path
                    d="M6 38H88V14H178V30H254"
                    fill="none"
                    stroke="#f97316"
                    strokeWidth="3"
                  />
                  <circle cx="178" cy="14" r="5" fill="#fff" />
                </svg>
                <div className="flex items-center justify-between text-xs text-gray-300">
                  <span>{scenario.window_days}d history</span>
                  <span>{plan.execution_ms.toFixed(2)} ms</span>
                  <a
                    className="font-medium text-orange-400 hover:underline"
                    href={`/api/runs/${activeRun.id}/export`}
                  >
                    CSV ↓
                  </a>
                </div>
              </div>
            )}

            <h2 className="px-1 text-sm font-semibold">
              Allocated products ({packed ? packed.items.filter((i) => matches.has(i.id)).length : 0})
            </h2>

            {packed &&
              packed.items
                .filter((i) => matches.has(i.id))
                .map((i) => (
                  <details
                    key={i.id}
                    className={`${card} transition ${i.id === selected ? "!border-orange-500" : ""}`}
                    open={i.id === selected}
                  >
                    <summary
                      className="flex cursor-pointer items-center justify-between gap-2 text-xs"
                      onClick={(e) => {
                        e.preventDefault();
                        setSelected(i.id === selected ? undefined : i.id);
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 font-medium">
                        <span
                          className="inline-block size-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: categoryColor(i.category) }}
                        />
                        <span className="truncate">{i.product_id}</span>
                        <span className="shrink-0 font-normal text-gray-500">
                          × {i.allocated_quantity}
                        </span>
                      </span>
                      <span className="text-gray-600">{money(i.estimated_margin_minor)}</span>
                    </summary>
                    <div className="mt-2 border-t border-gray-100 pt-2">{renderDetails(i)}</div>
                  </details>
                ))}

            {packed && packed.items.length === 0 && (
              <p className={`${card} text-xs text-gray-500`}>Nothing allocated in this run.</p>
            )}
          </aside>
        </main>
      )}

      {tab === "table" && (
        <main className="mt-3 space-y-3">
          {activeRun && scenario && plan ? (
            <div className={card}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">
                    Loading plan #{activeRun.id} — Product allocation
                  </h2>
                  <p className="text-xs text-gray-500">
                    {getRouteLabel(scenario.route_id)} ({scenario.route_id}) · {scenario.van_id} ·{" "}
                    {scenario.forecast_date} · {fmt(plan.total_items)} of {fmt(scenario.max_items)}{" "}
                    items · margin {money(plan.estimated_margin_minor)}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    className="accent-orange-600"
                    checked={unallocatedOnly}
                    onChange={(e) => setUnallocatedOnly(e.target.checked)}
                  />
                  Unallocated only
                </label>
              </div>
              <div className="max-h-[70vh] overflow-auto">
                <table className="w-full text-right text-sm">
                  <thead className="sticky top-0 bg-gray-50 text-xs text-gray-500">
                    <tr>
                      <th className="p-2 text-left">Product</th>
                      <th className="p-2 text-left">Category</th>
                      <th className="p-2">Est. demand</th>
                      <th className="p-2">Loaded</th>
                      <th className="p-2">Left off</th>
                      <th className="p-2">Volume (cm³)</th>
                      <th className="p-2">Margin</th>
                      <th className="p-2 text-left">Demand source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableRows.map((row) => {
                      const meta = metaMap.get(row.product_id);
                      const ev = evidenceMap.get(row.product_id);
                      return (
                        <tr key={row.product_id} className="border-t border-gray-100 hover:bg-gray-50">
                          <td className="p-2 text-left">
                            <div className="font-medium">{row.product_id}</div>
                            <div className="text-[11px] text-gray-400">{meta?.brand ?? "—"}</div>
                          </td>
                          <td className="p-2 text-left">
                            {meta ? (
                              <span className="inline-flex items-center gap-1.5 text-xs">
                                <span
                                  className="inline-block size-2 rounded-sm"
                                  style={{ backgroundColor: categoryColor(meta.category) }}
                                />
                                {categoryLabel(meta.category)}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="p-2">{row.estimated_demand}</td>
                          <td className="p-2 font-semibold">{row.allocated_quantity}</td>
                          <td className="p-2">{row.unallocated_demand}</td>
                          <td className="p-2">{fmt(row.used_volume_cm3)}</td>
                          <td className="p-2">{money(row.estimated_margin_minor)}</td>
                          <td className="p-2 text-left text-xs text-gray-600">
                            <details>
                              <summary className="cursor-pointer">
                                {DEMAND_SOURCES[ev?.demand_source ?? ""] ?? "—"}
                              </summary>
                              <p className="mt-1 max-w-xs text-gray-500">
                                {ev?.observation_count
                                  ? `${ev.observed_units} units sold across ${ev.observation_count} observed route-days.`
                                  : "No sales observations in this window."}
                              </p>
                            </details>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!tableRows.length && (
                  <p className="p-4 text-center text-sm text-gray-500">No matching products.</p>
                )}
              </div>
            </div>
          ) : (
            <div className={card}>No active plan selected yet.</div>
          )}
        </main>
      )}

      {tab === "history" && (
        <main className="mt-3">
          <div className={card}>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Saved runs ({runs.length})</h2>
                <p className="text-xs text-gray-500">
                  Persisted in SQL Server LocalDB. Click any plan to inspect it in 3D.
                </p>
              </div>
              <button
                type="button"
                className={btn}
                onClick={() => refreshRuns()}
              >
                Refresh
              </button>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="p-2 text-left">Plan</th>
                    <th className="p-2 text-left">Route</th>
                    <th className="p-2 text-left">Van</th>
                    <th className="p-2 text-left">Forecast date</th>
                    <th className="p-2">Margin</th>
                    <th className="p-2">Export</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id} className="border-t border-gray-100 hover:bg-gray-50">
                      <td className="p-2 text-left">
                        <button
                          type="button"
                          className="font-medium text-orange-600 hover:underline"
                          onClick={() => openRun(r.id, true)}
                        >
                          Plan #{r.id}
                        </button>
                      </td>
                      <td className="p-2 text-left">
                        <div className="font-medium">{getRouteLabel(r.route)}</div>
                        <div className="text-[11px] text-gray-400">{r.route}</div>
                      </td>
                      <td className="p-2 text-left">{r.van}</td>
                      <td className="p-2 text-left">{r.forecastDate}</td>
                      <td className="p-2 font-medium">{money(r.marginMinor)}</td>
                      <td className="p-2">
                        <a
                          className="text-xs font-medium text-orange-600 hover:underline"
                          href={`/api/runs/${r.id}/export`}
                        >
                          CSV ↓
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!runs.length && (
                <p className="p-4 text-center text-sm text-gray-500">No saved runs yet.</p>
              )}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
