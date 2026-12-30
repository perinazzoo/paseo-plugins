import {
  useWorkspace,
  useWorkspaces,
  type PluginSidebarViewProps,
  type ProjectRef,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useCallback, useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, Text, View } from "react-native";
import { avatarSlot, shortAge } from "../shared/spaces";
import { useDisplay } from "./display";
import { RenameField, useWorkspaceActions } from "./menu";
import { MetaLine } from "./meta";
import { useWorkspaceRuntime } from "./runtime";
import { StatusIndicator } from "./status";
import { AVATAR_COLORS, type Sheet } from "./style";

// Paseo's diff counts: "1.2k" past a thousand.
const compactFormatter = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const compactCount = (value: number) => compactFormatter.format(value).toLowerCase();

interface RowProps {
  view: PluginSidebarViewProps;
  styles: Sheet;
}

export function WorkspaceRow({
  reference,
  view,
  styles,
  showProject = false,
  now,
}: RowProps & {
  reference: WorkspaceRef;
  /** Set where the row is not under its project's heading, so the meta line can name it. */
  showProject?: boolean;
  now: number;
}) {
  const workspace = useWorkspace(reference);
  const { openMenu, renaming, archive, hidden } = useWorkspaceActions();
  const { display } = useDisplay();
  const row = useRef<View>(null);
  const [hovered, setHovered] = useState(false);
  const { pr, service } = useWorkspaceRuntime(reference);
  const open = useCallback(() => view.navigation.openWorkspace(reference), [view.navigation, reference]);
  if (!workspace || hidden.has(reference.key)) return null;
  const { colors } = view.theme;
  const title = workspace.title ?? workspace.name;
  // Paseo's title source: the branch, when chosen and known, else the title.
  const heading = display.titleSource === "branch" ? (workspace.branch ?? title) : title;
  const active = view.active.workspace?.key === reference.key;
  const editing = renaming === reference.key;
  const diff = workspace.diffStat;
  const muted = colors.foregroundMuted;
  // Touch screens have no hover, so their actions always show.
  const showActions = !editing && (hovered || view.layout.compact);
  const background = active ? colors.surface2 : colors.surface1;
  return (
    <View
      ref={row}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      style={[styles.workspace, hovered && styles.workspaceHovered, active && styles.rowActive]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${title}${workspace.indicatorLabel ? `, ${workspace.indicatorLabel}` : ""}`}
        onPress={open}
        disabled={editing}
        style={styles.workspaceBody}
      >
        <View style={styles.statusColumn}>
          <StatusIndicator indicator={workspace.indicator} colors={colors} />
        </View>
        <View style={styles.lines}>
          <View style={styles.titleLine}>
            {editing ? (
              <RenameField reference={reference} initial={title} styles={styles} colors={colors} />
            ) : (
              <Text numberOfLines={1} style={[styles.title, styles.grow]}>
                {heading}
              </Text>
            )}
            {/* One trailing slot, as in Paseo: the diff or how long the workspace has been in its state. */}
            {!editing && display.trailing === "diff" && diff ? (
              <Text style={styles.timestamp}>
                <Text style={{ color: colors.statusSuccess }}>+{compactCount(diff.additions)}</Text>{" "}
                <Text style={{ color: colors.statusDanger }}>-{compactCount(diff.deletions)}</Text>
              </Text>
            ) : null}
            {!editing && display.trailing === "timestamp" && workspace.statusEnteredAt ? (
              <Text style={styles.timestamp}>{shortAge(workspace.statusEnteredAt, now)}</Text>
            ) : null}
          </View>
          <MetaLine
            branch={workspace.branch}
            project={showProject ? workspace.projectDisplayName : null}
            hostId={workspace.hostId}
            pr={pr}
            service={service}
            labels={workspace.labels}
            colors={colors}
            styles={styles}
          />
        </View>
      </Pressable>
      {showActions ? (
        <View style={[styles.rowActions, { backgroundColor: background }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${workspace.kind === "worktree" ? "Arquivar" : "Ocultar"} ${title}`}
            onPress={() => archive(reference, workspace.project)}
            hitSlop={4}
            style={styles.action}
          >
            <Icon name={workspace.kind === "worktree" ? "Archive" : "EyeOff"} size={15} color={muted} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Opções de ${title}`} onPress={() => openMenu(reference, row.current)} hitSlop={4} style={styles.action}>
            <Icon name="EllipsisVertical" size={15} color={muted} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Avatar({ name, styles }: { name: string; styles: Sheet }) {
  const letter = name.replace(/^[^a-z0-9]+/i, "").charAt(0).toUpperCase() || "?";
  return (
    <View style={[styles.avatar, { backgroundColor: AVATAR_COLORS[avatarSlot(name, AVATAR_COLORS.length)] }]}>
      <Text style={styles.avatarText}>{letter}</Text>
    </View>
  );
}

export function ProjectRow({
  name,
  references,
  view,
  styles,
  now,
  collapsed,
  onToggle,
  onMove,
  onDragStart,
  onDragMove,
  onDragEnd,
  onHeaderLayout,
}: RowProps & {
  name: string;
  /** The same project on every host that has it. */
  references: readonly ProjectRef[];
  now: number;
  collapsed: boolean;
  onToggle: (name: string) => void;
  onMove: (name: string) => void;
  onDragStart: (name: string) => void;
  onDragMove: (dy: number) => void;
  onDragEnd: () => void;
  /** Height of the heading line alone, which a drag measures against. */
  onHeaderLayout?: (height: number) => void;
}) {
  // Desktop drags the whole heading once the pointer moves a few points, so a click still folds it.
  // Touch drags only from the grip, so the list still scrolls under a finger.
  const compact = view.layout.compact;
  // The responder lives for the whole gesture, so it calls the latest callbacks through a ref.
  const handlers = useRef({ onDragStart, onDragMove, onDragEnd });
  handlers.current = { onDragStart, onDragMove, onDragEnd };
  // On the web the button under the pointer still gets a click when a drag ends; that click must not fold the project.
  const dragged = useRef(false);
  const release = () => {
    dragged.current = true;
    setTimeout(() => (dragged.current = false), 100);
    handlers.current.onDragEnd();
  };
  const drag = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => compact,
        onMoveShouldSetPanResponderCapture: (_event, gesture) => !compact && Math.abs(gesture.dy) > 4,
        onPanResponderGrant: () => handlers.current.onDragStart(name),
        onPanResponderMove: (_event, gesture) => handlers.current.onDragMove(gesture.dy),
        onPanResponderRelease: release,
        onPanResponderTerminate: release,
        onPanResponderTerminationRequest: () => false,
      }),
    [compact, name],
  );
  const keys = useMemo(() => new Set(references.map((reference) => reference.key)), [references]);
  const workspaces = useWorkspaces({
    where: (workspace) =>
      keys.has(workspace.project.key) && !workspace.background && !workspace.archivingAt && workspace.pinnedAt === null,
    orderBy: (a, b) => (b.lastPromptAt ?? b.createdAt ?? "").localeCompare(a.lastPromptAt ?? a.createdAt ?? ""),
  });
  // A new workspace goes to the host already running this project's work, else the first one.
  const target = useMemo(() => {
    const busiest = workspaces[0]?.hostId;
    return references.find((reference) => reference.hostId === busiest) ?? references[0]!;
  }, [references, workspaces]);
  const [hovered, setHovered] = useState(false);
  const toggle = useCallback(() => {
    if (!dragged.current) onToggle(name);
  }, [onToggle, name]);
  const move = useCallback(() => onMove(name), [onMove, name]);
  const create = useCallback(() => view.navigation.openProject(target), [view.navigation, target]);
  const muted = view.theme.colors.foregroundMuted;
  // Touch screens have no hover, so their actions always show.
  const showActions = hovered || view.layout.compact;
  return (
    <View>
      {/* Hover is tracked on the whole row, and the actions sit beside the toggle rather than inside it,
          so moving onto an action keeps the row hovered. */}
      <View
        style={[styles.project, hovered && styles.projectHovered]}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onLayout={(event) => onHeaderLayout?.(event.nativeEvent.layout.height)}
        {...(compact ? {} : drag.panHandlers)}
      >
        {compact ? (
          <View style={styles.grip} {...drag.panHandlers} accessibilityLabel={`Arrastar ${name}`}>
            <Icon name="GripVertical" size={14} color={muted} />
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${collapsed ? "Expandir" : "Recolher"} ${name}`}
          onPress={toggle}
          onLongPress={move}
          style={styles.projectToggle}
        >
          <Avatar name={name} styles={styles} />
          <Text numberOfLines={1} style={[styles.projectName, styles.grow]}>
            {name}
          </Text>
          {!showActions && collapsed && workspaces.length > 0 ? (
            <Text style={styles.age}>{workspaces.length}</Text>
          ) : null}
        </Pressable>
        {showActions ? (
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Mover ${name} de espaço`} onPress={move} hitSlop={4} style={styles.action}>
              <Icon name="FolderInput" size={14} color={muted} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Novo workspace em ${name}`} onPress={create} hitSlop={4} style={styles.action}>
              <Icon name="Plus" size={14} color={muted} />
            </Pressable>
          </View>
        ) : null}
      </View>
      {collapsed ? null : workspaces.length === 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Novo workspace em ${name}`} onPress={create} style={styles.newWorkspace}>
          <Icon name="Plus" size={14} color={muted} />
          <Text style={styles.newWorkspaceText}>Novo workspace</Text>
        </Pressable>
      ) : (
        <View style={styles.workspaces}>
          {workspaces.map((workspace) => (
          <WorkspaceRow key={workspace.key} reference={workspace} view={view} styles={styles} now={now} />
          ))}
        </View>
      )}
    </View>
  );
}
