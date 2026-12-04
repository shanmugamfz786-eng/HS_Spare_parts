export interface NavSubItem {
  name: string;
  slug: string;
  description?: string;
}

export interface NavCategoryItem {
  id: string;
  name: string;
  slug: string;
  href: string;
  isDirectLink?: boolean;
  external?: boolean;
  highlight?: boolean;
  badge?: string;
  description?: string;
  subcategories: NavSubItem[];
}

/**
 * Top-Level Navigation Taxonomy for HS Spare Parts
 * Sourced directly from docs/12_NAVBAR_CATEGORY_REFERENCE.md
 *
 * Rules:
 * 1. "All Categories" row under search is removed completely.
 * 2. Categories 1-8 have approved dropdown items in exact order.
 * 3. "Stock Clearance" is a direct link with NO dropdown or chevron.
 */
export const NAVBAR_CATEGORIES: NavCategoryItem[] = [
  {
    id: "suspension-steering",
    name: "Suspension & Steering",
    slug: "suspension-steering",
    href: "/categories/suspension-steering",
    subcategories: [
      { name: "Struts and Shock absorbers", slug: "struts-and-shock-absorbers" },
      { name: "Bushes, Strut mount & Kits", slug: "bushes-strut-mount-kits" },
      { name: "Coil Springs", slug: "coil-springs" },
      { name: "Tie Rod End / Outer Ball Joint", slug: "tie-rod-end-outer-ball-joint" },
      { name: "Rack End / Steering Ball Joint", slug: "rack-end-steering-ball-joint" },
      { name: "Stabilizer Link", slug: "stabilizer-link" },
      { name: "Control Arm", slug: "control-arm" },
      { name: "Suspension Ball Joint", slug: "suspension-ball-joint" },
      { name: "Steering Box Assembly / Rack assembly", slug: "steering-box-assembly-rack-assembly" },
      { name: "Power Steering Pump", slug: "power-steering-pump" },
      { name: "Gas Spring / Dicky Shocks", slug: "gas-spring-dicky-shocks" },
      { name: "Power Steering Oil", slug: "power-steering-oil" },
      { name: "Other suspension & Steering parts", slug: "other-suspension-steering-parts" },
    ],
  },
  {
    id: "body-parts",
    name: "Body Parts",
    slug: "body-parts",
    href: "/categories/body-parts",
    subcategories: [
      { name: "Rear View", slug: "rear-view" },
      { name: "Headlights", slug: "headlights" },
      { name: "Tail Lights", slug: "tail-lights" },
      { name: "Fog Lights & Indicator Lights", slug: "fog-lights-indicator-lights" },
      { name: "Bumpers", slug: "bumpers" },
      { name: "Fender & Fender Liner", slug: "fender-fender-liner" },
      { name: "Bonnet", slug: "bonnet" },
      { name: "Doors, Locks & Handles", slug: "doors-locks-handles" },
      { name: "Grills", slug: "grills" },
      { name: "Other Body Parts", slug: "other-body-parts" },
    ],
  },
  {
    id: "hvac",
    name: "HVAC",
    slug: "hvac",
    href: "/categories/hvac",
    subcategories: [
      { name: "Radiator", slug: "radiator" },
      { name: "Intercooler", slug: "intercooler" },
      { name: "AC compressor", slug: "ac-compressor" },
      { name: "Condensor", slug: "condensor" },
      { name: "Evaporator / Cooling Coil", slug: "evaporator-cooling-coil" },
      { name: "Fans", slug: "fans" },
      { name: "Cabin Filter", slug: "cabin-filter" },
      { name: "Coolant Oil", slug: "coolant-oil" },
      { name: "Radiator Hose", slug: "radiator-hose" },
      { name: "Heater Hose", slug: "heater-hose" },
      { name: "AC Gas", slug: "ac-gas" },
    ],
  },
  {
    id: "engine-parts",
    name: "Engine Parts",
    slug: "engine-parts",
    href: "/categories/engine-parts",
    subcategories: [
      { name: "Filters – Air, Oil, Fuel", slug: "filters-air-oil-fuel" },
      { name: "Piston, Rings, Liners", slug: "piston-rings-liners" },
      { name: "Main & Connect Bearing", slug: "main-connect-bearing" },
      { name: "Oil Cooler & Assembly", slug: "oil-cooler-assembly" },
      { name: "Fuel Pump Motor / Assy", slug: "fuel-pump-motor-assy" },
      { name: "Thermostat & Parts", slug: "thermostat-parts" },
      { name: "Gasket & Seals", slug: "gasket-seals" },
      { name: "Engine Belts", slug: "engine-belts" },
      { name: "Timing Tensioners & Idler Pulley", slug: "timing-tensioners-idler-pulley" },
      { name: "Timing Kit", slug: "timing-kit" },
      { name: "Water Pump", slug: "water-pump" },
      { name: "Turbo chargers", slug: "turbo-chargers" },
      { name: "Mountings", slug: "mountings" },
      { name: "Valves", slug: "valves" },
      { name: "Fuel Injectors", slug: "fuel-injectors" },
      { name: "Cylinder Head Parts", slug: "cylinder-head-parts" },
    ],
  },
  {
    id: "transmission",
    name: "Transmission",
    slug: "transmission",
    href: "/categories/transmission",
    subcategories: [
      { name: "Clutch Set", slug: "clutch-set" },
      { name: "Drive Shafts / Propeller Shafts & Parts", slug: "drive-shafts-propeller-shafts-parts" },
      { name: "Flywheel", slug: "flywheel" },
      { name: "Clutch Bearing / Clutch Slave Cylinder (CSC)", slug: "clutch-bearing-clutch-slave-cylinder-csc" },
      { name: "Clutch Master Cylinder/CMC", slug: "clutch-master-cylinder-cmc" },
      { name: "Clutch Cables", slug: "clutch-cables" },
      { name: "Wheel Bearings", slug: "wheel-bearings" },
      { name: "Gear & Transmission Oil", slug: "gear-transmission-oil" },
    ],
  },
  {
    id: "brake",
    name: "Brake",
    slug: "brake",
    href: "/categories/brake",
    subcategories: [
      { name: "Brake Pads", slug: "brake-pads" },
      { name: "Disc Rotors", slug: "disc-rotors" },
      { name: "Brake Shoes", slug: "brake-shoes" },
      { name: "Brake Drums", slug: "brake-drums" },
      { name: "Brake Master Cylinder", slug: "brake-master-cylinder" },
      { name: "Wheel Cylinder", slug: "wheel-cylinder" },
      { name: "Brake Booster", slug: "brake-booster" },
      { name: "Brake Oil", slug: "brake-oil" },
      { name: "Other brake parts", slug: "other-brake-parts" },
    ],
  },
  {
    id: "electrical",
    name: "Electrical",
    slug: "electrical",
    href: "/categories/electrical",
    subcategories: [
      { name: "Alternator Assembly", slug: "alternator-assembly" },
      { name: "Alternator Parts", slug: "alternator-parts" },
      { name: "Starter Motor Assembly", slug: "starter-motor-assembly" },
      { name: "Starter Motor Parts", slug: "starter-motor-parts" },
      { name: "Horns", slug: "horns" },
      { name: "Clock Springs", slug: "clock-springs" },
      { name: "Bulbs", slug: "bulbs" },
      { name: "Spark Plugs", slug: "spark-plugs" },
      { name: "Ignition Coil & Plug Wires", slug: "ignition-coil-plug-wires" },
      { name: "Sensors", slug: "sensors" },
      { name: "Power Window Switches", slug: "power-window-switches" },
      { name: "Switches", slug: "switches" },
      { name: "Meters & Gauges", slug: "meters-gauges" },
      { name: "Control Cables", slug: "control-cables" },
      { name: "Glow plugs", slug: "glow-plugs" },
    ],
  },
  {
    id: "accessories",
    name: "Accessories",
    slug: "accessories",
    href: "/categories/accessories",
    subcategories: [
      { name: "Alloy Wheels", slug: "alloy-wheels" },
      { name: "Wheel Covers & Caps", slug: "wheel-covers-caps" },
      { name: "Wiper Blade", slug: "wiper-blade" },
      { name: "Wiper Arm & Link", slug: "wiper-arm-link" },
      { name: "Perfumes", slug: "perfumes" },
      { name: "Mobile Holder", slug: "mobile-holder" },
      { name: "Car Infotainment", slug: "car-infotainment" },
      { name: "Car Care", slug: "car-care" },
      { name: "Others", slug: "others" },
    ],
  },
  {
    id: "stock-clearance",
    name: "Stock Clearance",
    slug: "stock-clearance",
    href: "",
    isDirectLink: true,
    external: false,
    highlight: true,
    badge: "Special Offer",
    subcategories: [], // Must NOT have a dropdown or submenu
  },
];

import {
  CATEGORY_SLUG_ALIASES,
  resolveCanonicalCategorySlug,
} from "./approved-catalogue";

export {
  CATEGORY_SLUG_ALIASES,
  resolveCanonicalCategorySlug,
};

/**
 * Ensures the "Stock Clearance" category is always positioned at the very end of any category list.
 */
export function ensureStockClearanceAtEnd<T extends { slug?: string }>(items: T[]): T[] {
  const withoutClearance = items.filter(
    (c) => c.slug?.toLowerCase() !== "stock-clearance"
  );
  const clearance = items.filter(
    (c) => c.slug?.toLowerCase() === "stock-clearance"
  );
  return [...withoutClearance, ...clearance];
}

/**
 * Dynamically registers a custom top-level category into NAVBAR_CATEGORIES.
 * Guarantees that "Stock Clearance" remains the last category in the list.
 */
export function registerCustomCategory(cat: {
  name: string;
  slug: string;
  description?: string;
  subcategories?: NavSubItem[];
}): boolean {
  const slugClean = cat.slug.trim().toLowerCase();
  const canon = resolveCanonicalCategorySlug(cat.slug).toLowerCase();
  DELETED_CATEGORY_SLUGS.delete(slugClean);
  DELETED_CATEGORY_SLUGS.delete(canon);
  DELETED_CATEGORY_SLUGS.delete(cat.name.trim().toLowerCase());

  const existing = NAVBAR_CATEGORIES.find(
    (c) => c.slug.toLowerCase() === slugClean || c.id === slugClean
  );
  if (existing) {
    return false;
  }

  const newItem: NavCategoryItem = {
    id: slugClean,
    name: cat.name.trim(),
    slug: slugClean,
    href: `/categories/${slugClean}`,
    subcategories: cat.subcategories || [],
  };

  const clearanceIndex = NAVBAR_CATEGORIES.findIndex(
    (c) => c.slug.toLowerCase() === "stock-clearance"
  );

  if (clearanceIndex !== -1) {
    NAVBAR_CATEGORIES.splice(clearanceIndex, 0, newItem);
  } else {
    NAVBAR_CATEGORIES.push(newItem);
  }

  return true;
}

const DELETED_CATEGORY_SLUGS = new Set<string>();
const DELETED_SUBCATEGORY_KEYS = new Set<string>();

/**
 * Dynamically unregisters (deletes) a top-level category and all its subcategories from NAVBAR_CATEGORIES.
 */
export function unregisterCategory(categorySlug: string): boolean {
  const slugClean = categorySlug.trim().toLowerCase();
  const canon = resolveCanonicalCategorySlug(categorySlug).toLowerCase();
  DELETED_CATEGORY_SLUGS.add(slugClean);
  DELETED_CATEGORY_SLUGS.add(canon);

  const index = NAVBAR_CATEGORIES.findIndex(
    (c) =>
      c.slug.toLowerCase() === slugClean ||
      c.slug.toLowerCase() === canon ||
      c.id.toLowerCase() === slugClean ||
      c.id.toLowerCase() === canon
  );
  if (index !== -1) {
    NAVBAR_CATEGORIES.splice(index, 1);
    return true;
  }
  return false;
}

/**
 * Checks whether a category slug has been deleted.
 */
export function isCategoryDeleted(categorySlug: string): boolean {
  const slugClean = categorySlug.trim().toLowerCase();
  const canon = resolveCanonicalCategorySlug(categorySlug).toLowerCase();
  return DELETED_CATEGORY_SLUGS.has(slugClean) || DELETED_CATEGORY_SLUGS.has(canon);
}

/**
 * Synchronizes a list of deleted category slugs into NAVBAR_CATEGORIES.
 */
export function syncDeletedCategories(slugs: string[]): void {
  for (const s of slugs) {
    unregisterCategory(s);
  }
}

/**
 * Checks whether a subcategory under a given category slug has been deleted.
 */
export function isSubcategoryDeleted(categorySlug: string, subcategorySlug: string): boolean {
  const catClean = categorySlug.trim().toLowerCase();
  const canon = resolveCanonicalCategorySlug(categorySlug).toLowerCase();
  const subClean = subcategorySlug.trim().toLowerCase();
  return (
    DELETED_SUBCATEGORY_KEYS.has(`${catClean}:${subClean}`) ||
    DELETED_SUBCATEGORY_KEYS.has(`${canon}:${subClean}`)
  );
}

/**
 * Dynamically unregisters (deletes) a subcategory from a category in NAVBAR_CATEGORIES.
 */
export function unregisterCustomSubcategory(categorySlug: string, subcategorySlug: string): boolean {
  const catClean = categorySlug.trim().toLowerCase();
  const canon = resolveCanonicalCategorySlug(categorySlug).toLowerCase();
  const subClean = subcategorySlug.trim().toLowerCase();

  DELETED_SUBCATEGORY_KEYS.add(`${catClean}:${subClean}`);
  DELETED_SUBCATEGORY_KEYS.add(`${canon}:${subClean}`);

  let removed = false;
  for (const cat of NAVBAR_CATEGORIES) {
    if (
      cat.slug.toLowerCase() === catClean ||
      cat.slug.toLowerCase() === canon ||
      resolveCanonicalCategorySlug(cat.slug).toLowerCase() === canon ||
      cat.id.toLowerCase() === catClean ||
      cat.id.toLowerCase() === canon
    ) {
      const idx = cat.subcategories.findIndex(
        (s) => s.slug.trim().toLowerCase() === subClean
      );
      if (idx !== -1) {
        cat.subcategories.splice(idx, 1);
        removed = true;
      }
    }
  }
  return removed;
}

/**
 * Synchronizes a list of deleted subcategories into NAVBAR_CATEGORIES.
 */
export function syncDeletedSubcategories(items: Array<{ categorySlug: string; slug: string }>): void {
  for (const item of items) {
    unregisterCustomSubcategory(item.categorySlug, item.slug);
  }
}

/**
 * Dynamically registers a custom subcategory into NAVBAR_CATEGORIES.
 */
export function registerCustomSubcategory(categorySlug: string, sub: NavSubItem): boolean {
  const slugClean = categorySlug.trim().toLowerCase();
  const canon = resolveCanonicalCategorySlug(categorySlug).toLowerCase();
  const subSlugClean = sub.slug.trim().toLowerCase();

  // If registering a subcategory, un-delete it from deleted keys
  DELETED_SUBCATEGORY_KEYS.delete(`${slugClean}:${subSlugClean}`);
  DELETED_SUBCATEGORY_KEYS.delete(`${canon}:${subSlugClean}`);

  const cat = NAVBAR_CATEGORIES.find(
    (c) =>
      c.slug.toLowerCase() === slugClean ||
      c.slug.toLowerCase() === canon ||
      resolveCanonicalCategorySlug(c.slug).toLowerCase() === canon ||
      c.id.toLowerCase() === slugClean ||
      c.id.toLowerCase() === canon
  );
  if (!cat) return false;
  if (!cat.subcategories.some((s) => s.slug.trim().toLowerCase() === subSlugClean)) {
    cat.subcategories.push({
      name: sub.name.trim(),
      slug: subSlugClean,
      description: sub.description,
    });
    return true;
  }
  return false;
}
