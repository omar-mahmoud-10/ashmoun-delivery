import { internalMutation } from "./_generated/server";
import { searchText } from "./lib/search";

/** Fills `searchText` on shops and products written before it existed: `convex run migrations:backfillSearchText`. */
export const backfillSearchText = internalMutation({
  args: {},
  handler: async (ctx) => {
    let updated = 0;
    for (const table of ["shops", "products"] as const) {
      for (const doc of await ctx.db.query(table).collect()) {
        const text = searchText(doc);
        if (doc.searchText === text) continue;
        await ctx.db.patch(doc._id, { searchText: text });
        updated++;
      }
    }
    return updated;
  },
});
