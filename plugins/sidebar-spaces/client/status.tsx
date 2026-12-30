import type { WorkspaceIndicator } from "@getpaseo/plugin";
import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { memo, useEffect, useLayoutEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { indicatorColor } from "./style";
import { spinForever } from "./web";

type Colors = PluginSidebarViewProps["theme"]["colors"];

// Paseo's status-indicator geometry (status-indicator-geometry.ts, status-ring/geometry.ts).
const DOT = 6;
const RING_GAP = 1.5;
const RING_STROKE = 1.5;
const RING = DOT + (RING_GAP + RING_STROKE) * 2;
const ALERT = 12;
const SLOT = 12;
const PERIOD_MS = 900;

/** Native only: every ring shares one loop, so rows that mount mid-spin turn in step with the others. */
const spin = new Animated.Value(0);
let spinning = false;
function startSpin() {
  if (spinning) return;
  spinning = true;
  Animated.loop(
    Animated.timing(spin, {
      toValue: 1,
      duration: PERIOD_MS,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== "web",
    }),
  ).start();
}
const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

/** A running workspace: a dot inside a faint track with a quarter arc turning around it. */
function Ring({ color }: { color: string }) {
  const arc = useRef<View>(null);
  // The web runs its own clock; Animated on react-native-web left the arc standing still.
  useLayoutEffect(() => spinForever(arc.current, PERIOD_MS) ?? undefined, []);
  useEffect(() => {
    if (Platform.OS !== "web") startSpin();
  }, []);
  const web = Platform.OS === "web";
  return (
    <View style={styles.slot}>
      <View style={[styles.circle, { borderColor: color, opacity: 0.3 }]} />
      {web ? (
        <View ref={arc} style={[styles.circle, styles.arc, { borderTopColor: color }]} />
      ) : (
        <Animated.View style={[styles.circle, styles.arc, { borderTopColor: color, transform: [{ rotate }] }]} />
      )}
      <View style={[styles.dot, { backgroundColor: color }]} />
    </View>
  );
}

/** Needs input: a filled amber circle with the exclamation knocked out in the surface colour. */
function Alert({ color, hole }: { color: string; hole: string }) {
  return (
    <View style={styles.slot}>
      <View style={[styles.alert, { backgroundColor: color }]}>
        <View style={[styles.bar, { backgroundColor: hole }]} />
        <View style={[styles.point, { backgroundColor: hole }]} />
      </View>
    </View>
  );
}

export const StatusIndicator = memo(function StatusIndicator({
  indicator,
  colors,
}: {
  indicator: WorkspaceIndicator;
  colors: Colors;
}) {
  const color = indicatorColor(colors, indicator);
  if (indicator === "running") return <Ring color={color} />;
  if (indicator === "needs_input") return <Alert color={color} hole={colors.surface0} />;
  return (
    <View style={styles.slot}>
      <View style={[styles.dot, { backgroundColor: color }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  slot: { width: SLOT, height: SLOT, alignItems: "center", justifyContent: "center" },
  circle: {
    position: "absolute",
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: RING_STROKE,
  },
  // Three transparent sides leave the top border: a 90° arc on a round box.
  arc: { borderColor: "transparent", opacity: 0.9 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  alert: { width: ALERT, height: ALERT, borderRadius: ALERT / 2, alignItems: "center", paddingTop: 2.5, gap: 1.5 },
  bar: { width: 1.75, height: 4, borderRadius: 1 },
  point: { width: 1.75, height: 1.75, borderRadius: 1 },
});
