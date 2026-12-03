// Gera uma planilha FALSA no formato do arquivo do Maná (aba "data", 25 colunas), para testar a importação
// sem tocar nos dados reais. Clientes, pessoas e valores são inventados.
// Uso: node scripts/mana-falsa.js <saida.xlsx> [linhas=200]

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { writeZip } from '../src/extract/zip.js';
import { COLUNAS } from '../src/mana.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const letra = (i) => (i >= 26 ? letra(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

// Linhas -> XLSX mínimo. Duas abas ("leia-me" antes de "data") e células vazias omitidas, como no Excel.
export function planilha(linhas, cabecalho = COLUNAS) {
  const celula = (v, c, r) => {
    if (v === '' || v == null) return '';
    const ref = `${letra(c)}${r}`;
    return typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  const rows = [cabecalho, ...linhas.map((l) => cabecalho.map((h) => l[h] ?? ''))]
    .map((l, r) => `<row r="${r + 1}">${l.map((v, c) => celula(v, c, r + 1)).join('')}</row>`).join('');
  const sheet = (corpo) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${corpo}</sheetData></worksheet>`;
  return writeZip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="leia-me" sheetId="1" r:id="rId1"/><sheet name="data" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': sheet('<row r="1"><c r="A1" t="inlineStr"><is><t>Planilha de teste (dados inventados)</t></is></c></row>'),
    'xl/worksheets/sheet2.xml': sheet(rows),
  });
}

// Gerador determinístico (mesma semente, mesma planilha).
function aleatorio(semente = 7) {
  let s = semente;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

const CLIENTES = ['Energia Horizonte S.A.', 'Banco Pampa Digital S/A', 'Seguradora Vela Azul', 'Hospital Rio Claro', 'Telecom Sertão Conecta', 'Rede Mercado Bom Dia',
  'Cooperativa Agro Planalto', 'Prefeitura de Vila Serena', 'Transportes Via Leste', 'Metal Forte Indústria', 'Saneamento Águas Claras', 'Grupo Aurora Participações'];
// Formato do Maná (perfil agregado): nome "OPP-NNNNNN-ÁREA", stack com 3 códigos de oferta separados por "|",
// área da NTT (às vezes "NÍVEL1/NÍVEL2"), stage e motivo em inglês, "fechamento previsto" 2999 quando não há data.
const TEMAS = [['Plataforma de dados para unificar dados de clientes', 'D&A | D&A | NEW DATA ENGINEERING', 'DS&BA'],
  ['Prevenção a fraudes com machine learning em tempo real', 'BANKING FINANCIAL SERVICES | DA | FINANCIAL CRIME PREVENTION', 'BANKING'],
  ['Assistente com IA generativa para o atendimento', 'AI & INTELLIGENT SOLUTIONS | DX | CONVERSATIONAL AI', 'TECHNOLOGY'],
  ['Migração para SAP S/4HANA com sustentação', 'ERP | ERP | SAP DIGITAL', 'APPLICATIO SERV (AS)'],
  ['Automação de testes e qualidade de software', 'QS | QS | CONTINUOUS QUALITY', 'EAS EVOLVING ADVANCE'],
  ['Alocação de profissionais em contrato guarda-chuva', 'MAPPS | MAPPS | MAPPS', 'TECHNOLOGY'],
  ['Implantação de Salesforce Sales Cloud', 'CRM | CRM | SALESFORCE', 'ENT & CLOUD SLS'],
  ['Renovação de serviços de infraestrutura e data center', 'IT INFRASTRUCTURE | IT INFRASTRUCTURE | HYBRID DATA CENTER', 'INFRASTRUC SERV (IS)'],
  ['Programa de segurança da informação', 'CYBER | CYBER | IDENTITY & ACCESS MANAGEMENT', 'CYBERSECURITY'],
  ['Lançamento de nova oferta digital', 'SOLUTIONS | DX | DX & FRONTEND PLATFORMS', 'SOLUTIONS/LAUNCH']];
const PESSOAS = ['Ana Teste', 'Bruno Exemplo', 'Carla Ficticia', 'Diego Modelo', 'Elisa Amostra'];
const STATUS = [['Ganha', 'Closed Won'], ['Perdida', 'Closed Lost'], ['Cancelada', 'Closed Cancelled'], ['No Bid', 'Closed No Bid'], ['Em andamento', 'Proposal'], ['Em andamento', 'Idea']];
const MOTIVOS = ['Commercial Proposal', 'Others', 'Withdraw by Customer', 'Technical Solution', 'Relationship', 'Techinical Solution'];

export function linhasFalsas(n = 200, semente = 7) {
  const r = aleatorio(semente);
  const um = (l) => l[Math.floor(r() * l.length)];
  const serial = (ano, mes, dia) => Math.round(Date.UTC(ano, mes - 1, dia) / 86400000 + 25569);
  return Array.from({ length: n }, (_, i) => {
    const cliente = um(CLIENTES);
    const [tema, stack, area] = um(TEMAS);
    const [status, stage] = um(STATUS);
    const ano = 2023 + Math.floor(r() * 3);
    const mes = 1 + Math.floor(r() * 12);
    const fechado = status !== 'Em andamento';
    const usd = r() < 0.05;
    const pid = `OPP-${String(100000 + i)}`;
    return {
      proposal_id: pid, account_id: 5000 + CLIENTES.indexOf(cliente), razao_social: cliente, cnpj_id_fiscal: '',
      nome_da_proposta: `${pid}-${area.split('/')[0]}`,
      // Como no Maná, parte das descrições traz o "Client Manager" com nome e e-mail (para testar a remoção).
      descricao_proposta: `${tema}. ${i % 50 === 0 ? 'Client Manager: Fulano Teste fulano.teste@exemplo.com, (11) 91234-5678.' : ''}`.trim(),
      status, stage, owner: um(PESSOAS), area_owner: area, data_de_criacao: serial(ano, mes, 5),
      fechamento_previsto: fechado || r() < 0.5 ? `${ano}-${String(mes).padStart(2, '0')}-28` : 401768,
      moeda: usd ? 'USD' : 'BRL', valor_total: Math.round(200000 + r() * 4_000_000), margem_praticada: Math.round((0.1 + r() * 0.3) * 1000) / 1000, source_system: 'MANA',
      ultima_atualizacao: serial(ano, Math.min(12, mes + 1), 10), inicio_previsto: `01/${String(mes).padStart(2, '0')}/${ano + 1}`, fim_previsto: `30/${String(Math.min(12, mes + 5)).padStart(2, '0')}/${ano + 1}`,
      inicio_real: '', fim_real: '', desconto: '', stack_tecnologias: stack, fechamento_real: fechado ? serial(ano, Math.min(12, mes + 2), 15) : '',
      motivo_perda_cancelamento: status === 'Perdida' ? um(MOTIVOS) : '',
    };
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [saida = 'mana-falsa.xlsx', n = '200'] = process.argv.slice(2);
  fs.writeFileSync(saida, planilha(linhasFalsas(Number(n))));
  console.log(`${saida}: ${n} linhas inventadas`);
}
