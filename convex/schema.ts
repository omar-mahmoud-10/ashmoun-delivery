import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { orderStatus } from "./lib/orderStatus";
import { orderPayment, receivingAccount, shopTransfers } from "./lib/payment";

export const weeklyHours = v.array(
  v.object({
    day: v.number(),
    open: v.number(),
    close: v.number(),
  }),
);

export const optionGroup = v.object({
  key: v.string(),
  name: v.string(),
  min: v.number(),
  max: v.number(),
  options: v.array(
    v.object({ key: v.string(), name: v.string(), priceDelta: v.number() }),
  ),
});

export const cartSelection = v.object({
  groupKey: v.string(),
  optionKeys: v.array(v.string()),
});

export const orderShop = v.object({
  shopId: v.id("shops"),
  name: v.string(),
  rating: v.optional(v.number()),
});

export const geoPoint = v.object({ lat: v.number(), lng: v.number() });

export const bannerLink = v.union(
  v.object({ kind: v.literal("none") }),
  v.object({ kind: v.literal("shop"), shopId: v.id("shops") }),
  v.object({ kind: v.literal("section"), sectionId: v.id("homeSections") }),
);

export const sectionContent = v.union(
  v.object({ kind: v.literal("products"), ids: v.array(v.id("products")) }),
  v.object({ kind: v.literal("shops"), ids: v.array(v.id("shops")) }),
);

export default defineSchema({
  ...authTables,
  users: defineTable({
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    image: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    role: v.optional(v.union(v.literal("customer"), v.literal("admin"))),
  })
    .index("email", ["email"])
    .index("phone", ["phone"]),

  // Sign-in codes sent to each phone in the last hour.
  authCodeSends: defineTable({
    phone: v.string(),
    sentAt: v.array(v.number()),
  }).index("by_phone", ["phone"]),

  // One row per device; a token moves to whoever signed in last on that device.
  pushTokens: defineTable({
    token: v.string(),
    userId: v.id("users"),
  })
    .index("by_token", ["token"])
    .index("by_user", ["userId"]),

  // One row: the base delivery fee, the fee for each extra shop in an order, the minutes a driver needs, and the switch that pauses all ordering.
  deliverySettings: defineTable({
    fee: v.number(),
    extraShopFee: v.optional(v.number()),
    paused: v.boolean(),
    minutes: v.optional(v.number()),
  }),

  // One row: from which total an order is paid before the shops start, and the accounts that receive transfers.
  paymentSettings: defineTable({
    limit: v.number(),
    wallet: receivingAccount,
    instapay: receivingAccount,
  }),

  addresses: defineTable({
    userId: v.id("users"),
    street: v.string(),
    location: v.optional(geoPoint),
    // Addresses saved before names were dropped still carry these; nothing reads them.
    label: v.optional(v.string()),
    landmark: v.optional(v.string()),
    lastUsedAt: v.number(),
  }).index("by_user", ["userId", "lastUsedAt"]),

  categories: defineTable({
    name: v.string(),
    imageUrl: v.optional(v.string()),
    imageId: v.optional(v.id("_storage")),
    sortOrder: v.number(),
  }).index("by_sort", ["sortOrder"]),

  shops: defineTable({
    name: v.string(),
    categoryId: v.id("categories"),
    description: v.string(),
    imageUrl: v.optional(v.string()),
    imageId: v.optional(v.id("_storage")),
    hours: weeklyHours,
    paused: v.boolean(),
    minOrder: v.optional(v.number()),
    prepMinutes: v.number(),
    // Missing on shops that were never asked, which accept both.
    transfers: v.optional(shopTransfers),
    rating: v.number(),
    ratingCount: v.optional(v.number()),
    searchText: v.optional(v.string()),
  })
    .index("by_category", ["categoryId"])
    .searchIndex("search", { searchField: "searchText" }),

  menuSections: defineTable({
    shopId: v.id("shops"),
    name: v.string(),
    sortOrder: v.number(),
  }).index("by_shop", ["shopId", "sortOrder"]),

  products: defineTable({
    shopId: v.id("shops"),
    sectionId: v.id("menuSections"),
    name: v.string(),
    description: v.string(),
    price: v.number(),
    imageUrl: v.optional(v.string()),
    imageId: v.optional(v.id("_storage")),
    available: v.boolean(),
    optionGroups: v.array(optionGroup),
    searchText: v.optional(v.string()),
  })
    .index("by_shop", ["shopId"])
    .index("by_section", ["sectionId"])
    .searchIndex("search", { searchField: "searchText" }),

  homeBanners: defineTable({
    imageId: v.id("_storage"),
    imageUrl: v.string(),
    link: bannerLink,
    sortOrder: v.number(),
    visible: v.boolean(),
  }).index("by_sort", ["sortOrder"]),

  homeSections: defineTable({
    title: v.string(),
    content: sectionContent,
    sortOrder: v.number(),
    visible: v.boolean(),
  }).index("by_sort", ["sortOrder"]),

  drivers: defineTable({
    name: v.string(),
    phone: v.string(),
    active: v.boolean(),
  }),

  orders: defineTable({
    userId: v.id("users"),
    shops: v.optional(v.array(orderShop)),
    removedShops: v.optional(
      v.array(v.object({ shopId: v.id("shops"), name: v.string(), at: v.number(), by: v.id("users") })),
    ),
    // Orders placed before carts could mix shops; read every order through normalizeOrder.
    shopId: v.optional(v.id("shops")),
    shopName: v.optional(v.string()),
    rating: v.optional(v.number()),
    address: v.object({
      zoneName: v.optional(v.string()),
      street: v.string(),
      location: v.optional(geoPoint),
      // Orders placed before addresses lost their names still carry these; nothing reads them.
      label: v.optional(v.string()),
      landmark: v.optional(v.string()),
    }),
    customerName: v.string(),
    customerPhone: v.string(),
    items: v.array(
      v.object({
        productId: v.id("products"),
        shopId: v.optional(v.id("shops")),
        name: v.string(),
        optionsLabel: v.string(),
        unitPrice: v.number(),
        quantity: v.number(),
        selections: v.optional(v.array(cartSelection)),
        note: v.optional(v.string()),
      }),
    ),
    note: v.string(),
    subtotal: v.number(),
    deliveryFee: v.number(),
    extraShopFee: v.optional(v.number()),
    etaMinutes: v.optional(v.number()),
    total: v.number(),
    // Orders placed before transfers existed hold "cod"; read every order through normalizeOrder.
    payment: v.union(v.literal("cod"), orderPayment),
    status: orderStatus,
    history: v.array(
      v.object({ status: orderStatus, at: v.number(), by: v.id("users") }),
    ),
    driver: v.optional(v.object({ name: v.string(), phone: v.string() })),
    moneyPending: v.optional(v.boolean()),
  })
    .index("by_user", ["userId"])
    .index("by_status", ["status"])
    .index("by_money_pending", ["moneyPending"]),
});
