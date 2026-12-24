import { useState } from "react";
import { money, type Run } from "./api";

export function Plan({ run }: { run: Run }) {
  const { plan, scenario } = run.result;
  const [query, setQuery] = useState("");
  const [unallocated, setUnallocated] = useState(false);
  const evidence = new Map(scenario.products.map((p) => [p.product_id, p]));
  const rows = plan.products.filter(
    (p) =>
      p.product_id.toLowerCase().includes(query.toLowerCase()) &&
      (!unallocated || p.unallocated_demand > 0),
  );
  const unfilledUnits = plan.products.reduce((sum, row) => sum + row.unallocated_demand, 0);
  const sources: Record<string, string> = {
    route: "This route",
    other_routes: "Other routes",
    no_history: "No history",
  };
  return (
    <section className="results">
      <div className="heading">
        <div>
          <h2>Loading plan #{run.id}</h2>
          <p>
            {scenario.route_id} · {scenario.van_id} · {scenario.forecast_date}
          </p>
        </div>
        <a className="action" href={`/api/runs/${run.id}/export`}>
          Export CSV ↓
        </a>
      </div>
      <p className="load-summary">
        Load <strong>{plan.total_items.toLocaleString()} units</strong> onto {scenario.van_id}.
        {" "}{unfilledUnits
          ? `${unfilledUnits.toLocaleString()} estimated units are left off this plan. Select Unallocated only to review them.`
          : "This plan covers all estimated units."}
      </p>
      <div className="metrics">
        <div>
          <span>Expected margin</span>
          <strong>{money(plan.estimated_margin_minor)}</strong>
        </div>
        <div>
          <span>Items loaded</span>
          <strong>{plan.total_items.toLocaleString()}</strong>
          <small>of {scenario.max_items.toLocaleString()}</small>
        </div>
        <div>
          <span>Volume used</span>
          <strong>{plan.volume_utilization_pct.toFixed(1)}%</strong>
          <small>{plan.used_volume_cm3.toLocaleString()} cm³</small>
        </div>
      </div>
      <div className="panel">
        <h3>Capacity utilization</h3>
        {(
          [
            ["Volume", plan.volume_utilization_pct],
            ["Items", plan.item_utilization_pct],
          ] as const
        ).map(([label, value]) => (
          <div className="meter" key={label}>
            <span>{label}</span>
            <progress max="100" value={value} />
            <b>{value.toFixed(1)}%</b>
          </div>
        ))}
        <p className="meta">
          Optimal · Constraints verified · {scenario.window_days}-day history ·{" "}
          {plan.execution_ms.toFixed(1)} ms solver time
        </p>
        {Object.entries(scenario.warnings).map(([code, count]) => (
          <p className="notice" key={code}>
            {code === "product_master.margin_above_price"
              ? `${count} source products have a unit margin above price.`
              : `${code}: ${count}`}
          </p>
        ))}
      </div>
      <div className="panel">
        <h3>Product allocation</h3>
        <div className="filters">
          <input
            aria-label="Find product"
            placeholder="Find product ID"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <label>
            <input
              type="checkbox"
              checked={unallocated}
              onChange={(e) => setUnallocated(e.target.checked)}
            />{" "}
            Unallocated only
          </label>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Product",
                  "Estimated units",
                  "Units to load",
                  "Units left off",
                  "Margin",
                  "Demand source",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.product_id}>
                  <td>{p.product_id}</td>
                  <td>{p.estimated_demand}</td>
                  <td>
                    <b>{p.allocated_quantity}</b>
                  </td>
                  <td>{p.unallocated_demand}</td>
                  <td>{money(p.estimated_margin_minor)}</td>
                  <td>
                    <details className="forecast-evidence">
                      <summary>{sources[evidence.get(p.product_id)?.demand_source || ""]}</summary>
                      <p>{evidence.get(p.product_id)?.observation_count
                        ? `${evidence.get(p.product_id)?.observed_units} units sold across ${evidence.get(p.product_id)?.observation_count} observed route-days. Rounded average: ${p.estimated_demand} units.`
                        : "No sales observations in this window. The plan assigns zero units."}</p>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p>No matching products.</p>}
        </div>
      </div>
    </section>
  );
}
