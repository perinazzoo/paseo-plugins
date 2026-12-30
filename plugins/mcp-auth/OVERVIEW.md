# MCPs

Mostra um botão no cabeçalho de cada workspace com os MCPs do Claude Code daquele workspace. Quando algum precisa de login ou de aprovação, o botão mostra o nome dele.

- Verifica cada pasta com `claude mcp list` a cada 10 minutos, e na hora quando aparece uma pasta nova.
- "Entrar" faz o login de um MCP sem login. "Reautenticar" refaz o login de um MCP remoto já conectado, para trocar de conta ou dar mais permissões.
- "Aprovar no /mcp" abre um terminal no workspace com o Claude Code no `/mcp`.
- "Verificar de novo" confere o workspace na hora.
