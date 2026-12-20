import { createElement } from "react";
import { categoryIcon } from "../lib/category-icons";

/** A category's pictogram, drawn from the registry's one icon data (src/lib/category-icons.json); a category without one gets the neutral icon. */
export function CategoryIcon({ slug, size = 18, className = "" }: { slug: string; size?: number; className?: string }) {
  const icon = categoryIcon(slug);
  return <svg data-test="category-icon" data-icon={icon.name} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
    {icon.nodes.map(([tag, attributes], index) => createElement(tag, { key: index, ...attributes }))}
  </svg>;
}
