import { useHosts, type PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon, Modal } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  DEFAULT_HOST_APPEARANCE,
  HOST_BADGE_DISPLAYS,
  HOST_COLORS,
  HOST_ICONS,
  ROW_ITEMS,
  toggleTrailing,
  type ChecksDisplay,
  type HostBadgeDisplay,
  type RowItem,
  type TitleSource,
} from "../shared/display";
import { HOST_ICON_GLYPHS, identityForeground, useDisplay } from "./display";
import { MenuItem } from "./menu-item";
import type { Sheet } from "./style";

// Paseo's own wording and marks (i18n pt-BR, display-preferences/menu.tsx).
const TITLE_OPTIONS: { value: TitleSource; label: string; icon: string }[] = [
  { value: "title", label: "Título", icon: "Type" },
  { value: "branch", label: "Nome da branch", icon: "GitBranch" },
];
const ROW_ITEM_LABELS: Record<RowItem, { label: string; icon: string }> = {
  branch: { label: "Branch", icon: "GitBranch" },
  project: { label: "Projeto", icon: "Folder" },
  host: { label: "Host", icon: "Server" },
  changeRequest: { label: "Pull request", icon: "GitPullRequest" },
  services: { label: "Serviços", icon: "Globe" },
  labels: { label: "Etiquetas", icon: "Tag" },
};
const CHECKS_OPTIONS: { value: ChecksDisplay; label: string; icon: string }[] = [
  { value: "iconAndText", label: "Ícone e texto", icon: "Captions" },
  { value: "icon", label: "Somente ícone", icon: "CircleCheck" },
  { value: "none", label: "Oculto", icon: "EyeOff" },
];
const BADGE_LABELS: Record<HostBadgeDisplay, string> = { name: "Nome e ícone", icon: "Somente ícone", hidden: "Oculto" };
const COLOR_LABELS: Record<string, string> = {
  none: "Sem cor",
  violet: "Violeta",
  sky: "Céu",
  emerald: "Esmeralda",
  orange: "Laranja",
  pink: "Rosa",
  indigo: "Índigo",
  teal: "Verde-azulado",
  red: "Vermelho",
  amber: "Âmbar",
  blue: "Azul",
};
const ICON_LABELS: Record<string, string> = {
  server: "Servidor",
  laptop: "Notebook",
  desktop: "Desktop",
  mini: "Mini PC",
  workstation: "Workstation",
  cloud: "Nuvem",
  container: "Container",
  board: "Placa",
  terminal: "Terminal",
};

/** The sidebar's display preferences, one decision per group, as in Paseo's "Exibição" menu. */
export function DisplayMenu({ view, styles }: { view: PluginSidebarViewProps; styles: Sheet }) {
  const { display, save, dark } = useDisplay();
  const hosts = useHosts();
  const [checksOpen, setChecksOpen] = useState(false);
  const [editingHost, setEditingHost] = useState<string | null>(null);
  const { colors } = view.theme;
  const muted = colors.foregroundMuted;
  const check = (on: boolean) => (on ? <Icon name="Check" size={14} color={colors.accent} /> : null);

  return (
    <View>
      <Text style={styles.menuHeading}>Título</Text>
      {TITLE_OPTIONS.map((option) => (
        <MenuItem
          key={option.value}
          label={option.label}
          icon={option.icon}
          styles={styles}
          muted={muted}
          trailing={check(display.titleSource === option.value)}
          onPress={() => save((current) => ({ ...current, titleSource: option.value }))}
        />
      ))}
      <View style={styles.menuSeparator} />
      <Text style={styles.menuHeading}>Mostrar</Text>
      {ROW_ITEMS.map((item) => (
        <MenuItem
          key={item}
          label={ROW_ITEM_LABELS[item].label}
          icon={ROW_ITEM_LABELS[item].icon}
          styles={styles}
          muted={muted}
          trailing={check(display.rowItems[item])}
          onPress={() => save((current) => ({ ...current, rowItems: { ...current.rowItems, [item]: !current.rowItems[item] } }))}
        />
      ))}
      <MenuItem
        label="Verificações"
        icon="CircleCheck"
        styles={styles}
        muted={muted}
        trailing={<Icon name={checksOpen ? "ChevronDown" : "ChevronRight"} size={14} color={muted} />}
        onPress={() => setChecksOpen((open) => !open)}
      />
      {checksOpen ? (
        <View style={styles.submenu}>
          {CHECKS_OPTIONS.map((option) => (
            <MenuItem
              key={option.value}
              label={option.label}
              icon={option.icon}
              styles={styles}
              muted={muted}
              trailing={check(display.checks === option.value)}
              onPress={() => save((current) => ({ ...current, checks: option.value }))}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.menuSeparator} />
      <MenuItem
        label="Estatísticas de diff"
        icon="Diff"
        styles={styles}
        muted={muted}
        trailing={check(display.trailing === "diff")}
        onPress={() => save((current) => ({ ...current, trailing: toggleTrailing(current.trailing, "diff") }))}
      />
      <MenuItem
        label="Última atividade"
        icon="Clock"
        styles={styles}
        muted={muted}
        trailing={check(display.trailing === "timestamp")}
        onPress={() => save((current) => ({ ...current, trailing: toggleTrailing(current.trailing, "timestamp") }))}
      />
      {hosts.length > 0 ? (
        <>
          <View style={styles.menuSeparator} />
          <Text style={styles.menuHeading}>Aparência dos hosts</Text>
          {hosts.map((host) => {
            const appearance = display.hosts[host.serverId] ?? DEFAULT_HOST_APPEARANCE;
            const color = appearance.color === "none" ? muted : identityForeground(appearance.color, dark);
            return (
              <MenuItem
                key={host.serverId}
                label={host.label || host.serverId}
                icon={HOST_ICON_GLYPHS[appearance.icon ?? "server"]}
                styles={styles}
                muted={color}
                trailing={<Icon name="ChevronRight" size={14} color={muted} />}
                onPress={() => setEditingHost(host.serverId)}
              />
            );
          })}
        </>
      ) : null}
      {editingHost ? (
        <HostAppearanceDialog
          serverId={editingHost}
          label={hosts.find((host) => host.serverId === editingHost)?.label || editingHost}
          view={view}
          styles={styles}
          onClose={() => setEditingHost(null)}
        />
      ) : null}
    </View>
  );
}

/** Paseo's per-host appearance (Settings → host → Aparência): what the badge shows, its colour and glyph. */
function HostAppearanceDialog({
  serverId,
  label,
  view,
  styles,
  onClose,
}: {
  serverId: string;
  label: string;
  view: PluginSidebarViewProps;
  styles: Sheet;
  onClose: () => void;
}) {
  const { display, dark, setHostAppearance } = useDisplay();
  const appearance = display.hosts[serverId] ?? DEFAULT_HOST_APPEARANCE;
  const { colors } = view.theme;
  const muted = colors.foregroundMuted;
  const tint = appearance.color === "none" ? colors.foreground : identityForeground(appearance.color, dark);
  const badgeDisplay = appearance.badgeDisplay ?? "name";
  return (
    <Modal
      title={label}
      icon={<Icon name={HOST_ICON_GLYPHS[appearance.icon ?? "server"]} size={18} color={tint} />}
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Modal.Content>
        <View style={styles.form}>
          <Text style={styles.fieldLabel}>Mostrar na barra lateral</Text>
          <View style={styles.options}>
            {HOST_BADGE_DISPLAYS.map((value) => (
              <MenuItem
                key={value}
                label={BADGE_LABELS[value]}
                icon={value === "name" ? "Captions" : value === "icon" ? HOST_ICON_GLYPHS[appearance.icon ?? "server"] : "EyeOff"}
                styles={styles}
                muted={muted}
                trailing={badgeDisplay === value ? <Icon name="Check" size={14} color={colors.accent} /> : null}
                onPress={() => setHostAppearance(serverId, { badgeDisplay: value })}
              />
            ))}
          </View>
          <Text style={styles.fieldLabel}>Cor</Text>
          <View style={styles.swatches}>
            {HOST_COLORS.map((color) => {
              const selected = appearance.color === color;
              return (
                <Pressable
                  key={color}
                  accessibilityRole="button"
                  accessibilityLabel={COLOR_LABELS[color]}
                  accessibilityState={{ selected }}
                  onPress={() => setHostAppearance(serverId, { color })}
                  style={[styles.swatch, selected && styles.swatchSelected]}
                >
                  {color === "none" ? (
                    <Icon name="Ban" size={16} color={muted} />
                  ) : (
                    <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: identityForeground(color, dark) }} />
                  )}
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.fieldLabel}>Ícone</Text>
          <View style={styles.iconChoices}>
            {HOST_ICONS.map((icon) => {
              const selected = (appearance.icon ?? "server") === icon;
              return (
                <Pressable
                  key={icon}
                  accessibilityRole="button"
                  accessibilityLabel={ICON_LABELS[icon]}
                  accessibilityState={{ selected }}
                  onPress={() => setHostAppearance(serverId, { icon })}
                  style={[styles.iconChoice, selected && styles.iconChoiceSelected]}
                >
                  <Icon name={HOST_ICON_GLYPHS[icon]} size={16} color={selected ? tint : muted} />
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hint}>
            O Paseo guarda isto no app, fora do alcance de plugins, então esta barra tem a sua própria cópia, neste dispositivo.
          </Text>
        </View>
      </Modal.Content>
    </Modal>
  );
}
