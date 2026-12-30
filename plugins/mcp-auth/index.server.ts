import type { PluginServerContext } from "@getpaseo/plugin/server";
import { forwardCallback, Logins } from "./server/login";
import { Scanner } from "./server/scan";
import { forwardRpc, loginRpc, pasteRpc, problemsSubscription, recheckRpc } from "./shared/status";

// A login opens the browser on the host running it: fine on a desktop, useless on a headless
// server reached from another machine, where it prints the URL to open instead.
const browser =
  process.platform === "darwin" || process.platform === "win32" || Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);

export default function contribute(server: PluginServerContext) {
  const scanner = new Scanner();
  const senders = new Set<() => void>();
  const logins = new Logins(
    (folder) => void scanner.recheckFolder(folder),
    () => senders.forEach((send) => send()),
  );

  server.handle(problemsSubscription, (_input, { paseo, push, signal }) => {
    const send = () => void push({ workspaces: scanner.current(), browser, logins: logins.active() });
    send();
    senders.add(send);
    const unsubscribe = scanner.subscribe(paseo, send);
    signal.addEventListener(
      "abort",
      () => {
        senders.delete(send);
        unsubscribe();
      },
      { once: true },
    );
  });
  server.handle(recheckRpc, async ({ workspaceId }, { paseo }) => ({
    servers: await scanner.recheck(paseo, workspaceId),
  }));
  server.handle(loginRpc, async ({ workspaceId, server: name, remote }, { paseo }) => {
    const folder = await scanner.folderOf(paseo, workspaceId);
    if (!folder) throw new Error("Não achei a pasta desse workspace.");
    return logins.start(folder, name, browser && !remote, !remote);
  });
  server.handle(pasteRpc, ({ id, redirect }) => {
    logins.paste(id, redirect);
    return {};
  });
  server.handle(forwardRpc, async ({ localPort, target }) => {
    try {
      await forwardCallback(localPort, target);
      return { error: null };
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : String(cause) };
    }
  });

  return () => {
    logins.stopAll();
    scanner.stop();
  };
}
