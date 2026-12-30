import { defineSettings, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

// Mirrors Paseo's sidebar display preferences (components/sidebar/display-preferences) and host
// appearance (hosts/appearance.ts). Paseo keeps both in the app's own storage, out of a plugin's
// reach, so this view keeps its own copy with the same choices and the same defaults.

export const ROW_ITEMS = ["branch", "project", "host", "changeRequest", "services", "labels"] as const;
export type RowItem = (typeof ROW_ITEMS)[number];
export type RowItems = Record<RowItem, boolean>;

export const DEFAULT_ROW_ITEMS: RowItems = {
  branch: false,
  project: false,
  host: true,
  changeRequest: true,
  services: true,
  labels: true,
};

export const CHECKS_DISPLAYS = ["iconAndText", "icon", "none"] as const;
export type ChecksDisplay = (typeof CHECKS_DISPLAYS)[number];

export const TRAILING = ["diff", "timestamp", "none"] as const;
export type Trailing = (typeof TRAILING)[number];

export const TITLE_SOURCES = ["title", "branch"] as const;
export type TitleSource = (typeof TITLE_SOURCES)[number];

export const IDENTITY_COLORS = ["violet", "sky", "emerald", "orange", "pink", "indigo", "teal", "red", "amber", "blue"] as const;
export type IdentityColor = (typeof IDENTITY_COLORS)[number];
export type HostColor = "none" | IdentityColor;
export const HOST_COLORS: readonly HostColor[] = ["none", ...IDENTITY_COLORS];

export const HOST_ICONS = ["server", "laptop", "desktop", "mini", "workstation", "cloud", "container", "board", "terminal"] as const;
export type HostIcon = (typeof HOST_ICONS)[number];

export const HOST_BADGE_DISPLAYS = ["name", "icon", "hidden"] as const;
export type HostBadgeDisplay = (typeof HOST_BADGE_DISPLAYS)[number];

const HostAppearanceSchema = z.object({
  color: z.enum(HOST_COLORS as [HostColor, ...HostColor[]]).catch("none"),
  icon: z.enum(HOST_ICONS).nullable().catch(null),
  /** Null until chosen, so the default applies: the name for every host this view can see. */
  badgeDisplay: z.enum(HOST_BADGE_DISPLAYS).nullable().catch(null),
});
export type HostAppearance = z.infer<typeof HostAppearanceSchema>;

export const DEFAULT_HOST_APPEARANCE: HostAppearance = { color: "none", icon: null, badgeDisplay: null };

const DisplaySchema = z.object({
  titleSource: z.enum(TITLE_SOURCES).catch("title").default("title"),
  rowItems: z
    .object({
      branch: z.boolean().catch(DEFAULT_ROW_ITEMS.branch).default(DEFAULT_ROW_ITEMS.branch),
      project: z.boolean().catch(DEFAULT_ROW_ITEMS.project).default(DEFAULT_ROW_ITEMS.project),
      host: z.boolean().catch(DEFAULT_ROW_ITEMS.host).default(DEFAULT_ROW_ITEMS.host),
      changeRequest: z.boolean().catch(DEFAULT_ROW_ITEMS.changeRequest).default(DEFAULT_ROW_ITEMS.changeRequest),
      services: z.boolean().catch(DEFAULT_ROW_ITEMS.services).default(DEFAULT_ROW_ITEMS.services),
      labels: z.boolean().catch(DEFAULT_ROW_ITEMS.labels).default(DEFAULT_ROW_ITEMS.labels),
    })
    .default(DEFAULT_ROW_ITEMS),
  checks: z.enum(CHECKS_DISPLAYS).catch("iconAndText").default("iconAndText"),
  trailing: z.enum(TRAILING).catch("timestamp").default("timestamp"),
  /** serverId → how that host's badge looks. */
  hosts: z.record(z.string(), HostAppearanceSchema).default({}),
});
export type Display = z.infer<typeof DisplaySchema>;
export const DEFAULT_DISPLAY: Display = DisplaySchema.parse({});

/** Per device, like Paseo's own display preferences and host appearance. */
export const displaySettings = defineSettings({
  id: "display",
  scope: "device",
  version: 1,
  schema: DisplaySchema,
});

/** Picking the trailing choice already showing empties the slot, as in Paseo's menu. */
export function toggleTrailing(current: Trailing, choice: Exclude<Trailing, "none">): Trailing {
  return current === choice ? "none" : choice;
}

export interface HostBadge {
  serverId: string;
  label: string;
  color: HostColor;
  icon: HostIcon;
  showLabel: boolean;
}

/**
 * Paseo's `selectHostBadges`. Badges are off when the host item is off or every shown workspace
 * lives on one host, since then the badge says nothing; past that, each host's own display decides
 * name, icon or nothing. Paseo hides the local daemon by default; a plugin cannot tell which host
 * is local, so every untouched host shows its name, as Paseo does for a remote one.
 */
export function selectHostBadges(input: {
  hosts: readonly { serverId: string; label: string }[];
  appearances: Readonly<Record<string, HostAppearance>>;
  hostItemOn: boolean;
  distinctHosts: number;
}): ReadonlyMap<string, HostBadge> {
  const badges = new Map<string, HostBadge>();
  if (!input.hostItemOn || input.distinctHosts < 2) return badges;
  for (const host of input.hosts) {
    const appearance = input.appearances[host.serverId] ?? DEFAULT_HOST_APPEARANCE;
    const display = appearance.badgeDisplay ?? "name";
    if (display === "hidden") continue;
    badges.set(host.serverId, {
      serverId: host.serverId,
      label: host.label.trim() || host.serverId,
      color: appearance.color,
      icon: appearance.icon ?? "server",
      showLabel: display === "name",
    });
  }
  return badges;
}

/** Paseo's sidebar CI summary: failure wins over progress; a fraction only while running. */
export interface CheckSummary {
  state: "passed" | "failed" | "running";
  completed: number;
  total: number;
}

export interface CheckLike {
  status: string;
}

const KNOWN_CHECK_STATUSES = new Set(["success", "failure", "pending", "skipped", "cancelled"]);

export function selectCheckSummary(
  pr: { checks?: readonly CheckLike[]; checksStatus?: string } | null,
): CheckSummary | null {
  if (!pr) return null;
  const checks = pr.checks;
  if (checks && checks.length > 0) {
    let completed = 0;
    let failed = false;
    for (const check of checks) {
      const status = KNOWN_CHECK_STATUSES.has(check.status) ? check.status : "pending";
      if (status === "failure") failed = true;
      if (status !== "pending") completed += 1;
    }
    const total = checks.length;
    if (failed) return { state: "failed", completed: total, total };
    if (completed === total) return { state: "passed", completed: total, total };
    return { state: "running", completed, total };
  }
  switch (pr.checksStatus) {
    case "success":
      return { state: "passed", completed: 1, total: 1 };
    case "failure":
      return { state: "failed", completed: 1, total: 1 };
    case "pending":
      return { state: "running", completed: 0, total: 1 };
    default:
      return null;
  }
}

/** Snapped down to a quarter, so the pie never claims a check finished that hasn't. */
export function filledQuarters(summary: CheckSummary): number {
  if (summary.total === 0) return 0;
  return Math.floor((summary.completed / summary.total) * 4);
}

export interface ScriptLike {
  scriptName: string;
  lifecycle: string;
  type?: string | null;
  health?: string | null;
}

export interface ServiceSummary {
  name: string;
  unhealthy: boolean;
}

/** Paseo's `selectWorkspaceServiceSummary`: running services only, and an unhealthy one wins. */
export function selectServiceSummary(scripts: readonly ScriptLike[] | null | undefined): ServiceSummary | null {
  let firstHealthy: ServiceSummary | null = null;
  for (const script of scripts ?? []) {
    if (script.lifecycle !== "running") continue;
    if ((script.type ?? "service") !== "service") continue;
    if (script.health === "unhealthy") return { name: script.scriptName, unhealthy: true };
    firstHealthy ??= { name: script.scriptName, unhealthy: false };
  }
  return firstHealthy;
}

export interface LabelDefinition {
  name: string;
  color: IdentityColor;
}

const labelKey = (name: string) => name.replace(/\s+/g, " ").trim().toLowerCase();

/** The workspace's labels with their host's colours, in the workspace's order; unknown names drop. */
export function selectLabels(catalog: readonly LabelDefinition[], names: readonly string[]): LabelDefinition[] {
  if (names.length === 0) return [];
  const byKey = new Map(catalog.map((label) => [labelKey(label.name), label]));
  return names.flatMap((name) => {
    const definition = byKey.get(labelKey(name));
    return definition ? [definition] : [];
  });
}

export const LabelDefinitionSchema = z.object({
  name: z.string(),
  color: z.enum(IDENTITY_COLORS).catch("violet"),
});

/** The host's label catalog, pushed again whenever Paseo rewrites it. */
export const labelCatalog = defineSubscription({
  name: "labels.catalog",
  input: z.object({}),
  event: z.object({ labels: z.array(LabelDefinitionSchema) }),
});
