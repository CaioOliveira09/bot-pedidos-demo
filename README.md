# Bot de pedidos pelo WhatsApp — demonstração

Motor de atendimento de um bot que **vende e agenda entregas pelo WhatsApp**, feito para um pequeno negócio real.
Aqui está numa versão de demonstração: loja, cidade, pessoas e números são **fictícios** ("Granja Exemplo", em "Itaverde").

## O que o bot faz
- Atende por **menu numerado** (1️⃣ 2️⃣ 3️⃣) e também entende **texto livre**: "quero 2 pra quinta", "na verdade 3", "esquece, quero sábado", gírias e abreviações.
- Monta o pedido: quantidade, endereço (com complemento, referência, link do mapa), quem recebe e **dia de entrega** (só datas com entrega disponível, respeitando horário de corte).
- Pagamento por **Pix copia e cola** com o valor já preenchido.
- Sabe quando chamar uma pessoa: reclamação, cliente irritado, pedido grande, endereço fora da área, 3 "não entendi" seguidos.
- **IA só como leitora**: quando a mensagem é confusa, um modelo de linguagem preenche um formulário (rua, número, nome…). Cada campo precisa estar escrito na mensagem do cliente; preço, estoque e datas nunca vêm da IA, e a IA nunca confirma pedido. Quem responde é sempre o código.
- Proteções: não responde duas vezes a mesma mensagem (execução presa), não responde sozinho mensagem com mais de 3 h de atraso, limite de mensagens por minuto.

## Como é a arquitetura (no projeto real)
```
WhatsApp ── WAHA (API do WhatsApp) ── n8n (fluxos) ── este código (nó de atendimento)
                                          │
                                   PostgreSQL + Redis + painel web (Node)
```
Este repositório contém **só o motor de atendimento** (`bot/det.js`, o código que roda dentro de um nó do n8n), um **simulador** que o executa fora do n8n e os **testes**.

## Rodar (Node 18+)
```
npm test                       # 13 suítes + 1.000 clientes falsos
cd simulador
bash conv.sh S1 -- oi 1 2 "Rua das Flores, 100, Centro" Ana 1
node bot_cli.js S2 "quero 2 pra quinta" --hora 2026-11-10T10:00
```
O simulador não manda mensagem nenhuma: sem WhatsApp, sem n8n, sem IA paga (a IA é simulada como "não entendeu").

## Testes
- Suítes por assunto: endereço, datas, Pix, IA leitora, correções no meio do pedido, mensagens atrasadas…
- `clientes_falsos.js`: gera milhares de conversas em 13 estilos (direto, informal, com erros de digitação, pedido inteiro numa mensagem, entrega no trabalho, zona rural…) e confere se o pedido gravado bate com a intenção do cliente.

## Direitos
Código publicado só para demonstração. **Todos os direitos reservados** — não há licença de uso, cópia ou redistribuição.
