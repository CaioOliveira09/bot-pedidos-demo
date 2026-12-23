// Liga o bot/det.js (o mesmo código que roda dentro do n8n) à página de demonstração.
// Aqui não há WhatsApp, banco nem IA: o que no projeto real é feito por outros fluxos
// (gravar o pedido, cancelar, avisar a dona) é simulado em memória, só nesta aba.
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.MotorDemo = fabrica();
})(this, function () {
  const PRODUTO = { codigo: '30B', tipo: 'BRANCO', quantidadeOvos: 30, nome: '30 ovos Brancos', preco: 25.5, ativo: true, estoqueLivre: 60 };
  const CONFIG = {
    aceitarPedidos: true, controleEstoqueAtivo: true, pixAtivo: true, pixCopiaECola: true,
    chavePix: '00000000-0000-4000-8000-000000000000', pixNomeRecebedor: 'GRANJA EXEMPLO',
    pagamentoNaEntrega: false, atendimento24h: false, atendimentoSegSexInicio: 8, atendimentoSegSexFim: 16,
    atendimentoSabInicio: 7.5, atendimentoSabFim: 9, opcoesDataEntrega: 3,
    tiposOvos: [{ codigo: 'BRANCO', nome: 'Ovos Brancos', ativoMenu: true }], catalogoProdutos: [PRODUTO],
  };
  const lerEstado = t => { try { return JSON.parse(t) || {}; } catch (e) { return {}; } };

  function criarConversa(codigo) {
    const executar = new Function('$', '$json', '$input', codigo);
    let estado = '', pedidos = [], proximo = 101, primeira = true;

    function rodar(json, mensagem, extra) {
      const ultimo = pedidos[0];
      const nos = {
        'CONFIGURAÇÃO - EDITE AQUI': CONFIG,
        'Dados': { message: mensagem, chatId: '5599900000000@c.us', pushName: 'Visitante' },
        'Preparar histórico do cliente': ultimo
          ? { historicoEncontrado: true, ultimoPedido: { nome: ultimo.recebedor, produto: ultimo.produto, quantidade: String(ultimo.quantidade), totalAnterior: ultimo.total, bairro: ultimo.bairro, endereco: ultimo.endereco, pagamento: 'Pix', status: ultimo.status } }
          : { historicoEncontrado: false },
        'Pedidos do cliente (bot)': { pedidos: pedidos.filter(p => p.status !== 'Cancelado'), primeira_vez: primeira ? 1 : 0 },
        ...extra,
      };
      const $ = nome => {
        if (!(nome in nos)) throw new Error('nó não executado: ' + nome);
        return { item: { json: nos[nome] }, first: () => ({ json: nos[nome] }), all: () => [].concat(nos[nome]).map(j => ({ json: j })) };
      };
      return executar($, json, { all: () => [] })[0].json;
    }

    function enviar(mensagem) {
      const r = { respostas: [], avisos: [], notas: [], etapa: '', comanda: null, pedido: null };
      let x = rodar({ estadoPedidoRaw: estado }, mensagem);
      if (x.acao === 'ia') {
        // No projeto real a IA lê a mensagem. Aqui ela está desligada: seguimos como se não tivesse entendido.
        r.notas.push('Mensagem confusa: no projeto real, a IA tentaria ler. Nesta página ela está desligada.');
        x = rodar({ text: 'NAO_SEI' }, mensagem, { 'Interpretar mensagem com IA': { text: 'NAO_SEI' }, 'Ler estado pedido determinístico': { estadoPedidoRaw: estado } });
      }
      estado = x.estadoJson || estado;
      if (x.mensagem) r.respostas.push(x.mensagem);
      for (const e of x.extras || []) (e.para ? r.avisos : r.respostas).push(e.texto);

      if (x.acao === 'confirmar') confirmar(x.dadosPedido, r);
      else if (x.acao === 'cancelar_backend') cancelar(String(x.cancelarRef || ''), r);
      else if (/^legado_alteracao/.test(x.acao)) {
        r.respostas.push('Certo! 😊 Passei o seu pedido pra Marta. Ela confere e te responde por aqui.');
        r.avisos.push(`✏️ *Cliente quer mudar o pedido*\n💬 "${mensagem}"`);
        estado = '';
      } else if (x.acao === 'humano') {
        r.avisos.push(`🙋 *Cliente precisa de você*\n💬 "${mensagem}"`);
        r.notas.push('No projeto real, o bot fica em pausa para a pessoa assumir. Aqui ele continua respondendo.');
      }
      primeira = false;
      r.etapa = lerEstado(estado).etapa || 'menu';
      r.comanda = comanda();
      r.temPedido = pedidos.some(p => p.status !== 'Cancelado');
      return r;
    }

    function confirmar(d, r) {
      const p = {
        numero_pedido: proximo++, status: 'Confirmado', pagamento: 'Pix', pago: false,
        total_centavos: d.totalCentavos, total: d.total, quantidade: Number(d.quantidade), produto: d.produto,
        data_entrega: d.dataEntrega, entrega: d.entregaJanela, endereco: d.endereco, bairro: d.bairro, recebedor: d.recebedor,
      };
      pedidos.unshift(p);
      estado = '';
      r.pedido = p;
      r.respostas.push(`✅ *Pedido #${p.numero_pedido} confirmado!*\n\n${p.produto}\n📅 ${p.entrega}\n📍 ${p.endereco}`);
      r.avisos.push(`🥚 *Pedido novo #${p.numero_pedido}*\n${p.produto} (${p.total})\n📅 ${p.entrega}\n📍 ${p.endereco}\n👤 ${p.recebedor}`);
      // O texto e o código do Pix são gerados pelo próprio bot.
      const pix = rodar({ estadoPedidoRaw: '' }, 'qual o pix?');
      r.respostas.push(pix.mensagem, ...(pix.extras || []).filter(e => !e.para).map(e => e.texto));
      r.notas.push('O código Pix é fictício e não pode ser pago.');
    }

    function cancelar(ref, r) {
      const abertos = pedidos.filter(p => p.status !== 'Cancelado');
      const alvo = ref ? abertos.find(p => String(p.numero_pedido) === ref) : (abertos.length === 1 ? abertos[0] : null);
      if (!alvo && abertos.length > 1) {
        r.respostas.push(`Você tem mais de um pedido: ${abertos.map(p => '*#' + p.numero_pedido + '*').join(', ')}.\n\nQual deles quer cancelar? Mande o número.`);
        return; // o estado do bot continua esperando o número
      }
      estado = '';
      if (!alvo) { r.respostas.push('Não encontrei nenhum pedido aberto no seu número.'); return; }
      alvo.status = 'Cancelado';
      r.respostas.push(`Pedido *#${alvo.numero_pedido}* cancelado.`);
      r.avisos.push(`❌ *Pedido #${alvo.numero_pedido} cancelado pelo cliente*`);
    }

    // O que já foi anotado: o rascunho em andamento ou, sem rascunho, o último pedido.
    function comanda() {
      const s = lerEstado(estado), q = (s.carrinho || []).reduce((n, i) => n + Number(i.q || 0), 0);
      if (q || s.dataEntrega) {
        return { quantidade: q, total: q ? 'R$ ' + (q * PRODUTO.preco).toFixed(2).replace('.', ',') : '', data: s.dataEntrega || '', endereco: s.endereco || '', bairro: s.bairro || '', recebedor: s.recebedor || '', situacao: 'rascunho' };
      }
      const p = pedidos[0];
      if (!p) return null;
      return { quantidade: p.quantidade, total: p.total, data: p.data_entrega, endereco: p.endereco, bairro: p.bairro, recebedor: p.recebedor, numero: p.numero_pedido, situacao: p.status === 'Cancelado' ? 'cancelado' : 'confirmado' };
    }

    return { enviar, comanda };
  }
  return { criarConversa };
});
