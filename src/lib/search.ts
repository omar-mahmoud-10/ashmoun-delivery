import type { Doc } from "@/convex/_generated/dataModel";
import { matchesAllTerms, searchTerms, searchText } from "@/convex/lib/search";

export function textMatches(text: string, query: string) {
  const terms = searchTerms(query);
  if (terms.length === 0) return query.trim() === "";
  return matchesAllTerms(searchText({ name: text, description: "" }), terms);
}

export function shopMatches(shop: Pick<Doc<"shops">, "name" | "description">, query: string) {
  return textMatches(`${shop.name} ${shop.description}`, query);
}
