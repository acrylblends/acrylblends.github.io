// The pictogram of each category: ONE source for every site that shows the taxonomy. The drawings are Lucide icons (ISC licence), kept here as data
// (src/lib/category-icons.json: the icon's name and its shapes, keyed by the category's slug). The build publishes them in registry/catalog.json and
// registry/placement.json (taxonomy[].icon), and acryl.dev and webboxes.ai draw what those files say; none keeps a list of its own.
// A category with no entry is drawn with the neutral icon, never left empty.
import data from "./category-icons.json";

/** One shape of an icon: its tag and attributes, in Lucide's own form. */
export type IconNode = [string, Record<string, string>][];

export interface CategoryIcon {
  name: string;
  nodes: IconNode;
}

const icons = data.icons as unknown as Record<string, CategoryIcon>;

export const FALLBACK_ICON = data.fallback as unknown as CategoryIcon;

/** The slugs that have a pictogram of their own. */
export const iconSlugs = Object.keys(icons);

export const categoryIcon = (slug: string): CategoryIcon => icons[slug] ?? FALLBACK_ICON;
