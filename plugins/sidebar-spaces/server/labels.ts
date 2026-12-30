import { watch } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { LabelDefinitionSchema, type LabelDefinition } from "../shared/display";

// The plugin SDK names a workspace's labels but not their colours. Paseo keeps the catalog in this
// file under its home, so the daemon's own copy is read directly. If a later Paseo moves it, labels
// still show up, uncoloured catalog entries simply drop like unknown names do in Paseo.
const directory = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "projects");
const FILE = "workspace-labels.json";

const CatalogSchema = z.array(z.unknown()).catch([]);

async function readCatalog(): Promise<LabelDefinition[]> {
  try {
    const raw = CatalogSchema.parse(JSON.parse(await readFile(join(directory(), FILE), "utf8")));
    return raw.flatMap((entry) => {
      const parsed = LabelDefinitionSchema.safeParse(entry);
      return parsed.success ? [parsed.data] : [];
    });
  } catch {
    return [];
  }
}

/** Sends the catalog now and again after each rewrite, until the subscriber leaves. */
export async function streamCatalog(push: (event: { labels: LabelDefinition[] }) => Promise<void>, signal: AbortSignal) {
  let last = "";
  const send = async () => {
    const labels = await readCatalog();
    const key = JSON.stringify(labels);
    if (key === last || signal.aborted) return;
    last = key;
    await push({ labels });
  };
  await send();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // The directory, not the file: Paseo replaces the file on write, which a file watch loses.
    const watcher = watch(directory(), (_event, name) => {
      if (name && name !== FILE) return;
      clearTimeout(timer);
      timer = setTimeout(() => void send(), 100);
    });
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      watcher.close();
    });
  } catch {
    // No directory to watch: the first read stands.
  }
  // A handler that returns closes the subscription, so it waits for the subscriber to leave.
  await new Promise<void>((resolve) => {
    if (signal.aborted) resolve();
    else signal.addEventListener("abort", () => resolve());
  });
}
