import {
  useProjects,
  useSettings,
  useWorkspaces,
  type PluginSidebarViewProps,
} from "@getpaseo/plugin/client";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, ScrollView, Text, View } from "react-native";
import {
  ALL,
  addSpace,
  assign,
  compareProjects,
  dropProject,
  isVisible,
  moveSpace,
  removeSpace,
  renameSpace,
  resolveCurrent,
  spaceOf,
  layoutSettings,
  viewSettings,
  type Layout,
  type Space,
} from "../shared/spaces";
import { EditSpaceDialog, MoveDialog, NewSpaceDialog } from "./dialogs";
import { DisplayProvider } from "./display";
import { useWorkspaceActions, WorkspaceActionsProvider } from "./menu";
import { ProjectRow, WorkspaceRow } from "./rows";
import { NEEDS_YOU, sheet, type Sheet } from "./style";

const NO_SPACE = "none";

const newSpaceId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

type Editing = { kind: "new" } | { kind: "space"; space: Space } | { kind: "move"; name: string } | null;

export function SpacesView(view: PluginSidebarViewProps) {
  const styles = useMemo(() => sheet(view.theme.colors), [view.theme]);
  const layout = useSettings(layoutSettings);
  const device = useSettings(viewSettings);
  const [editing, setEditing] = useState<Editing>(null);

  const saveLayout = useCallback(
    (change: (current: Layout) => Layout) => {
      if (layout.status !== "ready") return;
      void layout.save(change(layout.values), layout.revision);
    },
    [layout],
  );
  const select = useCallback(
    (current: string) => {
      if (device.status !== "ready") return;
      void device.save({ ...device.values, current }, device.revision);
    },
    [device],
  );
  const toggle = useCallback(
    (key: string) => {
      if (device.status !== "ready") return;
      const { collapsed } = device.values;
      const next = collapsed.includes(key) ? collapsed.filter((item) => item !== key) : [...collapsed, key];
      void device.save({ ...device.values, collapsed: next }, device.revision);
    },
    [device],
  );

  if (layout.status === "loading" || device.status === "loading") {
    return <Text style={styles.empty}>Carregando espaços…</Text>;
  }
  if (layout.status !== "ready") {
    return <Broken error={layout.error} invalid={layout.status === "invalid"} styles={styles} onReload={layout.reload} onReset={layout.reset} />;
  }
  if (device.status !== "ready") {
    return <Broken error={device.error} invalid={device.status === "invalid"} styles={styles} onReload={device.reload} onReset={device.reset} />;
  }

  const current = resolveCurrent(layout.values, device.values.current);
  const editedIndex =
    editing?.kind === "space" ? layout.values.spaces.findIndex((space) => space.id === editing.space.id) : -1;
  return (
    <DisplayProvider view={view}>
      <WorkspaceActionsProvider view={view} styles={styles}>
        <SpaceBar
          layout={layout.values}
          current={current}
          styles={styles}
          onSelect={select}
          onNew={() => setEditing({ kind: "new" })}
          onEdit={(space) => setEditing({ kind: "space", space })}
        />
        {editing?.kind === "new" ? (
          <NewSpaceDialog
            colors={view.theme.colors}
            styles={styles}
            onClose={() => setEditing(null)}
            onCreate={(name) => {
              const id = newSpaceId();
              saveLayout((values) => addSpace(values, name, id));
              select(id);
              setEditing(null);
            }}
          />
        ) : null}
        {editing?.kind === "space" && editedIndex >= 0 ? (
          <EditSpaceDialog
            space={layout.values.spaces[editedIndex]!}
            first={editedIndex === 0}
            last={editedIndex === layout.values.spaces.length - 1}
            colors={view.theme.colors}
            styles={styles}
            onClose={() => setEditing(null)}
            onRename={(name) => saveLayout((values) => renameSpace(values, editing.space.id, name))}
            onShift={(offset) => saveLayout((values) => moveSpace(values, editing.space.id, offset))}
            onRemove={() => {
              saveLayout((values) => removeSpace(values, editing.space.id));
              if (current === editing.space.id) select(ALL);
              setEditing(null);
            }}
          />
        ) : null}
        {editing?.kind === "move" ? (
          <MoveDialog
            name={editing.name}
            layout={layout.values}
            colors={view.theme.colors}
            styles={styles}
            onClose={() => setEditing(null)}
            onPick={(spaceId) => {
              saveLayout((values) => assign(values, editing.name, spaceId));
              setEditing(null);
            }}
            onCreate={(spaceName) => {
              const id = newSpaceId();
              saveLayout((values) => assign(addSpace(values, spaceName, id), editing.name, id));
              setEditing(null);
            }}
          />
        ) : null}
        <ProjectList
          view={view}
          styles={styles}
          layout={layout.values}
          current={current}
          collapsed={device.values.collapsed}
          onToggle={toggle}
          onMove={(name) => setEditing({ kind: "move", name })}
          onDrop={(shown, name, index, spaceId) => saveLayout((values) => dropProject(values, shown, name, index, spaceId))}
        />
      </WorkspaceActionsProvider>
    </DisplayProvider>
  );
}

function SpaceBar({
  layout,
  current,
  styles,
  onSelect,
  onNew,
  onEdit,
}: {
  layout: Layout;
  current: string;
  styles: Sheet;
  onSelect: (id: string) => void;
  onNew: () => void;
  onEdit: (space: Space) => void;
}) {
  // One query for every badge: workspaces that need you, grouped by their project's space.
  const waiting = useWorkspaces({
    where: (workspace) => !workspace.archivingAt && NEEDS_YOU.has(workspace.indicator),
    groupBy: (workspace) => spaceOf(layout, workspace.projectDisplayName)?.id ?? NO_SPACE,
  });
  const counts = useMemo(() => new Map(waiting.map((group) => [group.key, group.items.length])), [waiting]);
  const total = waiting.reduce((sum, group) => sum + group.items.length, 0);
  const muted = useMemo(() => String(styles.chipText.color), [styles]);
  const { openDisplayMenu } = useWorkspaceActions();
  const trigger = useRef<View>(null);
  return (
    <View style={styles.barRow}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.barScroll} contentContainerStyle={styles.chips}>
        <Chip label="Todos" count={total} active={current === ALL} styles={styles} onPress={() => onSelect(ALL)} />
        {layout.spaces.map((space) => (
          <Chip
            key={space.id}
            label={space.name}
            count={counts.get(space.id) ?? 0}
            active={current === space.id}
            styles={styles}
            onPress={() => (current === space.id ? onEdit(space) : onSelect(space.id))}
            onLongPress={() => onEdit(space)}
          />
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Novo espaço" onPress={onNew} style={styles.chip}>
          <Icon name="Plus" size={12} color={muted} />
        </Pressable>
      </ScrollView>
      <Pressable
        ref={trigger}
        accessibilityRole="button"
        accessibilityLabel="Preferências de exibição"
        onPress={() => openDisplayMenu(trigger.current)}
        hitSlop={4}
        style={styles.barButton}
      >
        <Icon name="SlidersHorizontal" size={14} color={muted} />
      </Pressable>
    </View>
  );
}

function Chip({
  label,
  count,
  active,
  styles,
  onPress,
  onLongPress,
}: {
  label: string;
  count: number;
  active: boolean;
  styles: Sheet;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={count > 0 ? `${label}, ${count} precisando de você` : label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text numberOfLines={1} style={[styles.chipText, active && styles.chipTextActive]}>
        {label}
      </Text>
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

interface Drag {
  name: string;
  /** Pointer position in the list's content, updated as it moves. */
  y: number;
  dy: number;
}

function ProjectList({
  view,
  styles,
  layout,
  current,
  collapsed,
  onToggle,
  onMove,
  onDrop,
}: {
  view: PluginSidebarViewProps;
  styles: Sheet;
  layout: Layout;
  current: string;
  collapsed: readonly string[];
  onToggle: (name: string) => void;
  onMove: (name: string) => void;
  onDrop: (shown: readonly string[], name: string, index: number, spaceId?: string | null) => void;
}) {
  // One group per project name: the same repository on the Mac and the homelab is one project,
  // and its workspaces say which host they run on.
  const projects = useProjects({
    where: (project) => isVisible(layout, current, project.displayName),
    orderBy: (a, b) => compareProjects(layout, a.displayName, b.displayName),
    groupBy: (project) => project.displayName,
  });
  const folded = useMemo(() => new Set(collapsed), [collapsed]);
  // Pinned workspaces sit above every project, as in Paseo's sidebar, filtered by the open space.
  const pinned = useWorkspaces({
    where: (workspace) =>
      workspace.pinnedAt !== null && !workspace.archivingAt && isVisible(layout, current, workspace.projectDisplayName),
    orderBy: "pinnedAt",
  });
  // Ages tick once a minute, the finest unit they show.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Row and heading positions in the scroll content, measured as they lay out.
  const rows = useRef(new Map<string, { y: number; height: number }>());
  const headings = useRef(new Map<string, number>());
  const [drag, setDrag] = useState<Drag | null>(null);
  const shown = useMemo(() => projects.map((project) => project.key), [projects]);

  const target = useMemo(() => {
    if (!drag) return null;
    const others = shown.filter((name) => name !== drag.name);
    const index = others.filter((name) => {
      const row = rows.current.get(name);
      return row ? row.y + row.height / 2 < drag.y : false;
    }).length;
    // In "Todos" the heading above the pointer is the space it lands in.
    let spaceId: string | null | undefined;
    if (current === ALL) {
      let best = -Infinity;
      for (const [id, y] of headings.current) {
        if (y <= drag.y && y > best) {
          best = y;
          spaceId = id === NO_SPACE ? null : id;
        }
      }
    }
    return { index, spaceId, before: others[index] ?? null };
  }, [drag, shown, current]);

  const start = useCallback((name: string) => {
    const row = rows.current.get(name);
    if (row) setDrag({ name, y: row.y + row.height / 2, dy: 0 });
  }, []);
  const moveTo = useCallback((dy: number) => {
    setDrag((previous) => {
      if (!previous) return previous;
      const row = rows.current.get(previous.name);
      return row ? { ...previous, y: row.y + row.height / 2 + dy, dy } : previous;
    });
  }, []);
  const end = useCallback(() => {
    if (drag && target) {
      const before = shown.indexOf(drag.name);
      const unchanged = target.index === before && (target.spaceId === undefined || target.spaceId === (spaceOf(layout, drag.name)?.id ?? null));
      if (!unchanged) onDrop(shown, drag.name, target.index, target.spaceId);
    }
    setDrag(null);
  }, [drag, target, shown, layout, onDrop]);

  if (projects.length === 0 && pinned.length === 0) {
    return (
      <Text style={styles.empty}>
        {current === ALL
          ? "Nenhum projeto ainda."
          : "Nenhum projeto neste espaço. Em Todos, passe o mouse num projeto e use o ícone de pasta para movê-lo."}
      </Text>
    );
  }
  const indicator = <View style={styles.dropLine} />;
  return (
    <ScrollView style={styles.root} scrollEnabled={!drag}>
      {pinned.length > 0 ? (
        <View>
          <Text style={styles.heading}>Fixados</Text>
          <View style={styles.workspaces}>
            {pinned.map((workspace) => (
              <WorkspaceRow
                key={workspace.key}
                reference={workspace}
                view={view}
                styles={styles}
                showProject
                now={now}
              />
            ))}
          </View>
        </View>
      ) : null}
      {projects.map((project, index) => {
        const space = spaceOf(layout, project.key);
        const previous = index > 0 ? spaceOf(layout, projects[index - 1]!.key) : undefined;
        const heading = current === ALL && (index === 0 || previous?.id !== space?.id);
        const headingKey = space?.id ?? NO_SPACE;
        const dragging = drag?.name === project.key;
        return (
          <Fragment key={project.key}>
            {heading ? (
              <Text
                style={styles.heading}
                onLayout={(event) => headings.current.set(headingKey, event.nativeEvent.layout.y)}
              >
                {space?.name ?? "Sem espaço"}
              </Text>
            ) : null}
            {drag && !dragging && target?.before === project.key ? indicator : null}
            <View
              onLayout={(event) => {
                const { y, height } = event.nativeEvent.layout;
                rows.current.set(project.key, { y, height });
              }}
              style={dragging ? [styles.dragging, { transform: [{ translateY: drag.dy }] }] : null}
            >
              <ProjectRow
                name={project.key}
                references={project.items}
                view={view}
                styles={styles}
                now={now}
                collapsed={folded.has(project.key)}
                onToggle={onToggle}
                onMove={onMove}
                onDragStart={start}
                onDragMove={moveTo}
                onDragEnd={end}
              />
            </View>
          </Fragment>
        );
      })}
      {drag && target && target.before === null ? indicator : null}
    </ScrollView>
  );
}

function Broken({
  error,
  invalid,
  styles,
  onReload,
  onReset,
}: {
  error: unknown;
  invalid: boolean;
  styles: Sheet;
  onReload: () => Promise<unknown>;
  onReset: () => Promise<unknown>;
}) {
  return (
    <View>
      <Text style={styles.empty}>Não foi possível ler os espaços: {String(error)}</Text>
      <Pressable accessibilityRole="button" onPress={() => void onReload()} style={styles.row}>
        <Text style={styles.accent}>Tentar de novo</Text>
      </Pressable>
      {invalid ? (
        <Pressable accessibilityRole="button" onPress={() => void onReset()} style={styles.row}>
          <Text style={styles.danger}>Restaurar padrão</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
