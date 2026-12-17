// Copia bot/det.js para o fluxo de exemplo em simulador/fluxos (para usar o bot_cli/conv.sh com o codigo atual).
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), D = path.join(R, 'simulador', 'fluxos');
const f = path.join(D, fs.readdirSync(D).find(x => x.includes('SUB 01')));
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
j.nodes.find(n => n.name === 'Atendimento determinístico do cliente').parameters.jsCode = fs.readFileSync(path.join(R, 'bot', 'det.js'), 'utf8');
fs.writeFileSync(f, JSON.stringify(j)); console.log('simulador atualizado com bot/det.js');
