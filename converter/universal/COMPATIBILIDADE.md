# Relatório de compatibilidade

## O que se preserva
Posições, normais, tangentes, UV1–4, cores, índices, subsets e densidade UV, pesos e índices de skin,
colisões, nomes, shapeId e semente. Em malhas não reposicionadas, os blocos são iguais byte a byte.

## O que se perde ou muda
| recurso | efeito |
|---|---|
| Nomes de slot de material (v10) | não existem na v7; salvos em `<arquivo>.slots.json`. Se os XML do mod usam `materialSlotName`, precisam ser adaptados à parte |
| Malhas estáticas com `noBindPose` | só o bit é removido; geometria idêntica |
| Malhas mescladas `noBindPose` | vértices recalculados (precisão float32); exige o `.i3d` |
| Esfera dessas malhas | mantida se servir aos vértices movidos; senão recalculada |

## O que bloqueia o arquivo inteiro
- versão diferente de 10 (inclui a 9);
- compressão de vértices diferente de zero (formato desconhecido);
- malha local sem `.i3d`, ou `.i3d` que não corresponde (desvio > 1 m e > 25% do raio);
- tipo de entidade desconhecido (leitores públicos citam 4 e 5 em árvores);
- spline com atributos por ponto;
- qualquer byte não reconhecido.

## Avisos (converte, mas confira)
- `0x40000000` (24 ocorrências nas amostras);
- peças movidas fora da esfera gravada em pouca distância;
- colisão em malha reposicionada; spline; canal genérico (sem amostra).

## Resultado nas amostras reais (mods públicos no GitHub)
| repositório | versão | arquivos | malhas | reposicionadas |
|---|---|---|---|---|
| Williwillswisse/AD_xCrossing | 10 | 4 | 16 | 0 |
| FSGModding/FS25_BlankMap_4x | 10 | 1 | 5 | 0 |
| Cobra-Modding/FS25_RealTireWear | 10 | 2 | 2 | 0 |
| DTM-Mods/FS25_PX150XL | 10 | 15 (1 bloqueado) | 1027 | 15 |
| DTM-Mods/FS25_ProEdition_BoxTruck | 10 | 16 | 1320 | 24 |
| rich-27/FS25_GlobalTransportPallet | 7 (gabarito) | 4 | 98 | — |
| Courseplay, AutoDrive, UniversalAutoload, johnwayne1930 (2), TerraFarm, manureSystem | 7 (gabarito) | 29 | 191 | — |

Nota: o arquivo bloqueado é `pose_encoded.obj.i3d.shapes`, cujo `.i3d` não corresponde. Outros arquivos do
mesmo mod geram aviso de desvio (até 0,41 m em `headerHD50F`): a posição dessas peças deve ser vista no editor.
