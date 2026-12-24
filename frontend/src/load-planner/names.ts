// Deterministic human-friendly display names for delivery routes.
// Underlying CSV / API / database IDs (R001, VAN015) remain unchanged.

const AREA_HUBS: Record<string, string[]> = {
  GreaterCairo: [
    "Nasr City", "Maadi", "Heliopolis", "Zamalek", "New Cairo", "6th of October",
    "Sheikh Zayed", "Mohandessin", "Dokki", "Shubra", "Abbasiya", "Haram",
    "Faisal", "Tagamoa", "Rehab City", "Madinaty", "Shorouk", "Obour City",
  ],
  Delta: [
    "Tanta", "Mansoura", "Zagazig", "Damanhur", "Kafr El Sheikh", "Benha",
    "Damietta", "Mahalla", "Shibin El Kom", "Mit Ghamr", "Talkha", "Zifta",
    "Bilbeis", "Desouk", "Qalyub", "Banha East", "Samanoud", "Aga",
    "Fakous", "Kafr El Zayat", "Sadat City", "Menouf", "Ashmoun", "Belqas",
    "Sherbin", "Abu Hammad", "Minya El Qamh",
  ],
  Canal: [
    "Suez Port", "Ismailia", "Port Said", "Port Fuad", "Qantara", "Fayed",
    "Ain Sokhna", "Abu Suweir", "El Arish", "Ras Sidr", "Ataka", "Arbaeen",
    "Bahr El Baqar", "El Tal El Kebir", "Sharm Link", "Suez Central", "North Pier", "Canal South",
    "East Bank", "Suez Gate",
  ],
  Coastal: [
    "Alexandria", "Smouha", "Gleem", "Sidi Gaber", "Montaza", "Miami",
    "Agami", "Borg El Arab", "Marsa Matrouh", "El Alamein", "Marina", "Ras El Hekma",
    "Sidi Abdelrahman", "Abu Qir", "Mandara", "Stanley", "Roushdy", "San Stefano",
    "Louran", "North Coast",
  ],
  UpperEgypt: [
    "Luxor", "Aswan", "Assiut", "Minya", "Sohag", "Qena",
    "Beni Suef", "Faiyum", "Mallawi", "Edfu", "Kom Ombo", "Esna",
    "Nag Hammadi", "Girga", "Akhmim", "Tahta", "Dairut", "Samalut",
    "Abu Qurqas", "Bani Mazar", "Hurghada", "Safaga", "El Gouna", "Quseir",
  ],
};

const ROUTE_SUFFIXES = [
  "Express", "Loop", "Hub", "Direct", "Corridor", "Run", "Line", "Link",
];

function hashInt(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Format route ID + area into a consistent, readable Egyptian route name. */
export function routeName(routeId: string, area?: string): string {
  const num = Number(routeId.replace(/\D/g, "")) || hashInt(routeId);
  const pool = (area && AREA_HUBS[area]) || Object.values(AREA_HUBS).flat();
  const hubIdx = (num * 7 + (hashInt(routeId) % 5)) % pool.length;
  const suffixIdx = (num * 3 + Math.floor(num / pool.length)) % ROUTE_SUFFIXES.length;
  return `${pool[hubIdx]} ${ROUTE_SUFFIXES[suffixIdx]}`;
}

/** Build a guaranteed-unique lookup map for all routes in a catalog. */
export function buildRouteNameMap(
  assignments: { route_id: string; area: string }[],
): Map<string, string> {
  const areaByRoute = new Map<string, string>();
  for (const a of assignments) {
    if (!areaByRoute.has(a.route_id)) areaByRoute.set(a.route_id, a.area);
  }

  const map = new Map<string, string>();
  const used = new Set<string>();
  const ordered = Array.from(areaByRoute.entries()).sort(
    ([a], [b]) => hashInt(a) - hashInt(b),
  );

  for (const [id, area] of ordered) {
    const pool = AREA_HUBS[area] ?? Object.values(AREA_HUBS).flat();
    const h = hashInt(id);
    let chosen = "";
    for (let attempt = 0; attempt < pool.length * ROUTE_SUFFIXES.length; attempt++) {
      const hub = pool[(h + attempt * 5) % pool.length];
      const suffix = ROUTE_SUFFIXES[(Math.floor(h / 7) + attempt * 3) % ROUTE_SUFFIXES.length];
      const candidate = `${hub} ${suffix}`;
      if (!used.has(candidate)) {
        chosen = candidate;
        break;
      }
    }
    if (!chosen) chosen = routeName(id, area);
    used.add(chosen);
    map.set(id, chosen);
  }
  return map;
}
