import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ALL,
  addSpace,
  avatarSlot,
  compareProjects,
  dropProject,
  dropTarget,
  assign,
  isVisible,
  moveSpace,
  removeSpace,
  renameSpace,
  resolveCurrent,
  shortAge,
  spaceOf,
  type Layout,
} from "./spaces.ts";

const empty: Layout = { spaces: [], assignments: {}, order: [] };
const two = addSpace(addSpace(empty, "Acme", "acme"), "Globex", "globex");

test("a new space keeps its trimmed name and order", () => {
  assert.deepEqual(two.spaces, [
    { id: "acme", name: "Acme" },
    { id: "globex", name: "Globex" },
  ]);
  assert.equal(addSpace(empty, "   ", "x"), empty);
});

test("assigning a project puts it in that space only", () => {
  const layout = assign(two, "host/project/api", "acme");
  assert.equal(spaceOf(layout, "host/project/api")?.name, "Acme");
  assert.equal(isVisible(layout, "acme", "host/project/api"), true);
  assert.equal(isVisible(layout, "globex", "host/project/api"), false);
  assert.equal(isVisible(layout, ALL, "host/project/api"), true);
});

test("moving a project to another space replaces its old one", () => {
  const layout = assign(assign(two, "p", "acme"), "p", "globex");
  assert.equal(spaceOf(layout, "p")?.id, "globex");
});

test("unassigning or assigning to a missing space leaves the project in no space", () => {
  assert.equal(spaceOf(assign(assign(two, "p", "acme"), "p", null), "p"), null);
  assert.equal(spaceOf(assign(two, "p", "nope"), "p"), null);
});

test("removing a space frees its projects and keeps the others", () => {
  const layout = removeSpace(assign(assign(two, "a", "acme"), "b", "globex"), "acme");
  assert.deepEqual(layout.spaces, [{ id: "globex", name: "Globex" }]);
  assert.equal(spaceOf(layout, "a"), null);
  assert.equal(spaceOf(layout, "b")?.id, "globex");
});

test("renaming ignores a blank name", () => {
  assert.equal(renameSpace(two, "acme", "Acme Corp")?.spaces[0]?.name, "Acme Corp");
  assert.equal(renameSpace(two, "acme", "  "), two);
});

test("reordering swaps neighbours and stops at the ends", () => {
  assert.deepEqual(moveSpace(two, "globex", -1).spaces.map((s) => s.id), ["globex", "acme"]);
  assert.equal(moveSpace(two, "acme", -1), two);
  assert.equal(moveSpace(two, "globex", 1), two);
});

test("an open space deleted elsewhere falls back to all", () => {
  assert.equal(resolveCurrent(two, "acme"), "acme");
  assert.equal(resolveCurrent(two, "gone"), ALL);
  assert.equal(resolveCurrent(two, ALL), ALL);
});

test("ages read like the sidebar's", () => {
  const now = Date.parse("2026-11-24T12:00:00Z");
  assert.equal(shortAge("2026-11-24T11:59:40Z", now), "agora");
  assert.equal(shortAge("2026-11-24T11:15:00Z", now), "45m");
  assert.equal(shortAge("2026-11-24T03:00:00Z", now), "9h");
  assert.equal(shortAge("2026-11-22T12:00:00Z", now), "2d");
  assert.equal(shortAge("2026-10-27T12:00:00Z", now), "27 out");
  assert.equal(shortAge(null, now), "");
});

test("a project name always gets the same avatar colour", () => {
  assert.equal(avatarSlot("acme-api", 6), avatarSlot("acme-api", 6));
  assert.ok(avatarSlot("x", 6) >= 0 && avatarSlot("x", 6) < 6);
});

test("projects sort by space, then dragged order, then name", () => {
  const layout = { ...assign(two, "z-api", "acme"), order: ["web", "api"] };
  const sorted = ["api", "z-api", "web", "mobile"].sort((a, b) => compareProjects(layout, a, b));
  assert.deepEqual(sorted, ["z-api", "web", "api", "mobile"]);
});

test("dropping a project reorders it among the shown ones", () => {
  const layout = dropProject({ ...empty, order: ["hidden"] }, ["a", "b", "c"], "c", 0);
  assert.deepEqual(layout.order, ["c", "a", "b", "hidden"]);
});

test("dropping across a heading moves the project to that space", () => {
  const layout = dropProject(two, ["a", "b"], "b", 0, "globex");
  assert.equal(spaceOf(layout, "b")?.id, "globex");
  assert.equal(spaceOf(dropProject(layout, ["a", "b"], "b", 1, null), "b"), null);
  assert.equal(spaceOf(dropProject(layout, ["a", "b"], "b", 1), "b")?.id, "globex");
});

const rows = [
  { name: "a", y: 0, header: 30, height: 30 },
  // open, with workspaces below its heading
  { name: "b", y: 30, header: 30, height: 150 },
  { name: "c", y: 180, header: 30, height: 30 },
];

test("an open project is passed once the pointer crosses its heading, not its workspaces", () => {
  assert.deepEqual(dropTarget(rows, "a", 50), { index: 1, before: "c", lineY: 180, spaceId: undefined });
  assert.equal(dropTarget(rows, "a", 40).index, 0);
});

test("dropping past the last project puts the line under it", () => {
  assert.deepEqual(dropTarget(rows, "a", 400), { index: 2, before: null, lineY: 210, spaceId: undefined });
});

test("in Todos the heading above the pointer picks the space, and the line stays above the next heading", () => {
  const headings = [
    { spaceId: "x", y: -20 },
    { spaceId: null, y: 170 },
  ];
  const above = dropTarget(rows, "a", 160, headings);
  assert.equal(above.spaceId, "x");
  assert.equal(above.lineY, 170);
  assert.equal(dropTarget(rows, "a", 175, headings).spaceId, null);
});
