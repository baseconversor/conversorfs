# Estrutura do repositório — Conversor FS

Esta estrutura separa o código por responsabilidade. Os caminhos antigos continuam preservados durante a validação para manter compatibilidade com links salvos, favoritos, integrações e rotas antigas.

## Entrada e páginas principais
- `index.html`: entrada do site.
- `mprincipal.html`: aplicação principal.
- `home.html`: página inicial/entrada alternativa.
- `paginas/`: páginas institucionais e de navegação (ajuda, sobre, planos e notificações).

## Conta e segurança
- `conta/`: cadastro e área da conta.
- `seguranca/`: termos, privacidade e cookies.
- `auth-storage.js`, `cookie-consent.js`: serviços compartilhados de sessão e consentimento.

## Conversores
- `converter/zip/`: conversor ZIP.
- `converter/apk/`: conversor APK.
- `converter/FS22/`: conversor FS22 e motores relacionados.
- `converter/texturas/`: conversor de texturas, fontes, testes e build.
- `converter/universal/`: conversor universal e motores.
- `converter/shared/`: recursos compartilhados entre conversores.

## Ferramentas
- `ferramentas/editor-3d/`: editor/garagem 3D.
- `ferramentas/modelagem-3d/`: ferramenta de modelagem 3D.
- `fsmanager/`: FS Manager, mantido como módulo independente porque possui base de caminhos e build próprios.

## Administração
- `admin/atendimentos/`: atendimento do usuário, painel de atendimento e módulos JS/TS.
- `admin/biblioteca-rodas/`: importador da biblioteca de rodas.
- `admin/painel/`: painel administrativo.
- `admin/notificacoes/`: central de notificações.
- `ADM/`: caminhos históricos mantidos temporariamente para compatibilidade.

## Conteúdo e infraestrutura
- `modhub/`: ModHub e detalhes de mods.
- `api/`: endpoints serverless da Vercel.
- `supabase/functions/`: Edge Functions.
- `supabase/migrations/`: migrações do banco.
- `imagem/`: imagens e identidade visual.
- `docs/`: documentação técnica do repositório.

## Arquivos mantidos na raiz intencionalmente
`theme.css`, `theme.js`, `navigation.js`, `error-ptbr.js`, `auth-storage.js` e outros recursos globais continuam na raiz porque páginas e ferramentas os chamam por caminhos absolutos. `vercel.json`, `manifest.json`, `service-worker.js`, `robots.txt`, `sitemap.xml` e `ads.txt` também precisam permanecer na raiz para serem reconhecidos pelos serviços que os consomem.

## Compatibilidade e validação
Os arquivos de entrada antigos não devem ser removidos até que todas as rotas e referências sejam testadas em ambiente publicado. A reorganização de diretórios não altera regras de planos, cotas, autenticação ou processamento dos conversores.
