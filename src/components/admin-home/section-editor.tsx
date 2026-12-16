import { useMutation } from "convex/react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { MAX_SECTION_ENTRIES, MAX_SECTION_TITLE } from "@/convex/lib/home";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { PhotoBox } from "@/components/photo-box";
import { Pill } from "@/components/pill";
import { TextField } from "@/components/text-field";
import { ToggleRow } from "@/components/toggle-row";
import { confirm } from "@/lib/confirm";
import { card, colors, space } from "@/theme";
import { EntryPicker, type Entry } from "./entry-picker";
import { RowActions, save } from "./row-actions";

type Props = {
  section: Doc<"homeSections">;
  index: number;
  count: number;
  shops: Map<string, Doc<"shops">>;
  products: Map<string, Doc<"products">>;
};

function productRow(product: Doc<"products">, shops: Props["shops"]): Entry {
  const shop = shops.get(product.shopId);
  return {
    id: product._id,
    name: product.name,
    detail: shop?.name,
    imageUrl: product.imageUrl,
    note: !product.available ? "خلص النهارده" : shop?.paused ? "المحل واقف" : null,
  };
}

function shopRow(shop: Doc<"shops">): Entry {
  return { id: shop._id, name: shop.name, detail: shop.description, imageUrl: shop.imageUrl, note: shop.paused ? "المحل واقف" : null };
}

export function SectionEditor({ section, index, count, shops, products }: Props) {
  const update = useMutation(api.home.updateSection);
  const addEntry = useMutation(api.home.addSectionEntry);
  const removeEntry = useMutation(api.home.removeSectionEntry);
  const moveEntry = useMutation(api.home.moveSectionEntry);
  const move = useMutation(api.home.moveSection);
  const remove = useMutation(api.home.deleteSection);
  const [draft, setDraft] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const sectionId = section._id;
  const isProducts = section.content.kind === "products";

  const rows: Entry[] = isProducts
    ? section.content.ids.flatMap((id) => {
        const product = products.get(id);
        return product ? [productRow(product, shops)] : [];
      })
    : section.content.ids.flatMap((id) => {
        const shop = shops.get(id);
        return shop ? [shopRow(shop)] : [];
      });
  const ids = rows.map((r) => r.id);
  const options = (isProducts ? [...products.values()].map((p) => productRow(p, shops)) : [...shops.values()].map(shopRow)).map(
    (option) => ({ ...option, added: ids.includes(option.id) }),
  );

  function saveTitle() {
    if (draft === null) return;
    if (draft.trim() === section.title) setDraft(null);
    else save(update({ sectionId, title: draft }).finally(() => setDraft(null)));
  }

  async function removeSection() {
    const sure = await confirm({ title: `تمسح قسم ${section.title}؟`, message: "هيختفي من الرئيسية، والحاجات اللي فيه مش هتتمسح.", confirmLabel: "امسح" });
    if (sure) save(remove({ sectionId }));
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Pill label={isProducts ? "أصناف" : "محلات"} tone={isProducts ? "primary" : "success"} />
        <RowActions
          name={`قسم ${section.title}`}
          first={index === 0}
          last={index === count - 1}
          onMove={(step) => save(move({ sectionId, step }))}
          onRemove={() => void removeSection()}
        />
      </View>
      <TextField label="عنوان القسم" value={draft ?? section.title} onChangeText={setDraft} onBlur={saveTitle} maxLength={MAX_SECTION_TITLE} />
      {rows.length === 0 ? (
        <AppText variant="caption" tone="muted">
          القسم فاضي، مش هيظهر في الرئيسية لحد ما تضيف {isProducts ? "أصناف" : "محلات"}.
        </AppText>
      ) : (
        rows.map((row, at) => (
          <View key={row.id} style={styles.entry}>
            <PhotoBox imageUrl={row.imageUrl} size={40} />
            <View style={styles.grow}>
              <AppText numberOfLines={1}>{row.name}</AppText>
              {row.detail ? (
                <AppText variant="caption" tone="muted" numberOfLines={1}>
                  {row.detail}
                </AppText>
              ) : null}
            </View>
            {row.note ? <Pill label={row.note} tone="muted" /> : null}
            <RowActions
              name={row.name}
              first={at === 0}
              last={at === rows.length - 1}
              onMove={(step) => save(moveEntry({ sectionId, id: row.id, step }))}
              onRemove={() => save(removeEntry({ sectionId, id: row.id }))}
            />
          </View>
        ))
      )}
      {ids.length >= MAX_SECTION_ENTRIES ? null : picking ? (
        <EntryPicker
          entries={options}
          placeholder={isProducts ? "دور على صنف أو محل" : "دور على محل"}
          onPick={(id) => {
            save(addEntry({ sectionId, id }));
            if (ids.length + 1 >= MAX_SECTION_ENTRIES) setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      ) : (
        <Button kind="secondary" size="compact" label={isProducts ? "ضيف صنف" : "ضيف محل"} onPress={() => setPicking(true)} />
      )}
      <ToggleRow label={section.visible ? "ظاهر في الرئيسية" : "مخفي من الرئيسية"} value={section.visible} onValueChange={(visible) => save(update({ sectionId, visible }))} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: space.md, ...card },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  grow: { flex: 1 },
  entry: { flexDirection: "row", alignItems: "center", gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.xs },
});
