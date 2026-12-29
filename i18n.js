/* Conversor FS — idioma global (pt-BR / en-US).
 * Tradução por catálogo explícito; não altera nomes de mods, arquivos ou identificadores técnicos.
 */
(() => {
  'use strict';
  if (window.__fsI18nLoaded) return;
  window.__fsI18nLoaded = true;

  const SUPABASE_URL = 'https://piskplionlvgrthmpzai.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_KVJyBF2EWr5D4AsVOoMmvQ_xfYzz_0K';
  const STORAGE_KEY = 'conversorfs-language';
  const DICT = {
    'Voltar':'Back','Início':'Home','Página inicial':'Home','Menu':'Menu','Configurações':'Settings',
    'Perfil':'Profile','Minha conta':'My account','Conta':'Account','Sair':'Sign out','Entrar':'Log in',
    'Cadastrar':'Sign up','Usuário':'Username','E-mail':'Email','Senha':'Password',
    'Confirmar e-mail':'Confirm email','Confirmar senha':'Confirm password','Esqueci minha conta ou senha':'I forgot my account or password',
    'Continuar com Google':'Continue with Google','Lembrar de mim':'Remember me','ou':'or',
    'Salvar':'Save','Cancelar':'Cancel','Confirmar':'Confirm','Excluir':'Delete','Editar':'Edit',
    'Enviar':'Upload','Baixar':'Download','Carregar arquivo':'Upload file','Selecionar arquivo':'Choose file',
    'Escolher arquivo':'Choose file','Arraste e solte os arquivos aqui':'Drag and drop files here',
    'Nenhum arquivo selecionado':'No file selected','Processando...':'Processing...',
    'Carregando...':'Loading...','Aguarde...':'Please wait...','Concluído':'Completed',
    'Sucesso':'Success','Erro':'Error','Aviso':'Notice','Informações':'Information',
    'Ajuda':'Help','Atendimento':'Support','Suporte':'Support','Notificações':'Notifications',
    'Planos':'Plans','Meu plano':'My plan','Moedas':'Coins','Comprar moedas':'Buy coins',
    'Conversor FS':'FS Converter','Conversor ZIP':'ZIP Converter','Conversor APK':'APK Converter',
    'Conversor de texturas':'Texture Converter','Garagem 3D':'3D Garage','Gerenciador de arquivos':'File Manager',
    'ModHub':'ModHub','Publicar mod':'Publish mod','Catálogo':'Catalog','Tutoriais':'Tutorials',
    'Sobre':'About','Privacidade':'Privacy','Termos de uso':'Terms of Use','Política de cookies':'Cookie Policy',
    'Segurança':'Security','Aparência':'Appearance','Tema':'Theme','Idioma':'Language',
    'Português (Brasil)':'Portuguese (Brazil)','Inglês (Estados Unidos)':'English (United States)',
    'Selecione o idioma':'Select language','Idioma do site':'Website language',
    'Alterar idioma':'Change language','Idioma salvo':'Language saved',
    'Não foi possível salvar o idioma.':'Could not save the language.',
    'Atualizar':'Update','Atualização disponível':'Update available',
    'Pesquisar':'Search','Buscar':'Search','Filtrar':'Filter','Limpar':'Clear',
    'Nome':'Name','Descrição':'Description','Data':'Date','Status':'Status','Ações':'Actions',
    'Ativo':'Active','Inativo':'Inactive','Pendente':'Pending','Aprovado':'Approved',
    'Rejeitado':'Rejected','Expirado':'Expired','Grátis':'Free','Premium':'Premium',
    'Escolha uma opção':'Choose an option','Nenhum resultado encontrado.':'No results found.',
    'Tente novamente.':'Please try again.','Ver detalhes':'View details',
    'Abrir':'Open','Fechar':'Close','Próximo':'Next','Anterior':'Previous',
    'Conectar':'Connect','Desconectar':'Disconnect','Copiar':'Copy','Copiado!':'Copied!',
    'Selecione os arquivos para começar.':'Select files to get started.',
    'Ocorreu um erro.':'An error occurred.','Operação concluída com sucesso!':'Operation completed successfully!',
    'MODS & FERRAMENTAS':'MODS & TOOLS','Ferramentas para conversão de mods para FS20':'Tools for converting mods to FS20',
    'Converter Mod':'Convert Mod','Carregando novidades da Central de Mods...':'Loading updates from the Mod Hub...',
    'Converta e reduza texturas e imagens em lote para seus mods.':'Convert and resize textures and images in batches for your mods.',
    'Editor de Arquivos':'File Editor','Editar XML, I3D e arquivos do mod.':'Edit XML, I3D, and mod files.',
    'Visualizar e ajustar malhas 3D.':'View and adjust 3D meshes.','Central de Atendimento':'Support Center',
    'Selecione uma ferramenta para abrir':'Select a tool to open','Converter e reduzir texturas em lote.':'Convert and resize textures in batches.',
    'Plataforma de ferramentas para mods de Farming Simulator.':'A toolkit for Farming Simulator mods.',
    'Todos os direitos reservados.':'All rights reserved.','Termos de uso':'Terms of Use',
    'Método ZIP — Conversor FS19 para FS20':'ZIP Method — FS19 to FS20 Converter',
    'Transforme mods do FS19 para FS20 diretamente em pacotes compactados':'Convert FS19 mods to FS20 directly into compressed packages',
    'Selecionar arquivo(s) ZIP':'Select ZIP file(s)','Escolha 1 ou vários mods .ZIP':'Choose one or more .ZIP mods',
    'Limpar e selecionar outros arquivos ZIP':'Clear and select other ZIP files','Formato das texturas':'Texture format',
    'Conversões disponíveis':'Available conversions','Toque para ver detalhes do plano':'Tap to view plan details',
    'Como instalar o mod .ZIP no jogo':'How to install the .ZIP mod in the game',
    'Passo a passo após baixar o arquivo convertido':'Step-by-step guide after downloading the converted file',
    'O arquivo':'The file','Abra o':'Open the','Gerenciador de Arquivos':'File Manager',
    'do seu celular e entre na pasta':'on your phone and open the folder','Dentro de':'Inside',
    'crie uma nova pasta chamada':'create a new folder named','(se já existir, basta abri-la).':'(if it already exists, just open it).',
    'Pegue o arquivo':'Take the file','.ZIP convertido':'converted .ZIP','baixado e mova-o para dentro da pasta':'you downloaded and move it into the folder',
    'Abra o jogo normalmente e o mod já aparecerá na loja para compra.':'Open the game normally and the mod will appear in the in-game store.',
    'Seu plano atual':'Your current plan','Plano Gratuito':'Free Plan','Saldo disponível hoje':'Available balance today',
    'Ativo':'Active','O que este plano oferece':'What this plan includes','Liberar conversões ilimitadas':'Unlock unlimited conversions',
    'Entendi, fechar':'Got it, close','Primeira vez por aqui?':'Is this your first time here?',
    'Sim, fazer tutorial':'Yes, start tutorial','Não, já sei usar':'No, I already know how to use it',
    'Passo 1 de 7':'Step 1 of 7','Sair do guia':'Exit guide','Selecione o arquivo ZIP':'Select the ZIP file',
    'Toque no botão laranja destacado acima para escolher o mod .ZIP do seu celular.':'Tap the highlighted orange button above to choose the .ZIP mod on your phone.',
    'Próximo passo':'Next step','Concluir tutorial e liberar site':'Finish tutorial and open the site',
    'Conversor APK — FS19 para FS20':'APK Converter — FS19 to FS20','Selecionar mod ZIP (FS19)':'Select ZIP mod (FS19)',
    'Nenhum arquivo selecionado':'No file selected','Trocar arquivo ZIP':'Change ZIP file','Destino personalizado':'Custom destination',
    'Pasta dentro de data/':'Folder inside data/','Nome da pasta do mod':'Mod folder name','Somente planos':'Paid plans only',
    'podem alterar esses nomes. No plano gratuito, o mod vai para':'can change these names. On the free plan, the mod is placed in',
    'Destino padrão:':'Default destination:','Verificando seu limite de conversões...':'Checking your conversion limit...',
    'Resultado e Análise':'Results and Analysis','Veículos e componentes identificados':'Identified vehicles and components',
    'Nenhum componente confirmado.':'No confirmed components.','Erros':'Errors','Avisos':'Warnings',
    'Recursos originais do jogo':'Original game assets','Informações de processamento':'Processing information',
    'Relatório detalhado':'Detailed report','BAIXAR MOD CONVERTIDO':'DOWNLOAD CONVERTED MOD',
    'Onde colocar o mod?':'Where should you place the mod?','Extraia a pasta':'Extract the folder',
    'do APK do FS20 (ou a pasta personalizada). O conversor não modifica nem recompila o APK.':'from the FS20 APK (or the custom folder). The converter does not modify or recompile the APK.',
    'Atendimento, dúvidas ou reportar problema':'Support, questions, or report an issue',
    'Cancelar':'Cancel','Continuar':'Continue','Bem-vindo ao modo APK':'Welcome to APK mode',
    'Agora não':'Not now','Iniciar tutorial':'Start tutorial','Pular':'Skip','Anterior':'Previous',
    'Método FS22 — Conversor FS22 para FS19':'FS22 Method — FS22 to FS19 Converter',
    'Transforme mods do FS22 para FS19 diretamente em pacotes compactados':'Convert FS22 mods to FS19 directly into compressed packages',
    'Selecionar mod FS22':'Select FS22 mod','Limpar e selecionar outros arquivos FS22':'Clear and select other FS22 files',
    'Formato de saída':'Output format','Manter saída FS19':'Keep FS19 output','Converter também para FS20':'Also convert to FS20',
    'Método FS20':'FS20 Method','Toque para expandir o passo a passo':'Tap to expand the step-by-step guide',
    'Como instalar o mod convertido no FS19':'How to install the converted mod in FS19',
    'Limites gratuitos do FS22':'Free FS22 limits','2 operações diárias • 1 mod por operação':'2 daily operations • 1 mod per operation',
    'Atendimento direto':'Direct support','Falar com o suporte do Conversor FS':'Contact FS Converter support',
    'Reportar um problema':'Report a problem','Avisar sobre falha em algum mod ou conversão':'Report an issue with a mod or conversion',
    'Rever tutorial passo a passo':'Review the step-by-step tutorial','Guia interativo de como converter e instalar':'Interactive guide to converting and installing',
    'Dependências externas de rodas':'External wheel dependencies','Selecione o arquivo FS22':'Select the FS22 file',
    'Toque no botão azul destacado acima para escolher o mod .FS22 ou .ZIP do seu celular.':'Tap the highlighted blue button above to choose the .FS22 or .ZIP mod on your phone.',
    'Minha Conta':'My Account','Gerenciamento dos seus dados, segurança e assinatura':'Manage your information, security, and subscription',
    'Segurança da conta':'Account security','Mantenha seus dados de acesso atualizados.':'Keep your login details up to date.',
    'Alteração de Gmail':'Change email address','Atualize seu e-mail de acesso':'Update your login email',
    'Alteração de senha':'Change password','Altere sua senha com segurança':'Change your password securely',
    'Alteração de usuário':'Change username','Altere seu nome de usuário':'Change your username',
    'Excluir conta':'Delete account','Exclusão permanente da conta':'Permanent account deletion',
    'Sair da conta':'Sign out','Encerrar sessão neste dispositivo':'End the session on this device',
    'Consultando sua assinatura...':'Checking your subscription...','PLANO ATUAL':'CURRENT PLAN',
    'Data de início':'Start date','Data final':'End date','Comprar Moedas FS':'Buy FS Coins',
    'Adicione moedas para resgatar qualquer plano ou combo • 1 moeda = R$ 1,00':'Add coins to redeem any plan or bundle • 1 coin = BRL 1.00',
    'Adicionar via Mercado Pago':'Add via Mercado Pago','PLANOS PAGOS':'PAID PLANS',
    'Operações ilimitadas':'Unlimited operations','mods por operação':'mods per operation',
    'MB ilimitados por operação':'Unlimited MB per operation','Acesso ao banco de texturas':'Access to the texture library',
    'Outros conversores continuam gratuitos':'Other converters remain free','Escolher Plano':'Choose Plan',
    'Permite escolher a pasta de destino do mod':'Lets you choose the mod destination folder',
    'Pacotes Combinados':'Bundles','Escolher Combo':'Choose Bundle','Termos de Compra':'Purchase Terms',
    'Benefícios':'Benefits','Voltar aos planos':'Back to plans','Checkout Seguro':'Secure Checkout',
    'Item escolhido':'Selected item','Validade: 15 dias':'Validity: 15 days','Total':'Total',
    'Pagamento via Mercado Pago':'Payment via Mercado Pago','Seguro':'Secure',
    'Escaneie o QR Code ou copie o código Pix abaixo.':'Scan the QR code or copy the Pix code below.',
    'Copiar Pix Copia e Cola':'Copy Pix code','Abrir Pix no Mercado Pago':'Open Pix in Mercado Pago',
    'Seu saldo atual':'Your current balance','Custo do plano':'Plan cost','Saldo após confirmar':'Balance after confirmation',
    'Renovação automática':'Automatic renewal','Usa moedas FS para renovação':'Uses FS Coins for renewal',
    'Comprar Faltantes':'Buy missing coins','Confirmar Pagamento':'Confirm Payment',
    'Ativado com Sucesso':'Successfully Activated','Compra Confirmada!':'Purchase Confirmed!',
    'Seu benefício já está liberado e pronto para uso imediato.':'Your benefit is now active and ready to use.',
    'Item adquirido':'Purchased item','Detalhes':'Details','Saldo atual':'Current balance',
    'Concluir e Voltar':'Finish and Return','Pagamento Pendente':'Payment Pending',
    'Aguardando a confirmação da recarga':'Waiting for the top-up confirmation','Ver Pagamento':'View Payment',
    'Já Paguei':'I Have Paid','Ação Confirmada':'Action Confirmed','Tudo pronto':'All set',
    'Título do Mod':'Mod Title','Criador : Autor':'Creator: Author','Tamanho':'Size','Downloads':'Downloads',
    'Avaliação':'Rating','Sobre este Mod':'About this Mod','Favoritar':'Add to favorites',
    'Preparando arquivo FS20...':'Preparing FS20 file...','Comentários da Comunidade':'Community Comments',
    'Informação dos Formatos':'Format Information','Entendi':'Got it','Ação concluída!':'Action completed!',
    'Todas':'All','Limpar filtros':'Clear filters','Todos os mods que você salvou nos favoritos.':'All mods you have saved to your favorites.',
    'Nenhum mod encontrado':'No mods found','Ver todos':'View all','Selecione uma categoria para filtrar':'Select a category to filter',
    'Publicar Mods':'Publish Mods','Editar Mods':'Edit Mods','Ser Publicador':'Become a Publisher','Meus favoritos':'My favorites',
    'Categorias':'Categories','Categoria:':'Category:','Formato ZIP':'ZIP Format','Tratores':'Tractors',
    'MODS & FERRAMENTAS':'MODS & TOOLS','Ferramentas':'Tools','Admin':'Admin','Claro':'Light','Escuro':'Dark',
    'Instalar aplicativo':'Install app','Ativar notificações':'Enable notifications','Falar com suporte':'Contact support',
    'Conversor de Mods':'Mod Converter','Editor 3D':'3D Editor','Config.':'Settings','Avisos':'Announcements',
    'Assinatura':'Subscription','Plataforma':'Platform','Contato':'Contact','Central de ajuda':'Help Center',
    'Sobre nós':'About us','Tutorial':'Tutorial','Método':'Method','Formato de saída':'Output format',
    'Manter saída FS19':'Keep FS19 output','Converter também para FS20':'Also convert to FS20',
    'Escolher pasta':'Choose folder','Pasta de destino':'Destination folder','Destino padrão':'Default destination',
    'Adicionar arquivos':'Add files','Selecionar arquivos':'Select files','Selecionar mod':'Select mod',
    'Limpar tudo':'Clear all','Converter agora':'Convert now','Iniciar conversão':'Start conversion',
    'Baixar arquivo':'Download file','Baixar mod convertido':'Download converted mod',
    'Limite de conversões':'Conversion limit','Operações restantes':'Remaining operations',
    'Arquivos enviados':'Uploaded files','Aguarde enquanto processamos seus arquivos.':'Please wait while we process your files.',
    'Conversão finalizada!':'Conversion finished!','Falha na conversão':'Conversion failed',
    'Não foi possível converter o arquivo.':'Could not convert the file.','Nenhum arquivo encontrado.':'No files found.',
    'Todas as categorias':'All categories','Ordenar por':'Sort by','Mais recentes':'Most recent',
    'Mais baixados':'Most downloaded','Mais bem avaliados':'Top rated','Comentários':'Comments',
    'Enviar comentário':'Post comment','Escreva seu comentário':'Write your comment','Avaliar':'Rate',
    'Avalie este mod':'Rate this mod','Adicionar aos favoritos':'Add to favorites',
    'Remover dos favoritos':'Remove from favorites','Publicar':'Publish','Salvar alterações':'Save changes',
    'Pré-visualizar':'Preview','Enviar mod':'Upload mod','Informações do mod':'Mod information',
    'Imagem do mod':'Mod image','Link para download':'Download link',
    'Somente Google Drive e MediaFire.':'Google Drive and MediaFire only.',
    'Seu perfil':'Your profile','Dados pessoais':'Personal information','Atualizar e-mail':'Update email',
    'Atualizar senha':'Update password','Alterar nome de usuário':'Change username',
    'Confirme sua senha':'Confirm your password','Digite sua senha atual':'Enter your current password',
    'Nova senha':'New password','Confirmar nova senha':'Confirm new password',
    'Escolha o idioma de todo o site.':'Choose the language for the entire website.',
    'Selecione seu país':'Select your country','Seu país':'Your country',
    'Confirmar país e idioma':'Confirm country and language','Bem-vindo ao Conversor FS!':'Welcome to FS Converter!',
    'Digite para buscar seu país...':'Type to search for your country...',
    'Nenhum país encontrado.':'No country found.','Salvando...':'Saving...',
    'Tentar novamente':'Try again','Relatar problema':'Report an issue','Enviar solicitação':'Submit request',
    'Assunto':'Subject','Mensagem':'Message','Descreva o problema':'Describe the issue',
    'Anexar arquivo':'Attach file','Abrir atendimento':'Open support ticket','Meus atendimentos':'My support tickets',
    'Novo atendimento':'New support ticket','Responder':'Reply','Mensagem enviada':'Message sent',
    'Marcar como lida':'Mark as read','Marcar todas como lidas':'Mark all as read',
    'Não há notificações.':'There are no notifications.','Carregar mais':'Load more',
    'Voltar ao início':'Back to home','Ir para o início':'Go to home','Instalar app':'Install app',
    'Atualizar agora':'Update now','Nova atualização disponível':'New update available',
    'Conferir novidades':'View updates','Encerrar tutorial':'End tutorial','Iniciar tutorial':'Start tutorial',
    '0 imagens encontradas':'0 images found','Escala / Redução de tamanho':'Scale / Resize',
    'Total: 0 MB':'Total: 0 MB','Converter Texturas':'Convert Textures','Convertendo...':'Converting...',
    '0 de 0':'0 of 0','Baixar Arquivo':'Download File','Converter novos arquivos':'Convert new files',
    'Ferramenta rápida para conversão e otimização de texturas':'Quick tool for texture conversion and optimization',
    'Famílias e modelos suportados pelo motor:':'Families and formats supported by the engine:',
    'Falar com Atendimento':'Contact Support','Bem-vindo ao Conversor de Imagem':'Welcome to the Image Converter',
    'Não iniciar':'Do not start','Encerrar tutorial':'End tutorial','Próximo':'Next',
    'Título do Mod':'Mod Title','Criador':'Creator','Autor':'Author','Conversão: Conversor FS':'Converted by: FS Converter',
    'Versão ZIP':'ZIP Version','Versão APK':'APK Version','Sobre este Mod':'About this Mod',
    'Comentários da Comunidade':'Community Comments','Informação dos Formatos':'Format Information',
    'um mod em versão zip instalado na pasta':'a mod in ZIP format installed in the folder',
    'na memória interna do seu aparelho':'in your device internal storage',
    'um mod baixado em .ZIP tem que ser extraído e adicionado à pasta dentro do apk em':'a downloaded .ZIP mod must be extracted and added to the folder inside the APK at',
    'Título':'Title','Criador do mod':'Mod creator','Autor do mod':'Mod author',
    'Adicionar imagem':'Add image','Remover imagem':'Remove image','Escolher imagem':'Choose image',
    'Enviar para análise':'Submit for review','Aguardando análise':'Awaiting review','Publicado':'Published',
    'Rascunho':'Draft','Revisar':'Review','Aprovar':'Approve','Recusar':'Reject',
    'Motivo':'Reason','Observação':'Note','Detalhes do mod':'Mod details',
    'Biblioteca de rodas':'Wheel library','Enviar texturas':'Upload textures','Indexar arquivos':'Index files',
    'Texturas encontradas':'Textures found','Arquivos duplicados':'Duplicate files','Substituir arquivo':'Replace file',
    'Adicionar à biblioteca':'Add to library','Remover da biblioteca':'Remove from library',
    'Gerenciador de arquivos':'File Manager','Arquivos':'Files','Pastas':'Folders',
    'Criar pasta':'Create folder','Renomear':'Rename','Mover':'Move','Copiar arquivo':'Copy file',
    'Tamanho do arquivo':'File size','Tipo de arquivo':'File type','Última modificação':'Last modified',
    'Selecionar tudo':'Select all','Desmarcar tudo':'Deselect all','Itens selecionados':'Selected items',
    'Nenhum item selecionado':'No items selected','Carregamento concluído':'Upload complete',
    'Falha no envio':'Upload failed','Envio concluído':'Upload complete','Enviando arquivo...':'Uploading file...',
    'Envio em andamento':'Upload in progress','Cancelar envio':'Cancel upload',
    'Conexão perdida':'Connection lost','Reconectando...':'Reconnecting...',
    'Gerenciar conta':'Manage account','Preferências':'Preferences','Idioma preferido':'Preferred language',
    'Salvar preferência':'Save preference','Preferência atualizada':'Preference updated',
    'Sua solicitação foi enviada.':'Your request has been submitted.',
    'Não foi possível concluir esta ação.':'Could not complete this action.',
    'Você não tem permissão para realizar esta ação.':'You do not have permission to perform this action.',
    'Acesso negado':'Access denied','Sessão expirada':'Session expired',
    'Faça login novamente para continuar.':'Please log in again to continue.',
    'Carregando dados...':'Loading data...','Buscando informações...':'Fetching information...',
    'Nenhum registro encontrado.':'No records found.','Sem resultados':'No results',
    'Selecione uma opção.':'Select an option.','Campo obrigatório':'Required field',
    'Preencha todos os campos.':'Complete all fields.','Dados salvos com sucesso!':'Data saved successfully!',
    'Alterações salvas com sucesso!':'Changes saved successfully!','Falha ao salvar alterações.':'Failed to save changes.',
    'Deseja realmente excluir?':'Are you sure you want to delete this?',
    'Esta ação não pode ser desfeita.':'This action cannot be undone.',
    'Confirmar exclusão':'Confirm deletion','Aguarde um momento.':'Please wait a moment.',
    'Central de Mods':'Mod Hub','Mod selecionado':'Selected mod','Dependências externas':'External dependencies',
    'Relatório':'Report','Relatórios':'Reports','Detalhes':'Details','Processamento':'Processing',
    'Análise':'Analysis','Resultado':'Result','Resultados':'Results','Resumo':'Summary',
    'Plataforma de conversão':'Conversion platform','Selecione o formato':'Select the format',
    'Formato de entrada':'Input format','Formato de destino':'Output format',
    'Arquivo inválido':'Invalid file','Formato não suportado':'Unsupported format',
    'O arquivo é muito grande.':'The file is too large.','Tamanho máximo permitido':'Maximum allowed size',
    'Quantidade máxima de mods':'Maximum number of mods','Limite atingido':'Limit reached',
    'Você atingiu o limite de operações.':'You have reached the operation limit.',
    'Plano gratuito':'Free plan','Plano pago':'Paid plan','Ver planos':'View plans',
    'Comprar plano':'Buy plan','Assinatura ativa':'Active subscription','Assinatura expirada':'Expired subscription',
    'Validade':'Validity','Dias restantes':'Days remaining','Renovar':'Renew',
    'Saldo insuficiente':'Insufficient balance','Moedas insuficientes':'Not enough coins',
    'Compra realizada com sucesso!':'Purchase completed successfully!',
    'Aguardando pagamento':'Waiting for payment','Pagamento aprovado':'Payment approved',
    'Pagamento recusado':'Payment declined','Pagamento cancelado':'Payment canceled',
    'Gerar Pix':'Generate Pix','Copiar código Pix':'Copy Pix code',
    'Código Pix copiado!':'Pix code copied!','Verificar pagamento':'Check payment',
    'O pagamento ainda não foi confirmado.':'The payment has not been confirmed yet.',
    'Método ZIP — Conversor FS19 para FS20':'ZIP Method — FS19 to FS20 Converter',
    'Conversor APK — FS19 para FS20':'APK Converter — FS19 to FS20',
    'Método FS22 — Conversor FS22 para FS19':'FS22 Method — FS22 to FS19 Converter',
    'Conversor de Texturas FS':'FS Texture Converter','Mod Hub — Mods de Farming Simulator':'Mod Hub — Farming Simulator Mods',
    'Planos Pagos — APK, ZIP & FS22':'Paid Plans — APK, ZIP & FS22',
    'Minha Conta':'My Account','Configurações - Conversor FS':'Settings — FS Converter',
    'Entrar ou Cadastrar — Conversor FS':'Log in or Sign up — FS Converter',
    'Central de Ajuda':'Help Center','Central de Ajuda e Suporte':'Help and Support Center',
    'Garagem 3D':'3D Garage','Gerenciador de Mods FS':'FS Mod Manager',
    'Segurança e Privacidade':'Security and Privacy','Política de Privacidade':'Privacy Policy',
    'Termos e Condições':'Terms and Conditions','Política de Cookies':'Cookie Policy',
    'Selecione o idioma':'Select language','Idioma do site':'Website language',
    'Português':'Portuguese','Inglês':'English','País':'Country',
    'Seu idioma':'Your language','Escolha seu idioma':'Choose your language',
    'Idioma atualizado com sucesso!':'Language updated successfully!',
    'Preferência de idioma':'Language preference','Alterar idioma do site':'Change website language',
    'Português (Brasil)':'Portuguese (Brazil)','English (United States)':'English (United States)',
    '☀️ Claro':'☀️ Light','🌙 Escuro':'🌙 Dark','＋ Instalar aplicativo':'＋ Install app',
    '4 de 4 conversões':'4 of 4 conversions','2 operações diárias • 1 mod por operação':'2 daily operations • 1 mod per operation',
    '© 2026 Conversor FS • Todos os direitos reservados.':'© 2026 FS Converter • All rights reserved.',
    '© 2026 Conversor FS — Todos os direitos reservados':'© 2026 FS Converter — All rights reserved',
    'Conversor FS • Todos os direitos reservados':'FS Converter • All rights reserved',
    'Escolha o idioma':'Choose language','Salvar idioma':'Save language'





  };

  const normalize = value => String(value || '').replace(/\s+/g, ' ').trim();
  function translateText(value) {
    const original = normalize(value);
    if (!original) return value;
    if (Object.prototype.hasOwnProperty.call(DICT, original)) return DICT[original];
    return value;
  }
  function apply(root = document) {
    if (document.documentElement.lang !== 'en-US') {
      document.documentElement.lang = 'pt-BR';
      return;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !normalize(node.nodeValue)) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent || /^(SCRIPT|STYLE|CODE|PRE|TEXTAREA|INPUT)$/i.test(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.closest('[data-no-translate],script,style,code,pre,textarea,[contenteditable="true"]')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const translated = translateText(node.nodeValue);
      if (translated !== node.nodeValue) {
        if (!node.__fsOriginalText) node.__fsOriginalText = node.nodeValue;
        node.nodeValue = translated;
      }
    }
    root.querySelectorAll?.('[placeholder],[title],[aria-label]').forEach(el => {
      for (const attr of ['placeholder','title','aria-label']) {
        const value = el.getAttribute(attr);
        if (value && DICT[normalize(value)]) {
          if (!el.hasAttribute('data-fs-original-' + attr)) el.setAttribute('data-fs-original-' + attr, value);
          el.setAttribute(attr, DICT[normalize(value)]);
        }
      }
    });
    document.title = translateText(document.title);
  }
  function readAuthSession() {
    const raw = sessionStorage.getItem('fs20-conversor-auth') || localStorage.getItem('fs20-conversor-auth');
    try {
      const parsed = JSON.parse(raw || 'null');
      return parsed?.currentSession || parsed?.session || parsed;
    } catch (_) { return null; }
  }
  async function savePreference(language) {
    const client = window.conversorFsSupabase || window.supabaseClient || window._supabase;
    const user = window.conversorFsUser || readAuthSession()?.user;
    const payload = {
      language_code: language,
      language_name: language === 'en-US' ? 'English (United States)' : 'Português (Brasil)',
      updated_at: new Date().toISOString()
    };
    if (client && user?.id) {
      const { error } = await client.from('user_locale_preferences').upsert(
        { user_id: user.id, ...payload }, { onConflict: 'user_id' }
      );
      if (error) throw error;
      return true;
    }
    const session = readAuthSession();
    if (!session?.access_token || !session?.user?.id) return false;
    const response = await fetch(SUPABASE_URL + '/rest/v1/user_locale_preferences?on_conflict=user_id', {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + session.access_token,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify({ user_id: session.user.id, ...payload })
    });
    if (!response.ok) throw new Error('Falha ao salvar idioma (' + response.status + ')');
    return true;
  }
  async function loadPreference() {
    // A escolha local é a fonte imediata; a sincronização com a conta acontece ao salvar.
    let language = localStorage.getItem(STORAGE_KEY);
    if (!language) {
      const client = window.conversorFsSupabase || window.supabaseClient || window._supabase;
      const user = window.conversorFsUser || readAuthSession()?.user;
      if (client && user?.id) {
        const { data, error } = await client.from('user_locale_preferences')
          .select('language_code').eq('user_id', user.id).maybeSingle();
        if (!error && data?.language_code) language = data.language_code;
      }
    }
    language = language === 'en' || language === 'en-US' ? 'en-US' : 'pt-BR';
    localStorage.setItem(STORAGE_KEY, language);
    window.fsLanguage = language;
    document.documentElement.lang = language;
    if (language === 'en-US') apply();
  }
  function setLanguage(code, persist = true) {
    const language = code === 'en-US' || code === 'en' ? 'en-US' : 'pt-BR';
    localStorage.setItem(STORAGE_KEY, language);
    window.fsLanguage = language;
    document.documentElement.lang = language;
    if (language === 'en-US') apply();
    else location.reload();
    window.dispatchEvent(new CustomEvent('fs:language-changed', { detail: { language } }));
    if (persist) savePreference(language).catch(error => console.warn('Idioma salvo localmente; falha ao sincronizar conta:', error));
  }
  function addSettingsControl() {
    if (!location.pathname.toLowerCase().includes('configura')) return;
    const mount = () => {
      if (document.getElementById('fs-language-setting')) return;
      const host = document.querySelector('#settingsCard') || document.querySelector('main') || document.body;
      const section = document.createElement('section');
      section.id = 'fs-language-setting';
      section.style.cssText = 'max-width:760px;margin:18px auto;padding:18px;border:1px solid #e5e7eb;border-radius:16px;background:#fff;color:#111827';
      section.innerHTML = '<h2 style="font-size:1.05rem;font-weight:700;margin-bottom:6px">Idioma / Language</h2><p style="font-size:.88rem;margin-bottom:12px;color:#52525b">Escolha o idioma de todo o site. / Choose the language for the entire website.</p><select id="fs-language-select" aria-label="Idioma do site" style="width:100%;padding:12px;border:1px solid #d4d4d8;border-radius:10px;background:#fff;color:#111827"><option value="pt-BR">🇧🇷 Português (Brasil)</option><option value="en-US">🇺🇸 English (United States)</option></select><p id="fs-language-feedback" role="status" style="font-size:.8rem;margin-top:8px"></p>';
      host.appendChild(section);
      const select = section.querySelector('select');
      select.value = window.fsLanguage || 'pt-BR';
      select.addEventListener('change', async () => {
        select.disabled = true;
        try {
          const chosen = select.value;
          localStorage.setItem(STORAGE_KEY, chosen);
          window.fsLanguage = chosen;
          document.documentElement.lang = chosen;
          if (chosen === 'en-US') apply();
          await savePreference(chosen);
          section.querySelector('#fs-language-feedback').textContent = chosen === 'en-US' ? 'Language saved.' : 'Idioma salvo.';
          setTimeout(() => location.reload(), 250);
        } catch (error) {
          section.querySelector('#fs-language-feedback').textContent = 'Não foi possível salvar o idioma. Tente novamente.';
          select.disabled = false;
        }
      });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
  }
  window.addEventListener('fs:locale-ready', event => {
    const language = event.detail?.language?.code || event.detail?.language || localStorage.getItem(STORAGE_KEY);
    if (language === 'en-US' || language === 'en') {
      window.fsLanguage = 'en-US';
      document.documentElement.lang = 'en-US';
      apply();
    }
  });
  window.fsSetLanguage = setLanguage;
  window.fsApplyTranslations = apply;
  loadPreference().then(addSettingsControl).catch(error => console.warn('Falha ao carregar idioma:', error));
  const observer = new MutationObserver(records => {
    if (window.fsLanguage !== 'en-US') return;
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          const translated = translateText(node.nodeValue);
          if (translated !== node.nodeValue) node.nodeValue = translated;
        } else if (node.nodeType === Node.ELEMENT_NODE) apply(node);
      }
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
