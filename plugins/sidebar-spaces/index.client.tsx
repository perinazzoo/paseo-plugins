import type { PluginClientContext } from "@getpaseo/plugin/client";
import { SpacesView } from "./client/view";

export default function contribute(client: PluginClientContext) {
  return client.addSidebarView({
    id: "spaces",
    title: "Espaços",
    description: "Projetos agrupados por cliente, com o que precisa de você em cada um",
    Component: SpacesView,
  });
}
