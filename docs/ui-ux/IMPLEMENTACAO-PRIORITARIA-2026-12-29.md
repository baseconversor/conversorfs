# Implementação prioritária de UI/UX — Conversor FS

**Data:** 29/12/2026  
**Branch:** `main`  
**Base:** auditoria inicial de UI/UX de 29/12/2026 e skill `.agents/skills/ui-ux-improvement/SKILL.md`.

## Alterações aplicadas

1. **Foco de teclado:** removida de `mprincipal.html` a regra local que anulava `outline` em foco, permitindo que o indicador global `:focus-visible` funcione.
2. **Alvos de toque:** os botões de ícone do menu principal passaram de 36×36 px para 44×44 px. A camada global garante área mínima de 44×44 px para controles de ícone e controles comuns.
3. **Geometria compartilhada:** adicionados tokens CSS para altura-base de 44 px, raio igual a 1/4 da altura e compensação linear dos cantos. A área (r² × (1 − π/4)) é dividida pela altura antes de ser usada como comprimento; assim, não se misturam unidades.
4. **Exceções preservadas:** botões de ícone permanecem circulares; o botão global Voltar recebe área mínima de 44×44 px. Os destaques de tema FS19/FS22/FS25 não foram alterados.

## Compatibilidade

- Mantidos CSS e JavaScript nativos, sem adicionar dependências.
- Mantido o suporte existente a `prefers-reduced-motion`.
- Não foram adicionados blur, rubber-band, fling, skeleton ou progresso simulado.
- Não foram alterados fluxos de conversão, autenticação, upload ou backend.

## Validação e limitações

- Confirmado que os arquivos foram atualizados na branch `main`.
- A validação desta rodada foi estática, por inspeção e edição dos arquivos-fonte.
- Não houve execução em navegador real ou automatizado; portanto, não afirmo que o alinhamento óptico, recortes, contraste ou responsividade estejam visualmente aprovados em todas as resoluções.
- Os demais critérios da checklist de 52 itens continuam pendentes até que cada fluxo seja exercitado e medido.

## Próximas verificações necessárias

- Conferir visualmente menu principal, formulários, modais, navegação e telas de conversão em Android e desktop.
- Medir bounding boxes de ícones e rótulos, verificar recortes de borda e ajustar exceções de componentes que dependam de dimensões compactas.
- Auditar os estados reais de carregamento, erro e sucesso sem simular progresso.
