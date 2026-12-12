import Ionicons from "@expo/vector-icons/Ionicons";
import * as Location from "expo-location";
import { AppleMaps, GoogleMaps, type CameraMoveEvent } from "expo-maps";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Modal, PixelRatio, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DELIVERY_AREA } from "@/constants";
import { DELIVERY_BOUNDARY, inDeliveryArea, type Point } from "@/convex/lib/deliveryArea";
import { colors, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";

export type { Point };

// Apple Maps in expo-maps needs iOS 17, while the app supports older versions.
export const canPickOnMap =
  Platform.OS === "android" || (Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) >= 17);

const TOWN_CENTER: Point = { lat: 30.6339, lng: 31.0848 };
const ZOOM = 17;
// Google Maps reports every frame of a drag, Apple Maps only its end; waiting a beat gives both one "stopped" signal.
const IDLE_MS = 400;
// Apple Maps keeps reporting sub-metre camera drift on its own; only a centre that moved further counts as a move.
const DRIFT_DEG = 1e-5;
// The map reports our own camera moves too, so only a stop away from the camera we set counts as the customer's move.
const SAME_SPOT_DEG = 1e-4;

const near = (a: Point, b: Point, within: number) => Math.abs(a.lat - b.lat) < within && Math.abs(a.lng - b.lng) < within;
const toCoordinates = (point: Point) => ({ latitude: point.lat, longitude: point.lng });
const areaOutline = [
  {
    id: "delivery-area",
    coordinates: DELIVERY_BOUNDARY.map(toCoordinates),
    color: "#2B8A3E14",
    lineColor: colors.success,
    // Google Maps takes pixels, Apple Maps points.
    lineWidth: Platform.OS === "android" ? PixelRatio.getPixelSizeForLayoutSize(2) : 2,
  },
];

async function phonePosition(): Promise<Point | null> {
  try {
    const fix = (await Location.getLastKnownPositionAsync({ maxAge: 60_000 })) ?? (await Location.getCurrentPositionAsync());
    return { lat: fix.coords.latitude, lng: fix.coords.longitude };
  } catch {
    return null;
  }
}

type Source = "town" | "saved" | "gps" | "user";

type PickerProps = { initial?: Point; onClose: () => void; onConfirm: (point: Point) => void };

/** Full-screen map with a fixed centre pin; the customer moves the map until the pin sits on their door. */
export function PinPicker({ initial, onClose, onConfirm }: PickerProps) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission, getPermission] = Location.useForegroundPermissions({ request: true });
  const [camera, setCamera] = useState(initial ?? TOWN_CENTER);
  const [pin, setPin] = useState(camera);
  const [source, setSource] = useState<Source>(initial ? "saved" : "town");
  const [autoLocate, setAutoLocate] = useState(initial === undefined);
  const [moving, setMoving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [lost, setLost] = useState(false);
  const granted = permission?.granted === true;
  const placed = !moving && source !== "town";
  const deliverable = placed && inDeliveryArea(pin);

  function moveTo(point: Point, from: Source = "gps") {
    setCamera(point);
    setPin(point);
    setSource(from);
  }

  useEffect(() => {
    if (!granted || !autoLocate) return;
    let live = true;
    void phonePosition().then((point) => {
      if (!live) return;
      setAutoLocate(false);
      if (point) moveTo(point);
      else setLost(true);
    });
    return () => {
      live = false;
    };
  }, [granted, autoLocate]);

  async function locate() {
    const current = await getPermission();
    if (!current.granted && !current.canAskAgain) return void Linking.openSettings();
    const answer = current.granted ? current : await requestPermission();
    if (!answer.granted) return;
    setAutoLocate(false);
    setLocating(true);
    try {
      let point = await phonePosition();
      if (!point && Platform.OS === "android") {
        await Location.enableNetworkProviderAsync().catch(() => undefined);
        point = await phonePosition();
      }
      if (point) moveTo(point);
      else setLost(true);
    } finally {
      setLocating(false);
    }
  }

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.picker}>
        <View style={styles.flex}>
          <PinMap
            camera={camera}
            showUserLocation={granted}
            onMove={() => setMoving(true)}
            onIdle={(center) => {
              setMoving(false);
              setPin(center);
              if (near(center, camera, SAME_SPOT_DEG)) return;
              setSource("user");
              setAutoLocate(false);
            }}
          />
          <View pointerEvents="none" style={styles.center}>
            <View style={styles.hint}>
              <AppText variant="caption" tone="onPrimary">
                {lost && source === "town" ? "مقدرناش نحدد مكانك، حرّك الخريطة بإيدك" : "حرّك الخريطة لحد باب البيت"}
              </AppText>
            </View>
            <Ionicons name="location" size={48} color={colors.primary} />
          </View>
          <RoundButton icon="chevron-forward" label="رجوع" onPress={onClose} style={[styles.back, { top: insets.top + space.md }]} />
          <RoundButton
            icon="locate"
            label="روح لمكاني"
            loading={locating || (granted && autoLocate)}
            onPress={() => void locate()}
            style={styles.recenter}
          />
        </View>
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
          <View accessibilityLiveRegion="polite" style={styles.verdict}>
            {!placed ? (
              <AppText tone="muted">{DELIVERY_AREA}</AppText>
            ) : deliverable ? (
              <>
                <Ionicons name="checkmark-circle" size={22} color={colors.successInk} />
                <AppText variant="subtitle" tone="successInk">
                  بنوصل هنا
                </AppText>
              </>
            ) : (
              <>
                <Ionicons name="close-circle" size={22} color={colors.dangerInk} />
                <AppText variant="subtitle" tone="dangerInk" style={styles.flex}>
                  لسه مش بنوصل هنا
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => moveTo({ ...TOWN_CENTER }, "town")}
                  style={({ pressed }) => [styles.toTown, pressed && styles.pressed]}>
                  <AppText variant="caption" tone="primaryInk">
                    روح لبركة السبع
                  </AppText>
                </Pressable>
              </>
            )}
          </View>
          <Button label="تأكيد المكان" disabled={!deliverable} onPress={() => onConfirm(pin)} />
        </View>
      </View>
    </Modal>
  );
}

type RoundButtonProps = {
  icon: "chevron-forward" | "locate";
  label: string;
  loading?: boolean;
  onPress: () => void;
  style: object;
};

function RoundButton({ icon, label, loading = false, onPress, style }: RoundButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => [styles.round, style, pressed && styles.pressed]}>
      {loading ? <ActivityIndicator color={colors.primary} /> : <Ionicons name={icon} size={22} color={colors.ink} />}
    </Pressable>
  );
}

type MapProps = { camera: Point; showUserLocation: boolean; onMove: () => void; onIdle: (center: Point) => void };

function PinMap({ camera, showUserLocation, onMove, onIdle }: MapProps) {
  const apple = useRef<AppleMaps.MapView>(null);
  const google = useRef<GoogleMaps.MapView>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastCenter = useRef<Point>(undefined);
  const [initial] = useState(camera);

  useEffect(() => {
    if (camera === initial) return;
    void apple.current?.setCameraPosition({ coordinates: toCoordinates(camera), zoom: ZOOM });
    // Rejects when a drag interrupts the animation.
    google.current?.setCameraPosition({ coordinates: toCoordinates(camera), zoom: ZOOM, duration: 300 }).catch(() => undefined);
  }, [camera, initial]);

  useEffect(() => () => clearTimeout(idleTimer.current), []);

  function onCameraMove({ coordinates }: CameraMoveEvent) {
    if (coordinates.latitude === undefined || coordinates.longitude === undefined) return;
    const center = { lat: coordinates.latitude, lng: coordinates.longitude };
    if (lastCenter.current && near(lastCenter.current, center, DRIFT_DEG)) return;
    lastCenter.current = center;
    onMove();
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => onIdle(center), IDLE_MS);
  }

  const cameraPosition = { coordinates: toCoordinates(initial), zoom: ZOOM };
  return Platform.OS === "ios" ? (
    <AppleMaps.View
      ref={apple}
      style={StyleSheet.absoluteFill}
      cameraPosition={cameraPosition}
      polygons={areaOutline}
      properties={{ isMyLocationEnabled: showUserLocation }}
      uiSettings={{ myLocationButtonEnabled: false, togglePitchEnabled: false }}
      onCameraMove={onCameraMove}
    />
  ) : (
    <GoogleMaps.View
      ref={google}
      style={StyleSheet.absoluteFill}
      cameraPosition={cameraPosition}
      polygons={areaOutline}
      properties={{ isMyLocationEnabled: showUserLocation }}
      uiSettings={{ myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, tiltGesturesEnabled: false }}
      onCameraMove={onCameraMove}
    />
  );
}

/** A still map of the chosen spot; pressing it reopens the picker. */
export function PinPreview({ point, onPress }: { point: Point; onPress: () => void }) {
  const cameraPosition = { coordinates: toCoordinates(point), zoom: ZOOM };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="تعديل المكان على الخريطة"
      onPress={onPress}
      style={({ pressed }) => [styles.preview, pressed && styles.pressed]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Platform.OS === "ios" ? (
          <AppleMaps.View
            style={StyleSheet.absoluteFill}
            cameraPosition={cameraPosition}
            uiSettings={{ compassEnabled: false }}
          />
        ) : (
          <GoogleMaps.View
            style={StyleSheet.absoluteFill}
            cameraPosition={cameraPosition}
            uiSettings={{
              compassEnabled: false,
              mapToolbarEnabled: false,
              zoomControlsEnabled: false,
              scrollGesturesEnabled: false,
              zoomGesturesEnabled: false,
              rotationGesturesEnabled: false,
              tiltGesturesEnabled: false,
            }}
          />
        )}
        <View style={styles.center}>
          <Ionicons name="location" size={32} color={colors.primary} />
        </View>
      </View>
      <View style={styles.edit}>
        <Ionicons name="pencil" size={14} color={colors.primaryInk} />
        <AppText variant="caption" tone="primaryInk">
          تعديل
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  picker: { flex: 1, backgroundColor: colors.background },
  center: { position: "absolute", top: 0, start: 0, end: 0, bottom: "50%", alignItems: "center", justifyContent: "flex-end" },
  hint: {
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    marginBottom: space.xs,
  },
  round: {
    position: "absolute",
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.18)",
  },
  back: { start: space.lg },
  // Clear of the map's logo and legal link, which must stay visible.
  recenter: { end: space.lg, bottom: space.xxl + space.lg },
  pressed: { opacity: 0.6 },
  verdict: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44 },
  toTown: { minHeight: 44, justifyContent: "center" },
  footer: { gap: space.sm, paddingHorizontal: space.xl, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  preview: { height: 120, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: colors.border },
  edit: {
    position: "absolute",
    end: space.sm,
    top: space.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    boxShadow: "0 1px 4px rgba(0, 0, 0, 0.15)",
  },
});
