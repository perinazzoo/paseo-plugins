import type { PluginClientContext } from "@getpaseo/plugin/client";
import { headerButtons } from "./client/header";

export default function contribute(client: PluginClientContext) {
  return headerButtons(client);
}
