import { type Infer, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { type ActionCtx, internalAction, internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { WeeklyHours } from "./lib/hours";
import { searchText } from "./lib/search";
import type { bannerLink, optionGroup, sectionContent } from "./schema";

type OptionGroup = Infer<typeof optionGroup>;

export type SeedProduct = {
  name: string;
  description: string;
  price: number;
  image?: string;
  available?: boolean;
  optionGroups?: OptionGroup[];
};

export type SeedCatalog = {
  categories: { key: string; name: string; image?: string; cutout?: string }[];
  shops: {
    category: string;
    name: string;
    description: string;
    image?: string;
    hours: WeeklyHours;
    paused?: boolean;
    prepMinutes: number;
    rating: number;
    menu: { section: string; products: SeedProduct[] }[];
  }[];
  drivers: { name: string; phone: string }[];
};

export type SeedHome = {
  banners: { image: string; link: { kind: "none" } | { kind: "shop"; shop: string } | { kind: "section"; section: string } }[];
  sections: { title: string; kind: "products" | "shops"; entries: string[] }[];
};

export const h = (hour: number) => hour * 60;
export const everyDay = (open: number, close: number, closedDays: number[] = []): WeeklyHours =>
  [0, 1, 2, 3, 4, 5, 6]
    .filter((day) => !closedDays.includes(day))
    .map((day) => ({ day, open, close }));

const catalog: SeedCatalog = {
  categories: [
    { key: "restaurant", name: "مطاعم", image: "category-restaurant", cutout: "cutout-restaurant" },
    { key: "supermarket", name: "سوبر ماركت", image: "category-supermarket", cutout: "cutout-supermarket" },
    { key: "grocery", name: "بقالة", image: "category-grocery", cutout: "cutout-grocery" },
    { key: "bakery", name: "مخابز", image: "category-bakery", cutout: "cutout-bakery" },
    { key: "pharmacy", name: "صيدليات", image: "category-pharmacy", cutout: "cutout-pharmacy" },
  ],
  shops: [
    {
      category: "restaurant",
      name: "مطعم أبو علي",
      description: "مشويات وطواجن وأكل بيتي",
      image: "abu-ali-restaurant",
      hours: everyDay(h(11), h(24)),
      prepMinutes: 30,
      rating: 4.8,
      menu: [
        {
          section: "مشويات",
          products: [
            { name: "ميكس كباب وكفتة (ربع كيلو)", description: "مع رز بسمتي وسلطات وعيش بلدي سخن", price: 185, image: "kebab-kofta-mix-250-g", optionGroups: [{key: "extras", name: "إضافات", min: 0, max: 2, options: [{key: "extra-rice", name: "رز زيادة", priceDelta: 15}, {key: "extra-tahini", name: "طحينة زيادة", priceDelta: 10}]}] },
            { name: "نص فرخة مشوية على الفحم", description: "متبلة بالليمون والتوابل البلدي، مع رز وطحينة", price: 140, image: "half-charcoal-grilled-chicken", optionGroups: [{key: "marinade", name: "التتبيلة", min: 1, max: 1, options: [{key: "lemon", name: "ليمون وتوابل", priceDelta: 0}, {key: "bbq", name: "باربكيو", priceDelta: 0}]}] },
            { name: "طرب ضاني مشوي", description: "ضاني ملفوف بالدهن مع رز وسلطات", price: 190, image: "grilled-lamb-tarb", available: false },
          ],
        },
        {
          section: "سندوتشات",
          products: [
            { name: "سندوتش كفتة بالعيش البلدي", description: "كفتة على الفحم مع طحينة وخضار", price: 45, image: "kofta-sandwich-in-baladi-bread", optionGroups: [{key: "extras", name: "إضافات", min: 0, max: 2, options: [{key: "cheese", name: "جبنة", priceDelta: 5}, {key: "fries", name: "بطاطس", priceDelta: 10}]}] },
            { name: "سندوتش كبدة إسكندراني", description: "كبدة بالفلفل والتوم والليمون", price: 35, image: "alexandrian-liver-sandwich" },
          ],
        },
        {
          section: "طواجن",
          products: [
            { name: "طاجن بامية باللحمة", description: "في فخار الفرن مع رز أبيض", price: 120, image: "okra-lamb-tagine" },
          ],
        },
        {
          section: "مقبلات",
          products: [
            { name: "سلطة طحينة", description: "طحينة سمسم بالليمون والكمون", price: 15, image: "tahini-salad" },
          ],
        },
      ],
    },
    {
      category: "supermarket",
      name: "سوبر ماركت النور",
      description: "بقالة جافة وألبان ومنظفات",
      image: "al-nour-supermarket",
      hours: everyDay(h(8), h(23)),
      prepMinutes: 15,
      rating: 4.5,
      menu: [
        {
          section: "بقالة جافة",
          products: [
            { name: "زيت عباد الشمس كريستال 1 لتر", description: "", price: 85, image: "crystal-sunflower-oil-1-l" },
            { name: "سكر الضحى 1 كيلو", description: "", price: 38, image: "el-doha-sugar-1-kg" },
            { name: "رز الضحى مصري 1 كيلو", description: "", price: 34, image: "el-doha-egyptian-rice-1-kg" },
            { name: "شاي العروسة 250 جم", description: "", price: 45, image: "el-arousa-tea-250-g" },
          ],
        },
        {
          section: "ألبان",
          products: [
            { name: "جبنة دومتي بيضا 500 جم", description: "", price: 42, image: "domty-white-cheese-500-g", available: false },
            { name: "لبن جهينة كامل الدسم 1 لتر", description: "", price: 36, image: "juhayna-full-cream-milk-1-l" },
          ],
        },
        {
          section: "منظفات",
          products: [
            { name: "بريل سائل أطباق 650 مل", description: "", price: 32, image: "pril-dish-soap-650-ml" },
          ],
        },
      ],
    },
    {
      category: "pharmacy",
      name: "صيدلية الشفاء",
      description: "أدوية ومستلزمات طبية وأطفال",
      image: "al-shifa-pharmacy",
      hours: everyDay(0, 0),
      prepMinutes: 10,
      rating: 4.9,
      menu: [
        {
          section: "أدوية من غير روشتة",
          products: [
            { name: "بنادول إكسترا (24 قرص)", description: "", price: 45, image: "panadol-extra-24-tablets" },
            { name: "كونجستال (20 قرص)", description: "", price: 36, image: "congestal-20-tablets" },
          ],
        },
        {
          section: "عناية",
          products: [
            { name: "كمامات طبية (10 قطع)", description: "", price: 25, image: "medical-masks-10-pcs" },
            { name: "ترمومتر ديجيتال", description: "", price: 90, image: "digital-thermometer" },
          ],
        },
        {
          section: "أطفال",
          products: [
            { name: "بامبرز مقاس 4 (44 حفاضة)", description: "", price: 320, image: "pampers-size-4-44-pcs" },
            { name: "سيريلاك قمح باللبن 125 جم", description: "", price: 55, image: "cerelac-wheat-milk-125-g", available: false },
          ],
        },
      ],
    },
    {
      category: "grocery",
      name: "بقالة الأمانة",
      description: "فول وبيض وجبن وكل طلبات البيت",
      image: "al-amana-grocery",
      hours: everyDay(h(7), h(22)),
      prepMinutes: 10,
      rating: 4.4,
      menu: [
        {
          section: "فطار",
          products: [
            { name: "فول مدمس (كيس)", description: "سخن من القدرة الصبح", price: 10, image: "foul-medames-bag" },
            { name: "بيض بلدي (طبق 30)", description: "", price: 165, image: "farm-eggs-tray-of-30" },
            { name: "جبنة قريش (نص كيلو)", description: "", price: 40, image: "areesh-cheese-500-g" },
          ],
        },
        {
          section: "أساسيات",
          products: [
            { name: "عسل أسود (1 كيلو)", description: "", price: 55, image: "molasses-1-kg" },
            { name: "طحينة (250 جم)", description: "", price: 35, image: "tahini-250-g" },
            { name: "عدس أصفر (1 كيلو)", description: "", price: 60, image: "yellow-lentils-1-kg" },
          ],
        },
      ],
    },
    {
      category: "restaurant",
      name: "مطعم الشام الأصيل",
      description: "شاورما ووجبات سوري",
      image: "al-sham-al-aseel",
      hours: everyDay(h(12), h(1)),
      prepMinutes: 25,
      rating: 4.6,
      menu: [
        {
          section: "شاورما",
          products: [
            { name: "سندوتش شاورما فراخ", description: "بالتومية والمخلل في عيش صاج", price: 60, image: "chicken-shawarma-sandwich", optionGroups: [{key: "size", name: "الحجم", min: 1, max: 1, options: [{key: "regular", name: "عادي", priceDelta: 0}, {key: "super", name: "سوبر", priceDelta: 25}]}, {key: "sauces", name: "الصوصات", min: 0, max: 2, options: [{key: "garlic", name: "تومية زيادة", priceDelta: 0}, {key: "tahini", name: "طحينة", priceDelta: 0}, {key: "hot", name: "حار", priceDelta: 0}]}] },
            { name: "سندوتش شاورما لحمة", description: "بالطحينة والبصل والبقدونس", price: 75, image: "beef-shawarma-sandwich" },
          ],
        },
        {
          section: "وجبات",
          products: [
            { name: "وجبة شاورما عربي", description: "مقطّعة مع بطاطس وتومية ومخلل", price: 110, image: "arabi-shawarma-meal" },
            { name: "فتة شاورما فراخ", description: "عيش محمص ورز وصوص زبادي", price: 95, image: "chicken-shawarma-fatteh" },
          ],
        },
      ],
    },
    {
      category: "bakery",
      name: "فرن البركة",
      description: "عيش بلدي وفطير ومخبوزات",
      image: "al-baraka-bakery",
      hours: everyDay(h(6), h(14)),
      paused: true,
      prepMinutes: 10,
      rating: 4.7,
      menu: [
        {
          section: "عيش",
          products: [
            { name: "عيش بلدي (10 أرغفة)", description: "", price: 10, image: "baladi-bread-10-loaves" },
            { name: "عيش شامي (5 أرغفة)", description: "", price: 10, image: "shami-bread-5-loaves" },
          ],
        },
        {
          section: "فطير ومخبوزات",
          products: [
            { name: "فطير مشلتت بالسمن البلدي", description: "طبقات هشة، يتقدم مع عسل وجبنة", price: 90, image: "feteer-meshaltet-with-ghee", optionGroups: [{key: "filling", name: "الحشو", min: 1, max: 1, options: [{key: "plain", name: "سادة", priceDelta: 0}, {key: "cheese", name: "بالجبنة", priceDelta: 20}, {key: "meat", name: "باللحمة", priceDelta: 40}]}] },
            { name: "بقسماط بالسمسم (نص كيلو)", description: "", price: 40, image: "sesame-rusks-500-g" },
            { name: "كحك بالعجوة (نص كيلو)", description: "", price: 80, image: "date-kahk-500-g" },
          ],
        },
      ],
    },
  ],
  drivers: [
    { name: "محمود حسن", phone: "01001234567" },
    { name: "أحمد سعيد", phone: "01112345678" },
  ],
};

const home: SeedHome = {
  banners: [
    { image: "banner-special-offers", link: { kind: "section", section: "عروض خاصة" } },
    { image: "banner-abu-ali-grill", link: { kind: "shop", shop: "مطعم أبو علي" } },
    { image: "banner-breakfast", link: { kind: "section", section: "فطار البيت" } },
    { image: "banner-pharmacy-24h", link: { kind: "shop", shop: "صيدلية الشفاء" } },
  ],
  sections: [
    {
      title: "عروض خاصة",
      kind: "products",
      entries: [
        "وجبة شاورما عربي",
        "فتة شاورما فراخ",
        "سندوتش كفتة بالعيش البلدي",
        "طاجن بامية باللحمة",
        "ميكس كباب وكفتة (ربع كيلو)",
        "سندوتش شاورما فراخ",
        "نص فرخة مشوية على الفحم",
      ],
    },
    {
      title: "أشهر المحلات",
      kind: "shops",
      entries: ["مطعم أبو علي", "مطعم الشام الأصيل", "سوبر ماركت النور", "صيدلية الشفاء", "بقالة الأمانة"],
    },
    {
      title: "فطار البيت",
      kind: "products",
      entries: [
        "فول مدمس (كيس)",
        "بيض بلدي (طبق 30)",
        "جبنة قريش (نص كيلو)",
        "لبن جهينة كامل الدسم 1 لتر",
        "شاي العروسة 250 جم",
        "عسل أسود (1 كيلو)",
      ],
    },
  ],
};

type Images = Map<string, Id<"_storage">>;

async function photo(ctx: MutationCtx, images: Images, image: string | undefined) {
  if (image === undefined) return {};
  const imageId = images.get(image);
  if (imageId === undefined) return {};
  const imageUrl = await ctx.storage.getUrl(imageId);
  return imageUrl === null ? {} : { imageId, imageUrl };
}

/** Inserts delivery settings, special-order hours and drivers when missing, then the categories, shops and menus. */
export async function insertCatalog(ctx: MutationCtx, { categories, shops, drivers }: SeedCatalog, images: Images = new Map()) {
  if ((await ctx.db.query("deliverySettings").first()) === null) {
    await ctx.db.insert("deliverySettings", { fee: 10, paused: false, minutes: 15 });
  }
  if ((await ctx.db.query("specialOrderSettings").first()) === null) {
    await ctx.db.insert("specialOrderSettings", { hours: everyDay(h(10), h(0)), paused: false });
  }
  const categoryIds = new Map<string, Id<"categories">>();
  for (const [sortOrder, { key, name, image }] of categories.entries()) {
    categoryIds.set(key, await ctx.db.insert("categories", { name, sortOrder, ...(await photo(ctx, images, image)) }));
  }
  for (const { category, menu, image, paused = false, ...shop } of shops) {
    const categoryId = categoryIds.get(category);
    if (!categoryId) throw new Error(`unknown category ${category}`);
    const shopId = await ctx.db.insert("shops", {
      ...shop,
      categoryId,
      paused,
      searchText: searchText(shop),
      ...(await photo(ctx, images, image)),
    });
    for (const [sortOrder, { section, products }] of menu.entries()) {
      const sectionId = await ctx.db.insert("menuSections", { shopId, name: section, sortOrder });
      for (const { image: productImage, available = true, optionGroups = [], ...product } of products) {
        await ctx.db.insert("products", {
          ...product,
          shopId,
          sectionId,
          available,
          optionGroups,
          searchText: searchText(product),
          ...(await photo(ctx, images, productImage)),
        });
      }
    }
  }
  if ((await ctx.db.query("drivers").first()) === null) {
    for (const driver of drivers) await ctx.db.insert("drivers", { ...driver, active: true });
  }
}

function idsByName<T>(ids: Map<string, T>, names: string[]) {
  return names.flatMap((name) => {
    const id = ids.get(name);
    return id === undefined ? [] : [id];
  });
}

async function insertHome(ctx: MutationCtx, { banners, sections }: SeedHome, images: Images) {
  const shops = new Map((await ctx.db.query("shops").collect()).map((s) => [s.name, s._id]));
  const products = new Map((await ctx.db.query("products").collect()).map((p) => [p.name, p._id]));
  const sectionIds = new Map<string, Id<"homeSections">>();
  for (const [sortOrder, { title, kind, entries }] of sections.entries()) {
    const content: Infer<typeof sectionContent> =
      kind === "products" ? { kind, ids: idsByName(products, entries) } : { kind, ids: idsByName(shops, entries) };
    sectionIds.set(title, await ctx.db.insert("homeSections", { title, content, sortOrder, visible: true }));
  }
  const resolveLink = (link: SeedHome["banners"][number]["link"]): Infer<typeof bannerLink> => {
    switch (link.kind) {
      case "none":
        return link;
      case "shop": {
        const shopId = shops.get(link.shop);
        return shopId === undefined ? { kind: "none" } : { kind: "shop", shopId };
      }
      case "section": {
        const sectionId = sectionIds.get(link.section);
        return sectionId === undefined ? { kind: "none" } : { kind: "section", sectionId };
      }
      default: {
        const _exhaustive: never = link;
        return _exhaustive;
      }
    }
  };
  for (const [sortOrder, { image, link }] of banners.entries()) {
    const banner = await photo(ctx, images, image);
    if (banner.imageId === undefined) continue;
    await ctx.db.insert("homeBanners", { ...banner, link: resolveLink(link), sortOrder, visible: true });
  }
}

function imageNames({ categories, shops }: SeedCatalog) {
  return [
    ...categories.map((c) => c.image),
    ...shops.flatMap((s) => [s.image, ...s.menu.flatMap((m) => m.products.map((p) => p.image))]),
  ].filter((image) => image !== undefined);
}

async function hasCatalog(ctx: QueryCtx) {
  return (await ctx.db.query("categories").first()) !== null;
}

async function hasHome(ctx: QueryCtx) {
  return (await ctx.db.query("homeBanners").first()) !== null || (await ctx.db.query("homeSections").first()) !== null;
}

export const missing = internalQuery({
  args: {},
  handler: async (ctx) => ({ catalog: !(await hasCatalog(ctx)), home: !(await hasHome(ctx)) }),
});

export const replaceSeed = internalMutation({
  args: {
    replace: v.boolean(),
    images: v.array(v.object({ name: v.string(), storageId: v.id("_storage") })),
  },
  handler: async (ctx, { replace, images }) => {
    const withCatalog = replace || !(await hasCatalog(ctx));
    const withHome = replace || !(await hasHome(ctx));
    if (replace) {
      for (const table of ["homeBanners", "homeSections", "products", "menuSections", "shops", "categories"] as const) {
        for (const doc of await ctx.db.query(table).collect()) {
          if ("imageId" in doc && doc.imageId !== undefined) await ctx.storage.delete(doc.imageId);
          if ("cutoutId" in doc && doc.cutoutId !== undefined) await ctx.storage.delete(doc.cutoutId);
          await ctx.db.delete(doc._id);
        }
      }
    }
    const imageIds = new Map(images.map((i) => [i.name, i.storageId]));
    if (withCatalog) await insertCatalog(ctx, catalog, imageIds);
    if (withHome) await insertHome(ctx, home, imageIds);
    const used = new Set([...(withCatalog ? imageNames(catalog) : []), ...(withHome ? home.banners.map((b) => b.image) : [])]);
    for (const { name, storageId } of images) if (!used.has(name)) await ctx.storage.delete(storageId);
    return withCatalog ? "seeded" : withHome ? "seeded home" : "already seeded";
  },
});

export const demoPhotos = () => [...new Set([...imageNames(catalog), ...home.banners.map((b) => b.image)])];

export const insertCutouts = internalMutation({
  args: { uploads: v.array(v.object({ category: v.string(), storageId: v.id("_storage") })) },
  handler: async (ctx, { uploads }) => {
    const categories = await ctx.db.query("categories").collect();
    const filled: string[] = [];
    for (const { category: name, storageId } of uploads) {
      const category = categories.find((c) => c.name === name && c.cutoutUrl === undefined);
      const cutoutUrl = category && (await ctx.storage.getUrl(storageId));
      if (!category || !cutoutUrl) {
        await ctx.storage.delete(storageId);
        continue;
      }
      await ctx.db.patch(category._id, { cutoutId: storageId, cutoutUrl });
      filled.push(name);
    }
    return filled;
  },
});

export async function download(ref: string, file: string) {
  const response = await fetch(`https://raw.githubusercontent.com/me-safty/ashmoun-delivery/${ref}/seed/images/${file}`);
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return await response.blob();
}

async function downloadCutouts(ref: string) {
  return await Promise.all(
    catalog.categories.flatMap(({ name, cutout }) =>
      cutout === undefined ? [] : [download(ref, `${cutout}.webp`).then((picture) => ({ category: name, picture }))],
    ),
  );
}

async function storeCutouts(ctx: ActionCtx, cutouts: Awaited<ReturnType<typeof downloadCutouts>>): Promise<string[]> {
  const uploads = await Promise.all(
    cutouts.map(async ({ category, picture }) => ({ category, storageId: await ctx.storage.store(picture) })),
  );
  return await ctx.runMutation(internal.seed.insertCutouts, { uploads });
}

/** Gives the demo categories that have no cut-out picture one, and changes nothing else. */
export const addCutouts = internalAction({
  args: { ref: v.optional(v.string()) },
  handler: async (ctx, { ref = "main" }): Promise<string[]> => await storeCutouts(ctx, await downloadCutouts(ref)),
});

// The photos are read from the public GitHub repo, so `ref` must be a pushed branch, tag or commit.
export const run = internalAction({
  args: { ref: v.optional(v.string()), replace: v.optional(v.boolean()) },
  handler: async (ctx, { ref = "main", replace = false }): Promise<string> => {
    const missing = replace ? { catalog: true, home: true } : await ctx.runQuery(internal.seed.missing, {});
    if (!missing.catalog && !missing.home) return "already seeded";
    const names = [...(missing.catalog ? imageNames(catalog) : []), ...(missing.home ? home.banners.map((b) => b.image) : [])];
    const photos = await Promise.all(
      [...new Set(names)].map(async (name) => ({ name, picture: await download(ref, `${name}.webp`) })),
    );
    const cutouts = missing.catalog ? await downloadCutouts(ref) : [];
    const images = await Promise.all(
      photos.map(async ({ name, picture }) => ({ name, storageId: await ctx.storage.store(picture) })),
    );
    const result = await ctx.runMutation(internal.seed.replaceSeed, { replace, images });
    await storeCutouts(ctx, cutouts);
    return result;
  },
});
