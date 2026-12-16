import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { matchesAllTerms, searchTerms, searchText } from "./lib/search";

export const categories = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("categories").withIndex("by_sort").collect();
  },
});

export const shops = query({
  args: { categoryId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const categoryId = args.categoryId === undefined ? null : ctx.db.normalizeId("categories", args.categoryId);
    if (args.categoryId !== undefined && categoryId === null) return [];
    return categoryId
      ? await ctx.db
          .query("shops")
          .withIndex("by_category", (q) => q.eq("categoryId", categoryId))
          .collect()
      : await ctx.db.query("shops").collect();
  },
});

export const category = query({
  args: { categoryId: v.string() },
  handler: async (ctx, args) => {
    const categoryId = ctx.db.normalizeId("categories", args.categoryId);
    return categoryId === null ? null : await ctx.db.get(categoryId);
  },
});

// Route params arrive as plain strings, so a stale or malformed id returns null.
export const shop = query({
  args: { shopId: v.string() },
  handler: async (ctx, args) => {
    const shopId = ctx.db.normalizeId("shops", args.shopId);
    const shop = shopId === null ? null : await ctx.db.get(shopId);
    if (shop === null) return null;
    const [sections, products] = await Promise.all([
      ctx.db
        .query("menuSections")
        .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
        .collect(),
      ctx.db
        .query("products")
        .withIndex("by_shop", (q) => q.eq("shopId", shop._id))
        .collect(),
    ]);
    return {
      shop,
      sections: sections
        .map((section) => ({
          ...section,
          products: products.filter((p) => p.sectionId === section._id),
        }))
        .filter((section) => section.products.length > 0),
    };
  },
});

export const product = query({
  args: { productId: v.string() },
  handler: async (ctx, args) => {
    const productId = ctx.db.normalizeId("products", args.productId);
    const product = productId === null ? null : await ctx.db.get(productId);
    const shop = product === null ? null : await ctx.db.get(product.shopId);
    if (product === null || shop === null) return null;
    return { product, shop };
  },
});

export const dishes = query({
  args: {},
  handler: async (ctx) => await ctx.db.query("products").collect(),
});

const SEARCH_SHOPS = 20;
const SEARCH_PRODUCTS = 100;
const DISHES_PER_SHOP = 3;

/**
 * Shops whose name or description matches come first, then shops by their best-matching dish, each with up to
 * three dishes (available first) and the ids of the rest. Every word of the query must start a word of the result,
 * or of its category: those shops come last.
 */
export const search = query({
  args: { text: v.string() },
  handler: async (ctx, { text }) => {
    const terms = searchTerms(text);
    if (terms.length === 0) return [];
    const searchQuery = terms.join(" ");
    const nameMatches = ({ name }: { name: string }) => matchesAllTerms(searchText({ name, description: "" }), terms);
    const [shops, products, categories] = await Promise.all([
      ctx.db
        .query("shops")
        .withSearchIndex("search", (q) => q.search("searchText", searchQuery))
        .take(SEARCH_SHOPS),
      ctx.db
        .query("products")
        .withSearchIndex("search", (q) => q.search("searchText", searchQuery))
        .take(SEARCH_PRODUCTS),
      ctx.db.query("categories").collect(),
    ]);
    const categoryShops = await Promise.all(
      categories.filter(nameMatches).map(({ _id }) =>
        ctx.db
          .query("shops")
          .withIndex("by_category", (q) => q.eq("categoryId", _id))
          .take(SEARCH_SHOPS),
      ),
    );
    const matches = (doc: { searchText?: string }) => matchesAllTerms(doc.searchText ?? "", terms);
    const score = (dish: Doc<"products">) => Number(dish.available) * 2 + Number(nameMatches(dish));

    const dishesByShop = new Map<Id<"shops">, Doc<"products">[]>();
    for (const shop of shops.filter(matches)) dishesByShop.set(shop._id, []);
    for (const product of products.filter(matches)) {
      dishesByShop.set(product.shopId, [...(dishesByShop.get(product.shopId) ?? []), product]);
    }
    for (const shop of categoryShops.flat()) if (!dishesByShop.has(shop._id)) dishesByShop.set(shop._id, []);

    const rank = ([shopId, dishes]: [Id<"shops">, Doc<"products">[]]) => {
      const shop = shops.find((s) => s._id === shopId);
      return shop !== undefined && nameMatches(shop) ? 2 : Number(dishes.some(nameMatches));
    };

    const groups = await Promise.all(
      [...dishesByShop]
        .toSorted((a, b) => rank(b) - rank(a))
        .slice(0, SEARCH_SHOPS)
        .map(async ([shopId, dishes]) => {
          const shop = shops.find((s) => s._id === shopId) ?? (await ctx.db.get(shopId));
          const ordered = dishes.toSorted((a, b) => score(b) - score(a));
          return shop === null
            ? null
            : { shop, dishes: ordered.slice(0, DISHES_PER_SHOP), moreDishIds: ordered.slice(DISHES_PER_SHOP).map((d) => d._id) };
        }),
    );
    return groups.filter((group) => group !== null);
  },
});
