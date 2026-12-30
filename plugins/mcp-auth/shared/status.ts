import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

/**
 * Where a server stands. The first two wait on the user: a login, or approving a project's
 * `.mcp.json` entry.
 */
export const STATES = ["needsAuth", "pendingApproval", "failed", "connected"] as const;
export type State = (typeof STATES)[number];

/** `oauth`: a remote server `claude mcp login` can sign in to again, to change the account or grant more. */
export const ServerSchema = z.object({ name: z.string(), state: z.enum(STATES), oauth: z.boolean() });
export type Server = z.infer<typeof ServerSchema>;

export function waitsOnUser(server: Server): boolean {
  return server.state === "needsAuth" || server.state === "pendingApproval";
}

const WorkspacesSchema = z.record(z.string(), z.array(ServerSchema));
export type WorkspaceProblems = z.infer<typeof WorkspacesSchema>;

/** Every workspace's servers, keyed by workspace id, and the logins still running; sent again whenever either changes. */
export const problemsSubscription = defineSubscription({
  name: "mcp.problems",
  input: z.object({}),
  // `browser`: whether the host can open a browser itself, or a login has to print its URL.
  event: z.object({ workspaces: WorkspacesSchema, browser: z.boolean(), logins: z.array(z.string()) }),
});

/** Checks one workspace now, for after a login, instead of waiting for the next round. */
export const recheckRpc = defineRpc({
  name: "mcp.recheck",
  input: z.object({ workspaceId: z.string() }),
  output: z.object({ servers: z.array(ServerSchema) }),
});

const EndpointSchema = z.object({ host: z.string(), port: z.number().int() });

/** Starts a login for one server of a workspace, and says where its browser redirect must go. */
export const loginRpc = defineRpc({
  name: "mcp.login",
  // `remote`: the app runs away from every host (a phone), so no host may open its own browser.
  input: z.object({ workspaceId: z.string(), server: z.string(), remote: z.boolean() }),
  output: z.object({
    id: z.string(),
    url: z.string(),
    callbackPort: z.number().int().nullable(),
    relay: EndpointSchema.nullable(),
  }),
});

/** Gives a waiting login the address the browser came back to, when the redirect couldn't reach it. */
export const pasteRpc = defineRpc({
  name: "mcp.paste",
  input: z.object({ id: z.string(), redirect: z.string() }),
  output: z.object({}),
});

/** On the host with the browser: passes the redirect on its loopback port to another host's relay. */
export const forwardRpc = defineRpc({
  name: "mcp.forward",
  input: z.object({ localPort: z.number().int(), target: EndpointSchema }),
  output: z.object({ error: z.string().nullable() }),
});

/**
 * Reads `claude mcp list` output. Each server is one line, `<name>: <target> - <status>`; the
 * name may hold colons (`plugin:x:y`) but no ": ", and the status follows the last " - ". Remote
 * servers of the user's own config end their target in `(HTTP)` or `(SSE)`; claude.ai connectors
 * don't, and sign in on claude.ai instead.
 */
export function parseMcpList(output: string): Server[] {
  const found: Server[] = [];
  for (const line of output.split("\n")) {
    const nameEnd = line.indexOf(": ");
    const statusStart = line.lastIndexOf(" - ");
    if (nameEnd <= 0 || statusStart < nameEnd) continue;
    const status = line.slice(statusStart + 3);
    const state: State | null = /needs authentication/i.test(status)
      ? "needsAuth"
      : /pending approval/i.test(status)
        ? "pendingApproval"
        : /failed/i.test(status)
          ? "failed"
          : /connected/i.test(status)
            ? "connected"
            : null;
    if (!state) continue;
    const oauth = state === "needsAuth" || /\((HTTP|SSE)\)\s*$/.test(line.slice(nameEnd + 2, statusStart));
    found.push({ name: line.slice(0, nameEnd).trim(), state, oauth });
  }
  return found;
}

export function sameServers(a: readonly Server[], b: readonly Server[]): boolean {
  return (
    a.length === b.length &&
    a.every((item, index) => item.name === b[index].name && item.state === b[index].state && item.oauth === b[index].oauth)
  );
}
