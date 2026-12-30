import { useHosts, useSettings, useSubscription, useWorkspaces, type PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import {
  DEFAULT_DISPLAY,
  DEFAULT_HOST_APPEARANCE,
  displaySettings,
  labelCatalog,
  selectHostBadges,
  type Display,
  type HostAppearance,
  type HostBadge,
  type HostIcon,
  type IdentityColor,
  type LabelDefinition,
} from "../shared/display";
import { isDark } from "./style";

// Paseo's identity palette (styles/identity-colors.ts): the base for tints, a foreground per scheme.
const IDENTITY_BASE: Record<IdentityColor, string> = {
  violet: "#7a6aa8",
  sky: "#3d7ea6",
  emerald: "#388068",
  orange: "#a4673a",
  pink: "#b05c80",
  indigo: "#6a70b8",
  teal: "#368080",
  red: "#b06260",
  amber: "#8f7838",
  blue: "#5179b0",
};
const IDENTITY_LIGHT: Record<IdentityColor, string> = {
  violet: "#6d49b5",
  sky: "#3d6985",
  emerald: "#3e6e5d",
  orange: "#845838",
  pink: "#974168",
  indigo: "#5251c2",
  teal: "#3e6d6c",
  red: "#9c4243",
  amber: "#716239",
  blue: "#39649e",
};
const IDENTITY_DARK: Record<IdentityColor, string> = {
  violet: "#a392d5",
  sky: "#6aa6ce",
  emerald: "#6cae96",
  orange: "#cc8f64",
  pink: "#d87da3",
  indigo: "#9299d5",
  teal: "#6cacab",
  red: "#d88381",
  amber: "#b29d64",
  blue: "#7ba1d5",
};

export function identityForeground(color: IdentityColor, dark: boolean): string {
  return (dark ? IDENTITY_DARK : IDENTITY_LIGHT)[color];
}

/** A label chip's ground: the identity colour at 10% alpha. */
export function identityTint(color: IdentityColor): string {
  return `${IDENTITY_BASE[color]}1a`;
}

/** Paseo's host glyphs (hosts/host-icon-glyph.tsx), as Lucide names. */
export const HOST_ICON_GLYPHS: Record<HostIcon, string> = {
  server: "Server",
  laptop: "Laptop",
  desktop: "Monitor",
  mini: "Computer",
  workstation: "PcCase",
  cloud: "Cloud",
  container: "Container",
  board: "Cpu",
  terminal: "Terminal",
};

// Paseo's statusMerged; the plugin theme has no merged colour.
const MERGED = { light: "#7347af", dark: "#a890d5" };

interface DisplayContext {
  display: Display;
  dark: boolean;
  merged: string;
  save: (change: (current: Display) => Display) => void;
  setHostAppearance: (serverId: string, change: Partial<HostAppearance>) => void;
  hostBadges: ReadonlyMap<string, HostBadge>;
  /**
   * Label colours from the host this plugin's server runs on. A sidebar view is not tied to one
   * host, so the catalog colours every row; a name it lacks shows uncoloured.
   */
  labelCatalog: readonly LabelDefinition[] | null;
}

const Context = createContext<DisplayContext | null>(null);

export function useDisplay(): DisplayContext {
  const value = useContext(Context);
  if (!value) throw new Error("useDisplay outside DisplayProvider");
  return value;
}

export function DisplayProvider({ view, children }: { view: PluginSidebarViewProps; children: ReactNode }) {
  const settings = useSettings(displaySettings);
  const hosts = useHosts();
  // Paseo shows host badges only when the listed workspaces span two hosts or more.
  const byHost = useWorkspaces({ where: (workspace) => !workspace.archivingAt, groupBy: (workspace) => workspace.hostId });
  // Null until the host answers; meanwhile, or if it never does, labels show uncoloured.
  const [catalog, setCatalog] = useState<readonly LabelDefinition[] | null>(null);
  useSubscription(labelCatalog, {}, (event) => setCatalog(event.labels));

  // Unreadable preferences fall back to Paseo's defaults rather than emptying the sidebar.
  const display = settings.status === "ready" ? settings.values : settings.status === "loading" ? null : DEFAULT_DISPLAY;
  const save = useCallback(
    (change: (current: Display) => Display) => {
      if (settings.status !== "ready") return;
      void settings.save(change(settings.values), settings.revision);
    },
    [settings],
  );
  const setHostAppearance = useCallback(
    (serverId: string, change: Partial<HostAppearance>) =>
      save((current) => ({
        ...current,
        hosts: { ...current.hosts, [serverId]: { ...(current.hosts[serverId] ?? DEFAULT_HOST_APPEARANCE), ...change } },
      })),
    [save],
  );
  const hostBadges = useMemo(
    () =>
      display
        ? selectHostBadges({
            hosts: hosts.map((host) => ({ serverId: host.serverId, label: host.label })),
            appearances: display.hosts,
            hostItemOn: display.rowItems.host,
            distinctHosts: byHost.length,
          })
        : new Map<string, HostBadge>(),
    [display, hosts, byHost.length],
  );
  const dark = isDark(view.theme.colors.surface0);

  const value = useMemo<DisplayContext | null>(
    () =>
      display
        ? { display, dark, merged: dark ? MERGED.dark : MERGED.light, save, setHostAppearance, hostBadges, labelCatalog: catalog }
        : null,
    [display, dark, save, setHostAppearance, hostBadges, catalog],
  );
  // Until the preferences load the rows wait, so they never flash with the wrong items.
  if (!value) return null;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
