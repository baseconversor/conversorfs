# Auditoria de segurança — Conversor FS
Data: 2026-12-29
Branch auditada: main
Projeto Supabase: ConversorFS (piskplionlvgrthmpzai)

## Escopo e limites
Auditoria estática do repositório e leitura do estado atual do projeto Supabase. Não foi executado teste dinâmico de intrusão, teste automatizado de browser, revisão de todos os caminhos de upload nem validação de restauração de backup. Este documento não representa certificação de segurança.

## Resultado dos 11 requisitos

| # | Requisito | Resultado | Evidência / ação |
|---|---|---|---|
| 1 | Rotas de API protegidas | PARCIAL | `api/coin-wallet.js` e `api/mp-create-coin-payment.js` validam Bearer com `/auth/v1/user`. As Edge Functions possuem autenticação própria em vários endpoints. É necessária revisão individual de todas as rotas e webhooks. |
| 2 | JWT com expiração curta | NÃO COMPROVADO | A aplicação valida tokens com Supabase Auth, mas a configuração de duração do JWT não está disponível na configuração versionada e não foi possível confirmá-la pelo acesso de gestão disponível. Definir/confirmar expiração curta no projeto e refresh seguro. |
| 3 | Rate limit no login | PARCIAL | `username-auth` consulta `auth_gateway_db.rate_check` e bloqueia após 8 tentativas em 15 minutos por usuário ou origem. Falta comprovar limites equivalentes nos fluxos `login_email`, OAuth, recuperação e endpoints de código. |
| 4 | Hash seguro de senhas | ATENDIDO PELO AUTH, COM RESSALVA | O fluxo cria/atualiza senha via Supabase Auth, que faz o armazenamento de credenciais. SHA-256 no código é usado para hashes auxiliares de códigos de recuperação/checagens, não deve ser tratado como hash de senha. |
| 5 | Isolamento de dados | PARCIALMENTE COMPROVADO | RLS está habilitado nas tabelas examinadas. Há políticas de propriedade por `auth.uid()` para pagamentos, assinaturas, uso, notificações, favoritos e suporte. 17 tabelas com RLS e sem políticas aparecem em schemas privados ou tabelas deliberadamente fechadas; revisar grants e funções SECURITY DEFINER antes de alterar. |
| 6 | Segredos fora do front-end e .env fora do Git | PARCIAL | Chaves de serviço e Mercado Pago vistas nos handlers usam `process.env`/ `Deno.env`, sem valor literal no trecho inspecionado. A raiz não possuía `.gitignore`; este commit adiciona regras para ignorar arquivos .env e segredos. Fazer varredura histórica de Git e rotacionar qualquer segredo já exposto. |
| 7 | SQL injection e XSS | NÃO COMPROVADO | Chamadas REST usam parâmetros URLSearchParams em trechos examinados e RPC parametrizadas. Não foi concluída auditoria de todos os usos de `innerHTML`, templates e SQL dinâmico. |
| 8 | Upload com tipo e tamanho | PARCIAL | Storage tem limites de bucket e MIME allowlist em algumas áreas. ModHub permite até 2 GiB no bucket; isso precisa ser justificado e validado também no servidor. Validação de extensão/MIME não comprova inspeção real do conteúdo. |
| 9 | Erros sem detalhes internos | PARCIAL | O endpoint `api/mp-create-coin-payment.js` foi ajustado para retornar mensagem genérica ao cliente e manter o erro detalhado no log. Ainda é necessária revisão de todos os endpoints e Edge Functions. |
| 10 | Limite de gastos de IA | NÃO APLICÁVEL / NÃO COMPROVADO | Não foi localizado endpoint de IA no conjunto de arquivos consultado. Se uma API de IA for adicionada, configurar limite/budget no provedor e limite por usuário no backend. |
| 11 | Backup | NÃO COMPROVADO | Não foi possível confirmar política, retenção, PITR, exportação externa nem teste de restauração. Backup só é considerado definido após comprovar retenção e um restore testado. |

## Alertas identificados no Supabase Security Advisor

1. Proteção contra senhas vazadas desativada. Ativar a proteção de senhas comprometidas no Auth.
2. Três funções SECURITY DEFINER podem ser executadas por anon:
   - `public.consume_fs22_access_code(text)`
   - `public.fs22_reservar_credito(numeric, integer)`
   - `public.register_mod_download(bigint)`
3. A função `fs22_reservar_credito` verifica `auth.uid()` e rejeita usuário não autenticado. Recomenda-se remover a permissão de execução de `anon` mantendo `authenticated`, após validar a integração.
4. `consume_fs22_access_code` e `register_mod_download` têm exposição anônima potencialmente intencional. Não revogar sem confirmar o fluxo de produto; adicionar proteção anti-abuso/rate limit adequada.
5. Existem funções SECURITY DEFINER acessíveis a authenticated. Várias fazem verificação interna de `auth.uid()`/proprietário; revisar cada uma, não revogar em massa.

## Riscos e próximas correções

- Respostas públicas do endpoint de criação de Pix agora retornam mensagem genérica; detalhes continuam apenas no log do servidor.
- Configurar proteção de senha vazada e confirmar a validade/expiração do JWT no painel Supabase.
- Auditar todos os endpoints de API, Edge Functions e funções SECURITY DEFINER.
- Validar upload no backend por tamanho, extensão, MIME real/magic bytes e limites por operação.
- Revisar XSS em renderizações com `innerHTML` e dados de usuário.
- Definir backup com retenção, cópia externa e teste periódico de restauração.
- Adicionar testes automatizados de autorização horizontal (usuário A tentando ler/alterar dados de B).

## Alterações deste commit
- Adicionado `.gitignore` para bloquear arquivos de ambiente, credenciais, chaves privadas, artefatos locais e dumps.
- Este relatório registra o estado encontrado sem alegar que os requisitos não verificados estão concluídos.

## Critério de conclusão
Não declarar os 11 itens como atendidos até que as configurações de projeto, testes de isolamento, upload, rate limit, XSS, tratamento de erros e restauração de backup tenham evidência reproduzível.
