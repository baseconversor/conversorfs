# Auditoria inicial de UI/UX — Conversor FS

**Data:** 29/12/2026  
**Branch analisada:** `main`  
**Commit analisado:** `02f412e0a2865aaf354e39157c736c7a0ffc9752`  
**Skill:** `AgentsFlix/ui-ux-improvement` (52 critérios; licença MIT)  
**Escopo desta rodada:** inspeção estática do repositório e dos estilos globais/representativos. Não equivale a uma validação visual completa no navegador.

## Veredito

A base já tem tokens globais, foco visível em parte dos componentes e suporte a `prefers-reduced-motion`, mas a interface ainda não possui uma geometria comum confiável para controles. Há tamanhos de alvo abaixo de 44 px e regras locais que anulam o foco de teclado. O principal risco de uma correção global imediata é sobrescrever estilos específicos dos conversores.

## Ambiente e compatibilidade

- **Plataforma:** site web responsivo, com páginas HTML.
- **Stack observada:** HTML, CSS e JavaScript; Tailwind via CDN em algumas páginas.
- **Estilos:** `theme.css` global, `fsmanager/css/style.css` e blocos `<style>` locais nas páginas.
- **Inventário:** 48 páginas HTML e 2 arquivos CSS identificados no repositório.
- **Dependências de animação:** nenhuma biblioteca dedicada identificada nesta inspeção; há transições e animações CSS.
- **Testes existentes:** testes em `converter/texturas/test/` e `fsmanager/tests/`.
- **Alvo declarado no contexto do produto:** navegadores desktop e Android/Chrome. Não foi executado teste real em aparelhos nesta rodada.
- **Acessibilidade de movimento:** há regra global para `prefers-reduced-motion: reduce` em `theme.css`.
- **Build/test runner:** não foi encontrado `package.json` nem workflow de CI no inventário consultado.

### Compatibilidade de efeitos

- ✅ **Aplica direto:** transições CSS curtas em `transform` e `opacity`; foco visível; estados hover/active; escala de espaçamento; tokens CSS; `prefers-reduced-motion`.
- 🔧 **Com adaptação:** skeletons, estados de progresso por etapa, morph de botão e animações de ícone. Precisam ser ligados aos estados reais de cada fluxo, sem simular progresso inexistente.
- ⛔ **Fica de fora por enquanto:** blur/backdrop-filter animado generalizado e gestos customizados de rubber-band/fling. Não há evidência de necessidade nem medição de desempenho em Android de entrada; o scroll nativo é preferível.

## Achados com evidência no código

| Critério | Status | Evidência | Correção prioritária | Impacto |
|---|---|---|---|---|
| Foco de teclado | ❌ | `mprincipal.html` contém regras `button:focus` e `a:focus` com `outline: none` (linhas 55–62), podendo suprimir o indicador de foco do tema global. | Remover a supressão ou substituí-la por foco visível com contraste e offset. | Alto |
| Alvos de toque (Fitts) | ⚠️ | `mprincipal.html` define `.icon-btn` com 36×36 px (linhas 169–170); `theme.css` define o botão global Voltar com 34 px em telas pequenas (linha 966). | Elevar controles interativos pequenos para pelo menos 44×44 px, sem aumentar ícones decorativos. | Alto |
| Geometria dos controles | ⚠️ | `theme.css` fixa radius de inputs em 12 px (linha 927); `configurações.html` usa `.action-btn` com padding 9×16 e radius 10 px (linhas 102–105). | Definir altura, raio e padding por tokens derivados da altura; conferir optical centering e recortes. | Alto |
| Escala de espaçamento | ⚠️ | A página de configurações combina gaps e margens locais; ainda não foi feito inventário completo dos formulários. | Consolidar escala de 4 px e separar espaçamento interno de grupo (4–8 px) de espaçamento entre grupos (20–24 px). | Médio |
| Movimento reduzido | ✅ parcial | `theme.css` contém `@media (prefers-reduced-motion: reduce)` a partir da linha 205. | Verificar se animações locais e scripts respeitam a preferência e se estados finais continuam claros. | Médio |
| Consistência de componentes | ⚠️ | `theme.css` fornece regras globais, mas páginas como `mprincipal.html` e `configurações.html` mantêm estilos próprios e medidas divergentes. | Criar tokens e componentes-base sem apagar identidade de FS19/FS22/FS25 nem estilos funcionais das ferramentas. | Alto |
| Feedback e espera | ➖ | Estados reais de envio, conversão, erro e sucesso não foram exercitados no navegador nesta rodada. | Auditar cada fluxo com usuário autenticado e medir resposta/espera antes de alterar. | Alto |
| Hierarquia e carga cognitiva | ➖ | Exige inspeção visual e teste de tarefas; código isolado não confirma o que recebe atenção primeiro. | Testar as jornadas principais no celular e desktop. | Médio |

## Cobertura dos 52 critérios

A skill foi lida integralmente e aplicada como roteiro. A inspeção de código desta primeira rodada não permite declarar os 52 critérios aprovados ou reprovados. Os itens abaixo ficam **pendentes de validação visual/funcional**, sem inventar evidência:

1. Pulso de sucesso — pendente.
2. Continuidade de elemento — pendente.
3. Crossfade de ícones — pendente.
4. Rubber band — não recomendado sem necessidade comprovada.
5. Revelação por máscara — pendente.
6. Foco visual — falha parcial identificada; ver tabela.
7. Frequência de uso e animação — pendente.
8. Lei de Fitts — falha parcial identificada; ver tabela.
9. Lei de Hick — pendente.
10. Limiar de Doherty — pendente de medição.
11. Entrada escalonada de listas — pendente.
12. Tempo de abertura de dropdown — pendente.
13. Saída mais curta que entrada — pendente.
14. Origem e escala de popover — pendente.
15. Squash & stretch — pendente; só aplicar a controles que se movem.
16. Antecipação — pendente.
17. Follow-through — pendente.
18. Movimento em arco — não aplicável até existir ação de transferência visual entre pontos.
19. Ease-in-out — pendente.
20. Sem bounce em UI cotidiana — pendente.
21. Proximidade — pendente.
22. Região comum — pendente.
23. Conexão uniforme — pendente.
24. Similaridade — inconsistências potenciais; requer comparação visual entre páginas.
25. Von Restorff — pendente.
26. Prägnanz — pendente.
27. Posição serial — pendente.
28. Carga cognitiva — pendente.
29. Revelação progressiva — pendente.
30. Pareto — requer dados de uso; não inferir.
31. Navalha de Occam — pendente.
32. Tesler — pendente.
33. Reconhecer em vez de lembrar — pendente.
34. Efeito padrão — pendente.
35. Lei de Parkinson — pendente.
36. Estética e usabilidade — inspeção visual pendente.
37. Zeigarnik — pendente para fluxos multi-etapas.
38. Gradiente de meta — pendente onde houver metas/progresso.
39. Paradoxo do usuário ativo — pendente.
40. Pico e fim — pendente.
41. Números que rolam — não aplicar sem benefício funcional demonstrado.
42. Feedback de erro — pendente de teste de estados reais.
43. Origem do movimento — pendente.
44. Botão que vira carregamento — pendente; depende do estado real de operações demoradas.
45. Scroll snap — não aplicável até identificar carrossel que precise desse comportamento.
46. Progresso por etapas — só aplicar se o backend informar etapas reais.
47. Skeleton screens — pendente; requer conhecer o formato do conteúdo carregado.
48. Cegueira de mudança — pendente.
49. Movimento interrompível — pendente.
50. Fling — não recomendado sem necessidade comprovada.
51. Escala de espaçamento — falha parcial identificada; ver tabela.
52. Alinhamento e centralização óptica — pendente de medição de bounding boxes e validação visual.

## Top 3 para corrigir primeiro

1. Restaurar foco visível e acessível em todos os controles, começando por `mprincipal.html`.
2. Normalizar áreas de toque para 44×44 px nos controles pequenos, mantendo ícones centralizados.
3. Definir uma geometria compartilhada de controles: altura → raio → padding, com compensação dimensionalmente coerente dos cantos e validação de bounding boxes.

## Nota geométrica importante

A expressão `r² × (1 − π/4)` representa **área**. Não pode ser somada diretamente a um padding, que é uma distância. Para transformar a área perdida em uma compensação linear, é necessário dividi-la por uma dimensão de referência (por exemplo, a altura do controle) e validar o resultado visualmente. A implementação deve preservar a intenção da regra sem misturar unidades.

## Limitações desta rodada

- Nenhuma tela foi aberta em navegador automatizado nesta execução.
- Não foram medidos tempos de interação, contraste por pixel, bounding boxes reais ou recortes em diferentes resoluções.
- Páginas autenticadas, estados de conversão e fluxos administrativos não foram exercitados.
- Por isso, esta entrega instala a skill e registra a auditoria inicial; não afirma que o site inteiro foi aprovado nem que todas as correções já foram aplicadas.
