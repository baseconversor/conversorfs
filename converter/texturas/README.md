# Motor de conversão de texturas → FS20 (PNG / AST)

Use `dist/conversor-fs20.html` (interface em arquivo único; o decodificador ASTC é carregado sob demanda pela internet). Linha de comando (Node 22+):

    node cli.js mod.zip                       # → mod_FS20.zip em PNG
    node cli.js mod.zip --format ast --max 2048
    node cli.js textura.dds -o saida --format ast --block 6x6

## Arquitetura
| arquivo | função |
|---|---|
| src/dds.js | cabeçalho clássico e DX10, mips, faces/camadas, BC1–BC5 (incluindo variantes signed), formatos descomprimidos compatíveis |
| src/bptc.js | BC6H/BC6HS e BC7 |
| src/astc.js | codificador ASTC LDR 4x4/5x5/6x6/8x8 e contêiner .ast |\n| decoder ASTC | leitura .ast/.astc via WebAssembly, carregado sob demanda do jsDelivr |
| src/image.js | tipo pelo nome, redimensionamento, Z do normal map, PNG (ler/gravar) |
| src/pipeline.js | 1 textura → saída(s) |
| src/mod.js | ZIP do mod e referências em .i3d/.xml/.lua |
| src/ui.html + build.js | interface e Web Workers; `node build.js` gera o HTML |

## Regras de conversão
- Canais preservados como estão (vmask, specular etc. não são remapeados).
- BC5: azul reconstruído em normal maps. Alpha premultiplicado (DXT2/4) é desfeito.
- HDR (BC6H/float) é recortado para 8 bits sRGB.
- Ícones (store_*, icon_*) não são reduzidos pelo tamanho máximo.
- Bloco automático: 6x6 para diffuse, emissive, specular, height; 4x4 para o resto.
- Textura que falha é mantida como estava e a referência não muda.
- Volume: só a primeira fatia. Cubemap/array: um arquivo por face, original mantido.

## Limites
- **.ast/.astc** = contêiner ASTC padrão (magic 13 AB A1 5C). Entrada AST/ASTC é decodificada via WebAssembly e requer internet para carregar o módulo na primeira utilização.
- O contêiner guarda um nível só; mipmaps saem como arquivos `_mipN` (opcional).
- Não lê JPG, ZIP64 nem ZIP com senha. O suporte a DDS cobre os formatos de blocos BC1–BC7 (incluindo variantes signed, sRGB e aliases legados) e os formatos descomprimidos listados no código; não significa todos os DXGI_FORMAT existentes.

## Testes
    python3 test/dds.test.py     # decodificadores x Pillow (blocos aleatórios)
    node test/bc6h.test.js       # BC6H x GPU (Chromium/WebGPU)
    node test/astc.test.js       # ASTC decodificado na GPU, com PSNR
    node test/png.test.js        # PNG, cubemap, desempenho
    node test/ui.test.js mod.zip pasta_saida
