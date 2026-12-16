import { useMutation } from "convex/react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { AppText } from "@/components/app-text";
import { Chip } from "@/components/chip";
import { PhotoBox } from "@/components/photo-box";
import { ToggleRow } from "@/components/toggle-row";
import { confirm } from "@/lib/confirm";
import { card, space } from "@/theme";
import { EntryPicker } from "./entry-picker";
import { RowActions, save } from "./row-actions";

type Props = {
  banner: Doc<"homeBanners">;
  index: number;
  count: number;
  shops: Doc<"shops">[];
  sections: Doc<"homeSections">[];
};

export function BannerEditor({ banner, index, count, shops, sections }: Props) {
  const update = useMutation(api.home.updateBanner);
  const move = useMutation(api.home.moveBanner);
  const remove = useMutation(api.home.deleteBanner);
  const [pickingShop, setPickingShop] = useState(false);
  const { link } = banner;
  const bannerId = banner._id;
  const shopName = link.kind === "shop" ? shops.find((s) => s._id === link.shopId)?.name : undefined;
  const name = `البانر ${index + 1}`;

  function pickShop(id: string) {
    const shop = shops.find((s) => s._id === id);
    if (shop && !(link.kind === "shop" && link.shopId === shop._id)) save(update({ bannerId, link: { kind: "shop", shopId: shop._id } }));
    setPickingShop(false);
  }

  async function removeBanner() {
    const sure = await confirm({ title: `تمسح ${name}؟`, message: "هيختفي من الرئيسية والصورة هتتمسح.", confirmLabel: "امسح" });
    if (sure) save(remove({ bannerId }));
  }

  return (
    <View style={styles.card}>
      <PhotoBox imageUrl={banner.imageUrl} style={styles.photo} />
      <AppText variant="caption" tone="mutedInk">
        لما العميل يدوس عليه يفتح:
      </AppText>
      <View style={styles.chips}>
        <Chip label="ولا حاجة" selected={link.kind === "none"} onPress={() => link.kind !== "none" && save(update({ bannerId, link: { kind: "none" } }))} />
        <Chip label={shopName ? `محل: ${shopName}` : "محل"} selected={link.kind === "shop"} onPress={() => setPickingShop(true)} />
        {sections.map((section) => (
          <Chip
            key={section._id}
            label={`قسم: ${section.title}${!section.visible ? " (مخفي)" : section.content.ids.length === 0 ? " (فاضي)" : ""}`}
            selected={link.kind === "section" && link.sectionId === section._id}
            onPress={() =>
              !(link.kind === "section" && link.sectionId === section._id) &&
              save(update({ bannerId, link: { kind: "section", sectionId: section._id } }))
            }
          />
        ))}
      </View>
      {pickingShop ? (
        <EntryPicker
          entries={shops.map((s) => ({ id: s._id, name: s.name, detail: s.description, imageUrl: s.imageUrl }))}
          placeholder="دور على محل"
          onPick={pickShop}
          onClose={() => setPickingShop(false)}
        />
      ) : null}
      <View style={styles.footer}>
        <ToggleRow label={banner.visible ? "ظاهر في الرئيسية" : "مخفي من الرئيسية"} value={banner.visible} onValueChange={(visible) => save(update({ bannerId, visible }))} />
        <RowActions
          name={name}
          first={index === 0}
          last={index === count - 1}
          onMove={(step) => save(move({ bannerId, step }))}
          onRemove={() => void removeBanner()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: space.md, ...card },
  photo: { width: "100%", aspectRatio: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" },
});
