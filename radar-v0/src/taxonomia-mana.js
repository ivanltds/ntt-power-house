// Taxonomia da base real do Maná, montada a partir do PERFIL AGREGADO da planilha (docs/mana/prompt-perfil-planilha.md),
// sem nenhum nome de cliente ou pessoa. Edite aqui para ajustar a classificação; a próxima importação já usa.
//
// O que o perfil mostrou e como cada coluna é tratada:
//   - stack_tecnologias NÃO traz tecnologias: são 3 códigos de oferta/indústria da NTT separados por "|"
//     (em 69% das linhas os 3 são iguais). Vírgula e "&" fazem parte do rótulo ("FINANCE, RISK & COMPLIANCE").
//     Cada código vira SERVIÇO (OFERTAS), TECNOLOGIA (só os poucos que são produto) ou pista de SEGMENTO (INDUSTRIAS).
//   - area_owner é a área da NTT dona da oportunidade; a barra indica hierarquia ("SOLUTIONS/LAUNCH"). Algumas áreas
//     são verticais de indústria (BANKING, INSURANCE…) e também servem de pista de segmento.
//   - Segmento não existe na planilha: é deduzido por conta (account_id), somando as pistas de todas as propostas
//     da conta (razão social, área, códigos de oferta, descrição). Uma lista conta -> segmento curada pelo gestor
//     (segmentos-por-conta) tem prioridade.
//   - nome_da_proposta segue "OPP-NNNNNN-ÁREA": não descreve o projeto; o título vem da descrição.
//   - motivo_perda_cancelamento tem só 5 valores, em inglês (um com erro de grafia).

// Segmentos (nomes canônicos do Radar; os novos foram acrescentados em lexicon.js) e palavras GENÉRICAS que os
// identificam na razão social e na descrição (sem acento, minúsculas).
export const SEGMENTOS = {
  'Serviços Financeiros': ['banco', 'bank', 'bancario', 'cartao', 'cartoes', 'pagamento', 'pagamentos', 'adquirencia', 'adquirente', 'credito', 'financeira', 'financeiro',
    'investimentos', 'corretora', 'asset', 'capitalizacao', 'consorcio', 'fintech', 'open finance', 'pix', 'tesouraria', 'cambio'],
  'Seguros': ['seguro', 'seguros', 'seguradora', 'previdencia', 'resseguro', 'resseguros', 'sinistro', 'sinistros', 'apolice', 'apolices', 'corretora de seguros'],
  'Telecom': ['telecom', 'telecomunicacoes', 'telefonica', 'telefonia', 'celular', 'operadora movel', 'banda larga', 'fibra', 'midia', 'comunicacao', 'tv por assinatura', 'radiodifusao'],
  'Utilities / Energia': ['energia', 'eletrica', 'eletricidade', 'distribuidora de energia', 'transmissora', 'geradora', 'saneamento', 'agua', 'gas natural', 'utilities', 'concessionaria de energia'],
  'Bens de Consumo': ['bebidas', 'cervejaria', 'alimentos', 'alimenticia', 'higiene', 'cosmeticos', 'beleza', 'bens de consumo', 'consumo'],
  'Varejo': ['varejo', 'varejista', 'loja', 'lojas', 'farmacia', 'drogaria', 'supermercado', 'supermercados', 'atacado', 'atacadista', 'e-commerce', 'ecommerce', 'magazine', 'marketplace'],
  'Óleo, Gás e Mineração': ['petroleo', 'petroleos', 'oleo e gas', 'mineracao', 'mineradora', 'combustiveis', 'combustivel', 'refinaria', 'siderurgica'],
  'Manufatura': ['industria', 'industrial', 'manufatura', 'fabrica', 'automotivo', 'automotiva', 'montadora', 'quimica', 'siderurgia', 'metalurgica', 'papel e celulose', 'embalagens'],
  'Saúde': ['saude', 'hospital', 'hospitalar', 'diagnostico', 'diagnosticos', 'laboratorio', 'laboratorios', 'medicina', 'operadora de saude', 'farmaceutica', 'clinica'],
  'Logística': ['logistica', 'transporte', 'transportes', 'aviacao', 'aerea', 'aeroporto', 'rodovia', 'rodovias', 'concessao', 'concessoes', 'ferrovia', 'portos', 'porto', 'frete'],
  'Agronegócio': ['agro', 'agronegocio', 'agricola', 'trading', 'comercio exterior', 'graos', 'cooperativa agricola'],
  'Setor Público': ['governo', 'secretaria', 'prefeitura', 'ministerio', 'autarquia', 'agencia publica', 'organismo internacional', 'setor publico', 'tribunal'],
  'Educação': ['educacao', 'ensino', 'universidade', 'faculdade', 'escola'],
  'Tecnologia e Consultoria': ['tecnologia da informacao', 'servicos de ti', 'software', 'consultoria', 'sistemas', 'informatica', 'tecnologia'],
};

// Códigos de oferta (stack_tecnologias) e áreas (area_owner) que indicam a INDÚSTRIA do cliente.
export const INDUSTRIAS = {
  'Serviços Financeiros': ['BANKING', 'BANKING FINANCIAL SERVICES', 'CORPORATE & INVESTMENT BANKING', 'CORPORATE BANKING', 'RETAIL BANKING', 'COMMERCIAL BANKING',
    'CAPITAL MARKETS', 'PAYMENTS & CONSUMER', 'ASSET & WEALTH MANAGEMENT', 'FINANCIAL CRIME PREVENTION', 'CORE BANKING MODERNIZATION'],
  'Seguros': ['INSURANCE'],
  'Telecom': ['TELECOM', 'TELCO & MEDIA', 'MEDIA', 'OPEN TELCO IT', 'TELCO OPERATIONS'],
  'Utilities / Energia': ['UTILITIES'],
  'Setor Público': ['PUBLIC SECTOR'],
  'Manufatura': ['INDUSTRY', 'AEROSPACE', 'AEROESPACIAL CIBER'],
};

// Peso de cada pista na votação do segmento.
export const PESOS = { razao_social: 3, industria: 2, descricao: 1 };

// Códigos de oferta -> serviços do Radar (nomes canônicos de SERVICES em lexicon.js).
export const OFERTAS = {
  'Engenharia de Dados': ['D&A', 'DA', 'DS&A', 'DS&BA', 'NEW DATA ENGINEERING', 'NEW DATA PLATFORMS', 'DATA APPLICATIONS'],
  'Analytics & BI': ['D&A', 'DA', 'DS&A', 'DS&BA'],
  'Governança de Dados': ['DATA GOVERNANCE & MANAGEMENT', 'DATA STRATEGY & PROGRAMS', 'RISK, FIN, COMPL. & DATA STRAT'],
  'Data Science / ML': ['DATA CONS. & DECISION ENG.'],
  'IA Generativa': ['AI & INTELLIGENT SOLUTIONS', 'CONVERSATIONAL AI'],
  'Automação de Processos': ['HYPERAUTOMATION', 'RPA', 'SERVICENOW', 'ITSM PLATFORMS & SERVICES', 'ITOM PLATFORMS & ENGINEERING'],
  'CRM': ['CRM', 'SALESFORCE', 'MS BIZAPPS DYNAMICS', 'CRM STRATEGY', 'CUSTOMER & COMMERCIAL MGMT'],
  'ERP': ['ERP', 'SAP DIGITAL', 'ERP STRATEGY', 'HXM', 'CORE HR', 'ENTERPRISE PERFORMANCE MGNT.'],
  'Qualidade de Software': ['QS', 'CONTINUOUS QUALITY', 'SPECIALITIES FOR QUALITY', 'QUALITY FOR ENTERPRISE APPS.', 'QUALITY TRANSFORMATION', 'INTELLIGENCE FOR QUALITY'],
  'Cibersegurança': ['CYBER', 'CYBERSECURITY', 'STRAT., SEC. GOV. & RISK MGMT.', 'PRIVACY & SECURITY BY DESIGN', 'OFFENSIVE SECURITY', 'SECURITY MON. & INC. RESP.',
    'IDENTITY & ACCESS MANAGEMENT', 'THREAT INTELLIGENCE', 'CYBERSECURITY CULTURE & TALENT', 'BUSINESS CONT. & IT RESIL.'],
  'Experiência Digital': ['DX', 'DX & FRONTEND PLATFORMS', 'DIGITAL EXP. DSGN. & RSRCH.', 'DIGITAL CREATIVE DESIGN', 'MODERN CHANNELS', 'MOBILE PLATFORMS',
    'DIGITAL COMMERCE PLATFORMS', 'EXP. OPT. & MARTECH PLTFMS.', 'SPATIAL COMPUTING', 'DIGITAL EXPERIENCE', 'TANGITY DESIGN'],
  'Infraestrutura e Workplace': ['IT INFRASTRUCTURE', 'HYBRID DATA CENTER', 'NETWORK', 'PLATFORM PROVISIONING', 'DIGITAL WORKPLACE', 'WORKPLACE MANAGEMENT PLATFORM',
    'WORKPLACE DEVICE SUPPORT', 'WORKPLACE OMNICHANNEL SUPPORT', 'MODERN WORKPLACE STRATEGY', 'EMPLOYEE COLLABORATION', 'EMPLOYEE EXPERIENCE ENABLEMENT',
    'IT OUTSOURCING OPERATIONS', 'INFRASTRUC SERV (IS)'],
  'Migração para Nuvem': ['CLOUD NATIVE & MODERNIZATION', 'PLATFORM ENGINEERING', 'COMPOSABLE & SVRLS. PLTFMS.', 'ENT & CLOUD SLS'],
  'Desenvolvimento de Aplicações': ['AS', 'APPLICATIO SERV (AS)', 'APPLICATION DEVELOPMENT', 'MODERN APPLICATIONS', 'CORE MODERNIZATION', 'API ECOSYSTEM PLATFORMS',
    'ARCH. STRAT. & PLTFM. TRANSF.', 'ENTERPRISE PLATFORMS ARCH.', 'CORE BANKING MODERNIZATION'],
  'Sustentação / AMS': ['APPLICATION PORTFOLIO MGMT.'],
  'Business Process Services': ['BPS'],
  'Change Management': ['T&OT', 'TALENT', 'TALENT & ORG. TRANSF.', 'AGILE'],
  'Consultoria Estratégica': ['S&O', 'OPERATIONS', 'OPERATIONS STRATEGY', 'SUPPLY & OPERATIONS MGMT', 'SUPPLY CHAIN & LOGISTICS', 'STRATEGIC VALUE & ADVISORY', 'SV',
    'CUSTOMER & MKTG. STRATEGY', 'FINANCE & COMPLIANCE', 'FINANCE, RISK & COMPLIANCE', 'VALUE CHAIN & PRODUCTS', 'IT GOVERNANCE', 'IT GOVERNANCE TRANSFORMATION', 'CORPORATE SERVICES'],
};

// Os poucos códigos que são produto de mercado -> tecnologias do Radar (TECHNOLOGIES em lexicon.js).
export const PRODUTOS = {
  'Salesforce': ['SALESFORCE'],
  'ServiceNow': ['SERVICENOW', 'ITSM PLATFORMS & SERVICES'],
  'SAP': ['SAP DIGITAL'],
  'Microsoft Dynamics': ['MS BIZAPPS DYNAMICS'],
  'RPA': ['RPA'],
};

// Áreas com o nome cortado no Maná -> nome por extenso (o resto fica como está).
export const AREAS = {
  'APPLICATIO SERV (AS)': 'Application Services (AS)',
  'INFRASTRUC SERV (IS)': 'Infrastructure Services (IS)',
  'ENT & CLOUD SLS': 'Enterprise & Cloud Sales',
  'PC STRATEGICBUSINESS': 'PC Strategic Business',
};

// Etapas (stage) do Maná em português, para a ficha.
export const ETAPAS = {
  'idea': 'Ideia', 'qualify': 'Qualificação', 'proposal': 'Proposta', 'decision': 'Decisão', 'terms & conditions': 'Termos e condições',
  'won ready': 'Ganha (aguardando início)', 'closed won': 'Ganha', 'closed lost': 'Perdida', 'closed cancelled': 'Cancelada', 'closed no bid': 'No Bid',
};

// Motivos do Maná -> texto que a skill "por que perdemos" (src/motivos.js) reconhece.
export const MOTIVOS = {
  'commercial proposal': 'Proposta comercial (preço e condições)',
  'technical solution': 'Solução técnica (capacidade técnica)',
  'techinical solution': 'Solução técnica (capacidade técnica)',
  'withdraw by customer': 'Cliente desistiu',
  'relationship': 'Relacionamento',
  'others': 'Outros (não especificado)',
};

// Rótulos que, nas descrições, vêm seguidos de nome (e às vezes e-mail) de pessoas. O nome é removido.
export const ROTULOS_DE_PESSOA = ['sub client manager', 'client manager', 'responsavel tecnico', 'responsavel comercial', 'governanca comercial', 'gerente de contas?',
  'account manager', 'ponto focal', 'sponsor', 'contato'];

// Índices prontos (código em maiúsculas -> lista).
const inverter = (mapa) => {
  const m = new Map();
  for (const [destino, codigos] of Object.entries(mapa)) for (const c of codigos) m.set(c, [...(m.get(c) ?? []), destino]);
  return m;
};
export const OFERTA_SERVICOS = inverter(OFERTAS);
export const OFERTA_PRODUTOS = inverter(PRODUTOS);
export const CODIGO_INDUSTRIA = inverter(INDUSTRIAS);
export const codigoConhecido = (c) => OFERTA_SERVICOS.has(c) || OFERTA_PRODUTOS.has(c) || CODIGO_INDUSTRIA.has(c);
