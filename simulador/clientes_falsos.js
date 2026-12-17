// Clientes falsos: N clientes inventados conversam com o simulador do bot da Marta (sem WhatsApp, sem IA paga).
// Uso: node clientes_falsos.js <pasta dos fluxos> [quantidade=200] [semente=1]
// Cada cliente tem um jeito de escrever e uma intenção (quantidade, endereço, nome, dia).
// No fim compara o pedido gravado com a intenção e lista onde o bot travou, errou ou chamou a Marta.
const fs = require('fs'), path = require('path');
const DIR = process.argv[2], N = Number(process.argv[3] || 200), SEED = Number(process.argv[4] || 1);

// ---------- relógio falso (SP) ----------
const RealDate = Date;
function agora(isoSP) { const t = new RealDate(isoSP + ':00-03:00').getTime();
  global.Date = class extends RealDate { constructor(...a) { if (a.length === 0) super(t); else super(...a); } static now() { return t; } }; }

// ---------- carrega o código do bot ----------
const sub1 = JSON.parse(fs.readFileSync(path.join(DIR, fs.readdirSync(DIR).find(f => f.includes('SUB 01'))), 'utf8'));
const det = sub1.nodes.find(n => n.name === 'Atendimento determinístico do cliente').parameters.jsCode;
const run = (json, nodes) => { const $ = n => { if (!(n in nodes)) throw new Error('nó não executado: ' + n);
  return { item: { json: nodes[n] }, first: () => ({ json: nodes[n] }), all: () => [].concat(nodes[n]).map(j => ({ json: j })) }; };
  return new Function('$', '$json', '$input', det)($, json, { all: () => [] })[0].json; };

const B30 = { codigo: '30B', tipo: 'BRANCO', quantidadeOvos: 30, nome: '30 ovos Brancos', preco: 25.5, ativo: true, estoqueLivre: 60 };
const CF = { aceitarPedidos: true, controleEstoqueAtivo: true, pixAtivo: true, pixCopiaECola: true, chavePix: '00000000-0000-4000-8000-000000000000',
  pixNomeRecebedor: 'NOME DO RECEBEDOR', pagamentoNaEntrega: false, atendimento24h: false, atendimentoSegSexInicio: 8, atendimentoSegSexFim: 16,
  atendimentoSabInicio: 7.5, atendimentoSabFim: 9, opcoesDataEntrega: 3, tiposOvos: [{ codigo: 'BRANCO', nome: 'Ovos Brancos', ativoMenu: true }], catalogoProdutos: [B30] };
const HIST = { historicoEncontrado: true, ultimoPedido: { nome: 'Ana', produto: '2x 30 ovos Brancos', quantidade: '2', totalAnterior: 'R$ 51,00', bairro: 'Centro',
  endereco: 'Rua A, 10, Itaverde/SP', pagamento: 'Pix', status: 'Entregue' } };

// ---------- sorteio com semente (repetível) ----------
let s = SEED >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = a => a[Math.floor(rnd() * a.length)], chance = p => rnd() < p;

const RUAS = ['Rua Visconde do Rio Branco', 'Rua Expedicionário Rui Barbosa', 'Avenida Independência', 'Rua Dr. Pedro Costa', 'Rua Sete de Setembro',
  'Rua Anísio Ortiz Monteiro', 'Avenida Tiradentes', 'Rua Benedito Cursino dos Santos', 'Rua das Flores', 'Rua Marechal Deodoro', 'Avenida Itália', 'Rua Imaculada Conceição'];
const BAIRROS = ['Centro', 'Jardim das Nações', 'Independência', 'Esplanada Independência', 'Jardim Russi', 'Vila São José', 'Parque Três Marias', 'Chácara do Visconde', 'Barranco', 'Jardim Ana Rosa'];
const NOMES = ['Maria', 'Ana Paula', 'João', 'Carla', 'Jefferson', 'Beatriz', 'Seu Zé', 'Dona Cida', 'Luciana', 'Rafael', 'Bruna', 'Marcos', 'Tereza', 'Gabriel'];
const NUM_EXT = ['', 'uma', 'duas', 'tres', 'quatro', 'cinco', 'seis'];
const ESTILOS = ['numerico', 'numerico', 'livre', 'livre', 'tudo_junto', 'erros', 'indeciso', 'perguntador', 'antigo', 'condominio', 'trabalho', 'rural', 'horario'];

const tira = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
const erra = t => { let x = tira(t).toLowerCase(); if (x.length > 5 && chance(0.6)) { const i = 1 + Math.floor(rnd() * (x.length - 3)); x = x.slice(0, i) + x[i + 1] + x[i] + x.slice(i + 2); } return x; };

function novoCliente(id) {
  const estilo = pick(ESTILOS);
  const p = { id, estilo, qtd: chance(0.08) ? 15 + Math.floor(rnd() * 6) : 1 + Math.floor(rnd() * 5), rua: pick(RUAS), num: String(10 + Math.floor(rnd() * 900)),
    bairro: pick(BAIRROS), nome: pick(NOMES), dia: pick(['1', '2', '3', 'amanhã', 'terça', 'quinta', 'sábado']), log: [], fim: '' };
  if (estilo === 'condominio') p.compl = pick(['bloco 3 ap 12', 'casa 27', 'apto 104 torre B', 'bl 2 ap 31']);
  if (estilo === 'indeciso') p.qtdFinal = p.qtd + 1;
  if (estilo === 'trabalho') p.lugar = pick(['Clínica Sorriso', 'Loja Bom Preço', 'Escritório Contábil Silva', 'Farmácia Central', 'Padaria Pão Quente']);
  if (estilo === 'rural') { p.rua = pick(['Estrada do Barreiro', 'Estrada Municipal do Pinheiro', 'Rodovia Amador Bueno da Veiga']); p.num = 's/n'; p.lugar = pick(['Chácara Santa Luzia', 'Sítio Boa Vista', 'Chácara Dois Irmãos']); }
  return p;
}
const qtdTxt = p => p.estilo === 'numerico' ? String(p.qtd) : p.qtd <= 6 && chance(0.5) ? `${NUM_EXT[p.qtd]} bandejas` : `${p.qtd} bandejas`;
const endTxt = p => { if (p.endDito) return p.endDito; const e = `${p.rua}, ${p.num}${p.lugar ? ', ' + p.lugar : ''}${p.compl && p.estilo === 'condominio' && chance(0.5) ? ', ' + p.compl : ''}, ${p.bairro}`; return (p.endDito = p.estilo === 'erros' ? erra(e) : e); };

// o que o cliente responde em cada tela
function responde(p, r, turno) {
  const e = r.etapa, m = r.mensagem || '';
  if (turno === 0) {
    if (p.estilo === 'tudo_junto') return `oi bom dia, quero ${p.qtd} bandejas pra ${p.rua} ${p.num} ${p.bairro}, quem recebe é ${p.nome}`;
    if (p.estilo === 'perguntador') return pick(['oi, quanto ta a bandeja?', 'vcs entregam no ' + p.bairro + '?', 'boa tarde, tem ovo?']);
    return pick(['oi', 'bom dia', 'Olá, quero ovos', 'oi tudo bem?', 'boa tarde']);
  }
  if (p.estilo === 'perguntador' && turno === 3 && !p.perguntou) { p.perguntou = 1; return pick(['qual o horário da entrega?', 'aceita pix?', 'os ovos são frescos?']); }
  if (/menu|Fazer (um )?pedido|1️⃣/.test(m) && (e === 'menu' || e === 'pos_pedido') && !p.confirmado) return p.estilo === 'antigo' && /repetir/.test(m) ? (p.qtd = 2, p.repetiu = 1, '2') : p.estilo === 'numerico' ? '1' : pick(['1', 'quero fazer um pedido', 'quero ovos']);
  if (e === 'repetir') { p.qtd = 2; p.repetiu = 1; return '1'; }
  if (e === 'quantidade' || e === 'quantidade_livre' || e === 'produto_opcao') return qtdTxt(p);
  if (e === 'endereco_opcao') return p.estilo === 'antigo' ? '1' : '2';
  if (e === 'endereco' || e === 'alter_endereco') return endTxt(p);
  if (e === 'bairro' || e === 'alter_bairro') return p.bairro;
  if (e === 'recebedor' || e === 'alter_recebedor') return p.compl && p.estilo === 'condominio' ? `${p.nome} ${p.compl}` : p.estilo === 'erros' ? erra(p.nome) : chance(0.2) ? 'eu mesma' : p.nome;
  if ((e === 'data_entrega' || e === 'data_pre') && p.estilo === 'horario' && !p.avisou) { p.avisou = 1; return pick(['só chego em casa as 20h', 'só tem gente depois das 14h', 'depois das 10h facilita', 'só estou em casa a partir das 19h']); }
  if (e === 'data_entrega' || e === 'data_pre') { if (/não tem entrega|não está mais disponível|não entendi/i.test(m)) return pick(['1', '2', '3']); return p.dia; }
  if (e === 'confirmacao') {
    if (p.qtdFinal && !p.mudou) { p.mudou = 1; return pick(['2', 'quero mudar a quantidade']); }
    return p.estilo === 'numerico' ? '1' : pick(['1', 'sim', 'confirmo', 'pode', 'isso mesmo', 'fechado']);
  }
  if (e === 'alterar_pre') { if (/quantidade/i.test(m)) { p.qtd = p.qtdFinal; return /1️⃣[^\n]*(produto|quantidade)/i.test(m) ? '1' : 'quantidade'; } return '1'; }
  if (e === 'confirmando') return '1';
  if (e === 'adicionar_outro') return '2';
  return chance(0.5) ? '1' : 'sim';
}

// ---------- uma conversa ----------
function conversa(p) {
  let estado = '', r = { etapa: 'menu', mensagem: '' };
  const hist = p.estilo === 'antigo' ? HIST : { historicoEncontrado: false };
  const nodes = (m, extra = {}) => ({ 'CONFIGURAÇÃO - EDITE AQUI': CF, 'Dados': { message: m, chatId: `55129${String(p.id).padStart(8, '0')}@c.us`, pushName: p.nome },
    'Preparar histórico do cliente': hist, 'Pedidos do cliente (bot)': [], ...extra });
  const etapas = [];
  for (let t = 0; t < 18; t++) {
    const msg = responde(p, r, t);
    let x;
    try {
      x = run({ estadoPedidoRaw: estado }, nodes(msg));
      if (x.acao === 'ia') { p.usouIA = (p.usouIA || 0) + 1; // IA do jeito pior: não entendeu nada
        x = run({ text: 'NAO_SEI' }, nodes(msg, { 'Interpretar mensagem com IA': { text: 'NAO_SEI' }, 'Ler estado pedido determinístico': { estadoPedidoRaw: estado } })); }
    } catch (err) { p.fim = 'ERRO: ' + err.message; p.log.push(['cliente', msg], ['bot', 'ERRO ' + err.message]); return p; }
    p.log.push(['cliente', msg], ['bot', (x.mensagem || `[${x.acao}]`).slice(0, 400)]);
    if (x.registro26?.tipo && x.registro26.tipo !== 'ia_ajudou') (p.falhas = p.falhas || []).push(`${x.registro26.tipo}@${x.registro26.etapa}`);
    if (x.acao === 'humano') { p.fim = 'chamou a Marta'; return p; }
    if (x.acao === 'confirmar') { p.confirmado = 1; p.pedido = x.dadosPedido; p.fim = 'confirmou'; return confere(p); }
    estado = x.estadoJson || estado; r = x; etapas.push(x.etapa);
    if (etapas.length >= 4 && etapas.slice(-4).every(e2 => e2 === x.etapa)) { p.fim = `travou em ${x.etapa}`; return p; }
  }
  p.fim = 'não terminou em 18 mensagens'; return p;
}

// compara o pedido com o que o cliente queria
function confere(p) {
  const d = p.pedido, erros = [];
  if (Number(d.quantidade) !== p.qtd) erros.push(`quantidade ${d.quantidade} ≠ ${p.qtd}`);
  if (d.totalCentavos !== Math.round(p.qtd * B30.preco * 100)) erros.push(`total ${d.total} ≠ R$ ${(p.qtd * B30.preco).toFixed(2)}`);
  const rua = tira(p.endDito || p.rua).toLowerCase().split(',')[0].split(' ').slice(-1)[0];
  if (!p.repetiu && !tira(d.endereco).toLowerCase().includes(rua)) erros.push(`endereço "${d.endereco}" sem a rua`);
  if (!p.repetiu && p.num !== 's/n' && !tira(d.endereco).replace(/\D/g,'').includes(String(p.endDito || p.num).replace(/^[^,]*,/,'').replace(/,.*$/,'').replace(/\D/g,'') || p.num)) erros.push(`endereço "${d.endereco}" sem o número ${p.num}`);
  if (p.compl && p.estilo === 'condominio') { const n = (p.compl.match(/\d+/g) || []).join(' '); const tudo = tira(`${d.endereco} ${d.recebedor}`).toLowerCase();
    if (!(p.compl.match(/\d+/g) || []).every(k => tudo.includes(k))) erros.push(`complemento "${p.compl}" perdido (end: ${d.endereco} | rec: ${d.recebedor})`); }
  if (!d.dataEntrega) erros.push('sem data de entrega');
  if (erros.length) p.fim = 'PEDIDO ERRADO: ' + erros.join('; ');
  return p;
}

// ---------- roda ----------
agora(process.argv[5] || '2026-11-03T10:00');
const res = []; for (let i = 1; i <= N; i++) res.push(conversa(novoCliente(i)));
const grupo = {}; for (const p of res) { const k = p.fim.replace(/".*?"|\d+/g, '#').slice(0, 70); (grupo[k] = grupo[k] || []).push(p); }
console.log(`\n${N} clientes falsos (semente ${SEED})\n`);
for (const [k, v] of Object.entries(grupo).sort((a, b) => b[1].length - a[1].length)) console.log(String(v.length).padStart(4), ' ', k);
const porEstilo = {}; for (const p of res) { const e = porEstilo[p.estilo] = porEstilo[p.estilo] || { n: 0, ok: 0, ia: 0 }; e.n++; if (p.fim === 'confirmou') e.ok++; if (p.usouIA) e.ia++; }
console.log('\npor estilo (confirmou certo / total, quantos precisaram de IA):');
for (const [k, v] of Object.entries(porEstilo)) console.log(`  ${k.padEnd(12)} ${v.ok}/${v.n}   IA: ${v.ia}`);
const ruins = res.filter(p => p.fim !== 'confirmou');
fs.writeFileSync(path.join(__dirname, `clientes_falsos_ruins_s${SEED}.json`), JSON.stringify(ruins.map(p => ({ id: p.id, estilo: p.estilo, fim: p.fim, falhas: p.falhas, log: p.log })), null, 1));
console.log(`\n${ruins.length} conversas com problema salvas em clientes_falsos_ruins_s${SEED}.json`);
