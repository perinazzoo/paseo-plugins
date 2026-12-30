import {
  openExternalUrl,
  usePaseo,
  useTerminals,
  type PluginButton,
  type PluginButtonContentProps,
  type PluginButtonRegistration,
  type PluginClientContext,
} from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  loginRpc,
  pasteRpc,
  problemsSubscription,
  recheckRpc,
  type Server,
  type WorkspaceProblems,
  waitsOnUser,
} from "../shared/status";
import { browserHost, registerBridge, type HostBridge } from "./bridge";

interface Snapshot {
  workspaces: WorkspaceProblems;
  browser: boolean;
  /** Ids of the logins still waiting on the browser. */
  logins: string[];
}

/** The latest problems from this host, for the popovers to read while they're open. */
function createStore() {
  let value: Snapshot = { workspaces: {}, browser: false, logins: [] };
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: Snapshot) {
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
type Store = ReturnType<typeof createStore>;

const NO_SERVERS: readonly Server[] = [];

/** Names what waits on the user; with nothing waiting, the button is just its icon. */
function label(servers: readonly Server[]): string | undefined {
  const waiting = servers.filter(waitsOnUser);
  if (waiting.length > 1) return `${waiting.length} MCPs`;
  return waiting[0]?.name;
}

const STATE_TEXT: Record<Server["state"], string> = {
  needsAuth: "sem login",
  pendingApproval: "aguardando aprovação",
  failed: "não conectou",
  connected: "conectado",
};

function message(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

interface Pending {
  id: string;
  server: string;
}

function popover(client: PluginClientContext, store: Store, self: HostBridge) {
  return function McpProblems({
    theme,
    layout,
    workspaceId,
    close,
  }: PluginButtonContentProps) {
    const paseo = usePaseo();
    const servers = useSyncExternalStore(
      store.subscribe,
      () => store.get().workspaces[workspaceId] ?? NO_SERVERS,
    );
    const browser = useSyncExternalStore(
      store.subscribe,
      () => store.get().browser,
    );
    const logins = useSyncExternalStore(
      store.subscribe,
      () => store.get().logins,
    );
    const terminals = useTerminals();
    const [terminal, setTerminal] = useState<string | null>(null);
    const [pending, setPending] = useState<Pending | null>(null);
    const [redirect, setRedirect] = useState("");
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const { colors } = theme;

    // The /mcp terminal shows up in the host's list a moment after it starts; focus it then.
    useEffect(() => {
      if (!terminal) return;
      const ref = terminals.find((entry) => entry.id === terminal);
      if (!ref) return;
      paseo.terminals.ref(ref).focus();
      close();
    }, [terminal, terminals, paseo, close]);

    const waitingOn = pending && logins.includes(pending.id) ? pending : null;

    async function signIn(server: Server) {
      setBusy(server.name);
      setError(null);
      try {
        // On a phone no host's loopback is the browser's: the link opens here and the final address
        // is pasted back. On a desktop, a host with a browser opens it itself.
        const remote = layout.platform !== "web";
        const started = await client.rpc(loginRpc, {
          workspaceId,
          server: server.name,
          remote,
        });
        if (remote || !browser) {
          const desktop = remote ? null : browserHost(self);
          if (desktop && started.relay && started.callbackPort) {
            const failed = await desktop.forward(
              started.callbackPort,
              started.relay,
            );
            if (failed)
              setError(
                `Não deu para receber o retorno no navegador (${failed}). Cole o endereço abaixo.`,
              );
          }
          await openExternalUrl(started.url);
        }
        setPending({ id: started.id, server: server.name });
        setRedirect("");
      } catch (cause) {
        setError(message(cause));
      } finally {
        setBusy(null);
      }
    }

    async function paste() {
      if (!pending || !redirect.trim()) return;
      setBusy("paste");
      setError(null);
      try {
        await client.rpc(pasteRpc, { id: pending.id, redirect });
      } catch (cause) {
        setError(message(cause));
      } finally {
        setBusy(null);
      }
    }

    async function openMcp() {
      setBusy("/mcp");
      setError(null);
      try {
        const created = await paseo.terminals.create({
          workspaceId,
          name: "MCP",
          command: "claude",
          args: ["/mcp"],
        });
        setTerminal(created.id);
      } catch (cause) {
        setError(message(cause));
        setBusy(null);
      }
    }

    async function recheck() {
      setBusy("recheck");
      setError(null);
      try {
        await client.rpc(recheckRpc, { workspaceId });
      } catch (cause) {
        setError(message(cause));
      } finally {
        setBusy(null);
      }
    }

    const text = { color: colors.foreground, fontSize: 13 };
    const muted = { color: colors.foregroundMuted, fontSize: 12 };
    const pill = {
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: 6,
      alignItems: "center" as const,
      flexDirection: "row" as const,
      gap: 6,
    };
    const approvals = servers.some(
      (server) => server.state === "pendingApproval",
    );
    const sorted = [
      ...servers.filter(waitsOnUser),
      ...servers.filter((server) => !waitsOnUser(server)),
    ];
    const stateColor = (server: Server) =>
      server.state === "needsAuth"
        ? colors.statusWarning
        : server.state === "failed"
          ? colors.statusDanger
          : colors.foregroundMuted;

    return (
      // Paseo 0.23 popovers give a raw canvas: no host padding or scroll.
      <View
        style={{
          flex: 1,
          minHeight: 0,
          width: layout.compact ? undefined : 340,
        }}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ gap: 12, padding: 12 }}
        >
          <Text style={{ ...text, fontWeight: "600" }}>
            MCPs deste workspace
          </Text>
          {servers.length === 0 ? (
            <Text style={muted}>Nenhum MCP encontrado ainda.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {sorted.map((server) => (
                <View
                  key={server.name}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={text} numberOfLines={1}>
                      {server.name}
                    </Text>
                    <Text style={{ ...muted, color: stateColor(server) }}>
                      {waitingOn?.server === server.name
                        ? "aguardando o navegador…"
                        : STATE_TEXT[server.state]}
                    </Text>
                  </View>
                  {server.oauth ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Entrar em ${server.name}`}
                      disabled={busy !== null}
                      onPress={() => void signIn(server)}
                      style={({ pressed }) => [
                        pill,
                        {
                          backgroundColor:
                            server.state === "needsAuth"
                              ? colors.accent
                              : colors.surface2,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      {busy === server.name ? (
                        <ActivityIndicator
                          size="small"
                          color={
                            server.state === "needsAuth"
                              ? colors.accentForeground
                              : colors.foreground
                          }
                        />
                      ) : null}
                      <Text
                        style={{
                          color:
                            server.state === "needsAuth"
                              ? colors.accentForeground
                              : colors.foreground,
                          fontSize: 12,
                        }}
                      >
                        {waitingOn?.server === server.name
                          ? "De novo"
                          : server.state === "needsAuth"
                            ? "Entrar"
                            : "Reautenticar"}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          )}
          {waitingOn ? (
            <View style={{ gap: 6 }}>
              <Text style={muted}>
                Autorize no navegador. Se a página final der erro de conexão,
                copie o endereço dela e cole aqui.
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={redirect}
                  onChangeText={setRedirect}
                  placeholder="http://localhost:…/callback?code=…"
                  placeholderTextColor={colors.foregroundMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    flex: 1,
                    color: colors.foreground,
                    fontSize: 12,
                    paddingVertical: 6,
                    paddingHorizontal: 8,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy !== null || !redirect.trim()}
                  onPress={() => void paste()}
                  style={({ pressed }) => [
                    pill,
                    {
                      backgroundColor: colors.surface2,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  {busy === "paste" ? (
                    <ActivityIndicator size="small" color={colors.foreground} />
                  ) : null}
                  <Text style={text}>Enviar</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
          {error ? (
            <Text style={{ ...muted, color: colors.statusDanger }}>
              {error}
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {approvals ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy !== null}
                onPress={() => void openMcp()}
                style={({ pressed }) => [
                  pill,
                  {
                    paddingVertical: 8,
                    backgroundColor: colors.surface2,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                {busy === "/mcp" ? (
                  <ActivityIndicator size="small" color={colors.foreground} />
                ) : null}
                <Text style={text}>Aprovar no /mcp</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={busy !== null}
              onPress={() => void recheck()}
              style={({ pressed }) => [
                pill,
                {
                  paddingVertical: 8,
                  backgroundColor: colors.surface2,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              {busy === "recheck" ? (
                <ActivityIndicator size="small" color={colors.foreground} />
              ) : null}
              <Text style={text}>Verificar de novo</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  };
}

/**
 * A header button on each workspace with MCP servers, opening the list; it names the servers
 * waiting on the user, if any. Follows the host's pushes, and only touches a button when its
 * label changes.
 */
export function headerButtons(client: PluginClientContext): () => void {
  const store = createStore();
  const { bridge, remove: unregister } = registerBridge(
    client,
    () => store.get().browser,
  );
  const Content = popover(client, store, bridge);
  const button = (servers: readonly Server[]): PluginButton => ({
    title: "MCPs",
    icon: "KeyRound",
    label: label(servers),
    behavior: { kind: "popover", Content },
  });
  const buttons = new Map<
    string,
    { registration: PluginButtonRegistration; key: string | undefined }
  >();

  function show(snapshot: Snapshot) {
    store.set(snapshot);
    const { workspaces } = snapshot;
    for (const [workspaceId, servers] of Object.entries(workspaces)) {
      const key = label(servers);
      const shown = buttons.get(workspaceId);
      if (shown && shown.key === key) continue;
      if (shown && key !== undefined && shown.key !== undefined) {
        shown.registration.update({ label: key });
        shown.key = key;
      } else {
        // dropping a label may not clear it through update, so the button starts over
        shown?.registration.remove();
        buttons.set(workspaceId, {
          registration: client.addHeaderButton({
            id: "mcp-auth",
            workspaceId,
            button: button(servers),
          }),
          key,
        });
      }
    }
    for (const [workspaceId, { registration }] of buttons) {
      if (workspaces[workspaceId]) continue;
      registration.remove();
      buttons.delete(workspaceId);
    }
  }

  const unsubscribe = client.subscribe(problemsSubscription, {}, (event) =>
    show(event),
  );
  return () => {
    unsubscribe();
    unregister();
    for (const { registration } of buttons.values()) registration.remove();
    buttons.clear();
  };
}
