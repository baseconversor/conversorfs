# Validação no GIANTS Editor 9 (FS22) — PENDENTE

Nenhum arquivo convertido foi aberto no GIANTS Editor nem no jogo: o ambiente de desenvolvimento não tem Windows.
Os testes provam que o arquivo segue a estrutura v7 observada, não que o editor o aceita.

1. Copie a pasta do mod. Converta: `node cli.js <pasta> -o <pasta_v7>` e copie os `.shapes` de `<pasta_v7>`
   sobre os da cópia (ou use a página com o ZIP do mod).
2. Abra o `.i3d` no GIANTS Editor 9 com o console visível (`log.txt`).
3. Confira, nesta ordem:
   - [ ] abre sem erro de shapes (versão, "corrupt", índice fora do intervalo);
   - [ ] malha simples: forma, UV, normais, materiais por subset;
   - [ ] malha mesclada: cada peça no lugar e girando em torno do próprio nó;
   - [ ] malha com `0x40000000` (ver relatório): aparece e não some com a distância;
   - [ ] colisões (Debug → collision);
   - [ ] salvar no GE9 e reabrir.
4. Em caso de erro, envie o `log.txt`, o relatório e o `.shapes` + `.i3d` originais.

O `.i3d` e os XML de um mod FS25 podem ter recursos que o FS22 não conhece (materiais, shaders). Erros desse tipo
não vêm do `.shapes`; este módulo não altera XML.
