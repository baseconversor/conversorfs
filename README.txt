FS MOD CONVERT — primeira etapa de integração do motor

Arquivos:
- index.html: interface mobile e processamento de PNG/JPG/JPEG.
- astc-wrapper.cpp: ponte C++ para o compressor ASTC oficial.
- .github/workflows/build-wasm.yml: compila astc-engine.js e astc-engine.wasm usando GitHub Actions.

COMO PUBLICAR
1. Envie o conteúdo desta pasta para a raiz de um repositório GitHub chamado FS-MOD-CONVERT.
2. Abra a aba Actions do repositório.
3. Se necessário, habilite Actions e permissão de escrita para Actions em Settings > Actions > General > Workflow permissions.
4. Execute “Build ASTC WebAssembly” em Run workflow ou faça um push na branch main.
5. Quando o workflow terminar sem erros, os arquivos astc-engine.js e astc-engine.wasm serão adicionados à raiz.
6. Publique a raiz no GitHub Pages.

LIMITAÇÕES DESTA ETAPA
- Esta versão processa PNG/JPG/JPEG. DDS, arquivos ZIP de mods, camadas DDS/arrays, regras especiais de nomes e flip ainda precisam ser implementados.
- A estrutura AST foi reproduzida a partir do AstConverter.java decompilado; a compatibilidade final ainda precisa ser validada comparando arquivos com o APK original e testando no Farming Simulator 20.
- O motor ASTC usa o projeto oficial Arm ASTC Encoder 5.7.1, Apache-2.0. Ele não é o mesmo binário nativo do APK; a saída ASTC precisa passar por testes de compatibilidade visual e binária.
- Nenhum arquivo de usuário é enviado para servidor por esta página. O JSZip é carregado de CDN.
