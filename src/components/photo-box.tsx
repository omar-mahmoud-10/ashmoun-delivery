import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius } from "@/theme";
import { Shimmer } from "./skeleton";

type Props = {
  imageUrl?: string;
  /** Square side. Leave it out and pass `style` for other shapes, such as a wide cover. */
  size?: number;
  style?: StyleProp<ViewStyle>;
};

export function PhotoBox({ imageUrl, size, style }: Props) {
  const [settledUrl, setSettledUrl] = useState<string>();
  return (
    <View style={[styles.box, size !== undefined && { width: size, height: size }, style]}>
      {imageUrl === undefined ? null : (
        <>
          {settledUrl === imageUrl ? null : <Shimmer />}
          <Image
            source={imageUrl}
            contentFit="cover"
            transition={{ duration: 250, skipOnCacheHit: "memory" }}
            onLoad={() => setSettledUrl(imageUrl)}
            onError={() => setSettledUrl(imageUrl)}
            accessibilityIgnoresInvertColors
            style={StyleSheet.absoluteFill}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.border },
});
