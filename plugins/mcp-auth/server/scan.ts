import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { execFile } from "node:child_process";
import { parseMcpList, sameServers, type Server, type WorkspaceProblems } from "../shared/status";

type PaseoApi = PluginHandlerContext["paseo"];
type Workspace = Awaited<ReturnType<PaseoApi["workspaces"]["list"]>>["entries"][number];

// `claude mcp list` connects to every server, a few seconds each, so a folder is checked again
// only this often; a new folder, or a recheck, goes at once.
const STALE_MS = 10 * 60_000;
const ROUND_MS = 60_000;
const TIMEOUT_MS = 90_000;
// Each check may start stdio servers too; two at a time keeps a busy host responsive.
const PARALLEL = 2;

/** Runs `claude mcp list` where the workspace's agents run, which is what decides its servers. */
function listServers(cwd: string): Promise<Server[]> {
  return new Promise((resolve) => {
    execFile("claude", ["mcp", "list"], { cwd, timeout: TIMEOUT_MS, maxBuffer: 1 << 20 }, (error, stdout) => {
      if (error && !stdout) console.error(`claude mcp list failed in ${cwd}:`, error.message);
      resolve(parseMcpList(stdout ?? ""));
    });
  });
}

async function listWorkspaces(paseo: PaseoApi): Promise<Workspace[]> {
  const all: Workspace[] = [];
  let cursor: string | undefined;
  do {
    const page = await paseo.workspaces.list(cursor ? { page: { limit: 200, cursor } } : undefined);
    all.push(...page.entries);
    cursor = (page.pageInfo.hasMore && page.pageInfo.nextCursor) || undefined;
  } while (cursor);
  return all.filter((workspace) => !workspace.archivingAt);
}

/** A worktree's own directory; the others work in their project's root. */
function directoryOf(workspace: Workspace): string | null {
  return workspace.workspaceDirectory ?? (workspace.workspaceKind === "worktree" ? null : workspace.projectRootPath);
}

/**
 * Keeps each live workspace's servers, checked per folder. Starts with the
 * first subscriber and stops with the last, so an idle host runs nothing.
 */
export class Scanner {
  #paseo: PaseoApi | null = null;
  #byFolder = new Map<string, { at: number; servers: Server[] }>();
  #folders = new Map<string, string>();
  #listeners = new Set<(workspaces: WorkspaceProblems) => void>();
  #current: WorkspaceProblems = {};
  #timer: ReturnType<typeof setTimeout> | undefined;
  #round: Promise<void> | undefined;

  current(): WorkspaceProblems {
    return this.#current;
  }

  subscribe(paseo: PaseoApi, listener: (workspaces: WorkspaceProblems) => void): () => void {
    this.#paseo = paseo;
    this.#listeners.add(listener);
    if (this.#listeners.size === 1) void this.#loop();
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size > 0) return;
      clearTimeout(this.#timer);
      this.#timer = undefined;
    };
  }

  /** The folder a workspace's agents run in, which decides its servers. */
  async folderOf(paseo: PaseoApi, workspaceId: string): Promise<string | null> {
    this.#paseo = paseo;
    const known = this.#folders.get(workspaceId);
    if (known) return known;
    const workspace = (await listWorkspaces(paseo)).find((entry) => entry.id === workspaceId);
    return workspace ? directoryOf(workspace) : null;
  }

  async recheck(paseo: PaseoApi, workspaceId: string): Promise<Server[]> {
    const folder = await this.folderOf(paseo, workspaceId);
    return folder ? this.recheckFolder(folder) : [];
  }

  async recheckFolder(folder: string): Promise<Server[]> {
    const servers = await listServers(folder);
    this.#byFolder.set(folder, { at: Date.now(), servers });
    this.#publish();
    return servers;
  }

  stop() {
    this.#listeners.clear();
    clearTimeout(this.#timer);
  }

  async #loop() {
    await (this.#round ??= this.#scan().finally(() => (this.#round = undefined)));
    if (this.#listeners.size > 0) this.#timer = setTimeout(() => void this.#loop(), ROUND_MS);
  }

  async #scan() {
    const paseo = this.#paseo;
    if (!paseo) return;
    try {
      const folders = new Map<string, string>();
      for (const workspace of await listWorkspaces(paseo)) {
        const folder = directoryOf(workspace);
        if (folder) folders.set(workspace.id, folder);
      }
      this.#folders = folders;
      const now = Date.now();
      const due = [...new Set(folders.values())].filter((folder) => {
        const known = this.#byFolder.get(folder);
        return !known || now - known.at > STALE_MS;
      });
      for (let start = 0; start < due.length; start += PARALLEL) {
        await Promise.all(
          due.slice(start, start + PARALLEL).map(async (folder) => {
            this.#byFolder.set(folder, { at: Date.now(), servers: await listServers(folder) });
          }),
        );
        this.#publish();
      }
      this.#publish();
    } catch (error) {
      console.error("mcp scan failed:", error);
    }
  }

  #publish() {
    const next: WorkspaceProblems = {};
    for (const [workspaceId, folder] of this.#folders) {
      const servers = this.#byFolder.get(folder)?.servers;
      if (servers?.length) next[workspaceId] = servers;
    }
    const before = this.#current;
    const changed =
      Object.keys(next).length !== Object.keys(before).length ||
      Object.entries(next).some(([id, servers]) => !before[id] || !sameServers(before[id], servers));
    if (!changed) return;
    this.#current = next;
    for (const listener of this.#listeners) listener(next);
  }
}
