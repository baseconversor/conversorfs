---
name: ui-ux-improvement
description: Revisa uma tela, página, componente ou fluxo e aponta melhorias de UI/UX com uma checklist de 52 regras (feedback, foco, Fitts, Hick, Doherty, movimento, gestos, espaçamento, alinhamento e leis de psicologia e Gestalt) mais boas práticas de acessibilidade. Antes de recomendar qualquer efeito, audita se a stack, o navegador e o desempenho do sistema comportam o efeito. Use quando pedirem pra revisar, auditar, melhorar ou "dar um tapa" na UI/UX de um site, app, landing page, protótipo no Figma, print ou código de front-end.
---

# Revisão de melhorias de UI/UX

Checklist pra olhar uma interface e dizer, com evidência, o que melhorar.

**De onde vêm as regras**
- **[vídeo A]** Regras 1 a 10. Reel DgOXXIOtR2O de David Feldman (@theecommguy), parte 2 da série "10 design tips for better UI/UX" (cartões 11 a 20).
- **[vídeo B]** Regras 11 a 20. Reel DgJO_e6tVkF, mesmo autor, parte 1 da série (cartões 01 a 10).
- **[vídeo C]** Regras 21 a 40. Reel DgDL0qsR_uD de Charles Liu (@charles.unemployed), "20 Design Laws to Give Claude".
- **[vídeo D]** Regras 41 a 50. Reel DgtLoz2p3c7 de @bendoescareer, "19 Principles of UX & Animation". Das 19, 9 já existiam e ganharam a marca "também no vídeo D".
- **[print E]** Regra 51. Print de formulário "Create your account" com as distâncias marcadas (8, 24, 8, 20, 8, 4, 20, 24, 24, 8 px), enviado pelo Zé em 14/12/2026.
- **[complemento]** A regra 52 (alinhamento) também é complemento: tipografia e interface consagradas, pedida pelo Zé em 14/12/2026.
- **[complemento]** Boas práticas consagradas (WCAG 2.2, Nielsen, Material/Apple HIG) que eu acrescentei.

## Quando usar

- Pedem pra revisar, auditar ou melhorar a UI/UX de algo.
- Chega um link, print, gravação de tela, arquivo do Figma ou código de componente com "o que dá pra melhorar?".
- Antes de entregar uma landing page, app ou protótipo.

Não use pra revisar só texto (use uma skill de UX copy) nem pra auditoria completa de acessibilidade (use uma de WCAG). Aqui a acessibilidade entra só onde cruza com as regras.

## Passo a passo

0. **Faça a auditoria de compatibilidade** (seção logo abaixo). Sempre, antes de qualquer recomendação de efeito.
1. **Pegue a tela de verdade.** Link aberto no navegador, print, vídeo, Figma ou código. Se só tiver descrição, diga que a revisão fica parcial.
2. **Mapeie as interações.** Liste o que a pessoa faz na tela: salvar, abrir, fechar, curtir, rolar, buscar, escolher no menu, trocar de estado, adicionar ao carrinho. As regras de movimento só se aplicam onde há interação.
3. **Passe a checklist inteira.** Pra cada critério marque ✅ ok, ⚠️ parcial, ❌ falha ou ➖ não se aplica. Efeito que a auditoria marcou como ⛔ fica ➖, com o motivo. Toda marcação ⚠️ ou ❌ precisa de evidência: onde está (elemento, seletor, frame) e o que você viu.
4. **Meça quando der.** Tamanho de alvo em px, quantidade de opções no menu, tempo de resposta (DevTools > Network/Performance), duração, atraso e curva das animações (CSS `transition`/`animation`, DevTools > Animations, ou gravação de tela quadro a quadro).
5. **Priorize.** Impacto alto primeiro: Doherty, Fitts, Hick e foco (seções A, C e D) e carga e escolha (F2) travam a tarefa. Agrupamento (F1, com a escala de espaçamento da regra 51) e motivação (F3) vêm logo depois. Movimento (seção B) é polimento, vale depois que o básico funciona. Dentro do movimento, espera e estado (B5, regras 44, 46 e 47) e tempo e curva (B2) pesam mais que gestos (B6) e coreografia (B3).
6. **Reporte** no formato do fim deste arquivo.
7. **Se você aplicou as correções, entregue o antes e depois visual** (seção "Antes e depois visual"). Obrigatório: o Zé precisa ver o que mudou, não só ler.

## Auditoria de compatibilidade (obrigatória, antes de recomendar qualquer efeito)

Toda revisão começa por aqui. Antes de sugerir um efeito, confira se o sistema onde a interface roda comporta esse efeito. Vale pra todas as regras de efeito da skill (seção B, regras 1, 6 e 40), não só pras novas. Regra fixa pedida pelo Zé.

**1. Identifique o ambiente.** Anote no relatório:
- [ ] **Plataforma:** web, app nativo (iOS/SwiftUI, Android/Compose), multiplataforma (React Native, Flutter), e-mail HTML, protótipo (Figma), construtor sem código (Webflow, Framer, Shopify, WordPress, Hostinger) ou print estático.
- [ ] **Stack:** framework (React, Next, Vue, Svelte, Angular, HTML puro) e estilo (CSS puro, Tailwind, CSS-in-JS). No código, leia `package.json`, `pubspec.yaml`, `Podfile` ou equivalente.
- [ ] **Bibliotecas de animação já instaladas:** Motion/Framer Motion, GSAP, React Spring, Lottie, Rive, Reanimated, `tailwindcss-animate`, Embla/Swiper (carrossel). Prefira o que já existe a instalar algo novo.
- [ ] **Navegadores e aparelhos que precisam funcionar:** `browserslist`, analytics ou o que a pessoa disser. Celulares fracos contam.
- [ ] **Recursos do navegador:** View Transitions API, `scroll-snap`, `overscroll-behavior`, `offset-path`, curva `linear()` pra mola em CSS, `@property`, `backdrop-filter`, `clip-path`. Confira no caniuse ou no MDN contra o alvo acima.
- [ ] **Desempenho:** a página já pesa? Tem lista longa, vídeo ou mapa? Efeito só em `transform` e `opacity` é barato; `filter: blur`, `backdrop-filter` e sombra animada custam caro em celular fraco.
- [ ] **Acessibilidade de movimento:** o projeto já respeita `prefers-reduced-motion`? Se não, isso entra como primeira recomendação, antes de qualquer efeito novo.
- [ ] **Restrições do ambiente:** e-mail HTML (quase nenhuma animação, sem JS), AMP, CMS sem acesso ao código, tema pronto, política de não adicionar dependências.

**2. Classifique cada efeito antes de recomendar:**
- ✅ **Aplica direto:** o ambiente já tem o que precisa.
- 🔧 **Aplica com adaptação:** precisa de fallback, de uma biblioteca nova ou de uma versão mais simples. Diga qual.
- ⛔ **Não aplica aqui:** o ambiente não comporta, ou o custo de desempenho não compensa. Diga por quê e se existe alternativa.

**3. Só recomende o que for ✅ ou 🔧.** Efeito ⛔ aparece no relatório como "fica de fora", com o motivo, nunca como correção a fazer.

### O que cada efeito exige

| Regra | Efeito | Web (como) | Requer | Fallback se não der |
|---|---|---|---|---|
| 1, 44 | Pulso de sucesso, botão que vira spinner | CSS `transition` em `transform` e `width`/`border-radius`; ou Motion `layout` | CSS moderno | Troca de texto + ícone de check, sem morph |
| 2 | Elemento compartilhado | View Transitions API ou Motion `layoutId` | VT no navegador alvo (Chromium e Safari 18+) ou Motion no React | Fade curto entre telas |
| 3 | Crossfade com blur | CSS `opacity` + `filter: blur` | `filter` (barato em ícone pequeno) | Crossfade sem blur |
| 4, 9 | Rubber band | Nativo no iOS; web: `overscroll-behavior` padrão ou lib de gesto | Scroll nativo ou lib de gesto | Deixar o scroll nativo como está |
| 5 | Revelar com máscara | `clip-path` ou `mask-image` animados | `clip-path` (amplo) | Fade |
| 6 | Fundo escurecido e desfocado | Overlay + `backdrop-filter: blur` | `backdrop-filter`, custo de GPU | Só overlay escuro, sem blur |
| 11 | Escalonamento | `animation-delay` por item ou Motion `staggerChildren` | CSS | Entrada única sem cascata |
| 12, 13, 14, 19 | Tempos, saída curta, scale 0.95, ease-in-out | CSS `transition` e `cubic-bezier` | CSS básico | Sempre dá |
| 15, 16, 17 | Squash & stretch, antecipação, follow-through | Keyframes em CSS ou mola (Motion, React Spring, GSAP) | Keyframes; mola pede lib ou `linear()` | Ease-out simples |
| 18, 48 | Arco, item voando pro carrinho | Animar X e Y com curvas diferentes, `offset-path`, ou FLIP com Motion/GSAP | JS pra calcular posição do carrinho | Contador do carrinho com pulso (regra 1) |
| 20 | Sem bounce | Só ease-out | Nada | Sempre dá |
| 41 | Números que rolam | Lib tipo NumberFlow, ou `@property` + `counter`, ou dígitos em coluna com `transform` | JS ou `@property` | Troca seca + seta ou cor indicando a direção |
| 42 | Exagero (tremida de erro) | Keyframes de `translateX` | CSS | Mensagem de erro em vermelho, sem tremer |
| 43 | Origem no gatilho | `transform-origin` calculado a partir do botão; Radix e Floating UI já expõem a variável | CSS (+ JS se a posição varia) | Origem fixa perto do botão |
| 45 | Scroll snap | `scroll-snap-type` + `scroll-snap-align` | CSS amplo | Botões de anterior e próximo |
| 46 | Ilusão de trabalho | Estado de progresso por etapa vindo do back-end ou do stream | Back-end que informa etapas | Mensagem genérica de progresso |
| 47 | Skeleton | Blocos cinza no layout final | Saber o formato do conteúdo | Spinner centralizado |
| 49 | Movimento interrompível | Transições CSS (já revertem sozinhas) ou Motion/GSAP; evitar `@keyframes` presos | Animação baseada em estado, não em sequência fixa | Animações bem curtas |
| 50 | Fling | Lib de gesto com velocidade (Motion `drag`, use-gesture, Vaul em gaveta) | JS de gesto | Botão de fechar visível e área de arraste maior |

**Nativo:** no iOS (SwiftUI) e no Android (Compose) quase tudo acima é nativo: molas, elemento compartilhado (`matchedGeometryEffect`, `SharedTransitionLayout`), rubber band e snap. No React Native, confira se tem Reanimated e Gesture Handler.

**E-mail HTML e print:** nenhuma regra de movimento se aplica. Marque a seção B inteira como ⛔ e revise só o resto.

## Checklist

### A. Feedback e resposta

**1. Pulso pra confirmar sucesso [vídeo A]**
- [ ] Ações importantes (salvar, enviar, pagar, copiar) mostram confirmação visível, não só troca de texto.
- [ ] A confirmação tem um sinal físico: check que se desenha, pulso leve de escala (algo como 1 → 1,05 → 1) ou mudança de cor.
- [ ] O estado de sucesso dura o bastante pra ser visto (por volta de 1 a 2 s) antes de voltar ao normal. [complemento]
- [ ] O sucesso também é anunciado pra leitor de tela (`aria-live="polite"` ou texto). [complemento]
- Ver também a regra 40 (pico e fim): no momento principal do fluxo, a confirmação merece ser maior.
- ❌ Falha típica: "Save" vira "Saved" de uma vez, sem nenhum sinal.

**10. Limiar de Doherty: responder em menos de 400 ms [vídeo A, também no vídeo D]**
- [ ] Todo toque ou clique tem reação visual em menos de 400 ms (ideal até 100 ms) [complemento: Nielsen, 0,1 s parece instantâneo].
- [ ] Ações simples e reversíveis (curtir, marcar, reordenar) usam UI otimista: atualiza na hora e sincroniza depois.
- [ ] Se o servidor falhar, a UI desfaz e avisa. [complemento]
- [ ] Esperas acima de 1 s mostram progresso (ver regras 47, skeleton, e 44, morph); acima de 10 s, explicam o que está acontecendo (regra 46). [complemento]
- ❌ Falha típica: spinner no lugar do coração até o servidor responder.

### B. Movimento

#### B1. Continuidade

**2. Expandir o mesmo elemento [vídeo A, também no vídeo D]**
- [ ] Quando um item abre em detalhe (card → página, miniatura → modal), o mesmo objeto cresce até a nova forma, em vez de sumir e outro aparecer.
- [ ] O olho consegue seguir o elemento do começo ao fim da transição.
- Dica de código: Framer Motion `layoutId` compartilhado, View Transitions API (`view-transition-name`) ou FLIP.
- ❌ Falha típica: clicar num card e a tela trocar de uma vez.

**3. Crossfade de ícones com escala + blur [vídeo A]**
- [ ] Troca de ícone por estado (copiar → copiado, play → pause, menu → fechar) usa crossfade com leve escala e desfoque, não troca seca.
- [ ] A troca é curta (por volta de 150 a 250 ms). [complemento]
- ❌ Falha típica: ícone que pisca de um pro outro e parece bug.

**5. Revelar com máscara, não só fade [vídeo A]**
- [ ] Entradas de destaque (hero, imagem nova, card de anúncio) usam máscara ou wipe (`clip-path`, máscara de gradiente) em vez de só opacidade.
- [ ] Use em entradas que merecem atenção. Em tudo vira barulho. [complemento]
- ❌ Falha típica: tudo entrando com o mesmo fade.

#### B2. Tempo e curva

**12. Dropdown abre em 150 a 250 ms [vídeo B]**
- [ ] Dropdowns, selects e menus abrem entre 150 e 250 ms. O vídeo mostra 700 ms como erro e 200 ms como acerto.
- [ ] Vale também pra tooltips e popovers pequenos; transições de tela inteira podem ir até uns 400 ms. [complemento]
- ❌ Falha típica: menu "Ordenar por" que leva quase um segundo pra abrir. Parece que a UI está pensando.

**13. Saída mais curta que a entrada [vídeo B]**
- [ ] Toasts, modais e menus somem mais rápido do que aparecem, por volta de 30% mais rápido.
- [ ] Na prática: se entra em 250 ms, sai em uns 175 ms. [complemento]
- ❌ Falha típica: toast "Salvo" que demora pra ir embora tanto quanto demorou pra chegar.

**14. Popover começa em scale(0.95), nunca do zero [vídeo B]**
- [ ] Popovers, menus e tooltips entram de `scale(0.95)` + opacidade 0 até `scale(1)` + opacidade 1.
- [ ] Nada nasce de `scale(0)` (ponto que vira caixa).
- [ ] A origem da escala fica no gatilho (regra 43).
- ❌ Falha típica: menu de "Compartilhar" que nasce como um pontinho.

**19. Ease-in-out pra coisas que se movem na tela [vídeo B]**
- [ ] Elementos que mudam de posição dentro da tela (indicador de aba, controle segmentado, reordenar) usam ease-in-out.
- [ ] Nenhuma animação de interface usa curva `linear` (exceto spinners e barras de progresso contínuas). [complemento]
- [ ] Entradas usam ease-out e saídas usam ease-in. [complemento]
- ❌ Falha típica: seleção "Dia / Semana / Mês" deslizando em velocidade constante. Ele chama de "o jeito de reconhecer um iniciante".

**20. Sem bounce em UI do dia a dia [vídeo B]**
- [ ] Componentes de rotina (diálogos, menus, toasts, formulários) entram com ease-out seco, sem quicar.
- [ ] Diálogo de ação séria (excluir, pagar, sair) nunca balança.
- [ ] Bounce e mola exagerada ficam pra momentos de encanto: conquista, onboarding, celebração.
- Como conversa com as regras 1 e 4: pulso de sucesso e rubber band no scroll continuam valendo. Um é confirmação de um momento, o outro é resposta física ao dedo. O que a regra 20 corta é bounce decorativo em componente de rotina.
- ❌ Falha típica: "Excluir este arquivo?" que aparece quicando.

**7. Frequência de uso: quanto mais usado, menos animado [vídeo A]**
- [ ] Ações repetidas o tempo todo (navegar na paleta de comandos com setas, trocar de aba, digitar em busca) são instantâneas ou quase.
- [ ] Animação mais rica fica pra momentos raros (onboarding, primeira vez, sucesso de uma compra).
- ❌ Falha típica: destaque que desliza com animação a cada tecla ↓.

#### B3. Coreografia e física

**11. Escalonar linhas de lista em ~50 ms [vídeo B, também no vídeo D]**
- [ ] Listas, grades e cards que entram juntos aparecem em cascata, com uns 50 ms entre um item e o próximo.
- [ ] O atraso total tem teto: limite o escalonamento aos primeiros 8 a 10 itens, o resto entra junto. Uma lista de 50 itens não pode levar 2,5 s pra aparecer. [complemento]
- [ ] Na volta à mesma tela, a cascata não se repete toda vez (ver regra 7). [complemento]
- ❌ Falha típica: resultados de busca surgindo todos de uma vez, como um bloco.

**17. Follow-through: o conteúdo assenta depois do container [vídeo B]**
- [ ] Quando um card ou painel se move, o container chega primeiro e o conteúdo (texto, imagem, linhas) assenta um pouco depois.
- [ ] O atraso do conteúdo é pequeno (dezenas de ms), só o bastante pra dar peso. [complemento]
- ❌ Falha típica: card de produto deslizando como um bloco rígido.

**16. Antecipação antes de movimentos grandes [vídeo B, também no vídeo D]**
- [ ] Movimentos grandes e de saída (enviar, lançar, arrastar pra fora) têm um pequeno recuo antes de ir.
- [ ] Só em movimentos grandes e raros. Em ações frequentes vira atraso (ver regra 7). [complemento]
- ❌ Falha típica: ícone de enviar que simplesmente some.

**18. Mover em arco, não em linha reta [vídeo B]**
- [ ] Objetos que viajam entre dois pontos distantes da tela (item → carrinho, arquivo → pasta) seguem uma curva, não uma reta.
- Dica de código: animar X e Y com curvas diferentes já desenha o arco; ou `offset-path` no CSS. [complemento]
- ❌ Falha típica: produto indo pro carrinho em linha reta, com cara de robô.

**15. Squash & stretch nos knobs que se movem [vídeo B, também no vídeo D]**
- [ ] A bolinha de toggles e sliders, e a pílula de controles segmentados (Dia/Semana/Mês), se alonga no sentido do movimento e achata um pouco ao chegar.
- [ ] O alongamento é discreto, só durante o trajeto. [complemento]
- ❌ Falha típica: toggle com bolinha rígida que só desliza.

**4. Rubber band além da borda [vídeo A, também no vídeo D]**
- [ ] Listas, carrosséis e painéis arrastáveis deixam passar um pouco do limite com resistência e voltam com mola.
- [ ] No iOS isso é nativo; em web e Android, confira se `overscroll-behavior` ou o componente não está matando o efeito sem motivo. [complemento]
- ❌ Falha típica: arrastar e bater numa parede seca.

#### B5. Origem, estado e espera [vídeo D]

**41. Números que rolam [vídeo D]**
- [ ] Valores que mudam na frente da pessoa (saldo, preço, contador, placar) rolam os dígitos que mudaram, pra mostrar se subiu ou desceu.
- [ ] Só os dígitos que mudaram se mexem; os outros ficam parados. [complemento]
- [ ] Números usam algarismos de largura fixa (`font-variant-numeric: tabular-nums`) pra não pular de lugar. [complemento]
- ❌ Falha típica: saldo "R$ 12.711,09" que troca seco e a pessoa não percebe a mudança.

**42. Exagero no feedback que precisa ser notado [vídeo D]**
- [ ] Erro importante (senha errada, código inválido, pagamento recusado) tem um sinal mais forte que a vida real: o bloco inteiro treme, muda de cor e mostra o texto do erro.
- [ ] O exagero é curto (uns 300 a 400 ms) e vem junto com texto, nunca sozinho. [complemento]
- [ ] Com `prefers-reduced-motion`, a tremida vira só cor e texto. [complemento]
- Não briga com a regra 20: exagero é pra feedback que a pessoa não pode perder, bounce decorativo continua fora.
- ❌ Falha típica: senha errada que só limpa as bolinhas, sem dizer nada.

**43. Consciência de origem: cresce de onde foi tocado [vídeo D]**
- [ ] Menus, popovers e folhas nascem do botão ou do ponto que a pessoa tocou, não do centro da tela.
- [ ] `transform-origin` aponta pro gatilho. Era uma linha de complemento na regra 14; agora é regra.
- ❌ Falha típica: menu que abre a partir do meio da caixa, sem relação com o botão clicado.

**44. Morph: o botão vira o próprio carregamento [vídeo D]**
- [ ] Ao clicar em ações que demoram (reservar, pagar, enviar), o próprio botão encolhe e vira o spinner, e depois vira o check.
- [ ] O botão fica desabilitado enquanto carrega, pra não clicar duas vezes. [complemento]
- Conversa com as regras 1 (pulso) e 10 (Doherty).
- ❌ Falha típica: botão que só troca o texto por um spinner dentro, do mesmo tamanho.

**46. Ilusão de trabalho: mostre o trabalho durante a espera [vídeo D]**
- [ ] Esperas longas e inevitáveis (busca em várias fontes, IA gerando, processamento) mostram as etapas reais acontecendo ("consultando Azul, Gol, LATAM...").
- [ ] As etapas mostradas são verdadeiras. Nunca atrase de propósito algo que já ficou pronto só pra parecer trabalho. [complemento]
- Não briga com a regra 10: Doherty vale pra resposta imediata; a ilusão de trabalho vale quando a espera é longa por natureza.
- ❌ Falha típica: "Buscando..." com um spinner por 8 segundos.

**47. Skeleton screens: mostre o formato, não um spinner [vídeo D]**
- [ ] Carregamento de página ou bloco inteiro mostra o esqueleto do layout final (blocos cinza no lugar de capas, títulos e listas).
- [ ] O esqueleto bate com o layout real, pra nada pular quando o conteúdo chega (sem CLS). [complemento]
- [ ] Spinner fica só pra ações pontuais curtas. [complemento]
- Era uma linha de complemento na regra 10; agora é regra.
- ❌ Falha típica: tela preta com um spinner no meio enquanto a home carrega.

#### B6. Gestos e atenção [vídeo D]

**45. Scroll snap: o carrossel para num item inteiro [vídeo D]**
- [ ] Carrosséis e listas horizontais encaixam num card inteiro depois do arraste, nunca param no meio de dois.
- [ ] O indicador de posição (1/5, bolinhas) acompanha o encaixe. [complemento]
- ❌ Falha típica: carrossel que para com metade de uma foto e metade da outra.

**48. Cegueira de mudança: leve o olho até a mudança [vídeo D]**
- [ ] Quando uma ação muda algo longe do ponto de toque (carrinho, favoritos, notificações), um elemento viaja até lá ou o destino reage de forma visível.
- [ ] O contador do destino dá um pulso ao mudar (regra 1). [complemento]
- Conversa com a regra 18 (o item voa em arco).
- ❌ Falha típica: "+" no lanche e o carrinho no canto muda de 0 pra 1 em silêncio.

**49. Movimento interrompível: dá pra mudar de ideia no meio [vídeo D]**
- [ ] Um toque ou gesto no meio de uma animação reverte ou redireciona a animação, sem esperar ela terminar.
- [ ] Nenhuma animação trava a interface até acabar. Era uma linha de complemento em B4; agora é regra.
- ❌ Falha típica: folha de compartilhar que termina de abrir mesmo depois de a pessoa tocar pra fechar.

**50. Fling: um peteleco rápido fecha [vídeo D]**
- [ ] Gavetas, folhas e modais arrastáveis fecham com um gesto rápido mesmo que curto; a decisão leva em conta a velocidade, não só a distância.
- [ ] Sempre existe também um jeito visível de fechar (botão, toque fora), pra quem não usa gesto. [complemento]
- ❌ Falha típica: painel de comentários que só fecha se arrastar até lá embaixo.

#### B4. Movimento em geral [complemento]
- [ ] Respeita `prefers-reduced-motion`: com a opção ligada, troca movimento por fade curto ou nada. Vale pra todas as regras de B.
- [ ] Animação nunca bloqueia a próxima ação (ver regra 49).
- [ ] Animar só `transform` e `opacity` sempre que der, pra não travar a rolagem.

### C. Foco e hierarquia

**6. Encenar o foco [vídeo A]**
- [ ] Quando abre modal, drawer ou menu, o fundo recua: escurece (overlay) e/ou desfoca.
- [ ] Só um elemento grita por vez na tela. Se tudo é destaque, nada é.
- [ ] Modal prende o foco do teclado, fecha com Esc e devolve o foco ao elemento que abriu. [complemento]
- ❌ Falha típica: modal branco em cima de cards coloridos sem overlay.

### D. Leis de interação

**8. Lei de Fitts: alvos grandes e perto [vídeo A, também no vídeo D]**
- [ ] A ação principal é um botão grande e perto de onde a atenção já está, não um "×" minúsculo no canto.
- [ ] Alvos de toque com pelo menos 44x44 px (Apple) ou 48x48 dp (Material); nunca abaixo de 24x24 px (WCAG 2.2, critério 2.5.8). [complemento]
- [ ] Ações frequentes ficam na zona do polegar no celular. [complemento]
- [ ] Espaço suficiente entre alvos vizinhos pra não clicar errado. [complemento]
- ❌ Falha típica: modal que só fecha num × de 16 px no canto superior.

**9. Lei de Hick: menos opções, decisão mais rápida [vídeo A]**
- [ ] Menus mostram só as opções mais usadas (o vídeo vai de 8 pra 3). O resto fica em "Mais" ou em outro lugar.
- [ ] Opções longas agrupadas por seção e com separador. [complemento]
- [ ] Ação destrutiva (Excluir) separada das outras e com cor própria (é a regra 25, Von Restorff, aplicada). [complemento]
- [ ] Uma ação principal por tela; as secundárias com peso visual menor. [complemento]
- Ver também as regras 29 (revelação progressiva), 30 (Pareto) e 28 (carga cognitiva).
- ❌ Falha típica: menu de contexto com 8 itens no mesmo peso.

### F. Psicologia e Gestalt [vídeo C]

Leis de como as pessoas agrupam, lembram, decidem e se motivam. Valem até pra print estático: aqui a seção inteira se aplica mesmo sem ver a tela em uso.

#### F1. Agrupamento e leitura visual

**21. Proximidade: o que está perto vira grupo [vídeo C]**
- [ ] Campos e itens relacionados ficam mais perto entre si do que dos outros grupos (ex.: contato junto, endereço junto).
- [ ] O espaço entre grupos é visivelmente maior que o espaço dentro do grupo, algo como 2x ou mais. [complemento]
- ❌ Falha típica: formulário com todos os campos no mesmo espaçamento.

**51. Escala de espaçamento: perto dentro do grupo, longe entre grupos [print E]**
Toda distância vertical sai de uma escala de múltiplos de 4 e de duas famílias: **apertada (4 a 8 px)** dentro de um mesmo grupo e **larga (20 a 24 px)** entre grupos. A distância diz o que pertence a quê antes de a pessoa ler (é a regra 21 com números).

| Entre | Distância | Por quê |
|---|---|---|
| Título e subtítulo | 8 px | são a mesma frase de abertura |
| Cabeçalho e o primeiro bloco | 24 px | troca de assunto |
| Rótulo e campo | 8 px | o rótulo é do campo |
| Campo e texto de ajuda ou erro | 4 px | o mais perto de todos: o texto é parte do campo |
| Um campo (com ajuda) e o próximo rótulo | 20 px | campos são irmãos, não um só bloco |
| Último campo e o botão principal | 20 px | o botão fecha o grupo do formulário |
| Botão principal, divisor "ou" e a outra forma de entrar | 24 px de cada lado | são caminhos diferentes |
| Botões do mesmo tipo empilhados (Google, Microsoft) | 8 px | são opções da mesma escolha |

- [ ] Nenhum formulário usa o mesmo espaçamento entre tudo (um `gap` só no container é o sinal).
- [ ] Texto de ajuda e de erro fica a 4 px do campo, colado nele, e não solto como mais um item da pilha.
- [ ] Espaço vazio reservado para um erro que ainda não existe não conta como respiro: se ele deixa o campo longe do botão, a escala quebra. O erro que só aparece depois de um toque pode empurrar o botão (o CLS ignora mudanças até 500 ms depois de uma ação da pessoa); o que aparece sozinho, sem ação, precisa de espaço reservado. [complemento]
- [ ] Os valores ficam na escala de 4 (4, 8, 12, 16, 20, 24, 32...); 6, 10 e 14 px soltos indicam que não há escala. [complemento]
- [ ] Em código, a escala vira variável (`--esp-1: 4px` ... ) e o container usa `gap` por grupo, não `margin` avulsa. [complemento]
- Conversa com as regras 21 (proximidade), 22 (região comum) e 28 (carga cognitiva).
- ❌ Falha típica: formulário com `gap: 16px` entre título, rótulo, campo, erro e botão, tudo igual.

**52. Alinhamento: uma borda por coluna, cada coisa no lado certo [complemento]**
| Alinhamento | Para quê | Por quê |
|---|---|---|
| À esquerda | Tudo que se lê em linhas ou se percorre: formulário, parágrafo, lista, menu, rótulo | O olho volta sempre à mesma borda, e a borda única amarra o grupo (continuidade, parente da regra 21) |
| Centralizado | Coisa curta e isolada: o cartão na página, título solto, estado vazio, tela de sucesso, texto dentro de botão | Uma peça só; texto de 2 linhas ou mais centralizado faz o olho caçar o começo de cada linha |
| À direita | Números de tabela (com `tabular-nums`), valores, horário no fim da linha, ações no rodapé de diálogo | Número se compara pela unidade; ação de seguir mora no fim da leitura |

- [ ] Dentro de um grupo, nenhum elemento troca de alinhamento (título centralizado sobre formulário à esquerda quebra o bloco).
- [ ] Alinhamento ótico: logos, ícones e letras com respiro dentro do desenho são puxados até a borda que o texto usa. Meça a margem interna do SVG (`viewBox` x desenho) e compense com margem negativa.
- [ ] Texto corrido com 45 a 75 caracteres por linha.
- [ ] Nenhuma palavra sozinha na última linha de título ou parágrafo curto (`text-wrap: pretty` no parágrafo, `balance` no título).
- [ ] Tamanhos de fonte numa escala de razão fixa (por volta de 1,2 a 1,25); espaço na escala da regra 51.
- ❌ Falha típica: logo começando 4 px depois do título e do campo, porque o SVG tem margem interna.

**22. Região comum: o que está na mesma caixa vira grupo [vídeo C]**
- [ ] Controles relacionados dividem um fundo, card ou borda (ex.: B I U S num bloco, alinhamentos em outro).
- [ ] Não há caixas dentro de caixas sem motivo: cada moldura separa um grupo de verdade. [complemento]
- ❌ Falha típica: barra de ferramentas com 7 ícones soltos no mesmo nível.

**23. Conexão uniforme: o que está ligado por linha parece relacionado [vídeo C]**
- [ ] Etapas em sequência (rastreio, onboarding, checkout) aparecem ligadas por linha ou trilho, com a parte concluída preenchida.
- ❌ Falha típica: "Pedido, Embalado, Enviado, Entregue" como bolinhas soltas.

**24. Similaridade: o que parece igual deve funcionar igual [vídeo C]**
- [ ] Ações do mesmo nível usam o mesmo estilo (forma, cor, tamanho).
- [ ] Um estilo diferente sempre significa uma função ou importância diferente, nunca é só enfeite.
- Como conversa com a regra 25: igual pro que tem o mesmo peso, diferente só pro que você quer destacar.
- ❌ Falha típica: Editar azul, Compartilhar em pílula, Copiar como link e Arquivar cinza, lado a lado.

**25. Von Restorff: o diferente é o que se nota [vídeo C, também no vídeo D]**
- [ ] Numa série de opções parecidas, a recomendada ou principal tem destaque claro (cor, tamanho, selo).
- [ ] Só uma coisa por grupo ganha esse destaque (ver regra 6). [complemento]
- [ ] O destaque não depende só de cor, pra funcionar pra quem não distingue cores (WCAG 1.4.1). [complemento]
- ❌ Falha típica: tabela de planos com os 3 cartões idênticos.

**26. Prägnanz: formas simples são lidas mais rápido [vídeo C]**
- [ ] Gráficos e ícones usam a forma mais simples que comunica: nada de 3D, brilho ou fatia explodida decorativa.
- [ ] Gráfico de pizza ou rosca com no máximo uns 4 ou 5 pedaços; mais que isso vira barra. [complemento]
- ❌ Falha típica: pizza 3D colorida em dashboard.

**27. Posição serial: o primeiro e o último são os mais lembrados [vídeo C]**
- [ ] Os itens mais importantes de menus, listas e navegação ficam no começo ou no fim, não no meio.
- ❌ Falha típica: "Upgrade" escondido no meio do menu lateral.

#### F2. Carga, escolha e esforço

**28. Carga cognitiva: corte o esforço que não ajuda [vídeo C]**
- [ ] A tela não obriga a pessoa a guardar informação de um lugar pra usar em outro (ex.: legenda separada do gráfico, código de um passo pro outro).
- [ ] Rótulos ficam junto do que descrevem (rótulo direto na linha do gráfico, label colado no campo).
- Conversa com as regras 6 (foco) e 9 (Hick).
- ❌ Falha típica: gráfico de 3 linhas com legenda embaixo, obrigando a ir e voltar com o olho.

**29. Revelação progressiva: o básico primeiro, o resto quando pedirem [vídeo C]**
- [ ] Formulários e configurações mostram só os campos essenciais; os avançados ficam atrás de "Mais opções".
- [ ] Nada obrigatório fica escondido. [complemento]
- Reforça a regra 9 (Hick).
- ❌ Falha típica: "Novo evento" com 7 campos abertos quando a maioria só quer data e hora.

**30. Pareto: dê mais peso aos 20% mais usados [vídeo C]**
- [ ] As funções mais usadas (se houver dado de uso, confira) ganham mais tamanho e destaque; as raras ficam menores ou num menu.
- Reforça as regras 7 e 9.
- ❌ Falha típica: 10 ferramentas do mesmo tamanho quando 2 respondem por 80% do uso.

**31. Navalha de Occam: se dois caminhos funcionam, fique com o de menos partes [vídeo C]**
- [ ] Cada elemento da tela tem um trabalho. Selos, checks, botões secundários e prova social que não mudam a decisão saem.
- [ ] Hero de landing page tem uma promessa, uma linha de apoio e uma ação principal. [complemento]
- ❌ Falha típica: hero com selo "Novo com IA", título em degradê, 3 checks, 2 botões e logos de clientes.

**32. Tesler: a complexidade que sobra fica com o app, não com a pessoa [vídeo C]**
- [ ] O que o sistema consegue descobrir sozinho já vem preenchido: fuso, idioma, moeda, país, CEP → endereço.
- [ ] A pessoa só confirma ou corrige, não procura numa lista longa.
- ❌ Falha típica: dropdown de fuso horário com centenas de opções começando em UTC-12.

**33. Reconhecer em vez de lembrar [vídeo C]**
- [ ] Buscas, filtros e campos mostram recentes, sugestões ou opções visíveis antes da pessoa digitar.
- [ ] A pessoa nunca precisa lembrar um código, nome exato ou caminho que o sistema poderia mostrar. [complemento]
- ❌ Falha típica: campo de busca vazio só com "Digite pra buscar".

**34. Efeito padrão: a maioria fica com o que vem marcado [vídeo C]**
- [ ] Quando há uma escolha, a opção mais comum e melhor pra pessoa já vem selecionada, e o botão de seguir já está ativo.
- [ ] O padrão nunca é a opção mais cara, um seguro extra ou um aceite de marketing. Isso é padrão obscuro (dark pattern). [complemento]
- ❌ Falha típica: frete sem nada marcado e botão "Continuar" desabilitado.

**35. Parkinson: faça a tarefa mais rápida do que a pessoa espera [vídeo C]**
- [ ] Passos repetitivos são cortados ou automatizados: preencher código de SMS sozinho (`autocomplete="one-time-code"`), colar o código inteiro de uma vez, avançar de campo sozinho.
- [ ] Use os `autocomplete` certos em nome, e-mail, endereço e cartão. [complemento]
- ❌ Falha típica: código de 6 dígitos que só aceita digitar um por um.

#### F3. Motivação e memória da experiência

**36. Estética e usabilidade: bonito parece mais fácil [vídeo C]**
- [ ] A tela tem acabamento coerente: tipografia limpa, hierarquia clara, espaçamento consistente, um botão principal com destaque.
- [ ] Ao revisar, não deixe a beleza esconder problema: passe as outras regras mesmo numa tela bonita. [complemento]
- ❌ Falha típica: card com fonte padrão serifada, sem respiro e botão cinza genérico.

**37. Zeigarnik: mostre o que falta terminar [vídeo C]**
- [ ] Fluxos de várias etapas (cadastro, configuração, onboarding) mostram o que já foi feito e o que falta (ex.: "3 de 5").
- ❌ Falha típica: checklist de configuração sem nenhum item marcado nem contador.

**38. Gradiente de meta: perto da meta, a pessoa acelera [vídeo C]**
- [ ] Programas de fidelidade, metas e barras de progresso mostram quanto falta, em termos concretos ("falta 1 pro café grátis").
- [ ] Quando der, a pessoa já começa com algum progresso (ex.: primeiro passo concluído no cadastro). [complemento]
- ❌ Falha típica: "Compre 10, ganhe 1" sem mostrar quantos já tem.

**39. Paradoxo do usuário ativo: ensine no contexto [vídeo C]**
- [ ] Nada de tour de vários passos bloqueando a tela antes da pessoa usar.
- [ ] Ajuda aparece no lugar e na hora em que a pessoa precisa: dica curta junto do botão, estado vazio que explica o próximo passo.
- ❌ Falha típica: modal "Tour rápido, passo 1 de 5" cobrindo uma tela que estava vazia.

**40. Pico e fim: capriche no grande momento e no final [vídeo C, também no vídeo D]**
- [ ] O momento principal do fluxo (pagamento, envio, conclusão de cadastro) tem confirmação clara e generosa: ícone grande, valor, destinatário, próximo passo.
- [ ] O fim do fluxo deixa a pessoa num lugar útil, nunca numa tela morta. [complemento]
- Reforça a regra 1 e é a exceção da regra 20: aqui um pouco de celebração cabe.
- ❌ Falha típica: "Pagamento concluído" em texto miúdo com um link "Fechar".

### E. Base que sustenta tudo [complemento]

- [ ] Contraste de texto de pelo menos 4,5:1 (3:1 pra texto grande e ícones).
- [ ] Todo elemento clicável tem estado de hover, foco visível e pressionado.
- [ ] Estados vazio, carregando e erro existem e explicam o que fazer.
- [ ] Mensagens de erro dizem o que aconteceu e como resolver, perto do campo.

## Referência rápida de números

| O quê | Valor | Fonte |
|---|---|---|
| Resposta a um toque | < 400 ms (ideal < 100 ms) | vídeo A + complemento |
| Escalonamento de lista | ~50 ms entre itens | vídeo B |
| Dropdown / menu abrindo | 150 a 250 ms | vídeo B |
| Saída x entrada | saída ~30% mais rápida | vídeo B |
| Escala inicial de popover | 0.95 | vídeo B |
| Pulso de sucesso | ~1 → 1,05 → 1 | complemento |
| Alvo de toque | ≥ 44x44 px (mínimo absoluto 24x24) | complemento |
| Opções num menu | o vídeo corta de 8 pra 3 | vídeo A |
| Espaço entre grupos x dentro do grupo | 2x ou mais | complemento sobre o vídeo C |
| Escala de espaçamento | apertado 4 a 8 px no grupo; largo 20 a 24 px entre grupos; ajuda e erro a 4 px do campo | print E |
| Alinhamento | esquerda para ler, centro para peça curta isolada, direita para número | complemento |
| Largura da linha de texto | 45 a 75 caracteres | complemento |
| Pedaços num gráfico de pizza ou rosca | até 4 ou 5 | complemento sobre o vídeo C |
| Funções que levam a maior parte do uso | ~20% levam ~80% | vídeo C |
| Tremida de erro | ~300 a 400 ms | complemento sobre o vídeo D |
| Tempo pra acertar o play (exemplo) | 1,22 s pequeno e longe x 0,70 s grande e perto | vídeo D, só ilustração |

## Antes e depois visual (obrigatório quando você aplica correções)

Toda vez que a revisão vira mudança de código, entregue uma página HTML que mostre cada componente mudado lado a lado: **Antes** à esquerda, **Depois** à direita. Regra fixa pedida pelo Zé: ele precisa visualizar o que mudou.

**Onde salvar:** no projeto revisado, em `docs/ui-ux/antes-depois-<assunto>.html`, fora da pasta publicada. Abra no navegador do app (painel de navegador) e confira antes de entregar.

**Como montar** (modelo pronto em `exemplo-antes-depois.html`, nesta pasta):
- Uma seção por componente mudado, com: nome do componente, a regra (número e nome), onde fica (tela e arquivo) e uma frase do porquê.
- Duas caixas lado a lado com o componente **funcionando**, não print: "Antes" roda o CSS e o JS de antes (tire do `git diff` ou do `git show <commit>~1`), "Depois" roda o código de agora. Copie os tokens de cor e as regras de verdade do projeto, para a demo ter a cara da interface.
- Embaixo de cada caixa, uma linha dizendo o que se vê, e um botão **Repetir**. As demos rodam sozinhas uma vez ao abrir.
- Um botão **Câmera lenta (4x)** no topo, que multiplica as durações (variável CSS `--lento` nas durações e no `setTimeout`), porque movimento de 150 a 300 ms passa despercebido.
- Mudança de comportamento (ex.: clique no meio da animação) vira roteiro automático com um placar que narra os passos e mostra o resultado.
- Mudança de gesto (scroll snap, arraste) vira área que a pessoa mesma arrasta, com a instrução escrita.
- Mudança estática (cor, espaço, texto, hierarquia) pode ser print real das duas versões, lado a lado, com a mesma largura.
- Sem dependência externa: um arquivo só, CSS e JS dentro, abre direto do disco.

**Antes de entregar:** abra a página, confira que as demos rodam, que o "Antes" mostra mesmo o problema e o "Depois" a correção, e que não há rolagem lateral. Mande o caminho do arquivo e um print.

## Como reportar

Comece pelo veredito em uma linha, depois a compatibilidade, o quadro e as correções.

```
Veredito: <uma frase: o que mais atrapalha e o ganho de corrigir>

Ambiente: <plataforma, stack, libs de animação, navegadores alvo, reduced-motion sim/não>
Compatibilidade dos efeitos:
- ✅ Aplica direto: <regras>
- 🔧 Com adaptação: <regra: o que falta ou o fallback>
- ⛔ Fica de fora: <regra: por quê>

| #  | Critério | Status | Evidência (onde e o que vi) | Correção sugerida | Impacto |
|----|----------|--------|-----------------------------|-------------------|---------|
| 8  | Fitts    | ❌     | Modal de boas-vindas só fecha no × de 16 px | Botão "Entendi" largo perto do texto | Alto |
| 10 | Doherty  | ⚠️     | Like espera ~900 ms com spinner | UI otimista + desfazer se falhar | Alto |
| 12 | Dropdown | ❌     | "Ordenar por" abre em 600 ms (transition: 0.6s) | Baixar pra 200 ms, ease-out | Médio |
| 1  | Pulso    | ✅     | Salvar mostra check animado | ... | ... |

Top 3 pra fazer primeiro:
1. ...
2. ...
3. ...

Não avaliado: <o que ficou de fora e por quê, por exemplo "sem acesso ao fluxo logado">

Antes e depois: <caminho da página, quando houve correção aplicada>
```

Regras do relatório:
- Nunca recomende um efeito sem passar pela auditoria de compatibilidade.
- Toda falha com evidência concreta. Sem evidência, é palpite: diga que é palpite.
- Diga de qual vídeo a regra veio, ou se é complemento, quando a pessoa perguntar.
- Se a interface for estática (print), toda a seção B fica ➖ e você avisa que precisaria ver em uso. As seções C a F dá pra avaliar no print.
- Priorize o que trava a tarefa antes do que só deixa mais bonito.
