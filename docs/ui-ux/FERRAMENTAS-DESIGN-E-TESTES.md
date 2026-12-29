# Ferramentas de design e validação

## Skills instaladas

As skills ficam em `.agents/skills/` para serem compartilhadas por agentes compatíveis com Agent Skills.

- `ui-ux-improvement`: auditoria de interface, acessibilidade e checklist de 52 critérios.
- `emil-design-eng`: decisões de movimento, transições e detalhes de interação. Inclui `RECIPES.md` e `TECHNIQUES.md`.
- `impeccable`: linguagem e playbooks para avaliar, refinar e implementar interfaces.
- `design-taste-frontend`: direção visual, tipografia, hierarquia, espaçamento e revisão de páginas existentes.

Leia os arquivos `SKILL.md` correspondentes antes de qualquer tarefa coberta pela skill. Para mudanças de UI do Conversor FS, preserve a identidade existente, o tema claro fixo, as marcas FS19/FS22/FS25 e os comportamentos dos conversores. Não aplique redesign amplo sem solicitação explícita. A skill Taste deve ser usada respeitando sua própria regra de estudar referências e não inventar fatos ou funcionalidades.

## Figma

O conector Figma está disponível no ChatGPT desta conversa. Para IDEs ou agentes externos, a documentação oficial do Figma informa o endpoint MCP remoto:

`https://mcp.figma.com/mcp`

A autenticação deve ser feita no cliente externo. Nem a conexão do ChatGPT nem este arquivo autenticam automaticamente VS Code, Cursor ou Claude Code.

## Playwright MCP (cliente externo)

Servidor oficial: `@playwright/mcp`.

Requisitos documentados: Node.js 20+ e um cliente MCP compatível. Configuração de exemplo:

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest"]
    }
  }
}
```

O navegador baixa o browser na primeira utilização. Ajuste a estrutura da configuração conforme o cliente MCP utilizado. Esta configuração não instala Node.js nem executa testes sozinha. Antes de entregar alterações visuais, o agente deve executar os testes no navegador real quando o ambiente permitir, cobrindo desktop e Android/responsividade, fluxos principais, console e acessibilidade. Registrar claramente quando a validação não puder ser executada.

## Política de entrega

- Todos os commits aprovados vão para `main`.
- Não afirmar que testes de navegador passaram sem executar Playwright.
- Não alterar produção apenas para experimentar; separar auditoria, implementação e validação.
- Para páginas de conversor, preservar controles, funcionamento e identidade existentes salvo pedido explícito.
