import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { acceptedTransfers, methodNames, paymentOptions, roundMoney, TRANSFER_METHODS, type TransferMethod } from "@/convex/lib/payment";
import { productPriceProblem } from "@/convex/lib/pricing";
import { cleanNumber } from "@/lib/number-input";
import { AdminGrid, adminPage } from "@/components/admin-grid";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Dots } from "@/components/dots";
import { FormScreen } from "@/components/form-screen";
import { PhotoBox } from "@/components/photo-box";
import { FadeInView, Placeholder, Skeleton, SkeletonLine, SkeletonCard, SkeletonPair, SkeletonRow, useWaited } from "@/components/skeleton";
import { TextField, webNoOutline } from "@/components/text-field";
import { ToggleRow } from "@/components/toggle-row";
import { Unavailable } from "@/components/unavailable";
import { errorMessage } from "@/lib/errors";
import { prepayProblem } from "@/lib/payment";
import { showToast } from "@/lib/toast";
import { usePhotoUpload } from "@/lib/upload";
import { card, colors, fonts, formatPrice, radius, space } from "@/theme";

const saved = { message: "التعديل اتحفظ", icon: "checkmark-circle" } as const;

export default function AdminShopMenu() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useQuery(api.catalog.shop, { shopId: id });
  const waited = useWaited(data === undefined);
  if (data === undefined) return <MenuSkeleton />;
  if (data === null) return <Unavailable message="المحل ده مش موجود" />;

  return (
    <FadeInView when={waited}>
      <FormScreen contentStyle={[styles.content, adminPage]}>
        <Stack.Screen options={{ title: data.shop.name }} />
        <ShopName key={data.shop.name} shop={data.shop} />
        <ShopPayments shop={data.shop} />
        {data.sections.map((section) => (
          <View key={section._id} style={styles.section}>
            <AppText variant="subtitle">{section.name}</AppText>
            <AdminGrid>
              {section.products.map((product) => (
                <ProductRow key={`${product._id}-${product.price}`} product={product} />
              ))}
            </AdminGrid>
          </View>
        ))}
      </FormScreen>
    </FadeInView>
  );
}

function MenuSkeleton() {
  return (
    <Placeholder style={[styles.content, adminPage]}>
      <SkeletonCard style={styles.card}>
        <SkeletonLine variant="subtitle" width={80} />
        <Skeleton height={50} radius={radius.md} />
      </SkeletonCard>
      <SkeletonCard style={[styles.card, styles.payments]}>
        <SkeletonLine variant="subtitle" width="50%" />
        <SkeletonPair end={52} endHeight={44} />
        <SkeletonPair end={52} endHeight={44} />
      </SkeletonCard>
      <View style={styles.section}>
        <SkeletonLine variant="subtitle" width={110} />
        <AdminGrid>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <SkeletonCard key={i} style={styles.card}>
              <SkeletonRow mark={52} />
              <Skeleton width={90} height={44} />
            </SkeletonCard>
          ))}
        </AdminGrid>
      </View>
    </Placeholder>
  );
}

function ShopName({ shop }: { shop: Doc<"shops"> }) {
  const renameShop = useMutation(api.adminCatalog.renameShop);
  const [name, setName] = useState(shop.name);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const changed = name.trim() !== "" && name.trim() !== shop.name;

  async function save() {
    setError(null);
    setSaving(true);
    try {
      await renameShop({ shopId: shop._id, name });
      showToast(saved);
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <TextField
        label="اسم المحل"
        value={name}
        onChangeText={setName}
        maxLength={60}
        returnKeyType="done"
        onSubmitEditing={() => {
          if (changed) void save();
        }}
      />
      {changed ? <Button label="حفظ الاسم" busy={saving && "بنحفظ"} onPress={() => void save()} /> : null}
      {error ? <AppText tone="danger">{error}</AppText> : null}
    </View>
  );
}

function ShopPayments({ shop }: { shop: Doc<"shops"> }) {
  const settings = useQuery(api.payments.get);
  const setShopTransfer = useMutation(api.adminCatalog.setShopTransfer);
  const [error, setError] = useState<string | null>(null);
  const transfers = acceptedTransfers(shop);
  const blocksBigOrders = settings && prepayProblem(paymentOptions(settings, [shop], settings.limit), [shop]) !== null;

  async function change(method: TransferMethod, accepts: boolean) {
    setError(null);
    try {
      await setShopTransfer({ shopId: shop._id, method, accepts });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <View style={[styles.card, styles.payments]}>
      <AppText variant="subtitle">طرق الدفع في المحل ده</AppText>
      {TRANSFER_METHODS.map((method) => (
        <View key={method}>
          <ToggleRow
            heading
            label={methodNames[method]}
            value={transfers[method]}
            onValueChange={(on) => void change(method, on)}
          />
          {settings && !settings[method].on ? (
            <AppText variant="caption" tone="mutedInk">
              مقفول لكل المحلات من شاشة طرق الدفع
            </AppText>
          ) : null}
        </View>
      ))}
      {blocksBigOrders ? (
        <AppText tone="warningInk" style={styles.warning}>
          المحل ده كاش بس. الطلبات من {formatPrice(settings.limit)} وطالع مش هتكمل.
        </AppText>
      ) : null}
      {error ? <AppText tone="danger">{error}</AppText> : null}
    </View>
  );
}

function ProductRow({ product }: { product: Doc<"products"> }) {
  const updateProduct = useMutation(api.adminCatalog.updateProduct);
  const setProductPhoto = useMutation(api.adminCatalog.setProductPhoto);
  const uploadPhoto = usePhotoUpload();
  const [uploading, setUploading] = useState(false);
  const [price, setPrice] = useState(String(product.price));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const typed = price === "" ? NaN : roundMoney(Number(price));
  const changed = typed !== product.price;
  const problem = changed ? productPriceProblem(typed) : null;

  async function save(change: { price: number } | { available: boolean }) {
    setError(null);
    setSaving(true);
    try {
      await updateProduct({ productId: product._id, ...change });
      if ("price" in change) showToast(saved);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function changePhoto() {
    setError(null);
    setUploading(true);
    try {
      const storageId = await uploadPhoto();
      const rejected = storageId === null ? null : await setProductPhoto({ productId: product._id, storageId });
      if (rejected) setError(rejected);
      else if (storageId !== null) showToast(saved);
    } catch (e) {
      setError(errorMessage(e, "الصورة ماترفعتش، جرب تاني"));
    } finally {
      setUploading(false);
    }
  }

  return (
    <View style={[styles.card, !product.available && styles.off]}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`غير صورة ${product.name}`}
          disabled={uploading}
          onPress={() => void changePhoto()}
          style={({ pressed }) => pressed && styles.pressed}>
          <PhotoBox imageUrl={product.imageUrl} size={52} />
          <View style={styles.photoBadge}>
            {uploading ? (
              <Dots color={colors.onPrimary} size={3} />
            ) : (
              <Ionicons name="camera" size={14} color={colors.onPrimary} />
            )}
          </View>
        </Pressable>
        <AppText variant="subtitle" style={styles.name}>
          {product.name}
        </AppText>
        <ToggleRow
          label={product.available ? "متاح" : "غير متاح"}
          value={product.available}
          onValueChange={(available) => void save({ available })}
        />
      </View>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel={`سعر ${product.name}`}
          keyboardType="decimal-pad"
          value={price}
          onChangeText={(text) => setPrice(cleanNumber(text))}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (changed && problem === null) void save({ price: typed });
          }}
          style={[styles.input, problem !== null && [styles.invalid, webNoOutline]]}
        />
        <AppText tone="muted">ج.م</AppText>
        {problem !== null ? (
          <AppText tone="danger" style={styles.name}>
            {problem}
          </AppText>
        ) : changed ? (
          <Button kind="secondary" label="حفظ" busy={saving && "بنحفظ"} onPress={() => void save({ price: typed })} />
        ) : null}
      </View>
      {error ? <AppText tone="danger">{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  warning: { padding: space.md, borderRadius: radius.md, backgroundColor: colors.warningSoft },
  content: { padding: space.lg, gap: space.lg },
  section: { gap: space.sm },
  card: {
    flexGrow: 1,
    gap: space.sm,
    padding: space.md,
    ...card,
  },
  payments: { maxWidth: 520 },
  off: { borderStyle: "dashed", backgroundColor: colors.background },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  name: { flex: 1 },
  pressed: { opacity: 0.7 },
  photoBadge: {
    position: "absolute",
    bottom: -4,
    end: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  input: {
    width: 90,
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.md,
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.ink,
    textAlign: "center",
  },
  invalid: { borderColor: colors.danger },
});
