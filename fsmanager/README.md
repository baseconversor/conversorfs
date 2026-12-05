# FS MOD MANAGER 0.2

Editor web de mods do Farming Simulator 20. Sem framework, sem instalação.

## Testar no navegador
- Celular: abra `dist/fs-mod-manager.html` no Chrome.
- Publicar: envie a pasta para uma hospedagem estática com HTTPS.
- Depois de editar o código: `python3 build.py`.
- Testes: `python3 tests/e2e.py` (regressão 0.1) e `python3 tests/e2e_v02.py` (0.2). Precisam de Python + Playwright.

## Estrutura
- js/core: zip, xml, i3d, mod-scanner, package, wheelxml, dependency, vehicle, compatibility,
  wheel-manager, wheelxml-swap, library, backup, export
- js/services: supabase-service
- js/ui: dom, view-mods, view-library, view-wheels, view-xmlswap, view-vehicle, view-editors, view-export, app

## Novo na 0.2
- Troca por XML de roda (`<wheel><default>` + `<configurations><configuration id>`), por lado e configuração.
- `$data/shared/wheels/...` resolvido na biblioteca; arquivos copiados para o mod com caminhos ajustados.
- Identificação das rodas do veículo: XML de roda, I3D direto, geometria interna.
- Árvore de dependências XML → I3D → SHAPES → texturas.
- Inventário (JSON) da geometria incorporada no I3D principal. Não substitui.
- Biblioteca: busca geral, filtros de pasta/aro/tipo, medida lida do nome, detalhes, favoritas e
  categorias pessoais (salvas só no navegador).

## Quando a troca por XML é bloqueada
Dependência ausente ou não verificável; maiúsculas/minúsculas; textura com outra extensão (sem aceite);
nó inexistente para o lado; veículo que sobrepõe tire/outerRim/innerRim/additional; raio diferente em mais
de 10% ou desconhecido (sem confirmação); XML fora da estrutura suportada (inclui configurações aninhadas).

## Validação
Tudo foi testado com arquivos SINTÉTICOS e Supabase simulado. O formato do XML de roda segue a documentação
GDN do FS19; não foi confirmado em mod ou roda reais, nem no FS20, nem em um aparelho Android.

## Não implementado
Substituição de geometria incorporada; leitura/gravação de .i3d.shapes; visualização 3D; conversão de
texturas; ajuste de cubos, bitola e para-lamas; imagens das rodas.

## Supabase (projeto ConversorFS)
Bucket privado `biblioteca-rodas`, pasta `data/shared/wheels`, somente leitura. O acesso é feito pela
Edge Function `fsmm-wheel-library`, que exige sessão válida do Supabase Auth e emite links temporários.
Não aplique política de leitura direta no Storage para esta integração. A chave `service_role` fica
somente nos secrets do servidor; o HTML usa apenas a chave pública.

## Limites do navegador / Android
Sem acesso livre às pastas do jogo; mods grandes podem esgotar a memória; o backup some se os dados do
navegador forem limpos. Guarde sempre o ZIP original.
