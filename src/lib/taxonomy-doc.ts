// The taxonomy as the registry publishes it (registry/catalog.json and registry/placement.json): one builder, so the two files can never differ.
import { categoryIcon, type CategoryIcon } from "./category-icons";

interface Category {
  name: string;
  slug: string;
  subs: readonly { name: string; slug: string }[];
}

export interface PublishedTaxonomy {
  number: number;
  name: string;
  slug: string;
  page: string;
  icon: CategoryIcon;
  subs: { name: string; slug: string; page: string }[];
}

/** Every category in its own order, empty ones included, with its number (its place in the list), its page and its pictogram. */
export function taxonomyDocument(categories: readonly Category[], site: string): PublishedTaxonomy[] {
  return categories.map((c, index) => ({
    number: index + 1,
    name: c.name,
    slug: c.slug,
    page: `${site}/blends/${c.slug}`,
    icon: categoryIcon(c.slug),
    subs: c.subs.map((s) => ({ name: s.name, slug: s.slug, page: `${site}/blends/${c.slug}/${s.slug}` })),
  }));
}
