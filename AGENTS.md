# Instruções para agentes

## Design, UI/UX e validação

Antes de qualquer alteração ampla ou refinamento de interface, consulte as skills relevantes em `.agents/skills/`:

1. `.agents/skills/ui-ux-improvement/SKILL.md` — auditoria compatibilidade/UI/UX e checklist de 52 critérios.
2. `.agents/skills/emil-design-eng/SKILL.md` — animações e microinterações; leia `RECIPES.md` ou `TECHNIQUES.md` quando pertinente.
3. `.agents/skills/impeccable/SKILL.md` — critique, audit, layout, typeset, polish e demais playbooks. Antes de editar UI, siga o setup e leia `reference/craft-floor.md` e o playbook adequado; se o launcher não estiver disponível, informe e não finja executar comandos.
4. `.agents/skills/design-taste-frontend/SKILL.md` — direção visual e revisão de interfaces; consulte as referências necessárias e não invente funcionalidades ou alegações.

Preserve a identidade visual existente do Conversor FS, o tema claro fixo, as identidades FS19/FS22/FS25 e os comportamentos dos conversores. Não aplique redesign amplo sem pedido explícito. Não aplique CSS global sem revisar estilos locais afetados.

## Figma e browser

Consulte `docs/ui-ux/FERRAMENTAS-DESIGN-E-TESTES.md` para Figma MCP e Playwright MCP. O Figma disponível no ChatGPT não significa que esteja autenticado em um cliente externo. Não declare Playwright executado sem evidência de execução real.

## Entrega

Todas as alterações aprovadas devem ser commitadas em `main`. Não alegue teste visual/navegador quando houve apenas inspeção estática.
