import type { WorkspaceIndicator } from "@getpaseo/plugin";
import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { StyleSheet } from "react-native";

type Colors = PluginSidebarViewProps["theme"]["colors"];

/** Paseo's dense sidebar metrics: 28pt rows, 12pt padding, 12/16 primary and 11 secondary text. */
export function sheet(colors: Colors) {
  return StyleSheet.create({
    root: { flex: 1 },
    bar: { flexGrow: 0, flexShrink: 0 },
    chips: { paddingHorizontal: 8, paddingVertical: 6, gap: 4, alignItems: "center" },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      minHeight: 24,
      paddingHorizontal: 8,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: { backgroundColor: colors.surface2, borderColor: colors.accent },
    chipText: { color: colors.foregroundMuted, fontSize: 12, lineHeight: 16 },
    chipTextActive: { color: colors.foreground },
    badge: {
      minWidth: 16,
      height: 16,
      paddingHorizontal: 4,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.statusWarning,
    },
    badgeText: { color: colors.surface0, fontSize: 10, fontWeight: "600" },
    heading: {
      color: colors.foregroundMuted,
      fontSize: 11,
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 2,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    row: { minHeight: 32, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 8 },
    rowActive: { backgroundColor: colors.surface2 },
    project: { minHeight: 36, marginTop: 10, marginHorizontal: 8, paddingLeft: 8, paddingRight: 6, borderRadius: 8, flexDirection: "row", alignItems: "center", gap: 6 },
    projectHovered: { backgroundColor: colors.surface1 },
    projectToggle: { flex: 1, minWidth: 0, minHeight: 36, flexDirection: "row", alignItems: "center", gap: 10 },
    projectName: { color: colors.foreground, fontSize: 14, lineHeight: 18 },
    avatar: { width: 16, height: 16, borderRadius: 4, alignItems: "center", justifyContent: "center" },
    avatarText: { color: "#ffffff", fontSize: 10, fontWeight: "700" },
    workspace: { marginHorizontal: 8, borderRadius: 8 },
    workspaceBody: { paddingLeft: 12, paddingRight: 10, paddingVertical: 6, flexDirection: "row", gap: 10 },
    statusColumn: { width: 12, paddingTop: 3, alignItems: "center" },
    lines: { flex: 1, minWidth: 0, gap: 2 },
    line: { flexDirection: "row", alignItems: "center", gap: 6 },
    meta: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1, minWidth: 0 },
    title: { color: colors.foreground, fontSize: 14, lineHeight: 18 },
    age: { color: colors.foregroundMuted, fontSize: 12 },
    branch: { color: colors.foregroundMuted, fontSize: 12, flexShrink: 1 },
    newWorkspace: { minHeight: 32, marginHorizontal: 8, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 8 },
    newWorkspaceText: { color: colors.foregroundMuted, fontSize: 14 },
    grow: { flex: 1, minWidth: 0 },
    primary: { color: colors.foreground, fontSize: 13, lineHeight: 18 },
    secondary: { color: colors.foregroundMuted, fontSize: 12 },
    icon: { width: 14, alignItems: "center", justifyContent: "center" },
    actions: { flexDirection: "row", alignItems: "center", gap: 2 },
    action: { padding: 2, borderRadius: 4 },
    accent: { color: colors.accent, fontSize: 13 },
    danger: { color: colors.statusDanger, fontSize: 13 },
    dot: { width: 7, height: 7, borderRadius: 4 },
    menu: {
      marginHorizontal: 8,
      marginVertical: 4,
      paddingVertical: 4,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface1,
    },
    input: {
      color: colors.foreground,
      fontSize: 13,
      minHeight: 30,
      paddingHorizontal: 4,
      borderBottomWidth: 1,
      borderBottomColor: colors.accent,
    },
    option: { minHeight: 40, paddingHorizontal: 12, borderRadius: 8, flexDirection: "row", alignItems: "center", gap: 10 },
    optionHovered: { backgroundColor: colors.surface2 },
    optionText: { color: colors.foreground, fontSize: 14, flex: 1, minWidth: 0 },
    optionMuted: { color: colors.foregroundMuted, fontSize: 14, flex: 1, minWidth: 0 },
    options: { gap: 4 },
    form: { gap: 12, paddingTop: 4 },
    field: {
      color: colors.foreground,
      fontSize: 14,
      minHeight: 40,
      paddingHorizontal: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface0,
    },
    buttons: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8 },
    button: { minHeight: 36, paddingHorizontal: 14, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
    buttonText: { color: colors.foreground, fontSize: 14 },
    buttonPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
    buttonPrimaryText: { color: colors.accentForeground, fontSize: 14, fontWeight: "600" },
    buttonDanger: { borderColor: colors.statusDanger },
    buttonDangerText: { color: colors.statusDanger, fontSize: 14 },
    hint: { color: colors.foregroundMuted, fontSize: 13, lineHeight: 18 },
    separator: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
    workspaceHovered: { backgroundColor: colors.surface1 },
    workspaces: { marginTop: 4, gap: 2 },
    dropLine: { position: "absolute", left: 16, right: 16, height: 2, borderRadius: 1, backgroundColor: colors.accent, zIndex: 11 },
    dragging: { opacity: 0.6, zIndex: 10 },
    grip: { width: 14, alignItems: "center", justifyContent: "center", marginLeft: -6 },
    backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 20 },
    popover: {
      position: "absolute",
      zIndex: 21,
      padding: 4,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface1,
      shadowColor: "#000",
      shadowOpacity: 0.3,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 8,
    },
    menuItem: { minHeight: 32, paddingHorizontal: 10, borderRadius: 6, flexDirection: "row", alignItems: "center", gap: 10 },
    submenu: { marginLeft: 14, paddingLeft: 4, borderLeftWidth: 1, borderLeftColor: colors.border },
    menuInput: {
      color: colors.foreground,
      fontSize: 13,
      minHeight: 30,
      marginHorizontal: 10,
      marginVertical: 4,
      paddingHorizontal: 8,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    labelForm: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 4, paddingTop: 4 },
    disabled: { opacity: 0.4 },
    riskRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    menuSeparator: { height: 1, backgroundColor: colors.border, marginVertical: 4, marginHorizontal: 6 },
    renameInput: {
      flex: 1,
      minWidth: 0,
      paddingHorizontal: 4,
      paddingVertical: 0,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: colors.accent,
      backgroundColor: colors.surface0,
    },
    rowActions: {
      position: "absolute",
      top: 4,
      right: 6,
      flexDirection: "row",
      alignItems: "center",
      gap: 2,
      paddingLeft: 6,
      borderRadius: 6,
    },
    // The meta line, after Paseo's workspace-meta-row: 12pt glyphs, 3pt to their text, 6pt between items.
    metaRow: { flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 },
    metaSeparator: { color: colors.foregroundMuted, opacity: 0.55, fontSize: 12, lineHeight: 16, flexShrink: 0 },
    metaText: { color: colors.foregroundMuted, fontSize: 12, lineHeight: 16, flexShrink: 1 },
    metaFixed: { flexShrink: 0 },
    metaItem: { flexDirection: "row", alignItems: "center", gap: 3, minWidth: 0, flexShrink: 0 },
    metaPressed: { opacity: 0.82 },
    metaIdentity: { flexDirection: "row", alignItems: "center", gap: 3, minWidth: 0, flexShrink: 1 },
    // A hostname gives way before anything else on the line; its glyph never does.
    metaHost: { flexDirection: "row", alignItems: "center", gap: 3, minWidth: 12, flexShrink: 100 },
    metaService: { flexDirection: "row", alignItems: "center", gap: 3, minWidth: 0, flexShrink: 1 },
    metaLabels: { flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0, flexShrink: 1 },
    metaLabelsLeading: { marginLeft: -6 },
    labelChip: { flexShrink: 1, minWidth: 0, paddingHorizontal: 6, borderRadius: 999 },
    labelChipText: { fontSize: 12, lineHeight: 16, flexShrink: 1, minWidth: 0 },
    titleLine: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 20 },
    timestamp: { color: colors.foregroundMuted, opacity: 0.75, fontSize: 12, lineHeight: 20, flexShrink: 0 },
    // The row keeps its height in the column; the chips take whatever width the button leaves.
    barRow: { flexDirection: "row", alignItems: "center", flexShrink: 0 },
    barScroll: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
    barButton: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6 },
    menuHeading: { color: colors.foregroundMuted, fontSize: 11, fontWeight: "600", paddingHorizontal: 10, paddingTop: 6, paddingBottom: 2 },
    swatches: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    swatch: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "transparent" },
    swatchSelected: { borderColor: colors.foreground },
    iconChoices: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    iconChoice: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
    iconChoiceSelected: { borderColor: colors.accent, backgroundColor: colors.surface2 },
    fieldLabel: { color: colors.foregroundMuted, fontSize: 12, fontWeight: "600" },
    empty: { color: colors.foregroundMuted, fontSize: 13, padding: 16 },
  });
}

export type Sheet = ReturnType<typeof sheet>;

/** Muted letter-avatar fills, close to the ones Paseo gives projects without an icon. */
export const AVATAR_COLORS = ["#3f8f6b", "#3f7f8f", "#a08a3a", "#8a5a9c", "#4f6fb0", "#a0583f"] as const;

/** Paseo's status-dot band (theme.ts statusDot*); plugin themes don't carry it, so it is copied per mode. */
const DOTS = {
  light: { warning: "#b37824", danger: "#f12e2f", running: "#268ae0", success: "#299f51" },
  dark: { warning: "#db932e", danger: "#f7796d", running: "#5caaf6", success: "#35c264" },
} as const;

export function isDark(color: string): boolean {
  const hex = /^#?([0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return true;
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! < 128;
}

/**
 * The sidebar's dot colours (status-dot-color.ts): amber wants you, red failed, blue is working,
 * green finished and waits for review. Done shows the border colour, as Paseo's sidebar does.
 */
export function indicatorColor(colors: Colors, indicator: WorkspaceIndicator): string {
  const dots = DOTS[isDark(colors.surface0) ? "dark" : "light"];
  switch (indicator) {
    case "needs_input":
      return dots.warning;
    case "failed":
      return dots.danger;
    case "running":
      return dots.running;
    case "attention":
      return dots.success;
    default:
      return colors.border;
  }
}

export const NEEDS_YOU: ReadonlySet<WorkspaceIndicator> = new Set(["needs_input", "attention", "failed"]);
