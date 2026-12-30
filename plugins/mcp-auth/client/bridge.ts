import type { PluginClientContext } from "@getpaseo/plugin/client";
import { forwardRpc } from "../shared/status";

/** What one host's instance of this plugin offers the others, through the app they share. */
export interface HostBridge {
  /** Whether that host opens a browser itself, so a redirect to its loopback lands there. */
  browser(): boolean;
  forward(localPort: number, target: { host: string; port: number }): Promise<string | null>;
}

// The SDK has no call from one host to another, but the app runs every host's client code in one
// runtime: a shared set on the global object lets a headless host borrow the desktop's loopback.
const KEY = Symbol.for("paseo-mcp-auth.bridges");
const registry = ((globalThis as Record<symbol, unknown>)[KEY] ??= new Set<HostBridge>()) as Set<HostBridge>;

export function registerBridge(client: PluginClientContext, browser: () => boolean): { bridge: HostBridge; remove(): void } {
  const bridge: HostBridge = {
    browser,
    async forward(localPort, target) {
      return (await client.rpc(forwardRpc, { localPort, target })).error;
    },
  };
  registry.add(bridge);
  return { bridge, remove: () => void registry.delete(bridge) };
}

/** Another host where the browser opens, to take a redirect meant for this one. */
export function browserHost(self: HostBridge): HostBridge | null {
  for (const bridge of registry) if (bridge !== self && bridge.browser()) return bridge;
  return null;
}
