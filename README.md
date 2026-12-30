# paseo-plugins

Plugins for [Paseo](https://paseo.sh).

| Plugin | What it does | Install |
| --- | --- | --- |
| [portal](plugins/portal) | Open ports of each workspace, with tailnet and public links (Tailscale Funnel or Cloudflare), optionally behind a password. Fork of ZedObaia's Ports. | `paseo plugin add git:perinazzoo/paseo-plugins:plugins/portal` |
| [mcp-auth](plugins/mcp-auth) | Claude Code MCP servers in the workspace header, with sign-in, re-authentication and approval. | `paseo plugin add git:perinazzoo/paseo-plugins:plugins/mcp-auth` |
| [sidebar-spaces](plugins/sidebar-spaces) | A sidebar view that groups projects into named spaces. | `paseo plugin add git:perinazzoo/paseo-plugins:plugins/sidebar-spaces` |

Each plugin needs Paseo 0.23 or later and has no runtime dependencies.

## License

MIT. `plugins/portal` keeps the original copyright of Ports in its own `LICENSE`.
