import { useState } from "react";

export function LoadExample() {
  const [itemLimit, setItemLimit] = useState(3);
  const threeItems = itemLimit === 3;

  return (
    <section className="panel example">
      <h2>Try a two-product example</h2>
      <p>Demand is 2 units of A and 3 of B. Together they need 17 cm³, but the van holds 10 cm³. Which units earn the most margin?</p>
      <fieldset className="example-limits">
        <legend>Maximum items in the example van</legend>
        {[3, 2].map(limit => (
          <button type="button" key={limit} aria-pressed={itemLimit === limit}
            onClick={() => setItemLimit(limit)}>{limit} items</button>
        ))}
      </fieldset>
      <table>
        <thead><tr><th>Product</th><th>Size per unit</th><th>Margin per unit</th><th>Units to load</th></tr></thead>
        <tbody>
          <tr><td>A</td><td>4 cm³</td><td>0.70</td><td>{threeItems ? 1 : 2}</td></tr>
          <tr><td>B</td><td>3 cm³</td><td>0.50</td><td>{threeItems ? 2 : 0}</td></tr>
        </tbody>
      </table>
      <p aria-live="polite" className="load-summary">{threeItems
        ? "1 A + 2 B fills all 10 cm³ and earns 1.70. Loading 2 A leaves too little space for B."
        : "2 A uses 8 cm³ and earns 1.40. The item limit is reached even though space remains."}</p>
      <p className="field-help">Use the route form to generate and save a plan from actual sales.</p>
    </section>
  );
}

export function AlgorithmGuide() {
  return (
    <details className="panel algorithm-guide">
      <summary>How sales become a loading plan</summary>
      <ol>
        <li><strong>Combine sales · Hash map</strong><p>Sales with the same route, product and date share one daily total. Selling twice in one day counts as one observed day.</p></li>
        <li><strong>Estimate demand · Observed-day average</strong><p>Average the daily totals before the forecast date and round to whole units. If the route has no observations, use other routes for that product. With no history anywhere in the window, the loading bound is zero.</p></li>
        <li><strong>Choose quantities · Bounded knapsack</strong><p>For each product, try quantities that fit demand, remaining space and remaining item slots. The C++ solver remembers the best margin for each remaining problem. Suffix bounds merge states when the remaining products cannot use the extra capacity.</p></li>
        <li><strong>Build the loading list · Reconstruction</strong><p>Follow the choices that achieved the best margin to recover the units of each product. The engine checks the resulting quantities against demand and both van limits.</p></li>
      </ol>
    </details>
  );
}
