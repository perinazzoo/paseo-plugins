import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const MAX_NAME_LENGTH = 40;
export const ALL = "all";

const SpaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
});
export type Space = z.infer<typeof SpaceSchema>;

const LayoutSchema = z.object({
  spaces: z.array(SpaceSchema).default([]),
  /** Project name → space id. A project missing here belongs to no space. */
  assignments: z.record(z.string(), z.string()).default({}),
  /** Project names in the order the user dragged them; projects not listed follow by name. */
  order: z.array(z.string()).default([]),
});
export type Layout = z.infer<typeof LayoutSchema>;

/** Shared through the daemon, so every client of this host sees the same spaces. */
export const layoutSettings = defineSettings({
  id: "layout",
  scope: "host",
  version: 1,
  schema: LayoutSchema,
});

/** Kept on each device: which space is open and which projects are folded. */
export const viewSettings = defineSettings({
  id: "view",
  scope: "device",
  version: 1,
  schema: z.object({
    current: z.string().default(ALL),
    collapsed: z.array(z.string()).default([]),
  }),
});

/** The space a project belongs to, or null. An assignment to a deleted space counts as none. */
export function spaceOf(layout: Layout, projectKey: string): Space | null {
  const id = layout.assignments[projectKey];
  return layout.spaces.find((space) => space.id === id) ?? null;
}

export function addSpace(layout: Layout, name: string, id: string): Layout {
  const trimmed = name.trim().slice(0, MAX_NAME_LENGTH);
  if (!trimmed) return layout;
  return { ...layout, spaces: [...layout.spaces, { id, name: trimmed }] };
}

export function renameSpace(layout: Layout, id: string, name: string): Layout {
  const trimmed = name.trim().slice(0, MAX_NAME_LENGTH);
  if (!trimmed) return layout;
  return {
    ...layout,
    spaces: layout.spaces.map((space) => (space.id === id ? { ...space, name: trimmed } : space)),
  };
}

/** Its projects go back to no space; nothing in Paseo itself is removed. */
export function removeSpace(layout: Layout, id: string): Layout {
  return {
    ...layout,
    spaces: layout.spaces.filter((space) => space.id !== id),
    assignments: Object.fromEntries(
      Object.entries(layout.assignments).filter(([, spaceId]) => spaceId !== id),
    ),
  };
}

export function moveSpace(layout: Layout, id: string, offset: -1 | 1): Layout {
  const from = layout.spaces.findIndex((space) => space.id === id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= layout.spaces.length) return layout;
  const spaces = [...layout.spaces];
  [spaces[from], spaces[to]] = [spaces[to]!, spaces[from]!];
  return { ...layout, spaces };
}

/** A null space unassigns the project. */
export function assign(layout: Layout, projectKey: string, spaceId: string | null): Layout {
  const { [projectKey]: _previous, ...rest } = layout.assignments;
  if (spaceId === null || !layout.spaces.some((space) => space.id === spaceId)) {
    return { ...layout, assignments: rest };
  }
  return { ...layout, assignments: { ...rest, [projectKey]: spaceId } };
}

/** Whether a project shows while `current` is open: everything in "all", else only its space. */
export function isVisible(layout: Layout, current: string, projectKey: string): boolean {
  if (current === ALL) return true;
  return spaceOf(layout, projectKey)?.id === current;
}

/** The open space, falling back to "all" when the saved one was deleted on another client. */
export function resolveCurrent(layout: Layout, current: string): string {
  return current === ALL || layout.spaces.some((space) => space.id === current) ? current : ALL;
}

/** Age like Paseo's sidebar: "agora", "5m", "3h", "2d", "4sem". */
export function shortAge(iso: string | null, now: number): string {
  if (!iso) return "";
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (Number.isNaN(minutes)) return "";
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  // Past a week Paseo names the day instead ("Nov 19"); this is the same in Portuguese.
  const date = new Date(Date.parse(iso));
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** A stable palette slot for a project's letter avatar, so a name keeps its colour. */
export function avatarSlot(name: string, slots: number): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % slots;
}

/** Sort key: space in the bar's order (unassigned last), then dragged order, then name. */
export function compareProjects(layout: Layout, a: string, b: string): number {
  const spaceRank = (name: string) => {
    const index = layout.spaces.findIndex((space) => space.id === layout.assignments[name]);
    return index < 0 ? layout.spaces.length : index;
  };
  const orderRank = (name: string) => {
    const index = layout.order.indexOf(name);
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  return spaceRank(a) - spaceRank(b) || orderRank(a) - orderRank(b) || a.localeCompare(b);
}

/**
 * Drops `name` at `index` of the list as shown, and into `spaceId` when it was dragged across a
 * space heading (undefined keeps its space). Names not shown keep their place after the shown ones.
 */
export function dropProject(
  layout: Layout,
  shown: readonly string[],
  name: string,
  index: number,
  spaceId?: string | null,
): Layout {
  const rest = shown.filter((item) => item !== name);
  const at = Math.max(0, Math.min(index, rest.length));
  const reordered = [...rest.slice(0, at), name, ...rest.slice(at)];
  const order = [...reordered, ...layout.order.filter((item) => !reordered.includes(item))];
  const moved = { ...layout, order };
  return spaceId === undefined ? moved : assign(moved, name, spaceId);
}

/** A shown project's position in the list content, measured when a drag starts. */
export interface DragRow {
  name: string;
  y: number;
  /** Height of the project's own heading line, without its open workspaces. */
  header: number;
  height: number;
}

/** A space heading in "Todos"; `spaceId` is null for "Sem espaço". */
export interface DragHeading {
  spaceId: string | null;
  y: number;
}

export interface DropTarget {
  /** Index among the shown projects other than the dragged one. */
  index: number;
  before: string | null;
  /** Where to draw the drop line, in list content coordinates. */
  lineY: number;
  /** The space it lands in when headings are given; undefined keeps its space. */
  spaceId?: string | null;
}

/**
 * Where a dragged project lands. A row counts as passed once the pointer crosses the middle of its
 * heading line, so an open project with many workspaces is as easy to pass as a closed one.
 */
export function dropTarget(
  rows: readonly DragRow[],
  dragged: string,
  pointerY: number,
  headings?: readonly DragHeading[],
): DropTarget {
  const others = rows.filter((row) => row.name !== dragged);
  const index = others.filter((row) => row.y + row.header / 2 < pointerY).length;
  const before = others[index] ?? null;
  const last = others.at(-1);
  let lineY = before ? before.y : last ? last.y + last.height : 0;
  let spaceId: string | null | undefined;
  if (headings) {
    let best = -Infinity;
    for (const heading of headings) {
      if (heading.y <= pointerY && heading.y > best) {
        best = heading.y;
        spaceId = heading.spaceId;
      }
    }
    // Above the next space's heading the project stays at the end of this space: draw the line there.
    for (const heading of headings) if (heading.y > pointerY && heading.y < lineY) lineY = heading.y;
  }
  return { index, before: before?.name ?? null, lineY, spaceId };
}
