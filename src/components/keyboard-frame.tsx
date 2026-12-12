import { useRef, useState, type ComponentRef, type PropsWithChildren } from "react";
import { KeyboardAvoidingView, StyleSheet, View } from "react-native";

export function KeyboardFrame({ children }: PropsWithChildren) {
  const frame = useRef<ComponentRef<typeof View>>(null);
  const [windowTop, setWindowTop] = useState(0);
  return (
    <View ref={frame} style={styles.fill} onLayout={() => frame.current?.measureInWindow((_x, y) => setWindowTop(y))}>
      {/* KeyboardAvoidingView measures itself inside its parent, so the header above needs this offset. */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={windowTop}>
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
