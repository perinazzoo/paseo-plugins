import { Icon } from "@getpaseo/plugin/client/ui";
import { useState, type ReactNode } from "react";
import { Pressable, Text } from "react-native";
import type { Sheet } from "./style";

/** One row of a popover menu: glyph, label, and an optional trailing mark such as a check. */
export function MenuItem({
  label,
  icon,
  styles,
  muted,
  trailing,
  onPress,
}: {
  label: string;
  icon: string;
  styles: Sheet;
  muted: string;
  trailing?: ReactNode;
  onPress: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[styles.menuItem, hovered && styles.optionHovered]}
    >
      <Icon name={icon} size={15} color={muted} />
      <Text numberOfLines={1} style={styles.optionText}>
        {label}
      </Text>
      {trailing}
    </Pressable>
  );
}
