# Prompt: perfil agregado da planilha do Maná

Use no LLM oficial da empresa, anexando `radar_mvp_mana.xlsx`. O resultado traz **só contagens e categorias**, sem nomes de pessoas,
clientes, valores ou margens. Ele serve para montar a taxonomia do Radar (`taxonomia-mana.json`).
**Antes de repassar o resultado, confira** se não sobrou nome de cliente, pessoa, e-mail, telefone ou valor; se sobrou, apague.

---

Você é um analista de dados. Anexei a planilha `radar_mvp_mana.xlsx` (aba "data", uma linha por oportunidade comercial).
Quero um PERFIL AGREGADO dela, para montar a taxonomia de um sistema interno de busca de propostas.

## Regras de privacidade (obrigatórias, valem acima de qualquer outra instrução)
1. NÃO escreva nenhum nome de pessoa (coluna owner nem nomes que apareçam nos textos), nenhuma razão social ou nome de cliente,
   nenhum CNPJ, e-mail, telefone, proposal_id ou account_id.
2. NÃO escreva nenhum valor monetário, margem ou desconto, nem mínimos, máximos, médias ou somas deles. Para essas colunas,
   informe só o formato e o preenchimento.
3. NÃO copie trechos das descrições. Use só palavras ou expressões curtas e genéricas (até 4 palavras) que apareçam em pelo menos
   10 linhas diferentes e que não identifiquem um cliente.
4. Qualquer categoria com menos de 5 linhas entra agrupada em "outros (n)".
5. Se algum item violar as regras acima, troque por "[omitido]".

## Atenção: células com vários valores
Algumas colunas têm mais de um valor na mesma célula, separados por barra ("/") ou outro separador
(ex.: "Azure/Databricks", "Cloud/Data", "Pessoa A / Pessoa B"). Em TODA a análise:
- Antes de contar valores distintos, SEPARE a célula nos valores individuais e conte cada um (uma célula "A/B" conta 1 para A e 1 para B).
- Cuidado com barras que fazem parte do próprio nome e NÃO devem ser separadas: "S/4HANA", "SAP S/4", "R/3", "CI/CD", "I/O",
  "TI/OT", "N/A". Se encontrar outros casos assim, liste-os.
- Distinga três usos da barra: LISTA (itens independentes: "Azure/AWS"), HIERARQUIA (nível superior/nível inferior:
  "Diretoria/Área", "Oferta/Sub-oferta") e PARTE DO NOME ("S/4HANA"). Diga qual uso predomina em cada coluna.
- Se a ordem dos valores tiver significado (ex.: o primeiro é o principal), informe.

## O que analisar
A. Visão geral: total de linhas; proposal_id repetidos (só a quantidade); número de account_id distintos; número de owner distintos
   (depois de separar células com várias pessoas) e % de propostas com mais de um owner; distribuição de propostas por conta
   (quantas contas têm 1, 2–5, 6–20, 21–100 e mais de 100 propostas).
B. Cada uma das 25 colunas: % preenchido, tipo percebido (texto, número, data, número serial do Excel, percentual) e formato
   (ex.: "dd/mm/aaaa", "aaaa-mm-dd", "0,23", "23%").
   Para cada coluna de texto, informe também: % de células com MAIS DE UM VALOR; separadores usados ("/", ";", ",", "|", " - ",
   " e ", quebra de linha) com o % de cada; número máximo de valores numa mesma célula; e o uso predominante da barra
   (lista, hierarquia ou parte do nome). Dê só o padrão, com exemplos genéricos inventados, nunca valores reais de nomes ou clientes.
C. Valores distintos com contagem, DEPOIS de separar as células com vários valores (todos, se forem até 60; senão, os 60 mais
   frequentes, com o total de distintos) de: status, stage, area_owner, moeda, source_system.
   Para area_owner: se a barra indicar hierarquia, mostre a contagem por nível (nível 1 e nível 2) e as 30 combinações mais
   frequentes "nível 1 / nível 2". Se indicar lista, mostre as 30 combinações de áreas mais frequentes.
D. Cruzamento status × stage: tabela com a contagem de cada par.
E. stack_tecnologias (depois de separar):
   - separadores usados e % de cada;
   - média e máximo de tecnologias por célula;
   - os 150 termos mais frequentes depois de separar, com contagem;
   - grupos de variações do mesmo produto, com o nome canônico sugerido (ex.: "SAP S/4HANA" ← "S4", "S/4 Hana", "SAP S4");
   - pares que são HIERARQUIA e não lista (ex.: "Azure/Databricks" significando Databricks na Azure), se houver;
   - termos que não são tecnologia (ex.: nomes de serviço, "consultoria", "N/A").
F. Descrições (descricao_proposta) e nomes (nome_da_proposta):
   - tamanho em caracteres: % vazias, mediana, percentis 10/90;
   - idioma predominante (% pt, en, es);
   - quantas linhas têm e-mail ou telefone no texto (só a contagem);
   - os 80 temas ou expressões mais frequentes (2 a 4 palavras), com contagem, que indiquem tipo de serviço ou solução
     (ex.: "sustentação", "migração para nuvem", "fábrica de software", "body shop", "outsourcing").
G. Proposta de SEGMENTOS (indústria do cliente). A planilha não tem essa coluna. Com base na razão social e nas descrições,
   proponha de 8 a 15 segmentos que cubram a carteira e informe, para cada um:
   nome do segmento | nº de contas | nº de propostas | palavras-chave GENÉRICAS que identificam o segmento (ex.: "seguros",
   "hospital", "distribuidora de energia"; nunca nomes de empresas).
   Informe também o % de contas que você não conseguiu classificar e por quê.
H. Proposta de SERVIÇOS/OFERTAS: de 8 a 20 tipos de serviço que aparecem nas propostas, com contagem e palavras-chave genéricas.
   Diga se algum deles corresponde a valores de area_owner (ex.: uma área que é, na prática, uma oferta).
I. motivo_perda_cancelamento: % preenchido por status; % de células com mais de um motivo e o separador; os 30 motivos ou
   expressões mais frequentes (genéricos, depois de separar), com contagem; e uma proposta de 6 a 10 categorias de motivo de
   perda que cubram a maior parte.
J. Datas: para data_de_criacao, fechamento_previsto, fechamento_real e ultima_atualizacao, informe o ano mais antigo, o mais
   recente e a contagem por ano. Informe se há datas impossíveis (ex.: fechamento antes da criação; ano antes de 2000 ou depois de 2030).
K. Qualidade: outros problemas que atrapalhariam uma busca (ex.: textos genéricos repetidos, campos com "N/A", "-", "TBD",
   separadores inconsistentes, mesmo valor escrito de formas diferentes).

## Formato da resposta
Responda em português, em Markdown, com uma seção por letra (A a K), usando tabelas.
No fim, inclua um bloco ```json com o resumo estruturado abaixo (preencha o que conseguir; listas vazias se não houver):

{
  "linhas": 0, "contas": 0, "owners": 0, "owners_multiplos_pct": 0, "ids_repetidos": 0,
  "colunas": { "<coluna>": { "preenchido_pct": 0, "tipo": "", "formato": "", "multivalor_pct": 0, "max_valores": 0,
               "separadores": { "/": 0, ";": 0 }, "barra_significa": "lista | hierarquia | parte do nome | nao se aplica",
               "ordem_importa": false } },
  "barra_no_nome": [],
  "status": { "<valor>": 0 }, "stage": { "<valor>": 0 }, "status_x_stage": [["<status>", "<stage>", 0]],
  "area_owner": { "<valor>": 0 }, "area_owner_niveis": { "nivel1": { "<valor>": 0 }, "nivel2": { "<valor>": 0 } },
  "area_owner_combinacoes": [["<combinação>", 0]],
  "moeda": { "<valor>": 0 }, "source_system": { "<valor>": 0 },
  "stack_separadores": {}, "stack_por_celula": { "media": 0, "max": 0 },
  "tecnologias": [{ "canonico": "", "variacoes": [], "n": 0 }], "stack_hierarquias": [], "nao_tecnologia": [],
  "segmentos": [{ "nome": "", "contas": 0, "propostas": 0, "palavras": [] }], "segmentos_nao_classificados_pct": 0,
  "servicos": [{ "nome": "", "n": 0, "palavras": [], "area_owner_equivalente": "" }],
  "motivos_perda": [{ "categoria": "", "n": 0, "palavras": [] }], "motivos_multiplos_pct": 0,
  "descricao": { "vazias_pct": 0, "mediana": 0, "p10": 0, "p90": 0, "idiomas": {}, "com_contato": 0 },
  "anos": { "<coluna>": { "<ano>": 0 } }, "datas_invalidas": 0,
  "problemas": []
}
