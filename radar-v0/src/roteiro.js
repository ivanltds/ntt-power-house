// Roteiro de testes regressivos da versão, escrito para quem não é técnico.
// Cada cenário: objetivo, o que preparar, o passo a passo exato e o que deve acontecer.
// prioridade 'alta' = fluxo principal (fazer sempre); 'media' = variações e casos de borda.
// Cenários que alteram a base (aprovar envio, editar projeto) pedem para desfazer ou são feitos uma vez só.
// Ao mudar uma tela, revise os cenários dela: o texto precisa bater com os botões e rótulos reais.
// O roteiro abaixo é o da versão atual. Versões fechadas ficam congeladas em src/roteiros/<versão>.json (fim do arquivo).

import fs from 'node:fs';

// "Ver como" fica no botão de conta (iniciais, nome e perfil), no canto superior direito — separado do menu ⋮.
const PERFIL = (p, pessoa) => `Clique no botão de conta (círculo com as iniciais e o nome), no canto superior direito. Em "Ver como", escolha "${p}" (o botão passa a mostrar ${pessoa}). Clique fora para fechar.`;
const CONSULTOR = PERFIL('Consultor', 'Marina · Consultor');
const GESTOR = PERFIL('Gestor', 'Thiago · Gestor');
const NOVA = 'Na aba "Perguntar", clique no botão azul "Nova conversa", no alto da coluna da esquerda.';
const PERGUNTE = (q) => `Clique na caixa de texto na parte de baixo da tela, escreva exatamente: "${q}" e aperte Enter.`;
const ESPERE = 'Espere a resposta aparecer.';
const ETIQUETA = 'Olhe a etiqueta pequena acima da resposta, à direita (ela diz o tipo de resposta).';
const PROJETOS = 'Clique na aba "Projetos", no alto da tela.';
const FILTROS = 'Clique no botão "Filtros", ao lado da caixa de busca, para abrir o painel de filtros à esquerda.';
const LIMPAR = 'Ao terminar, clique em "Limpar", no alto do painel de filtros.';
// Envio de arquivos (V0.0.2): sempre dentro de um projeto (bloco "Enviar arquivo" da ficha) ou pela conversa (clipe).
const ABRA_PROJETO = (cliente) => `Clique na aba "Projetos", no alto da tela, e abra o projeto da ${cliente}.`;
const ESCOLHA = (a) => `Role a ficha até o bloco "Enviar arquivo" (logo acima de "Comentários e histórico"), clique em "escolha" e selecione o arquivo "${a}" que você baixou (ou arraste o arquivo para o bloco).`;
const ESPERE_ENVIO = 'Espere o cartão do arquivo aparecer em "Aguardando aprovação" com "tudo certo" ou "pontos para conferir" e clique em "Mais detalhes" para abrir a revisão.';
const DESCARTAR = 'No fim, clique em "Descartar" (na janela ou no cartão) para não colocar o arquivo na base.';
const FOCO = (cliente) => `Na aba "Perguntar", clique no ícone de alvo, na ponta esquerda da caixa de pergunta, e escolha o projeto da ${cliente}.`;
const CELULAR = 'No celular, abra o mesmo endereço do Radar no navegador e entre com o mesmo usuário e senha.';

const c = (id, prioridade, titulo, objetivo, preparo, passos, esperado, extra = {}) => ({ id, area: { M: 'base', C: 'conversas', P: 'projetos', U: 'upload', I: 'insights' }[id[0]], prioridade, titulo, objetivo, preparo, passos, esperado, ...extra });

export const ROTEIRO = [
  // V0.0.4: base real do Maná e reteste dos tickets da V0.0.3 (decisão de 02/12/2026: só reteste e importação).
  // A base é real: os cenários não citam projetos pelo nome. Onde é preciso um projeto, o passo diz como escolher um.
  // Cenário com o mesmo código da V0.0.3 valida sozinho o ticket aberto por falha nele; os tickets de feedback ficam em "tickets".

  // =====================================================================
  // BASE DO MANÁ
  // =====================================================================
  c('M01', 'alta', 'Importar a base do Maná (fazer uma vez só)',
    'Ver se a planilha do Maná substitui a base e se o resumo da importação mostra o que foi feito.',
    ['Combine com o time: só uma pessoa importa, com um usuário que pode importar a base (gestor da lista de administradores).', 'Tenha o arquivo radar_mvp_mana.xlsx da pasta do IBISA no seu computador. Não copie o arquivo para outro lugar.', GESTOR],
    ['Clique nos três pontinhos (⋮), ao lado do botão de conta, e em "Importar base do Maná".', 'Escolha o arquivo radar_mvp_mana.xlsx e clique em "Importar e substituir".', 'Espere o resumo aparecer (pode levar alguns minutos) e leia os números.', 'Clique em "Recarregar a página".'],
    ['O resumo mostra linhas lidas, propostas importadas, status, segmentos, contas (com segmento deduzido e sem segmento), serviços e "Dados mascarados" com nomes de pessoa, e-mails e telefones.', 'Depois de recarregar, aparece a etiqueta "Maná · data" no alto da tela; passando o mouse, ela diz que é uma foto da base e de uso exclusivo do MVP Radar.', 'A aba Projetos mostra o total de propostas do resumo.']),

  c('M02', 'alta', 'Propostas do Maná na tela de Projetos',
    'Ver se as propostas reais aparecem legíveis e sem dados pessoais nos textos.',
    ['O cenário M01 precisa ter sido feito.', GESTOR],
    [PROJETOS, 'Leia o título de cinco cards.', 'Abra uma proposta qualquer e leia a coluna "Ficha" e o texto da descrição.', CONSULTOR, 'Abra a mesma proposta de novo.'],
    ['Os títulos são frases da descrição, e não só o código "OPP-…".', 'A ficha mostra "Proposta no Maná" com o código, o segmento (inferido ou curado), a área e as ofertas.', 'Onde a descrição citava "Client Manager", "Responsável Técnico" e afins, o nome aparece como "[nome removido]" e e-mails e telefones aparecem como removidos.', 'Como consultor, valor e margem aparecem com cadeado.']),

  c('M03', 'media', 'Segmento por conta: baixar e corrigir',
    'Ver se o gestor consegue corrigir o segmento das contas.',
    ['O cenário M01 precisa ter sido feito.', GESTOR, 'A lista de contas tem nomes de clientes: não envie nem compartilhe o arquivo.'],
    ['Abra ⋮ > "Importar base do Maná" e clique em "Segmento por conta".', 'Clique em "Baixar contas (.csv)" e abra o arquivo.', 'Troque o segmento de uma conta por outro da lista (ex.: Varejo) e mude o de outra para "Lua".', 'Salve como CSV e envie por "Enviar lista corrigida".', 'Apague o arquivo baixado do seu computador.'],
    ['O CSV tem as colunas account_id, cliente, propostas, origem e segmento.', 'Depois do envio, aparece quantas contas têm segmento definido e o aviso de que vale na próxima importação.', '"Lua" aparece como segmento não reconhecido, ignorado.']),

  c('M04', 'alta', 'Consultor não importa a base',
    'Ver se só quem pode importar vê a importação.',
    [CONSULTOR],
    ['Clique nos três pontinhos (⋮), ao lado do botão de conta.'],
    ['O item "Importar base do Maná" não aparece.', 'A etiqueta "Maná · data" continua visível no alto da tela.']),

  // =====================================================================
  // CONVERSAS: reteste dos tickets
  // =====================================================================
  c('C03', 'alta', 'Consolidado sobre um tema',
    'Ver se o consolidado de um tema traz só os projetos do tema (ticket CR-001).',
    [CONSULTOR, NOVA],
    [PERGUNTE('faça um consolidado dos projetos de SAP'), ESPERE, ETIQUETA, 'Anote o total que aparece no texto.', 'Clique em "Abrir em Projetos" (ou "Ver os N em Projetos") abaixo da tabela.'],
    ['A etiqueta diz "Listagem" e o texto diz quantos projetos existem "sobre “sap”".', 'A aba Projetos abre com "sap" na caixa de busca e o total de projetos é o mesmo do texto do chat.', 'Sem tema ("faça um consolidado de todos os projetos"), o total volta a ser o da base inteira.']),

  c('C63', 'alta', 'Contagem sobre um tema',
    'Ver se "quantos projetos de …" conta só os do tema (ticket CR-019).',
    [CONSULTOR, NOVA],
    [PERGUNTE('quantos projetos de Salesforce temos?'), ESPERE, 'Anote o total.', PROJETOS, 'Na caixa de busca, escreva "salesforce" e compare o total.'],
    ['A resposta diz quantos projetos existem "sobre “salesforce”", e não o total da base.', 'O total do chat é igual ao total da busca na tela de Projetos.'],
    { tickets: ['CR-019'] }),

  c('C06', 'media', 'Abrir a listagem na tela de Projetos com o filtro marcado',
    'Ver se o painel de filtros mostra o filtro que veio do chat (ticket CR-003).',
    [CONSULTOR, NOVA],
    [PERGUNTE('liste as propostas perdidas'), ESPERE, 'Abaixo da tabela, clique em "Abrir em Projetos" (ou "Ver os N em Projetos").'],
    ['A aba Projetos abre com o painel de filtros aberto e "Perdida" marcado em Status.', 'Acima dos cards aparece a etiqueta do filtro e os cards são todos de propostas perdidas.']),

  c('C14', 'alta', 'Comparar "os dois" da resposta anterior',
    'Ver se "compare os dois" compara os projetos da lista anterior, sem perguntar de volta (ticket CR-004).',
    [GESTOR, NOVA],
    [PERGUNTE('mostre todos os projetos de Telecom'), ESPERE, 'Anote os dois primeiros projetos da tabela.', PERGUNTE('compare os dois'), ESPERE],
    ['A segunda resposta tem a etiqueta "Comparação" (não "Pergunta de volta").', 'A tabela compara os dois primeiros projetos da lista anterior, lado a lado.']),

  c('C15', 'alta', 'Listar e comparar numa pergunta só',
    'Ver se a pergunta em etapas lista e compara (ticket CR-005).',
    [GESTOR, NOVA],
    [PERGUNTE('liste os projetos de Telecom e compare os dois'), ESPERE, 'Passe o mouse sobre o "i" ao lado da etiqueta.', CONSULTOR, NOVA, PERGUNTE('liste os projetos de Telecom e compare os dois'), ESPERE],
    ['A etiqueta diz "Resposta em etapas"; no "i" aparecem as etapas "listou projetos → leu a ficha → leu a ficha".', 'A resposta traz a tabela dos projetos de Telecom e a comparação dos dois primeiros.', 'Como consultor, nenhum valor em reais nem margem aparece no texto ou na tabela.']),

  c('C17', 'media', 'Trocar só o segmento ("e em varejo?")',
    'Ver se o Radar mantém o tema e traz só o segmento novo (ticket CR-017).',
    [CONSULTOR, NOVA],
    [PERGUNTE('projetos de Salesforce em Telecom'), ESPERE, PERGUNTE('e em varejo?'), ESPERE],
    ['A segunda resposta começa com "Entendi como projetos de salesforce em Varejo".', 'Todos os cards da segunda resposta são do segmento Varejo (nenhum de outro segmento).', 'Se não houver nada no tema em Varejo, o Radar diz que não encontrou, sem trazer projetos de outro segmento.']),

  c('C64', 'alta', '"Nova conversa" começa do zero',
    'Ver se a conversa nova não herda o foco nem o arquivo da anterior (ticket CR-007).',
    [NOVA],
    ['Clique no ícone de alvo, na ponta esquerda da caixa de pergunta, e escolha qualquer proposta.', 'Clique no clipe e anexe o arquivo baixado deste cenário.', PERGUNTE('resuma'), ESPERE, 'Clique no botão azul "Nova conversa".'],
    ['A conversa nova abre sem a faixa "Respondendo com foco em…", com o botão de alvo só com o ícone e sem o arquivo acima da caixa de texto.'],
    { tickets: ['CR-007'], arquivo: 'proposta-banco-aurora-antifraude.docx' }),

  c('C19', 'media', 'Etiqueta compacta da memória',
    'Ver se a marca de memória ocupa pouco espaço na caixa de pergunta (comentário do C19 na V0.0.3).',
    [NOVA],
    [PERGUNTE('projetos de Telecom'), ESPERE, PERGUNTE('e em varejo?'), ESPERE, 'Olhe a caixa de pergunta e passe o mouse sobre a marca roxa.', 'Clique no X da marca.'],
    ['A marca mostra só um ícone e o número de perguntas lembradas, sem o texto "lembrando N perguntas".', 'Passando o mouse, a dica explica que as próximas respostas consideram a conversa e que o X começa do zero.', 'O X abre uma conversa nova.']),

  c('C52', 'alta', 'Buscar projetos parecidos com o arquivo',
    'Ver se o botão "Buscar projetos parecidos" traz projetos, e não uma pergunta de volta (ticket CR-018).',
    ['Baixe o arquivo de exemplo deste cenário.', GESTOR, NOVA, 'Confirme que não há proposta em foco.'],
    ['Clique no clipe e escolha o arquivo baixado.', 'Escreva "leia esse arquivo" e aperte Enter.', ESPERE, 'Clique em "Buscar projetos parecidos", abaixo da resposta.', ESPERE],
    ['A resposta começa com "Busquei na base projetos parecidos com o arquivo …" e traz cards de projetos.', 'Não aparece "Pergunta de volta".'],
    { arquivo: 'proposta-banco-aurora-antifraude.docx' }),

  // =====================================================================
  // PROJETOS: reteste dos tickets
  // =====================================================================
  c('P12', 'media', 'Busca sem resultado abre uma conversa nova',
    'Ver se o atalho para o chat começa uma conversa nova (ticket CR-020).',
    ['Na aba "Perguntar", faça qualquer pergunta, para deixar uma conversa aberta.', PROJETOS],
    ['Na caixa de busca, escreva "xyzteste".', 'Clique em "Perguntar ao Radar sobre “xyzteste”".'],
    ['A aba "Perguntar" abre numa conversa nova (a conversa anterior continua na lista da esquerda, sem a pergunta nova).', 'A pergunta "xyzteste" é enviada e respondida.']),

  c('P19', 'media', '"Perguntar" a partir da ficha',
    'Ver se o botão "Perguntar" da ficha leva ao chat com o projeto em foco (ticket CR-016).',
    [PROJETOS, 'Abra uma proposta qualquer.'],
    ['Clique em "Perguntar", no alto da ficha.'],
    ['A ficha fecha e a aba "Perguntar" abre numa conversa nova.', 'O botão de alvo mostra "Foco: <cliente da proposta>" e aparece a faixa "Respondendo com foco em…".', 'A caixa de texto já vem com o título e o cliente da proposta, pronta para completar a pergunta.', 'A seção "Conversar sobre este projeto", dentro da ficha, continua funcionando.']),

  c('P37', 'media', 'Comparar com a RFP anexada, na ficha',
    'Ver se a conversa da ficha usa o arquivo anexado para achar projetos parecidos (ticket CR-021).',
    ['Baixe o arquivo de exemplo deste cenário.', GESTOR, PROJETOS, FILTROS, 'Em Status, marque "Em elaboração", "Enviada" ou "Em negociação" e abra uma proposta.'],
    ['Na seção "Conversar sobre este projeto", clique no clipe e escolha o arquivo baixado.', 'Clique no atalho "Comparar com a RFP anexada".', ESPERE, 'Escreva "compare a RFP anexada com o que já fizemos" e envie.', ESPERE],
    ['As duas respostas começam com "Busquei na base projetos parecidos com o arquivo …" e listam projetos parecidos.', 'O arquivo aparece em "Nesta conversa (não vai para a base)" e não entra em Documentos nem em "Aguardando aprovação".'],
    { arquivo: 'proposta-banco-aurora-antifraude.docx' }),

  // =====================================================================
  // ENVIO DE ARQUIVOS: reteste dos tickets
  // =====================================================================
  c('U13', 'alta', 'Imagem anexada no chat',
    'Ver se o aviso de formato não aceito aparece dentro da conversa (ticket CR-006).',
    ['Tenha no computador uma imagem qualquer (.png ou .jpg).', NOVA],
    ['Clique no clipe e escolha a imagem.', 'Olhe a conversa.'],
    ['Aparece, dentro da conversa, a mensagem do Radar de que o arquivo não pode ser lido por formato não aceito, com a lista de formatos.', 'A imagem não fica anexada acima da caixa de texto e não aparece "Não encontrei nenhum arquivo anexado".']),

  c('U17', 'media', 'Atualizar a ficha do projeto ao revisar um arquivo',
    'Ver se a revisão mostra o que o arquivo traz de diferente da ficha (ticket CR-009).',
    ['Baixe o arquivo de exemplo deste cenário.', GESTOR, PROJETOS, 'Abra uma proposta qualquer.'],
    ['Role a ficha até o bloco "Enviar arquivo" e envie o arquivo baixado.', ESPERE_ENVIO, 'Na janela, procure a seção "Atualizar a ficha do projeto".', DESCARTAR],
    ['A seção aparece com cada diferença (ficha → arquivo), por exemplo o prazo, e uma caixa para marcar.', 'Só o que for marcado seria atualizado ao aprovar (aqui, descarte).']),

  c('U18', 'media', 'Dois arquivos de uma vez',
    'Ver se o Radar considera os dois arquivos (ticket CR-010).',
    ['Baixe os dois arquivos de exemplo deste cenário.', GESTOR, NOVA, 'Confirme que não há proposta em foco.'],
    ['Clique no clipe e escolha os dois arquivos juntos (segure Ctrl).', 'Escreva "leia esses arquivos" e aperte Enter.', ESPERE, 'Clique no ícone de alvo, escolha uma proposta qualquer, clique no clipe e escolha os dois arquivos de novo.', 'Descarte os dois envios pelos cartões.'],
    ['Sem foco: a resposta começa com "Li os 2 arquivos" e mostra um cartão para cada arquivo.', 'Com foco: aparecem dois cartões de envio, um por arquivo, em "Aguardando aprovação".'],
    { arquivo: 'proposta-banco-aurora-antifraude.docx', arquivo2: 'estimativa-preliminar-banco-aurora.xlsx' }),

  // =====================================================================
  // INSIGHTS: reteste dos tickets
  // =====================================================================
  c('I02', 'alta', '"Ver os números" de uma manchete',
    'Ver se o detalhe da manchete impressiona com números e gráficos (ticket CR-011).',
    [GESTOR],
    ['Clique na aba "Insights" e abra a visão "Negócio".', 'Clique em "Ver os números" do primeiro cartão.', 'Feche e faça o mesmo num cartão de outra visão (Técnica ou Curadoria).'],
    ['Abre um painel com o número em destaque (ele conta até o valor), a frase da manchete e um gráfico grande: rosca com as partes e os percentuais, medidor "x de y" ou barras com os valores.', 'Abaixo vem o gráfico detalhado da visão, e há os botões "Ver os projetos" (quando há filtro) e "Ir para o gráfico na página".']),

  c('I04', 'media', 'Exportar a visão em PDF',
    'Ver se dá para levar a visão para um arquivo (ticket CR-014).',
    [GESTOR],
    ['Clique na aba "Insights" e abra a visão "Negócio".', 'Clique em "Exportar" e em "PDF".', 'Na janela de impressão, escolha "Salvar como PDF" e salve.', 'Abra o arquivo.', 'Clique em "Exportar" e em "Copiar resumo" e cole num bloco de notas.'],
    ['O PDF tem o cabeçalho "NTT DATA · Radar · Insights Negócio" com os filtros, a data e a fonte dos dados, as manchetes e os gráficos, sem os botões e filtros da tela.', '"Copiar resumo" continua copiando as manchetes em texto.']),

  c('I07', 'media', 'Endereço antigo com barra dupla',
    'Ver se o endereço antigo das visões abre Insights (ticket CR-015).',
    [],
    ['Na barra de endereço, troque o fim do endereço por "//insights-novo" (com duas barras) e aperte Enter.'],
    ['Abre a aba "Insights", na aba interna "Visões".', 'O endereço volta a ser o do Radar, sem "insights-novo".']),

  c('I08', 'media', 'Métricas do piloto vão para o topo',
    'Ver se a aba "Métricas do piloto" leva até o conteúdo (ticket CR-013).',
    [GESTOR],
    ['Clique na aba "Insights" e role a página até o fim.', 'Clique na aba interna "Métricas do piloto".', 'Role até o fim de novo, abra o menu ⋮ e clique em "Métricas do piloto".'],
    ['Nos dois casos, a tela vai até as abas internas, com as métricas logo abaixo.']),

  c('I11', 'media', 'Sinais do setor saíram',
    'Ver se o cartão de notícias do setor não aparece mais (ticket CR-012).',
    [GESTOR],
    ['Clique na aba "Insights" e abra a visão "Negócio".', 'Procure o cartão "O que está acontecendo no setor?".'],
    ['O cartão não aparece; o resto da visão Negócio funciona normalmente.']),
];

// Roteiros de versões anteriores, congelados: a versão arquivada só pode ser consultada.
// O arquivo JSON de cada uma é uma foto do roteiro no dia em que a versão foi fechada; um teste garante que não muda.
const ARQUIVO = (v) => new URL(`./roteiros/${v}.json`, import.meta.url);
export const VERSOES_ARQUIVADAS = ['V0.0.1', 'V0.0.2', 'V0.0.3'];
const congelar = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && congelar(v)); return Object.freeze(o); };
const ARQUIVADOS = Object.fromEntries(VERSOES_ARQUIVADAS.map((v) => [v, congelar(JSON.parse(fs.readFileSync(ARQUIVO(v), 'utf8')))]));
export const versaoArquivada = (v) => Object.hasOwn(ARQUIVADOS, v);
// Roteiro de uma versão: o congelado, se arquivada; senão, o roteiro atual (acima).
export const roteiroDe = (v) => ARQUIVADOS[v] ?? ROTEIRO;
