import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createConnection, createServer, type Server } from "node:net";
import { networkInterfaces } from "node:os";

// Long enough to find a password; a login still waiting after this is abandoned.
const LOGIN_MS = 5 * 60_000;
const URL_WAIT_MS = 30_000;

/** Where the host's tailnet reaches it: the CGNAT range Tailscale hands out, 100.64.0.0/10. */
function tailnetAddress(): string | null {
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family !== "IPv4" || entry.internal) continue;
      const [a, b] = entry.address.split(".").map(Number);
      if (a === 100 && b >= 64 && b < 128) return entry.address;
    }
  }
  return null;
}

function quote(arg: string): string {
  return `'${arg.replaceAll("'", `'\\''`)}'`;
}

/**
 * `claude mcp login` refuses to run without a terminal, so it gets one. BSD `script` fails when
 * its stdin is a pipe, which the pasted redirect needs, so macOS uses Python's pty instead.
 */
function inTerminal(args: string[]): { command: string; args: string[] } {
  if (process.platform === "darwin") {
    return { command: "python3", args: ["-c", "import pty,sys; pty.spawn(sys.argv[1:])", "claude", ...args] };
  }
  return { command: "script", args: ["-qfec", ["claude", ...args].map(quote).join(" "), "/dev/null"] };
}

/** The authorization link in the login's output, and the local port its redirect comes back to. */
export function readAuthorization(output: string): { url: string; callbackPort: number | null } | null {
  for (const match of output.matchAll(/https:\/\/[^\s\x07\x1b"'<>]+/g)) {
    try {
      const url = new URL(match[0]);
      const redirect = url.searchParams.get("redirect_uri");
      if (!redirect) continue;
      const port = Number(new URL(redirect).port);
      return { url: match[0], callbackPort: Number.isInteger(port) && port > 0 ? port : null };
    } catch {
      // a link cut by the terminal's wrapping: the next one may be whole
    }
  }
  return null;
}

/** A TCP relay from one listening address to another, until closed. */
async function relay(listen: { host: string; port: number }, target: { host: string; port: number }): Promise<Server> {
  const server = createServer((socket) => {
    const upstream = createConnection(target);
    socket.pipe(upstream).pipe(socket);
    socket.on("error", () => upstream.destroy());
    upstream.on("error", () => socket.destroy());
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(listen.port, listen.host, () => resolve());
  });
  return server;
}

interface Login {
  child: ChildProcess;
  relay: Server | null;
  timer: ReturnType<typeof setTimeout>;
}

export interface Started {
  id: string;
  url: string;
  callbackPort: number | null;
  /** Where the browser's redirect must reach when it lands on another machine. */
  relay: { host: string; port: number } | null;
}

/** Logins in progress, one terminal each, each ending in a recheck of its folder. */
export class Logins {
  #logins = new Map<string, Login>();
  readonly #onDone: (folder: string) => void;
  readonly #onChange: () => void;

  /** `onChange`: a login started or ended; `onDone`: one ended, so its folder's servers may have changed. */
  constructor(onDone: (folder: string) => void, onChange: () => void) {
    this.#onDone = onDone;
    this.#onChange = onChange;
  }

  /** The ids of the logins still waiting on the browser. */
  active(): string[] {
    return [...this.#logins.keys()];
  }

  /**
   * Starts `claude mcp login` for one server in the folder its config comes from. With a browser
   * on this host, Claude Code opens it; without one, the redirect comes back through a relay on
   * the tailnet to the port Claude Code listens on, which only takes loopback.
   */
  async start(folder: string, server: string, browser: boolean, relayed: boolean): Promise<Started> {
    // A name like "--help" would reach claude as a flag.
    if (!server || server.startsWith("-")) throw new Error("Nome de MCP inválido.");
    const { command, args } = inTerminal(["mcp", "login", server, ...(browser ? [] : ["--no-browser"])]);
    const child = spawn(command, args, { cwd: folder, stdio: ["pipe", "pipe", "pipe"] });
    const id = randomUUID();
    let output = "";
    const found = new Promise<ReturnType<typeof readAuthorization>>((resolve) => {
      const read = (chunk: Buffer) => {
        output += chunk.toString("utf8");
        const authorization = readAuthorization(output);
        if (authorization) resolve(authorization);
      };
      child.stdout?.on("data", read);
      child.stderr?.on("data", read);
      child.once("exit", () => resolve(readAuthorization(output)));
      setTimeout(() => resolve(null), URL_WAIT_MS);
    });
    const timer = setTimeout(() => this.stop(id), LOGIN_MS);
    const login: Login = { child, relay: null, timer };
    this.#logins.set(id, login);
    this.#onChange();
    child.once("exit", () => {
      this.#close(id);
      this.#onDone(folder);
    });

    const authorization = await found;
    if (!authorization) {
      this.stop(id);
      const said = output.replace(/\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, "").trim();
      throw new Error(said.split("\n").slice(-2).join(" ") || "O login não mostrou o link de autorização.");
    }
    let relayAt: Started["relay"] = null;
    // A relay helps only when a desktop's loopback can take the redirect; a phone's can't.
    const tailnet = browser || !relayed ? null : tailnetAddress();
    if (tailnet && authorization.callbackPort) {
      login.relay = await relay({ host: tailnet, port: 0 }, { host: "127.0.0.1", port: authorization.callbackPort });
      const address = login.relay.address();
      if (address && typeof address === "object") relayAt = { host: tailnet, port: address.port };
    }
    return { id, ...authorization, relay: relayAt };
  }

  /** Hands the login the address the browser was sent back to, for when nothing could reach it. */
  paste(id: string, redirect: string) {
    const login = this.#logins.get(id);
    if (!login) throw new Error("Esse login já terminou. Tente entrar de novo.");
    login.child.stdin?.write(`${redirect.trim()}\r`);
  }

  stop(id: string) {
    this.#logins.get(id)?.child.kill();
    this.#close(id);
  }

  stopAll() {
    for (const id of [...this.#logins.keys()]) this.stop(id);
  }

  #close(id: string) {
    const login = this.#logins.get(id);
    if (!login) return;
    clearTimeout(login.timer);
    login.relay?.close();
    this.#logins.delete(id);
    this.#onChange();
  }
}

/**
 * On the machine with the browser: takes the redirect on the loopback port Claude Code on another
 * host is waiting at, and sends it there. Closes after the first answer, or after the login's time.
 */
export async function forwardCallback(localPort: number, target: { host: string; port: number }): Promise<void> {
  const server = await relay({ host: "127.0.0.1", port: localPort }, target);
  const timer = setTimeout(() => server.close(), LOGIN_MS);
  server.on("connection", (socket) => {
    socket.once("close", () => {
      clearTimeout(timer);
      // the browser may ask for a favicon right after; give it a moment before closing
      setTimeout(() => server.close(), 3_000);
    });
  });
}
