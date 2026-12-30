import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_HOST_APPEARANCE,
  filledQuarters,
  selectCheckSummary,
  selectHostBadges,
  selectLabels,
  selectServiceSummary,
  toggleTrailing,
} from "./display.ts";

const hosts = [
  { serverId: "mac", label: "Mac" },
  { serverId: "lab", label: " " },
];

test("host badges stay off with one host or the item off", () => {
  assert.equal(selectHostBadges({ hosts, appearances: {}, hostItemOn: true, distinctHosts: 1 }).size, 0);
  assert.equal(selectHostBadges({ hosts, appearances: {}, hostItemOn: false, distinctHosts: 2 }).size, 0);
});

test("an untouched host shows its name, falling back to its id", () => {
  const badges = selectHostBadges({ hosts, appearances: {}, hostItemOn: true, distinctHosts: 2 });
  assert.deepEqual(badges.get("lab"), { serverId: "lab", label: "lab", color: "none", icon: "server", showLabel: true });
});

test("each host's own display decides icon, name or nothing", () => {
  const badges = selectHostBadges({
    hosts,
    appearances: {
      mac: { ...DEFAULT_HOST_APPEARANCE, badgeDisplay: "hidden" },
      lab: { color: "teal", icon: "cloud", badgeDisplay: "icon" },
    },
    hostItemOn: true,
    distinctHosts: 2,
  });
  assert.equal(badges.has("mac"), false);
  assert.deepEqual(badges.get("lab"), { serverId: "lab", label: "lab", color: "teal", icon: "cloud", showLabel: false });
});

test("a failed check wins over checks still running", () => {
  const summary = selectCheckSummary({ checks: [{ status: "pending" }, { status: "failure" }, { status: "success" }] });
  assert.deepEqual(summary, { state: "failed", completed: 3, total: 3 });
});

test("running checks fill the pie in quarters, rounded down", () => {
  const checks = Array.from({ length: 10 }, (_, index) => ({ status: index < 9 ? "success" : "pending" }));
  const summary = selectCheckSummary({ checks });
  assert.deepEqual(summary, { state: "running", completed: 9, total: 10 });
  assert.equal(filledQuarters(summary!), 3);
});

test("skipped and unknown statuses: skipped counts as done, unknown as pending", () => {
  assert.equal(selectCheckSummary({ checks: [{ status: "skipped" }, { status: "success" }] })?.state, "passed");
  assert.equal(selectCheckSummary({ checks: [{ status: "queued" }] })?.state, "running");
});

test("without individual checks the summary status is used", () => {
  assert.equal(selectCheckSummary({ checksStatus: "success" })?.state, "passed");
  assert.equal(selectCheckSummary({ checksStatus: "none" }), null);
  assert.equal(selectCheckSummary(null), null);
});

test("an unhealthy service wins; plain commands and stopped services never show", () => {
  const scripts = [
    { scriptName: "tests", lifecycle: "running", type: "command" },
    { scriptName: "web", lifecycle: "running", type: "service", health: "healthy" },
    { scriptName: "old", lifecycle: "stopped", type: "service", health: "unhealthy" },
    { scriptName: "api", lifecycle: "running", health: "unhealthy" },
  ];
  assert.deepEqual(selectServiceSummary(scripts), { name: "api", unhealthy: true });
  assert.deepEqual(selectServiceSummary(scripts.slice(0, 2)), { name: "web", unhealthy: false });
  assert.equal(selectServiceSummary([]), null);
});

test("labels take their host's colour and drop names the host does not know", () => {
  const catalog = [
    { name: "Bug", color: "red" as const },
    { name: "ui", color: "sky" as const },
  ];
  assert.deepEqual(selectLabels(catalog, ["UI", "gone", " bug "]), [
    { name: "ui", color: "sky" },
    { name: "Bug", color: "red" },
  ]);
});

test("picking the trailing choice already showing clears the slot", () => {
  assert.equal(toggleTrailing("timestamp", "timestamp"), "none");
  assert.equal(toggleTrailing("timestamp", "diff"), "diff");
  assert.equal(toggleTrailing("none", "diff"), "diff");
});
