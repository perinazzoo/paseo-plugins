import {
  usePaseo,
  useWorkspace,
  useWorkspaces,
  type PluginSidebarViewProps,
  type ProjectRef,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import { copyText, Icon, Modal, useToast } from "@getpaseo/plugin/client/ui";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, TextInput, View, type View as ViewType } from "react-native";
import { DisplayMenu } from "./display-menu";
import { MenuItem } from "./menu-item";
import type { Sheet } from "./style";

const MENU_WIDTH = 236;

interface Confirmation {
  reference: WorkspaceRef;
  project: ProjectRef;
  name: string;
  mode: "archive" | "hide";
  /** Work that archiving would leave behind, shown before it happens. */
  risks: string[];
}

function ArchiveConfirm({
  confirmation,
  styles,
  colors,
  onCancel,
  onConfirm,
}: {
  confirmation: Confirmation;
  styles: Sheet;
  colors: PluginSidebarViewProps["theme"]["colors"];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const hide = confirmation.mode === "hide";
  return (
    <Modal
      title={hide ? "Ocultar workspace?" : `Arquivar "${confirmation.name}"?`}
      icon={<Icon name={hide ? "EyeOff" : "Archive"} size={18} color={colors.foreground} />}
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <Modal.Content>
        {hide ? (
          <Text style={styles.hint}>{`Ocultar "${confirmation.name}" da barra lateral?\n\nOs arquivos no disco não serão alterados.`}</Text>
        ) : (
          confirmation.risks.map((risk) => (
            <View key={risk} style={styles.riskRow}>
              <Icon name="TriangleAlert" size={14} color={colors.statusWarning} />
              <Text style={styles.hint}>{risk}</Text>
            </View>
          ))
        )}
        <View style={styles.buttons}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.button}>
            <Text style={styles.buttonText}>Cancelar</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onConfirm} style={[styles.button, styles.buttonDanger]}>
            <Text style={styles.buttonDangerText}>{hide ? "Ocultar" : "Arquivar"}</Text>
          </Pressable>
        </View>
      </Modal.Content>
    </Modal>
  );
}

/** Where the row sits inside the view, so the menu can open below it or flip above it. */
interface Anchor {
  rowTop: number;
  rowBottom: number;
  left: number;
  viewHeight: number;
}

const MENU_GAP = 2;
const EDGE = 8;

/** Below the row when it fits inside the view, else above it: past the view's edge Paseo's own footer covers it. */
function menuTop(anchor: Anchor, height: number): number {
  const below = anchor.rowBottom + MENU_GAP;
  if (below + height <= anchor.viewHeight - EDGE) return below;
  const above = anchor.rowTop - MENU_GAP - height;
  return Math.max(EDGE, above);
}

type MenuTarget = { kind: "workspace"; reference: WorkspaceRef } | { kind: "display" };

interface WorkspaceActions {
  /** Opens the workspace menu under the row whose ⋯ was pressed. */
  openMenu: (reference: WorkspaceRef, row: ViewType | null) => void;
  /** Opens the display preferences under their button. */
  openDisplayMenu: (trigger: ViewType | null) => void;
  /** Workspaces hidden while their archive runs; a failed archive brings the row back. */
  hidden: ReadonlySet<string>;
  /** The workspace whose title is an input right now. */
  renaming: string | null;
  stopRenaming: () => void;
  /** `project` is where Paseo sends you when the archived workspace is the open one. */
  archive: (reference: WorkspaceRef, project: ProjectRef) => void;
  rename: (reference: WorkspaceRef, title: string) => void;
}

const Context = createContext<WorkspaceActions | null>(null);

export function useWorkspaceActions(): WorkspaceActions {
  const actions = useContext(Context);
  if (!actions) throw new Error("useWorkspaceActions outside WorkspaceActionsProvider");
  return actions;
}

/**
 * Owns the workspace menu and inline rename. The menu draws at the view's root, above a backdrop
 * that closes it, so it is never clipped by the scrolling list it was opened from.
 */
export function WorkspaceActionsProvider({
  view,
  styles,
  children,
}: {
  view: PluginSidebarViewProps;
  styles: Sheet;
  children: ReactNode;
}) {
  const paseo = usePaseo();
  const toast = useToast();
  const root = useRef<ViewType>(null);
  const [menu, setMenu] = useState<{ target: MenuTarget; anchor: Anchor } | null>(null);
  const [menuHeight, setMenuHeight] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState<Confirmation | null>(null);

  const fail = useCallback((what: string) => (error: unknown) => toast.error(`${what}: ${String(error)}`), [toast]);

  // The menu's right edge lines up with the right edge of what opened it.
  const openAt = useCallback((target: MenuTarget, from: ViewType | null) => {
    if (!from || !root.current) return;
    const base = root.current;
    from.measureInWindow((x, y, width, height) => {
      base.measureInWindow((rootX, rootY, rootWidth, rootHeight) => {
        const left = Math.max(EDGE, Math.min(x + width - rootX - MENU_WIDTH, rootWidth - MENU_WIDTH - EDGE));
        setMenuHeight(null);
        setMenu({
          target,
          anchor: { rowTop: y - rootY, rowBottom: y + height - rootY, left, viewHeight: rootHeight },
        });
      });
    });
  }, []);
  const openMenu = useCallback(
    (reference: WorkspaceRef, row: ViewType | null) => openAt({ kind: "workspace", reference }, row),
    [openAt],
  );
  const openDisplayMenu = useCallback((trigger: ViewType | null) => openAt({ kind: "display" }, trigger), [openAt]);
  const close = useCallback(() => setMenu(null), []);
  const setHiddenKey = useCallback((key: string, hide: boolean) => {
    setHidden((current) => {
      const next = new Set(current);
      if (hide) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  // Like Paseo: the row leaves at once and comes back if the host refuses.
  const run = useCallback(
    (reference: WorkspaceRef, project: ProjectRef, mode: Confirmation["mode"]) => {
      // Archiving the open workspace leaves you on its project's new-workspace screen, as Paseo does.
      if (view.active.workspace?.key === reference.key) view.navigation.openProject(project);
      setHiddenKey(reference.key, true);
      paseo.workspaces
        .ref(reference)
        .archive()
        .then((result) => {
          if (result.error) throw new Error(result.error);
          toast.show(mode === "hide" ? "Workspace ocultado" : "Workspace arquivado", { variant: "success" });
        })
        .catch((error: unknown) => {
          setHiddenKey(reference.key, false);
          toast.error(`Falha ao ${mode === "hide" ? "ocultar" : "arquivar"} workspace: ${String(error)}`);
        });
    },
    [paseo, toast, setHiddenKey, view.active.workspace, view.navigation],
  );
  // Paseo asks first when archiving would drop work: uncommitted changes or commits not pushed.
  // A workspace that is not a Paseo worktree is only hidden, after saying its files stay.
  const archive = useCallback(
    (reference: WorkspaceRef, project: ProjectRef) => {
      void paseo.workspaces
        .ref(reference)
        .refresh()
        .catch(() => null)
        .then((current) => {
          const git = current?.gitRuntime;
          const name = current?.title ?? current?.name ?? reference.id;
          if (git && git.isPaseoOwnedWorktree === false) {
            setConfirming({ reference, project, name, mode: "hide", risks: [] });
            return;
          }
          const risks: string[] = [];
          if (git?.isDirty) {
            const diff = current?.diffStat;
            risks.push(
              diff && diff.additions + diff.deletions > 0
                ? `Alterações não commitadas (+${diff.additions} −${diff.deletions})`
                : "Alterações não commitadas",
            );
          }
          const ahead = git?.aheadOfOrigin ?? 0;
          if (ahead > 0) risks.push(ahead === 1 ? "1 commit não enviado" : `${ahead} commits não enviados`);
          if (risks.length > 0) setConfirming({ reference, project, name, mode: "archive", risks });
          else run(reference, project, "archive");
        });
    },
    [paseo, run],
  );
  const rename = useCallback(
    (reference: WorkspaceRef, title: string) => {
      setRenaming(null);
      paseo.workspaces.ref(reference).setTitle(title.trim() || null).catch(fail("Não foi possível renomear"));
    },
    [paseo, fail],
  );
  const actions = useMemo<WorkspaceActions>(
    () => ({ openMenu, openDisplayMenu, hidden, renaming, stopRenaming: () => setRenaming(null), archive, rename }),
    [openMenu, openDisplayMenu, hidden, renaming, archive, rename],
  );

  return (
    <Context.Provider value={actions}>
      <View ref={root} style={styles.root}>
        {children}
        {confirming ? (
          <ArchiveConfirm
            confirmation={confirming}
            styles={styles}
            colors={view.theme.colors}
            onCancel={() => setConfirming(null)}
            onConfirm={() => {
              run(confirming.reference, confirming.project, confirming.mode);
              setConfirming(null);
            }}
          />
        ) : null}
        {menu ? (
          <>
            <Pressable accessibilityLabel="Fechar menu" onPress={close} style={styles.backdrop} />
            <View
              onLayout={(event) => setMenuHeight(event.nativeEvent.layout.height)}
              style={[
                styles.popover,
                {
                  top: menuTop(menu.anchor, menuHeight ?? 0),
                  left: menu.anchor.left,
                  width: MENU_WIDTH,
                  // Hidden for the one frame before its height is known, so it never jumps.
                  opacity: menuHeight === null ? 0 : 1,
                  // Taller than the view, it scrolls rather than running under Paseo's footer.
                  maxHeight: menu.anchor.viewHeight - EDGE * 2,
                },
              ]}
            >
              <ScrollView>
                {menu.target.kind === "workspace" ? (
                  <WorkspaceMenu
                    reference={menu.target.reference}
                    view={view}
                    styles={styles}
                    onClose={close}
                    onRename={() => {
                      if (menu.target.kind === "workspace") setRenaming(menu.target.reference.key);
                      close();
                    }}
                    onArchive={(project) => {
                      if (menu.target.kind === "workspace") archive(menu.target.reference, project);
                      close();
                    }}
                    onFail={fail}
                  />
                ) : (
                  <DisplayMenu view={view} styles={styles} />
                )}
              </ScrollView>
            </View>
          </>
        ) : null}
      </View>
    </Context.Provider>
  );
}


function WorkspaceMenu({
  reference,
  view,
  styles,
  onClose,
  onRename,
  onArchive,
  onFail,
}: {
  reference: WorkspaceRef;
  view: PluginSidebarViewProps;
  styles: Sheet;
  onClose: () => void;
  onRename: () => void;
  onArchive: (project: ProjectRef) => void;
  onFail: (what: string) => (error: unknown) => void;
}) {
  const paseo = usePaseo();
  const toast = useToast();
  const workspace = useWorkspace(reference);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [creating, setCreating] = useState(false);
  // Every label in use on this host, so a workspace can join one another workspace already has.
  const groups = useWorkspaces({ hosts: [reference.hostId], groupBy: (item) => [...item.labels] });
  const known = useMemo(() => groups.map((group) => group.key).sort((a, b) => a.localeCompare(b)), [groups]);
  if (!workspace) return null;
  const { colors } = view.theme;
  const muted = colors.foregroundMuted;
  const handle = paseo.workspaces.ref(reference);

  const copy = (text: string, done: string) => {
    void copyText(text).then(() => toast.show(done, { variant: "success" }), onFail("Não foi possível copiar"));
    onClose();
  };
  const toggleLabel = (label: string, assigned: boolean) => {
    handle.setLabel(label, { assigned }).catch(onFail("Não foi possível mudar a etiqueta"));
  };
  const addLabel = () => {
    const label = newLabel.trim();
    if (!label) return;
    toggleLabel(label, true);
    setNewLabel("");
    setCreating(false);
  };
  const pinned = workspace.pinnedAt !== null;

  return (
    <View>
      <MenuItem label="Copiar caminho" icon="Copy" styles={styles} muted={muted} onPress={() => copy(workspace.directory, "Caminho copiado")} />
      {workspace.branch ? (
        <MenuItem
          label="Copiar nome da branch"
          icon="Copy"
          styles={styles}
          muted={muted}
          onPress={() => copy(workspace.branch!, "Branch copiada")}
        />
      ) : null}
      <MenuItem label="Renomear workspace" icon="Pencil" styles={styles} muted={muted} onPress={onRename} />
      <MenuItem
        label={pinned ? "Desafixar" : "Fixar no topo"}
        icon={pinned ? "PinOff" : "Pin"}
        styles={styles}
        muted={muted}
        onPress={() => {
          handle.setPinned(!pinned).catch(onFail("Não foi possível fixar"));
          onClose();
        }}
      />
      <MenuItem
        label="Etiquetas"
        icon="Tag"
        styles={styles}
        muted={muted}
        trailing={<Icon name={labelsOpen ? "ChevronDown" : "ChevronRight"} size={14} color={muted} />}
        onPress={() => setLabelsOpen((open) => !open)}
      />
      {labelsOpen ? (
        <View style={styles.submenu}>
          {known.map((label) => {
            const assigned = workspace.labels.includes(label);
            return (
              <MenuItem
                key={label}
                label={label}
                icon={assigned ? "SquareCheck" : "Square"}
                styles={styles}
                muted={assigned ? colors.accent : muted}
                onPress={() => toggleLabel(label, !assigned)}
              />
            );
          })}
          {creating ? (
            <View style={styles.labelForm}>
              <TextInput
                autoFocus
                value={newLabel}
                onChangeText={setNewLabel}
                onSubmitEditing={addLabel}
                placeholder="Nome da etiqueta"
                placeholderTextColor={muted}
                returnKeyType="done"
                style={styles.menuInput}
              />
              <Pressable
                accessibilityRole="button"
                onPress={addLabel}
                disabled={!newLabel.trim()}
                style={[styles.menuItem, !newLabel.trim() && styles.disabled]}
              >
                <Text style={styles.optionText}>Criar</Text>
              </Pressable>
            </View>
          ) : (
            <MenuItem label="Criar etiqueta" icon="Plus" styles={styles} muted={muted} onPress={() => setCreating(true)} />
          )}
        </View>
      ) : null}
      <View style={styles.menuSeparator} />
      <MenuItem
        label={workspace.kind === "worktree" ? "Arquivar" : "Ocultar da barra lateral"}
        icon={workspace.kind === "worktree" ? "Archive" : "EyeOff"}
        styles={styles}
        muted={muted}
        onPress={() => onArchive(workspace.project)}
      />
    </View>
  );
}

/** The title as an input while renaming: Enter or leaving the field saves, Escape cancels. */
export function RenameField({
  reference,
  initial,
  styles,
  colors,
}: {
  reference: WorkspaceRef;
  initial: string;
  styles: Sheet;
  colors: PluginSidebarViewProps["theme"]["colors"];
}) {
  const { rename, stopRenaming } = useWorkspaceActions();
  const [text, setText] = useState(initial);
  const cancelled = useRef(false);
  const save = () => {
    if (cancelled.current) return;
    if (text.trim() && text.trim() !== initial) rename(reference, text);
    else stopRenaming();
  };
  return (
    <TextInput
      autoFocus
      selectTextOnFocus
      value={text}
      onChangeText={setText}
      onSubmitEditing={save}
      onBlur={save}
      onKeyPress={(event) => {
        if (event.nativeEvent.key === "Escape") {
          cancelled.current = true;
          stopRenaming();
        }
      }}
      placeholderTextColor={colors.foregroundMuted}
      style={[styles.title, styles.renameInput]}
    />
  );
}
