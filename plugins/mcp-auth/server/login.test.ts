import assert from "node:assert/strict";
import { test } from "node:test";
import { readAuthorization } from "./login.ts";

const LINK =
  "https://clerk.context7.com/oauth/authorize?response_type=code&client_id=abc&code_challenge=xyz&code_challenge_method=S256&redirect_uri=http%3A%2F%2Flocalhost%3A47815%2Fcallback&state=s1";

test("the link and its callback port come out of a terminal hyperlink", () => {
  const output = `Starting authentication for "x"…\r\nVisit this URL to authorize:\r\n  \x1b]8;;${LINK}\x07${LINK}\x1b]8;;\x07\r\nWaiting for authorization…`;
  assert.deepEqual(readAuthorization(output), { url: LINK, callbackPort: 47815 });
});

test("links without a redirect, and output with none yet, give nothing", () => {
  assert.equal(readAuthorization("See https://docs.example.com/mcp for help\n"), null);
  assert.equal(readAuthorization('Starting authentication for "x"…'), null);
});
