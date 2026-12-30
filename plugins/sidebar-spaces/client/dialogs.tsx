import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon, Modal } from "@getpaseo/plugin/client/ui";
import { useState, type ReactNode } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { MAX_NAME_LENGTH, spaceOf, type Layout, type Space } from "../shared/spaces";
import type { Sheet } from "./style";

type Colors = PluginSidebarViewProps["theme"]["colors"];

function Option({
  label,
  icon,
  selected,
  muted,
  colors,
  styles,
  onPress,
}: {
  label: string;
  icon: string;
  selected?: boolean;
  muted?: boolean;
  colors: Colors;
  styles: Sheet;
  onPress: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={label}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[styles.option, (hovered || selected) && styles.optionHovered]}
    >
      <Icon name={icon} size={16} color={muted ? colors.foregroundMuted : colors.foreground} />
      <Text numberOfLines={1} style={muted ? styles.optionMuted : styles.optionText}>
        {label}
      </Text>
      {selected ? <Icon name="Check" size={16} color={colors.accent} /> : null}
    </Pressable>
  );
}

function Button({
  label,
  kind = "default",
  styles,
  onPress,
}: {
  label: string;
  kind?: "default" | "primary" | "danger";
  styles: Sheet;
  onPress: () => void;
}) {
  const box = kind === "primary" ? styles.buttonPrimary : kind === "danger" ? styles.buttonDanger : null;
  const text = kind === "primary" ? styles.buttonPrimaryText : kind === "danger" ? styles.buttonDangerText : styles.buttonText;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.button, box]}>
      <Text style={text}>{label}</Text>
    </Pressable>
  );
}

function Dialog({
  title,
  icon,
  colors,
  onClose,
  children,
}: {
  title: string;
  icon: string;
  colors: Colors;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      title={title}
      icon={<Icon name={icon} size={18} color={colors.foreground} />}
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Modal.Content>{children}</Modal.Content>
    </Modal>
  );
}

function NameField({
  initial,
  placeholder,
  styles,
  colors,
  onChange,
  onSubmit,
}: {
  initial?: string;
  placeholder: string;
  styles: Sheet;
  colors: Colors;
  onChange: (text: string) => void;
  onSubmit: () => void;
}) {
  return (
    <TextInput
      autoFocus
      defaultValue={initial}
      onChangeText={onChange}
      onSubmitEditing={onSubmit}
      maxLength={MAX_NAME_LENGTH}
      placeholder={placeholder}
      placeholderTextColor={colors.foregroundMuted}
      returnKeyType="done"
      style={styles.field}
    />
  );
}

/** Pick a project's space, or create one and move it there in one step. */
export function MoveDialog({
  name,
  layout,
  colors,
  styles,
  onPick,
  onCreate,
  onClose,
}: {
  name: string;
  layout: Layout;
  colors: Colors;
  styles: Sheet;
  onPick: (spaceId: string | null) => void;
  onCreate: (spaceName: string) => void;
  onClose: () => void;
}) {
  const current = spaceOf(layout, name)?.id ?? null;
  const [creating, setCreating] = useState(false);
  const [text, setText] = useState("");
  const create = () => (text.trim() ? onCreate(text) : setCreating(false));
  return (
    <Dialog title={`Mover ${name}`} icon="FolderInput" colors={colors} onClose={onClose}>
      <View style={styles.options}>
        {layout.spaces.map((space) => (
          <Option
            key={space.id}
            label={space.name}
            icon="Folder"
            selected={current === space.id}
            colors={colors}
            styles={styles}
            onPress={() => onPick(space.id)}
          />
        ))}
        <Option label="Sem espaço" icon="FolderX" muted selected={current === null} colors={colors} styles={styles} onPress={() => onPick(null)} />
        <View style={styles.separator} />
        {creating ? (
          <View style={styles.form}>
            <NameField placeholder="Nome do novo espaço" styles={styles} colors={colors} onChange={setText} onSubmit={create} />
            <View style={styles.buttons}>
              <Button label="Cancelar" styles={styles} onPress={() => setCreating(false)} />
              <Button label="Criar e mover" kind="primary" styles={styles} onPress={create} />
            </View>
          </View>
        ) : (
          <Option label="Novo espaço…" icon="FolderPlus" muted colors={colors} styles={styles} onPress={() => setCreating(true)} />
        )}
      </View>
    </Dialog>
  );
}

export function NewSpaceDialog({
  colors,
  styles,
  onCreate,
  onClose,
}: {
  colors: Colors;
  styles: Sheet;
  onCreate: (name: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const create = () => (text.trim() ? onCreate(text) : onClose());
  return (
    <Dialog title="Novo espaço" icon="FolderPlus" colors={colors} onClose={onClose}>
      <Text style={styles.hint}>Um espaço agrupa projetos, por exemplo um por cliente.</Text>
      <NameField placeholder="Nome do espaço" styles={styles} colors={colors} onChange={setText} onSubmit={create} />
      <View style={styles.buttons}>
        <Button label="Cancelar" styles={styles} onPress={onClose} />
        <Button label="Criar" kind="primary" styles={styles} onPress={create} />
      </View>
    </Dialog>
  );
}

export function EditSpaceDialog({
  space,
  first,
  last,
  colors,
  styles,
  onRename,
  onShift,
  onRemove,
  onClose,
}: {
  space: Space;
  first: boolean;
  last: boolean;
  colors: Colors;
  styles: Sheet;
  onRename: (name: string) => void;
  onShift: (offset: -1 | 1) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(space.name);
  const [confirming, setConfirming] = useState(false);
  const save = () => {
    if (text.trim() && text.trim() !== space.name) onRename(text);
    onClose();
  };
  return (
    <Dialog title="Editar espaço" icon="Folder" colors={colors} onClose={onClose}>
      <NameField initial={space.name} placeholder="Nome do espaço" styles={styles} colors={colors} onChange={setText} onSubmit={save} />
      <View style={styles.options}>
        {first ? null : (
          <Option label="Mover para a esquerda" icon="ArrowLeft" muted colors={colors} styles={styles} onPress={() => onShift(-1)} />
        )}
        {last ? null : (
          <Option label="Mover para a direita" icon="ArrowRight" muted colors={colors} styles={styles} onPress={() => onShift(1)} />
        )}
      </View>
      {confirming ? (
        <Text style={styles.hint}>Os projetos deste espaço voltam para "Sem espaço". Nada é apagado no Paseo.</Text>
      ) : null}
      <View style={styles.buttons}>
        <Button
          label={confirming ? "Confirmar exclusão" : "Excluir"}
          kind="danger"
          styles={styles}
          onPress={() => (confirming ? onRemove() : setConfirming(true))}
        />
        <View style={styles.grow} />
        <Button label="Cancelar" styles={styles} onPress={onClose} />
        <Button label="Salvar" kind="primary" styles={styles} onPress={save} />
      </View>
    </Dialog>
  );
}
