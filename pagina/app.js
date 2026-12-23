(function () {
  const $ = id => document.getElementById(id);
  const lista = $('mensagens'), campo = $('texto'), enviarBotao = $('escrever').querySelector('button');
  const movimento = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let codigo = '', conversa = null, ocupado = false, rodada = 0, anterior = {};

  // *negrito* e _itálico_, como no WhatsApp. Sempre com textContent: nada digitado vira HTML.
  function formatar(alvo, texto) {
    for (const p of texto.split(/(\*[^*\n]+\*|(?<![\w])_[^_\n]+_(?![\w]))/)) {
      if (/^\*[^*]+\*$/.test(p)) { const b = document.createElement('strong'); formatar(b, p.slice(1, -1)); alvo.append(b); }
      else if (/^_[^_]+_$/.test(p)) { const i = document.createElement('em'); formatar(i, p.slice(1, -1)); alvo.append(i); }
      else if (p) alvo.append(p);
    }
  }
  const criar = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto) e.textContent = texto; return e; };
  const rolar = () => { lista.scrollTop = lista.scrollHeight; };

  function balaoBot(texto) {
    const b = criar('div', 'balao' + (/^000201/.test(texto) ? ' codigo' : ''));
    let bloco = [];
    const soltar = () => { const t = bloco.join('\n').replace(/^\n+|\n+$/g, ''); if (t) { const s = criar('div'); formatar(s, t); b.append(s); } bloco = []; };
    for (const linha of texto.split('\n')) {
      const m = linha.match(/^(\d)\uFE0F?\u20E3\s+(.+)$/);
      if (!m) { bloco.push(linha); continue; }
      soltar();
      const o = criar('button', 'opcao'); o.type = 'button';
      o.append(criar('b', '', m[1])); const s = criar('span'); formatar(s, m[2]); o.append(s);
      o.addEventListener('click', () => mandar(m[1]));
      b.append(o);
    }
    soltar();
    lista.append(b); rolar();
  }

  const espera = ms => new Promise(r => setTimeout(r, movimento ? ms : 0));

  async function mandar(texto) {
    texto = String(texto).trim();
    if (!texto || ocupado || !conversa) return;
    const esta = rodada;
    ocupado = true;
    lista.querySelectorAll('.opcao').forEach(o => { o.disabled = true; });
    const meu = criar('div', 'balao cliente', texto); lista.append(meu);
    campo.value = '';
    const digitando = criar('div', 'balao digitando'); digitando.append(criar('i'), criar('i'), criar('i'));
    lista.append(digitando); rolar();
    let r;
    try { r = conversa.enviar(texto); }
    catch (e) { console.error(e); r = { respostas: [], avisos: [], notas: ['O bot travou com essa mensagem. Clique em Recomeçar para continuar.'], etapa: 'menu', comanda: null }; }
    await espera(550);
    if (esta !== rodada) return;
    digitando.remove();
    for (const [i, t] of r.respostas.entries()) { if (i) await espera(450); if (esta !== rodada) return; balaoBot(t); }
    for (const n of r.notas) { lista.append(criar('div', 'nota', n)); rolar(); }
    mostrarComanda(r.comanda); mostrarAvisos(r.avisos); sugerir(r.etapa, r.temPedido);
    ocupado = false;
  }

  function dataCurta(iso) {
    if (!iso) return '';
    const [a, m, d] = iso.split('-').map(Number);
    const t = new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long' });
    return `${t[0].toUpperCase()}${t.slice(1)}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  }
  function cartela() {
    let ovos = '';
    for (let l = 0; l < 5; l++) for (let c = 0; c < 6; c++) ovos += `<circle cx="${8 + c * 9.2}" cy="${8 + l * 9.2}" r="3.7"/>`;
    return `<svg viewBox="0 0 62 53" aria-hidden="true"><rect x="1" y="1" width="60" height="51" rx="6" fill="#8d97b0"/><g fill="#fff">${ovos}</g></svg>`;
  }
  function mostrarComanda(c) {
    const alvo = $('comanda'); alvo.replaceChildren();
    if (!c) { anterior = {}; alvo.append(criar('p', 'vazio', 'Nada ainda. Escreva “quero 2 pra quinta” e veja o pedido se montar aqui.')); return; }
    if (c.quantidade) {
      const n = Math.min(c.quantidade, 8), d = criar('div', 'cartelas');
      d.innerHTML = cartela().repeat(n);
      if (c.quantidade > n) d.append(criar('span', 'mais', `e mais ${c.quantidade - n}`));
      alvo.append(d);
    }
    const linhas = { Bandejas: c.quantidade ? `${c.quantidade} de 30 ovos` : '', Entrega: dataCurta(c.data), Endereço: c.endereco, Bairro: c.bairro, Recebe: c.recebedor, Total: c.total };
    const dl = criar('dl', 'linhas');
    for (const [k, v] of Object.entries(linhas)) {
      const l = criar('div', v && anterior[k] !== v ? 'novo' : '');
      l.append(criar('dt', '', k), criar('dd', v ? '' : 'falta', v || 'falta perguntar')); dl.append(l);
    }
    anterior = linhas;
    alvo.append(dl);
    const s = { rascunho: 'Ainda não confirmado', confirmado: `Pedido #${c.numero} confirmado`, cancelado: `Pedido #${c.numero} cancelado` }[c.situacao];
    alvo.append(criar('p', 'estado ' + c.situacao, s));
  }
  function mostrarAvisos(novos) {
    const alvo = $('avisos');
    if (novos === null) { alvo.replaceChildren(criar('p', 'vazio', 'Quando o bot precisa de uma pessoa, o aviso chega aqui. Tente “vieram 3 ovos quebrados”.')); return; }
    if (novos.length) alvo.querySelector('.vazio')?.remove();
    for (const t of novos) { const a = criar('div', 'aviso'); formatar(a, t); alvo.prepend(a); }
    while (alvo.children.length > 3) alvo.lastChild.remove();
  }

  const SUGESTOES = {
    endereco: ['Rua das Flores, 100, Centro', 'só chego às 20h', 'na verdade 3', 'menu'],
    bairro: ['Centro'],
    recebedor: ['Ana, pode deixar na portaria', 'Ana'],
    confirmacao: ['sim', 'na verdade quero 5', 'esquece, quero sábado'],
    quantidade: ['2 bandejas', 'umas 5'],
    cancelar_pergunta: ['sim', 'não'],
    data_entrega: ['sábado', 'quinta'],
    data_pre: ['sábado', 'quinta'],
  };
  function sugerir(etapa, temPedido) {
    const itens = SUGESTOES[etapa] || (temPedido
      ? ['cadê meu pedido?', 'paguei', 'vieram 3 ovos quebrados', 'quero cancelar']
      : ['quero 2 pra quinta', 'qro 3 bdj p sab', 'entregam hoje?', 'entregam na China amanhã?', 'aceita cartão?']);
    $('sugestoes').replaceChildren(...itens.map(t => {
      const b = criar('button', '', t); b.type = 'button'; b.addEventListener('click', () => mandar(t)); return b;
    }));
    $('sugestoes').scrollLeft = 0;
  }

  function comecar() {
    rodada++; ocupado = false; anterior = {};
    conversa = MotorDemo.criarConversa(codigo);
    lista.replaceChildren(); mostrarComanda(null); mostrarAvisos(null); sugerir('menu', false);
    mandar('oi');
  }

  $('escrever').addEventListener('submit', e => { e.preventDefault(); mandar(campo.value); });
  $('recomecar').addEventListener('click', () => { if (codigo) comecar(); });

  mostrarComanda(null); mostrarAvisos(null);
  fetch('bot/det.js').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(t => {
    codigo = t; campo.disabled = enviarBotao.disabled = false; $('situacao').textContent = 'responde na hora'; comecar();
  }).catch(e => {
    console.error(e); $('situacao').textContent = 'fora do ar';
    lista.append(criar('div', 'nota', location.protocol === 'file:'
      ? 'A página precisa de um servidor para carregar o bot. Na pasta do projeto, rode: npx serve .'
      : 'Não foi possível carregar o bot. Recarregue a página.'));
  });
})();
