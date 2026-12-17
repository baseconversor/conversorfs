# SHAPES 10 (FS25) × SHAPES 7 (FS22)

Base: estrutura v7 de [Donkie/I3DShapesTool](https://github.com/Donkie/I3DShapesTool) (MIT), os dois campos novos
da v10 descritos por leitores públicos de FS25, e conferência própria em 38 arquivos v10 (2370 malhas) e
33 arquivos v7 (289 malhas). "Conferido" = o modelo consome todos os bytes de todas as amostras.
A GIANTS não publica a especificação.

## Contêiner (igual nas duas)
| bytes | conteúdo |
|---|---|
| 0 | versão (`0x0A` ou `0x07`) |
| 1 | 0 |
| 2 | semente da cifra |
| 3 | 0 |

Depois, cifrado em blocos de 64 bytes: `int32 quantidade`; para cada entidade `int32 tipo`, `int32 tamanho`,
`tamanho` bytes. Cada uma dessas leituras começa em um bloco novo do fluxo de chave.
Tipo 1 = malha; 2 e 6 = spline. Tudo little-endian.

## Malha (tipo 1)
Alinhamentos são relativos ao início da entidade.

| # | campo | v7 | v10 |
|---|---|---|---|
| 1 | `u32` tamanho do nome, nome, alinhar 4, `u32` shapeId | sim | sim |
| 2 | esfera envolvente: 4 `f32` (centro, raio) | sim | sim |
| 3 | `u32` cantos, subsets, vértices, opções | sim | sim |
| 4 | **`f32` compressão de vértices** | — | **novo** (0 nas 2370 amostras) |
| 5 | por subset: 4 `u32` + 1 `f32` de densidade por canal UV | sim | sim |
| 6 | **por subset: `u16` + nome do slot de material, alinhar 2; depois alinhar 4** | — | **novo** |
| 7 | índices (`u16`, ou `u32` se vértices > 65536), alinhar 4 | sim | sim |
| 8 | posições 3f; normais 3f; tangentes 4f; UV1–4 2f; cor 4f | sim | sim |
| 9 | pesos 4f (se não for índice único); índices de osso 4 ou 1 `u8`; genérico 1f | sim | sim |
| 10 | `u32` anexos; por anexo: `u32` tipo, [3f se tipo&4], `u32` tamanho, dados | sim | sim |

Opções: `1` normais, `2/4/8/16` UV1–4, `32` cor, `64` skin, `128` tangentes, `256` um índice por vértice, `512` genérico.

### Anexos (colisão): iguais nas duas
- tipo 1, começa com `74 6D 03 00` ("tm" 3): visto em v7 e v10.
- tipo 2, começa com `63 6D 04 00` ("cm" 4): visto em v7 e v10.

Copiados sem alteração.

### Bits altos das opções
| bit | v7 | v10 | tratamento |
|---|---|---|---|
| `0x01000000` | visto | visto | mantido |
| `0x02000000` | visto | não visto | mantido |
| `0x40000000` | não visto | visto (junto de `0x80000000`) | mantido, com aviso; significado desconhecido |
| `0x80000000` | não visto | visto | **sem skin (0x40 ausente): só o bit é removido, vértices intactos. Skin de um índice (MergeGroup): vértices reposicionados e bit removido. Skin de 4 pesos: bloqueado** |

## A diferença que não é de layout: espaço dos vértices em malhas mescladas
**Correção (Volvo FH16):** `noBindPose` também aparece em malhas estáticas (ex.: `0x80000083` = noBindPose+normais+UV1+tangentes, sem skin). Sem skin não existe índice de osso nem matriz a aplicar, então os vértices já estão no espaço do próprio nó; o conversor confere isso pela esfera gravada (abraça os vértices como estão) e só limpa o bit. Se a esfera não bater, bloqueia.

Com `0x80000000` em malha com skin (chamado `noBindPose` pelo
[importador Blender de FS25](https://github.com/nadine-brinkmann/blender-i3d-importer)), cada peça fica no
espaço **local** do seu nó. Na v7 todas ficam no espaço da **malha raiz**. Conferido nas amostras:
- v10: os centros das peças ficam junto da origem, embora os nós estejam em lugares diferentes;
- v7 (mod manureSystem): os centros ficam junto da posição de cada nó.

Conversão, com o `.i3d`: `v' = inversa(mundo_da_malha) × mundo(skinBindNodeIds[índice]) × v`.
Normais usam a inversa transposta, tangentes a parte linear; peça espelhada tem a ordem dos triângulos invertida.
Rotação do `.i3d`: graus, aplicada X, Y, Z.

Prova independente: a esfera gravada nessas malhas está no espaço da raiz. No BoxTruck o centro dos vértices
movidos coincide com ela (erro 0,000), exceto em uma malha (0,024 m).

## Splines
v7: nome, id, `u32` flags, `u32` pontos, pontos 3f. v10: mais um `u32` no fim.
**Nenhuma amostra real contém spline**: este trecho vem só dos leitores públicos.
