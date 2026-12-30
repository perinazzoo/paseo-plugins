import assert from "node:assert/strict";
import { test } from "node:test";
import { pullRequestHint } from "./pull-request.ts";

test("reads an open GitHub pull request", () => {
  assert.deepEqual(pullRequestHint({ url: "https://github.com/o/r/pull/42", state: "open", isMerged: false }), {
    url: "https://github.com/o/r/pull/42",
    number: 42,
    state: "open",
  });
});

test("a merged flag wins over the state", () => {
  assert.equal(pullRequestHint({ url: "https://github.com/o/r/pull/7", state: "closed", isMerged: true })?.state, "merged");
});

test("any other state reads as closed", () => {
  assert.equal(pullRequestHint({ url: "https://github.com/o/r/pull/7", state: "CLOSED", isMerged: false })?.state, "closed");
});

test("takes the number from GitLab and Gitea URLs", () => {
  assert.equal(pullRequestHint({ url: "https://gitlab.com/o/r/-/merge_requests/9", state: "open" })?.number, 9);
  assert.equal(pullRequestHint({ url: "https://gitea.io/o/r/pulls/3?x=1", state: "open" })?.number, 3);
});

test("no URL means no badge", () => {
  assert.equal(pullRequestHint(null), null);
  assert.equal(pullRequestHint({ url: "", state: "open" }), null);
  assert.equal(pullRequestHint({ url: "https://example.com/nothing", state: "open" }), null);
});
