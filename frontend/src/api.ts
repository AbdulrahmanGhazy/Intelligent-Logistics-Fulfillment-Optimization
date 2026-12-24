export type ProductMeta = {
  product_id: string;
  brand: string;
  category: string;
  volume_cm3: string;
  unit_margin: string;
  price: string;
};

export type Catalog = {
  suggestedDate: string;
  assignments: {
    route_id: string;
    van_id: string;
    area: string;
    start_date: string;
  }[];
  vans: { van_id: string; max_items: string; max_volume_cm3: string }[];
  products?: ProductMeta[];
};

export type Allocation = {
  product_id: string;
  estimated_demand: number;
  allocated_quantity: number;
  unallocated_demand: number;
  used_volume_cm3: number;
  estimated_margin_minor: number;
};

export type Run = {
  id: number;
  createdAt: string;
  result: {
    scenario: {
      route_id: string;
      van_id: string;
      forecast_date: string;
      window_days: number;
      max_volume_cm3: number;
      max_items: number;
      warnings: Record<string, number>;
      products: {
        product_id: string;
        volume_cm3?: number;
        unit_margin_minor?: number;
        demand_limit?: number;
        demand_source: string;
        observation_count: number;
        observed_units: string;
      }[];
    };
    plan: {
      estimated_margin_minor: number;
      total_items: number;
      used_volume_cm3: number;
      volume_utilization_pct: number;
      item_utilization_pct: number;
      products: Allocation[];
      execution_ms: number;
      constraints_valid: boolean;
      status: string;
    };
  };
};

export type Summary = {
  id: number;
  route: string;
  van: string;
  forecastDate: string;
  marginMinor: number;
};

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    throw new Error(problem.detail || `Request failed (${response.status}).`);
  }
  return response.json();
}

export function eligibleVans(catalog: Catalog, route: string, date: string) {
  const rows = catalog.assignments.filter(
    (row) => row.route_id === route && row.start_date <= date,
  );
  const latest = rows.reduce(
    (max, row) => (row.start_date > max ? row.start_date : max),
    "",
  );
  const ids = new Set(
    rows.filter((row) => row.start_date === latest).map((row) => row.van_id),
  );
  return ids.size === 1 ? Array.from(ids) : [];
}

export const money = (minor: number) =>
  (minor / 100).toLocaleString("en", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
