import type { Allocation, Catalog, Run } from "../api";

// Scene dimensions in visual cm (proportional delivery bay: L=820, W=300, H=270).
export const BAY = { l: 820, w: 300, h: 270 };

export const CATEGORY_COLORS: Record<string, string> = {
  fragrance: "#f97316",
  haircare: "#0ea5e9",
  skincare: "#10b981",
  makeup: "#a855f7",
  other: "#eab308",
};

export const CATEGORY_LABELS: Record<string, string> = {
  fragrance: "Fragrance",
  haircare: "Haircare",
  skincare: "Skincare",
  makeup: "Makeup",
  other: "Other",
};

export const DEMAND_SOURCES: Record<string, string> = {
  route: "This route",
  other_routes: "Other routes",
  no_history: "No history",
};

export type ProductEvidence = {
  product_id: string;
  volume_cm3?: number;
  unit_margin_minor?: number;
  demand_limit?: number;
  demand_source: string;
  observation_count: number;
  observed_units: string;
};

export type PackedItem = Allocation & {
  id: string;
  brand: string;
  category: string;
  unitVolumeCm3: number;
  unitMarginMinor: number;
  demandSource: string;
  observationCount: number;
  observedUnits: string;
  // 3D placement inside BAY
  x: number;
  y: number;
  z: number;
  l: number;
  w: number;
  h: number;
  slices: number;
  section: 1 | 2;
};

export type PackedPlan = {
  run: Run;
  area: string;
  items: PackedItem[];
  unallocatedCount: number;
  unfilledUnits: number;
  bay: typeof BAY;
  categoryStats: {
    category: string;
    skus: number;
    units: number;
    volumeCm3: number;
    marginMinor: number;
  }[];
};

export function categoryColor(category: string): string {
  return CATEGORY_COLORS[category.toLowerCase()] ?? CATEGORY_COLORS.other;
}

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category.toLowerCase()] ?? category;
}

export function findArea(catalog: Catalog | null, route: string, van: string, date: string): string {
  if (!catalog) return "";
  const matches = catalog.assignments
    .filter((row) => row.route_id === route && row.van_id === van && row.start_date <= date)
    .sort((a, b) => (a.start_date < b.start_date ? 1 : -1));
  return matches[0]?.area ?? "";
}

/**
 * Deterministically packs all allocated products from a C++ solver run
 * into the 3D cargo bay with zero overlap and heights reflecting volume share
 * and overall van utilization.
 */
export function packRunInto3D(run: Run, catalog: Catalog | null): PackedPlan {
  const { scenario, plan } = run.result;
  const metaMap = new Map((catalog?.products ?? []).map((p) => [p.product_id, p]));
  const evidenceMap = new Map<string, ProductEvidence>(
    scenario.products.map((p) => [p.product_id, p]),
  );

  const allocated = plan.products
    .filter((p) => p.allocated_quantity > 0)
    .slice()
    .sort((a, b) => b.used_volume_cm3 - a.used_volume_cm3);

  const count = allocated.length;
  const utilRatio = Math.max(0.05, Math.min(1, plan.volume_utilization_pct / 100));
  const maxProdVol = Math.max(1, ...allocated.map((p) => p.used_volume_cm3));

  const pad = 12;
  const usableL = BAY.l - pad * 2;
  const usableW = BAY.w - pad * 2;
  const usableH = BAY.h - 14;

  // Choose grid columns (Z) and rows (X) close to square pallet footprints
  const cols =
    count <= 1
      ? 1
      : Math.max(1, Math.min(5, Math.round(Math.sqrt(count * (usableW / usableL)))));
  const rows = count === 0 ? 1 : Math.ceil(count / cols);

  const gap = count > 25 ? 4 : 8;
  const slotL = count <= 4 ? Math.min(160, (usableL - gap * (rows - 1)) / rows) : (usableL - gap * (rows - 1)) / rows;
  const slotW = count <= 4 ? Math.min(130, (usableW - gap * (cols - 1)) / cols) : (usableW - gap * (cols - 1)) / cols;

  const items: PackedItem[] = allocated.map((alloc, idx) => {
    const meta = metaMap.get(alloc.product_id);
    const ev = evidenceMap.get(alloc.product_id);
    const row = Math.floor(idx / cols);
    const col = idx % cols;

    // Slight proportional footprint scaling when there are very few items
    const volFrac = alloc.used_volume_cm3 / maxProdVol;
    const sizeScale = count <= 3 ? Math.max(0.55, Math.min(1, Math.cbrt(utilRatio * 8))) : 1;
    const l = Math.max(24, slotL * sizeScale);
    const w = Math.max(24, slotW * sizeScale);

    // Height tracks both relative volume among SKUs and overall van utilization
    const minH = 26;
    const maxAllowedH = usableH * (0.28 + 0.72 * utilRatio);
    const h = Math.max(minH, Math.min(usableH, minH + (maxAllowedH - minH) * Math.pow(volFrac, 0.55)));

    const x = pad + row * (slotL + gap);
    const z = pad + col * (slotW + gap);
    const slices = Math.min(Math.max(1, alloc.allocated_quantity), 5);
    const category = meta?.category ?? "other";
    const unitVolumeCm3 =
      ev?.volume_cm3 ??
      (alloc.allocated_quantity > 0 ? Math.round(alloc.used_volume_cm3 / alloc.allocated_quantity) : 0);
    const unitMarginMinor =
      ev?.unit_margin_minor ??
      (alloc.allocated_quantity > 0 ? Math.round(alloc.estimated_margin_minor / alloc.allocated_quantity) : 0);

    return {
      ...alloc,
      id: alloc.product_id,
      brand: meta?.brand ?? "—",
      category,
      unitVolumeCm3,
      unitMarginMinor,
      demandSource: ev?.demand_source ?? "no_history",
      observationCount: ev?.observation_count ?? 0,
      observedUnits: ev?.observed_units ?? "0",
      x,
      y: 0,
      z,
      l,
      w,
      h,
      slices,
      section: x + l / 2 < BAY.l / 2 ? 1 : 2,
    };
  });

  // Aggregate real stats by category
  const catMap = new Map<
    string,
    { category: string; skus: number; units: number; volumeCm3: number; marginMinor: number }
  >();
  for (const item of items) {
    const key = item.category.toLowerCase();
    const cur = catMap.get(key) ?? {
      category: key,
      skus: 0,
      units: 0,
      volumeCm3: 0,
      marginMinor: 0,
    };
    cur.skus += 1;
    cur.units += item.allocated_quantity;
    cur.volumeCm3 += item.used_volume_cm3;
    cur.marginMinor += item.estimated_margin_minor;
    catMap.set(key, cur);
  }
  const categoryStats = Array.from(catMap.values()).sort((a, b) => b.marginMinor - a.marginMinor);

  return {
    run,
    area: findArea(catalog, scenario.route_id, scenario.van_id, scenario.forecast_date),
    items,
    unallocatedCount: plan.products.filter((p) => p.unallocated_demand > 0).length,
    unfilledUnits: plan.products.reduce((sum, row) => sum + row.unallocated_demand, 0),
    bay: BAY,
    categoryStats,
  };
}
