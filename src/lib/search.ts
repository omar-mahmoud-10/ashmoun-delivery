import type { Doc } from "@/convex/_generated/dataModel";
import { matchesAllTerms, searchTerms, searchText } from "@/convex/lib/search";

export function textMatches(text: string, query: string) {
  return matchesAllTerms(searchText({ name: text, description: "" }), searchTerms(query));
}

export function shopMatches(shop: Pick<Doc<"shops">, "name" | "description">, query: string) {
  return textMatches(`${shop.name} ${shop.description}`, query);
}
