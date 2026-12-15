// Where each listed Blend sits in the taxonomy: read from registry/catalog.json, the generated list both acryl.dev and this site read.
// A catalog entry carries its placement (category, subcategory, page, screenshot); an entry without one is not shown in the browser until someone places it.
import { categories } from "./content";
import catalog from "../../registry/catalog.json";
import type { Placement } from "./placement-map";

export type { Placement };

interface Listed { id: string; placement: { category: string; subcategory: string | null } | null }
const placements: Record<string, Placement> = Object.fromEntries(
  (catalog as { entries: Listed[] }).entries.flatMap((e) =>
    e.placement === null ? [] : [[e.id, { category: e.placement.category, ...(e.placement.subcategory ? { subcategory: e.placement.subcategory } : {}) }]]),
);
export const placementFor = (id: string): Placement | undefined => placements[id];

/** The entries that have a taxonomy placement, with it; an entry without one is not shown in the browser until someone places it. */
export function placeEntries<T extends { id: string }>(entries: readonly T[]): Array<{ entry: T; placement: Placement }> {
  return entries
    .map((entry) => ({ entry, placement: placementFor(entry.id) }))
    .filter((item): item is { entry: T; placement: Placement } => item.placement !== undefined);
}

/**
 * A Blend's address: under its category and subcategory, `/blends/ai/ade/acryl.ade`, so the URL says where it sits. An entry without a
 * placement keeps the flat `/blends/b/<id>`, the address every Blend had before (that route still answers and forwards here).
 */
export function blendPath(id: string): string {
  const placement = placementFor(id);
  const category = placement && categories.find((c) => c.name === placement.category);
  const sub = category?.subs.find((s) => s.name === placement?.subcategory);
  return category && sub ? `/blends/${category.slug}/${sub.slug}/${id}` : `/blends/b/${id}`;
}
