import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { MAX_SECTION_TITLE } from "@/convex/lib/home";
import { BannerEditor } from "@/components/admin-home/banner-editor";
import { save } from "@/components/admin-home/row-actions";
import { SectionEditor } from "@/components/admin-home/section-editor";
import { settingsPage } from "@/components/admin-grid";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormScreen } from "@/components/form-screen";
import { FadeInView, Placeholder, Skeleton, SkeletonLine, SkeletonCard, SkeletonPair, SkeletonRow, useWaited } from "@/components/skeleton";
import { TextField } from "@/components/text-field";
import { errorMessage } from "@/lib/errors";
import { showToast } from "@/lib/toast";
import { usePhotoUpload } from "@/lib/upload";
import { card, radius, space } from "@/theme";

function NewSection() {
  const create = useMutation(api.home.createSection);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"products" | "shops">("products");
  return (
    <View style={styles.card}>
      <TextField label="قسم جديد" placeholder="مثلاً: اخترناها لك" value={title} onChangeText={setTitle} maxLength={MAX_SECTION_TITLE} />
      <View style={styles.chips}>
        <Chip label="أصناف" selected={kind === "products"} onPress={() => setKind("products")} />
        <Chip label="محلات" selected={kind === "shops"} onPress={() => setKind("shops")} />
      </View>
      <Button
        label="ضيف القسم"
        disabled={title.trim() === ""}
        onPress={() => {
          save(create({ title, kind }));
          setTitle("");
        }}
      />
    </View>
  );
}

export default function AdminHome() {
  const home = useQuery(api.home.adminHome);
  const shops = useQuery(api.catalog.shops, {});
  const products = useQuery(api.catalog.dishes);
  const addBanner = useMutation(api.home.addBanner);
  const upload = usePhotoUpload({ crop: false });
  const [uploading, setUploading] = useState(false);

  async function uploadBanner() {
    setUploading(true);
    try {
      const storageId = await upload();
      const rejected = storageId === null ? null : await addBanner({ storageId });
      if (rejected) showToast({ message: rejected, tone: "error" });
    } catch (e) {
      showToast({ message: errorMessage(e, "الصورة ماترفعتش، جرب تاني"), tone: "error" });
    } finally {
      setUploading(false);
    }
  }

  const waited = useWaited(home === undefined || shops === undefined || products === undefined);

  if (home === undefined || shops === undefined || products === undefined) return <HomeSkeleton />;
  const shopsById = new Map<string, (typeof shops)[number]>(shops.map((s) => [s._id, s]));
  const productsById = new Map<string, (typeof products)[number]>(products.map((p) => [p._id, p]));

  return (
    <FadeInView when={waited}>
      <FormScreen keyboardDismissMode="on-drag" contentStyle={settingsPage}>
        <View>
          <AppText variant="title">البانرات</AppText>
          <AppText variant="caption" tone="muted">
            صور جاهزة بالعرض (2:1)، بتظهر أول حاجة في الرئيسية.
          </AppText>
        </View>
        {home.banners.map((banner, index) => (
          <BannerEditor key={banner._id} banner={banner} index={index} count={home.banners.length} shops={shops} sections={home.sections} />
        ))}
        <Button kind="secondary" label="ضيف بانر" busy={uploading && "بنرفع البانر"} onPress={() => void uploadBanner()} />

        <View style={styles.heading}>
          <AppText variant="title">الأقسام</AppText>
          <AppText variant="caption" tone="muted">
            بتظهر في الرئيسية تحت البانرات والفئات، بنفس الترتيب ده.
          </AppText>
        </View>
        {home.sections.map((section, index) => (
          <SectionEditor
            key={section._id}
            section={section}
            index={index}
            count={home.sections.length}
            shops={shopsById}
            products={productsById}
          />
        ))}
        <NewSection />
      </FormScreen>
    </FadeInView>
  );
}

function HomeSkeleton() {
  return (
    <FormScreen contentStyle={settingsPage}>
      <Placeholder style={styles.page}>
        <View>
          <SkeletonLine variant="title" width={110} />
          <SkeletonLine variant="caption" width="75%" />
        </View>
        <SkeletonCard style={styles.card}>
          <Skeleton radius={radius.md} style={styles.banner} />
          <SkeletonLine variant="caption" width="45%" />
          {[0, 1].map((i) => (
            <View key={i} style={styles.chips}>
              <Skeleton width={96} height={44} radius={radius.pill} />
              <Skeleton width={140} height={44} radius={radius.pill} />
            </View>
          ))}
          <SkeletonPair end={96} endHeight={44} />
        </SkeletonCard>
        <Skeleton height={50} radius={radius.md} />
        <View style={styles.heading}>
          <SkeletonLine variant="title" width={110} />
          <SkeletonLine variant="caption" width="75%" />
        </View>
        {[0, 1].map((i) => (
          <SkeletonCard key={i} style={styles.card}>
            <SkeletonPair end={96} endHeight={44} />
            <SkeletonRow />
            <SkeletonRow />
          </SkeletonCard>
        ))}
      </Placeholder>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md },
  heading: { marginTop: space.lg },
  card: { gap: space.sm, padding: space.md, ...card },
  banner: { aspectRatio: 2 },
  chips: { flexDirection: "row", gap: space.sm },
});
