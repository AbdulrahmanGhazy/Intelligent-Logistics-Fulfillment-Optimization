import { useState, type FormEvent } from "react";
import { api, eligibleVans, type Catalog, type Run } from "./api";

export function ScenarioForm({
  catalog,
  onComplete,
}: {
  catalog: Catalog;
  onComplete: (run: Run) => void;
}) {
  const routes = [
    ...new Set(catalog.assignments.map((row) => row.route_id)),
  ].sort();
  const [route, setRoute] = useState(
    routes.find(
      (id) => eligibleVans(catalog, id, catalog.suggestedDate).length,
    ) || routes[0],
  );
  const [date, setDate] = useState(catalog.suggestedDate);
  const [window, setWindow] = useState("30");
  const [volume, setVolume] = useState("");
  const [items, setItems] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [van] = eligibleVans(catalog, route, date);
  const capacity = catalog.vans.find((row) => row.van_id === van);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const run = await api<Run>("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          route,
          van,
          date,
          window: Number(window),
          volume: volume === "" ? null : Number(volume),
          items: items === "" ? null : Number(items),
        }),
      });
      onComplete(run);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    <form onSubmit={submit} className="panel config">
      <h2>Plan a delivery</h2>
      <fieldset disabled={busy}>
        <label>
          Delivery route
          <select value={route} onChange={(e) => setRoute(e.target.value)}>
            {routes.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        </label>
        <label>
          Forecast date
          <input
            required
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        {!van && <p role="status" className="notice">Choose a date with an active van assignment.</p>}
        <label>
          Sales history (days)
          <input
            type="number"
            min="1"
            required
            aria-describedby="history-help"
            value={window}
            onChange={(e) => setWindow(e.target.value)}
          />
        </label>
        <p id="history-help" className="field-help">Sales before the forecast date are used to estimate how many units of each product the route needs.</p>
        <details>
          <summary>Simulate lower capacity</summary>
          <p className="field-help">Leave these blank to use the full van. Lower either limit to plan for space or items already reserved.</p>
          <label>
            Volume limit (cm³)
            <input
              type="number"
              min="0"
              max={capacity?.max_volume_cm3}
              placeholder={capacity?.max_volume_cm3}
              value={volume}
              onChange={(e) => setVolume(e.target.value)}
            />
          </label>
          <label>
            Item limit
            <input
              type="number"
              min="0"
              max={capacity?.max_items}
              placeholder={capacity?.max_items}
              value={items}
              onChange={(e) => setItems(e.target.value)}
            />
          </label>
        </details>
        <button className="primary" disabled={!van || busy}>
          {busy ? "Generating plan…" : "Generate & save plan"}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
    <section className="vehicle-stage" aria-label="Selected vehicle and capacity">
      <figure className="vehicle-preview">
        <div className="vehicle-caption">
          <span>Assigned vehicle</span>
          <h2>{van || "No assignment"}</h2>
        </div>
        <img src="/images/delivery-truck.png" alt="Illustration of an orange delivery truck" width="1536" height="1024" />
        <figcaption>Vehicle illustration</figcaption>
      </figure>
      <aside className="dispatch-summary">
        <div><span className="dispatch-label">Delivery route</span><h3>{route}</h3>
          <p>{catalog.assignments.find(row => row.route_id === route && row.van_id === van && row.start_date <= date)?.area}</p></div>
        <dl>
          <dt>Delivery date</dt><dd>{date || "Choose a date"}</dd>
          <dt>Available volume</dt><dd>{capacity ? Number(volume || capacity.max_volume_cm3).toLocaleString() : "—"} <small>cm³</small></dd>
          <dt>Item limit</dt><dd>{capacity ? Number(items || capacity.max_items).toLocaleString() : "—"} <small>units</small></dd>
        </dl>
      </aside>
    </section>
    </>
  );
}
