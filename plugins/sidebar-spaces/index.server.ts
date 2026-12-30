import type { PluginServerContext } from "@getpaseo/plugin/server";
import { streamCatalog } from "./server/labels";
import { labelCatalog } from "./shared/display";
import { layoutSettings } from "./shared/spaces";

export default function contribute(server: PluginServerContext) {
  server.registerSettings(layoutSettings);
  server.handle(labelCatalog, (_input, { push, signal }) => streamCatalog(push, signal));
  return () => {};
}
