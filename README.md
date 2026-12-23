# Bot de pedidos pelo WhatsApp — demonstração

[![testes](https://github.com/CaioOliveira09/bot-pedidos-demo/actions/workflows/testes.yml/badge.svg)](https://github.com/CaioOliveira09/bot-pedidos-demo/actions/workflows/testes.yml)
[English summary](#english-summary)

Motor de atendimento de um bot que **vende e agenda entregas pelo WhatsApp**, feito para um pequeno negócio real.
Aqui está numa versão de demonstração: loja, cidade, pessoas e números são **fictícios** ("Granja Exemplo", em "Itaverde").

**[▶ Conversar com o bot no navegador](https://caiooliveira09.github.io/bot-pedidos-demo/)** (sem instalar nada)

[![Página de demonstração: a conversa com o bot, o pedido sendo anotado e os avisos para a dona](pagina/print.png)](https://caiooliveira09.github.io/bot-pedidos-demo/)

## O que o bot faz

### 1. Conversa do jeito que o cliente escreve
Dá para pedir só com números (1️⃣ 2️⃣ 3️⃣) ou escrevendo normalmente. Os dois jeitos podem ser misturados na mesma conversa.

| O cliente escreve | O bot entende |
|---|---|
| `quero 2 pra quinta` | quantidade **e** dia, já na primeira mensagem |
| `qro 2 bdj p qui` | gírias e abreviações |
| `na verdade 3` | corrige a quantidade e continua de onde estava |
| `o de sempre` | oferece repetir o último pedido |
| `entregam hoje?` | responde e mostra as datas disponíveis |
| `entregam na China amanhã?` | olha o lugar antes do dia: não promete entrega fora da área |
| `menu` no meio do pedido | pergunta antes de descartar o carrinho |

### 2. Monta o pedido completo
- **Quantidade e estoque:** calcula o total e avisa se pedirem mais do que há disponível.
- **Endereço:** separa rua, número, bairro e complemento; pede só o que faltou; aceita link do mapa; reconhece condomínio, local de trabalho e zona rural.
- **Dia de entrega:** oferece só datas possíveis, respeitando os dias de entrega, o horário de corte e os dias bloqueados (feriado, folga).
- **Recado para o entregador:** "Ana, pode deixar na portaria" vira nome **+** observação. "Só chego às 20h" vira recado, mesmo quando o bot está pedindo o endereço.
- **Resumo final:** nada é gravado sem o cliente conferir e confirmar.

### 3. Cobra por Pix
Gera o **Pix copia e cola** com o valor já preenchido, em uma mensagem separada, fácil de copiar. Se o cliente diz "paguei", o dono é avisado para conferir: o bot nunca dá um pagamento como recebido sozinho.

### 4. Cuida do pedido depois da compra
- "Cadê meu pedido?" → responde com a data e a situação do pagamento.
- "Quero cancelar" → sempre pergunta antes.
- "Muda meu pedido pra sábado" → passa para uma pessoa, sem criar um pedido duplicado.

### 5. Sabe a hora de chamar uma pessoa
| Situação | O que acontece |
|---|---|
| Produto com problema | pede uma foto e avisa o responsável |
| Cliente irritado | chama uma pessoa na hora |
| Pedido grande (15 bandejas ou mais) | segue o pedido e avisa o responsável para conferir o estoque |
| Endereço fora da área | explica com educação e registra a procura |
| 3 "não entendi" seguidos | para de insistir e chama uma pessoa |

### 6. Usa IA com limites
As regras em código vêm primeiro. A IA só entra quando a mensagem é confusa, e apenas como **leitora**:
- preenche um formulário (rua, número, bairro, nome…) ou aponta qual opção do menu o cliente quis;
- cada dado de endereço ou nome precisa **estar escrito na mensagem do cliente**, senão é descartado;
- preço, estoque e datas nunca vêm dela, e ela **não confirma pedido**;
- quem escreve a resposta é sempre o código.

### 7. Aguenta falhas
- Não responde de novo uma mensagem antiga que ficou presa e chegou atrasada.
- Não responde sozinho mensagem com mais de 3 h de atraso (por exemplo, depois de o servidor ficar desligado): ela espera uma pessoa liberar.
- Registra o que não entendeu, para o bot ser melhorado com casos reais.

## Exemplo de conversa
Saída do simulador, encurtada:
```
Cliente: quero 2 pra quinta
Bot:     Anotei: 2x 30 ovos Brancos 👍
         📅 Quinta, 12/11 — 18h às 21h
         Total: R$ 51,00
         Informe o endereço completo para entrega em Itaverde/SP.

Cliente: na verdade 3
Bot:     Trocado! 👍 Agora são 3x 30 ovos Brancos — total R$ 76,50.

Cliente: Rua das Flores, 100, Centro
Bot:     Qual é o nome de quem vai receber o pedido?

Cliente: Ana, pode deixar na portaria
Bot:     Resumo do seu pedido Granja Exemplo
         3x 30 ovos Brancos — R$ 76,50
         Entrega: Quinta, 12/11 — 18h às 21h
         Endereço: Rua das Flores, 100, Centro - obs: pode deixar na portaria
         Recebedor: Ana
         1️⃣ Sim, confirmar pedido  2️⃣ Alterar dados  3️⃣ Cancelar
```

## Como é a arquitetura (no projeto real)
```
WhatsApp ── WAHA (API do WhatsApp) ── n8n (fluxos) ── este código (nó de atendimento)
                                          │
                                   PostgreSQL + Redis + painel web (Node)
```
Este repositório contém **só o motor de atendimento** (`bot/det.js`, o código que roda dentro de um nó do n8n), um **simulador** que o executa fora do n8n e os **testes**.

## Decisões do projeto

**Regras primeiro, IA depois.** Um pedido errado custa uma viagem. Regras em código dão sempre a mesma resposta para a mesma mensagem, podem ser testadas e não custam nada por conversa. A IA fica para o que as regras não entendem, e o que ela devolve é conferido contra a mensagem original.

**O bot não confirma pagamento.** Um comprovante pode ser falso ou de outro valor. Quando o cliente diz "paguei", quem confere no banco é uma pessoa.

**Silêncio é melhor que resposta atrasada.** Se o servidor fica desligado e volta, o WhatsApp entrega tudo de uma vez. Responder "bom dia" a uma mensagem de ontem confunde mais do que ajuda, então mensagem com mais de 3 h espera uma pessoa liberar.

**Só um "sim" limpo fecha o pedido.** "Ok, sábado", "sim, 3 bandejas" e "beleza, vou ver com meu marido" começam com "sim", mas não são um sim. O bot aplica a mudança e mostra o resumo de novo, ou espera.

**Na dúvida, perguntar.** Se sábado é dia 14 e o cliente escreve "quero 14 sabado", podem ser 14 bandejas ou o dia 14. O bot não adivinha: pergunta a quantidade.

**Avisar cedo do pedido grande.** O aviso sai antes de o cliente confirmar, porque depois já é tarde para descobrir que falta estoque.

**Todo erro encontrado vira teste.** Um exemplo: "só chego às 20h", dito na hora do endereço, era aceito como endereço, porque tinha um número. A correção veio com testes próprios (`testes/teste_recado_endereco.js`), que também conferem se endereços de verdade continuam passando.

## Rodar (Node 18+)
```
npm test                       # 17 suítes + 1.000 clientes falsos
cd simulador
V=20 bash conv.sh S1 -- "quero 2 pra quinta" "na verdade 3" "Rua das Flores, 100, Centro" "Ana, pode deixar na portaria" 1
node bot_cli.js S2 "quero 2 pra quinta" --hora 2026-11-10T10:00
```
O simulador não manda mensagem nenhuma: sem WhatsApp, sem n8n, sem IA paga (a IA é simulada como "não entendeu").

## Página de demonstração
`index.html` + `pagina/` rodam o **mesmo** `bot/det.js` no navegador. O que no projeto real fica em outros fluxos (gravar o pedido, cancelar, avisar a dona) é simulado em memória, só naquela aba. A IA fica desligada e o Pix usa uma chave fictícia.

Para abrir no computador: `npx serve .` na pasta do projeto.

## Testes
- Suítes por assunto: endereço, datas, Pix, IA leitora, correções no meio do pedido, mensagens atrasadas…
- `teste_agentes.js`: 357 casos de uma rodada em que dez agentes de IA tentaram quebrar o bot, cada um de um jeito (endereço, datas, pagamento, cliente irritado, mensagem maliciosa…).
- `clientes_falsos.js`: gera milhares de conversas em 13 estilos (direto, informal, com erros de digitação, pedido inteiro numa mensagem, entrega no trabalho, zona rural…) e confere se o pedido gravado bate com a intenção do cliente.

## English summary
Order-taking engine of a WhatsApp chatbot built for a small egg-delivery business in Brazil. Customers can use numbered menus or write freely, including slang and typos. The bot builds the order, offers only valid delivery dates, generates a Pix payment code and hands the conversation over to a person when needed. Rules written in code make every decision; an LLM is used only to read confusing messages, and what it extracts is checked against the original text. This repository has the engine, a simulator, 17 test suites and [a page where you can chat with it](https://caiooliveira09.github.io/bot-pedidos-demo/) (in Portuguese). Store, city and people are fictional.

## Direitos
Código publicado só para demonstração. **Todos os direitos reservados** — não há licença de uso, cópia ou redistribuição.
