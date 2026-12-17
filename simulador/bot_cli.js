// Conversa com o SIMULADOR do bot da Marta (nada sai daqui: sem WhatsApp, sem n8n, sem IA paga).
// Uso:
//   node bot_cli.js <sessao> "<mensagem do cliente>" [--hora 2026-11-10T10:00] [--antigo] [--pedido-aberto] [--pasta out_sim29]
//   node bot_cli.js <sessao> --reset         (apaga a conversa)
// A conversa fica guardada em sessoes_cli/<sessao>.json, então dá pra mandar uma mensagem por vez e reagir à resposta.
// --antigo: cliente que já comprou antes (último pedido: 2 bandejas, Rua A, 10, Centro).
// --pedido-aberto: cliente com um pedido #57 aberto, Pix de R$ 51,00 ainda não pago (para testar "paguei", "qual o pix", etc.).
// Quando o bot pede a IA, simulamos o pior caso: a IA "não entendeu" (NAO_SEI).
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2);
const flag = n => { const i = args.indexOf(n); if (i < 0) return null; const v = args[i + 1]; args.splice(i, (v && !v.startsWith('--')) ? 2 : 1); return (v && !v.startsWith('--')) ? v : true; };
const hora = flag('--hora'), antigo = flag('--antigo'), aberto = flag('--pedido-aberto'), reset = flag('--reset'), pasta = flag('--pasta') || 'fluxos';
const [sessao, mensagem] = args;
if (!sessao) { console.log('uso: node bot_cli.js <sessao> "<mensagem>"'); process.exit(1); }
const dirS = path.join(__dirname, 'sessoes_cli'); fs.mkdirSync(dirS, { recursive: true });
const arqS = path.join(dirS, sessao.replace(/[^\w-]/g, '_') + '.json');
if (reset) { try { fs.unlinkSync(arqS); } catch (e) {} console.log('conversa apagada'); process.exit(0); }
const S = fs.existsSync(arqS) ? JSON.parse(fs.readFileSync(arqS, 'utf8')) : { estado: '', hora: hora || '2026-11-10T10:00', antigo: !!antigo, aberto: !!aberto, n: 0 };
if (hora) S.hora = hora; if (antigo) S.antigo = true; if (aberto) S.aberto = true;
// relógio: começa na hora escolhida e anda 30 s por mensagem
const RealDate = Date; const T = new RealDate(S.hora + ':00-03:00').getTime() + S.n * 30000;
global.Date = class extends RealDate { constructor(...a) { if (a.length === 0) super(T); else super(...a); } static now() { return T; } };
const DIR = path.join(__dirname, pasta);
const sub1 = JSON.parse(fs.readFileSync(path.join(DIR, fs.readdirSync(DIR).find(f => f.includes('SUB 01'))), 'utf8'));
const det = sub1.nodes.find(n => n.name === 'Atendimento determinístico do cliente').parameters.jsCode;
const B30 = { codigo: '30B', tipo: 'BRANCO', quantidadeOvos: 30, nome: '30 ovos Brancos', preco: 25.5, ativo: true, estoqueLivre: 60 };
const CF = { aceitarPedidos: true, controleEstoqueAtivo: true, pixAtivo: true, pixCopiaECola: true, chavePix: '00000000-0000-4000-8000-000000000000', pixNomeRecebedor: 'NOME DO RECEBEDOR',
  pagamentoNaEntrega: false, atendimento24h: false, atendimentoSegSexInicio: 8, atendimentoSegSexFim: 16, atendimentoSabInicio: 7.5, atendimentoSabFim: 9, opcoesDataEntrega: 3,
  tiposOvos: [{ codigo: 'BRANCO', nome: 'Ovos Brancos', ativoMenu: true }], catalogoProdutos: [B30] };
const HIST = S.antigo ? { historicoEncontrado: true, ultimoPedido: { nome: 'Ana', produto: '2x 30 ovos Brancos', quantidade: '2', totalAnterior: 'R$ 51,00', bairro: 'Centro', endereco: 'Rua A, 10, Itaverde/SP', pagamento: 'Pix', status: 'Entregue' } } : { historicoEncontrado: false };
const PED = S.aberto ? [{ numero_pedido: 57, status: 'Confirmado', pagamento: 'Pix', pago: false, total_centavos: 5100, quantidade: 2, produto: '2x 30 ovos Brancos', data_entrega: '2026-11-12', endereco: 'Rua A, 10, Centro' }] : [];
const run = (json, nodes) => { const $ = n => { if (!(n in nodes)) throw new Error('nó não executado: ' + n); return { item: { json: nodes[n] }, first: () => ({ json: nodes[n] }), all: () => [].concat(nodes[n]).map(j => ({ json: j })) }; };
  return new Function('$', '$json', '$input', det)($, json, { all: () => [] })[0].json; };
const nodes = (m, extra = {}) => ({ 'CONFIGURAÇÃO - EDITE AQUI': CF, 'Dados': { message: m, chatId: '5599900000000@c.us', pushName: 'Cliente Teste' }, 'Preparar histórico do cliente': HIST, 'Pedidos do cliente (bot)': { pedidos: PED, primeira_vez: (S.antigo || S.aberto) ? 0 : 1 }, ...extra });
let x, ia = '';
try {
  x = run({ estadoPedidoRaw: S.estado }, nodes(mensagem ?? ''));
  if (x.acao === 'ia') { ia = ' (o bot pediu a IA; simulamos a IA sem entender)'; x = run({ text: 'NAO_SEI' }, nodes(mensagem ?? '', { 'Interpretar mensagem com IA': { text: 'NAO_SEI' }, 'Ler estado pedido determinístico': { estadoPedidoRaw: S.estado } })); }
} catch (e) { console.log('ERRO NO CÓDIGO DO BOT: ' + e.stack.split('\n').slice(0, 3).join(' | ')); process.exit(2); }
const hr = new RealDate(T).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
console.log(`[${hr}] CLIENTE: ${mensagem}${ia}`);
console.log(`BOT (etapa=${x.etapa}, acao=${x.acao}):\n${x.mensagem || '(sem mensagem)'}`);
for (const e of (x.extras || [])) console.log(`--- mensagem extra ${e.para ? 'PARA A ' + e.para.toUpperCase() : 'para o cliente'}:\n${e.texto}`);
if (x.acao === 'confirmar') { const d = x.dadosPedido || {}; console.log(`=== PEDIDO GRAVADO: qtd=${d.quantidade} | total=${d.total} | endereço="${d.endereco}" | bairro="${d.bairro}" | recebedor="${d.recebedor}" | entrega=${d.dataEntrega} | pagamento=${d.pagamento}`); }
if (x.registro26?.tipo) console.log(`(registro de falha: ${x.registro26.tipo})`);
S.estado = x.estadoJson || S.estado; S.n++;
if (x.acao === 'confirmar') { S.estado = ''; S.aberto = true; }
fs.writeFileSync(arqS, JSON.stringify(S));
