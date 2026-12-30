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
  dropTarget,
  type DragHeading,
  type DragRow,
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
  // One group per project name: the same repository on a laptop and a server is one project,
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

  // Rows and headings are measured when a drag starts, not kept from onLayout: on the web onLayout
  // fires only on a size change, so a row pushed down by a project opening above it keeps a stale y.
  // The drag then works on that copy, so the list moving under it can't shift it.
  const origin = useRef<View>(null);
  const rowNodes = useRef(new Map<string, View>());
  const headingNodes = useRef(new Map<string, View>());
  const headers = useRef(new Map<string, number>());
  const shown = useMemo(() => projects.map((project) => project.key), [projects]);

  const list = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const viewport = useRef(0);
  const content = useRef(0);
  const pointer = useRef(0);
  const held = useRef(false);
  const snapshot = useRef<{ rows: DragRow[]; headings?: DragHeading[]; scrollY: number; startY: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const target = useMemo(() => {
    const frozen = snapshot.current;
    if (!drag || !frozen) return null;
    return dropTarget(frozen.rows, drag.name, drag.y, frozen.headings);
  }, [drag]);

  const start = useCallback(
    async (name: string) => {
      pointer.current = 0;
      held.current = true;
      const top = origin.current;
      if (!top) return;
      const place = (node: View) =>
        new Promise<{ y: number; height: number }>((resolve) =>
          node.measureInWindow((_x, y, _width, height) => resolve({ y, height })),
        );
      const zero = (await place(top)).y;
      const measured = await Promise.all(
        shown.flatMap((key) => {
          const node = rowNodes.current.get(key);
          return node
            ? [place(node).then(({ y, height }) => ({ name: key, y: y - zero, height, header: headers.current.get(key) ?? height }))]
            : [];
        }),
      );
      const marks =
        current === ALL
          ? await Promise.all(
              [...headingNodes.current].map(async ([id, node]) => ({
                spaceId: id === NO_SPACE ? null : id,
                y: (await place(node)).y - zero,
              })),
            )
          : undefined;
      const row = measured.find((item) => item.name === name);
      // released before the measuring finished: a click, not a drag
      if (!row || !held.current) return;
      const startY = row.y + row.header / 2;
      snapshot.current = { rows: measured, headings: marks, scrollY: scrollY.current, startY };
      // the pointer may have moved while measuring
      const dy = pointer.current;
      setDrag({ name, y: startY + dy, dy });
    },
    [shown, current],
  );
  // The gesture's dy is on screen; scrolling during the drag moves the content under the pointer too.
  const follow = useCallback(() => {
    const frozen = snapshot.current;
    if (!frozen) return;
    const dy = pointer.current + scrollY.current - frozen.scrollY;
    setDrag((previous) => (previous ? { ...previous, y: frozen.startY + dy, dy } : previous));
  }, []);
  const moveTo = useCallback(
    (dy: number) => {
      pointer.current = dy;
      follow();
    },
    [follow],
  );
  // Near the top or bottom edge the list scrolls itself, so a project can go anywhere in a long list.
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const timer = setInterval(() => {
      const frozen = snapshot.current;
      if (!frozen || viewport.current === 0) return;
      const onScreen = frozen.startY - frozen.scrollY + pointer.current;
      const edge = 40;
      const step = onScreen < edge ? -8 : onScreen > viewport.current - edge ? 8 : 0;
      const next = Math.max(0, Math.min(content.current - viewport.current, scrollY.current + step));
      if (step === 0 || next === scrollY.current) return;
      scrollY.current = next;
      list.current?.scrollTo({ y: next, animated: false });
      follow();
    }, 16);
    return () => clearInterval(timer);
  }, [dragging, follow]);
  const end = useCallback(() => {
    held.current = false;
    if (drag && target) {
      const before = shown.indexOf(drag.name);
      const unchanged = target.index === before && (target.spaceId === undefined || target.spaceId === (spaceOf(layout, drag.name)?.id ?? null));
      if (!unchanged) onDrop(shown, drag.name, target.index, target.spaceId);
    }
    snapshot.current = null;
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
  return (
    <ScrollView
      ref={list}
      style={styles.root}
      scrollEnabled={!drag}
      scrollEventThrottle={16}
      onScroll={(event) => {
        scrollY.current = event.nativeEvent.contentOffset.y;
      }}
      onLayout={(event) => {
        viewport.current = event.nativeEvent.layout.height;
      }}
      onContentSizeChange={(_width, height) => {
        content.current = height;
      }}
    >
      <View ref={origin} />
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
                ref={(node) => {
                  if (node) headingNodes.current.set(headingKey, node as unknown as View);
                  else headingNodes.current.delete(headingKey);
                }}
              >
                {space?.name ?? "Sem espaço"}
              </Text>
            ) : null}
            <View
              ref={(node) => {
                if (node) rowNodes.current.set(project.key, node);
                else rowNodes.current.delete(project.key);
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
                onHeaderLayout={(header) => headers.current.set(project.key, header)}
              />
            </View>
          </Fragment>
        );
      })}
      {/* Drawn over the list, so showing it moves nothing. */}
      {drag && target ? <View pointerEvents="none" style={[styles.dropLine, { top: target.lineY - 1 }]} /> : null}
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
