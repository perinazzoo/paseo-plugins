import { openExternalUrl, type PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Fragment, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import {
  filledQuarters,
  selectCheckSummary,
  selectLabels,
  type CheckSummary,
  type HostBadge,
  type IdentityColor,
  type ServiceSummary,
} from "../shared/display";
import type { PullRequestHint } from "../shared/pull-request";
import { HOST_ICON_GLYPHS, identityForeground, identityTint, useDisplay } from "./display";
import type { Sheet } from "./style";

type Colors = PluginSidebarViewProps["theme"]["colors"];

/** One size for every glyph on the line, as in Paseo, so no item reads as a different rank. */
const SIZE = 12;

const PR_STATE_WORD = { merged: "Mergeada", closed: "Fechada" } as const;
const CHECK_WORD = { passed: "passou", failed: "falhou", running: "em andamento" } as const;
const CHECK_ACCESSIBLE = {
  passed: "Verificações aprovadas",
  failed: "Verificações com falha",
  running: "Verificações em andamento",
} as const;

/** A label as drawn; `color` is null where its host's catalog cannot be read. */
interface ShownLabel {
  name: string;
  color: IdentityColor | null;
}

type Item =
  | { kind: "branch"; name: string }
  | { kind: "project"; name: string }
  | { kind: "host"; badge: HostBadge }
  | { kind: "changeRequest"; hint: PullRequestHint }
  | { kind: "checks"; summary: CheckSummary; label: boolean }
  | { kind: "services"; summary: ServiceSummary }
  | { kind: "labels"; labels: readonly ShownLabel[] };

/**
 * The line under a workspace title, as Paseo's `WorkspaceMetaRow`: branch, project, host, pull
 * request, CI, running service, labels, in that order, each only when known and switched on. CI
 * follows its own setting, so it can show without the pull request beside it.
 */
export function MetaLine({
  branch,
  project,
  hostId,
  pr,
  service,
  labels,
  colors,
  styles,
}: {
  branch: string | null;
  /** Set where the row is not under its project's heading. */
  project: string | null;
  hostId: string;
  pr: PullRequestHint | null;
  service: ServiceSummary | null;
  labels: readonly string[];
  colors: Colors;
  styles: Sheet;
}) {
  const { display, hostBadges, labelCatalog } = useDisplay();
  const visible = display.rowItems;
  const items: Item[] = [];
  if (branch && visible.branch) items.push({ kind: "branch", name: branch });
  if (project && visible.project) items.push({ kind: "project", name: project });
  const badge = hostBadges.get(hostId);
  if (badge) items.push({ kind: "host", badge });
  if (pr && visible.changeRequest) items.push({ kind: "changeRequest", hint: pr });
  if (display.checks !== "none") {
    const summary = selectCheckSummary(pr);
    if (summary) items.push({ kind: "checks", summary, label: display.checks === "iconAndText" });
  }
  if (service && visible.services) items.push({ kind: "services", summary: service });
  if (visible.labels && labels.length > 0) {
    const shown: ShownLabel[] = labels.map(
      (name) => selectLabels(labelCatalog ?? [], [name])[0] ?? { name, color: null },
    );
    if (shown.length > 0) items.push({ kind: "labels", labels: shown });
  }
  if (items.length === 0) return null;
  return (
    <View style={styles.metaRow}>
      {items.map((item, index) => (
        <Fragment key={item.kind}>
          {index > 0 ? <Text style={styles.metaSeparator}>·</Text> : null}
          <MetaItem item={item} leading={index === 0} colors={colors} styles={styles} />
        </Fragment>
      ))}
    </View>
  );
}

function MetaItem({ item, leading, colors, styles }: { item: Item; leading: boolean; colors: Colors; styles: Sheet }): ReactNode {
  const { dark, merged } = useDisplay();
  const muted = colors.foregroundMuted;
  switch (item.kind) {
    case "branch":
    case "project":
      return (
        <View style={styles.metaIdentity}>
          <Icon name={item.kind === "branch" ? "GitBranch" : "Folder"} size={SIZE} color={muted} />
          <Text numberOfLines={1} style={styles.metaText}>
            {item.name}
          </Text>
        </View>
      );
    case "host": {
      const color = item.badge.color === "none" ? muted : identityForeground(item.badge.color, dark);
      return (
        <View style={styles.metaHost} accessibilityLabel={item.badge.label}>
          <Icon name={HOST_ICON_GLYPHS[item.badge.icon]} size={SIZE} color={color} />
          {item.badge.showLabel ? (
            <Text numberOfLines={1} style={[styles.metaText, { color }]}>
              {item.badge.label}
            </Text>
          ) : null}
        </View>
      );
    }
    case "changeRequest":
      return <PullRequestItem hint={item.hint} merged={merged} colors={colors} styles={styles} />;
    case "checks":
      return <ChecksItem summary={item.summary} label={item.label} colors={colors} styles={styles} />;
    case "services": {
      const color = item.summary.unhealthy ? colors.statusDanger : colors.statusSuccess;
      return (
        <View
          style={styles.metaService}
          accessibilityLabel={`Serviço ${item.summary.name} ${item.summary.unhealthy ? "com falha" : "em execução"}`}
        >
          <Icon name="Globe" size={SIZE} color={color} />
          <Text numberOfLines={1} style={[styles.metaText, { color }]}>
            {item.summary.name}
          </Text>
        </View>
      );
    }
    case "labels":
      return (
        <View style={[styles.metaLabels, leading && styles.metaLabelsLeading]}>
          {item.labels.map((label) => (
            <View
              key={label.name}
              style={[styles.labelChip, { backgroundColor: label.color ? identityTint(label.color) : colors.surface2 }]}
            >
              <Text numberOfLines={1} style={[styles.labelChipText, { color: label.color ? identityForeground(label.color, dark) : muted }]}>
                {label.name}
              </Text>
            </View>
          ))}
        </View>
      );
  }
}

/** The one item that navigates, so the one that answers the pointer: it brightens and shows where it goes. */
function PullRequestItem({ hint, merged, colors, styles }: { hint: PullRequestHint; merged: string; colors: Colors; styles: Sheet }) {
  const [hovered, setHovered] = useState(false);
  const glyph =
    hint.state === "open"
      ? { name: "GitPullRequest", color: colors.statusSuccess }
      : hint.state === "merged"
        ? { name: "GitMerge", color: merged }
        : { name: "GitPullRequestClosed", color: colors.statusDanger };
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Pull request #${hint.number}`}
      hitSlop={4}
      onPressIn={(event) => event.stopPropagation()}
      onPress={(event) => {
        event.stopPropagation();
        void openExternalUrl(hint.url);
      }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [styles.metaItem, pressed && styles.metaPressed]}
    >
      <Icon name={hovered ? "ExternalLink" : glyph.name} size={SIZE} color={hovered ? colors.foreground : glyph.color} />
      <Text numberOfLines={1} style={[styles.metaText, styles.metaFixed, hovered && { color: colors.foreground }]}>
        {hint.number}
        {/* An open one is the unremarkable case; merged or closed is why the row still looks busy. */}
        {hint.state === "open" ? "" : ` ${PR_STATE_WORD[hint.state]}`}
      </Text>
    </Pressable>
  );
}

function ChecksItem({ summary, label, colors, styles }: { summary: CheckSummary; label: boolean; colors: Colors; styles: Sheet }) {
  const color =
    summary.state === "passed" ? colors.statusSuccess : summary.state === "failed" ? colors.statusDanger : colors.statusWarning;
  return (
    <View style={styles.metaItem} accessibilityLabel={CHECK_ACCESSIBLE[summary.state]}>
      <CheckIndicator summary={summary} color={color} />
      {label ? <Text style={[styles.metaText, styles.metaFixed, { color }]}>{CHECK_WORD[summary.state]}</Text> : null}
    </View>
  );
}

// Paseo draws this in a 24-unit box: a 2-unit ring, then a tick, a cross, or a pie of radius 7
// filling clockwise from twelve in quarters. Quarters are squares clipped by a round pie.
const STROKE = SIZE / 12;
const PIE = (7 / 12) * SIZE;
const QUARTERS = [
  { top: 0, left: PIE / 2 },
  { top: PIE / 2, left: PIE / 2 },
  { top: PIE / 2, left: 0 },
  { top: 0, left: 0 },
];

function CheckIndicator({ summary, color }: { summary: CheckSummary; color: string }) {
  if (summary.state !== "running") {
    return <Icon name={summary.state === "passed" ? "CircleCheck" : "CircleX"} size={SIZE} color={color} />;
  }
  const filled = filledQuarters(summary);
  return (
    <View
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        borderWidth: STROKE,
        borderColor: color,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {filled > 0 ? (
        <View style={{ width: PIE, height: PIE, borderRadius: PIE / 2, overflow: "hidden" }}>
          {QUARTERS.slice(0, filled).map((quarter, index) => (
            <View
              key={index}
              style={{ position: "absolute", width: PIE / 2, height: PIE / 2, backgroundColor: color, ...quarter }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
