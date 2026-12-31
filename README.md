# indicadores-br

CDI (taxa diária) e dólar PTAX venda dos últimos 60 dias úteis, coletados uma vez por dia de fontes públicas:
Banco Central do Brasil (SGS, séries 12 e 1), conferidos com o Ipeadata. Sem garantia de exatidão ou disponibilidade:
quem usar deve validar os valores e conferir a data do último dia.

Arquivo: `indicadores.json` no GitHub Pages deste repositório.

## Operação

- O fluxo `indicadores` falha (e o GitHub avisa por e-mail) quando uma fonte não responde, as fontes divergem ou o último dia
  tem mais de 7 dias. Nesses casos o trecho anterior continua publicado; nada é preenchido.
- O GitHub pode desativar agendamentos após 60 dias sem atividade no repositório: o fluxo grava um sinal de vida após 30 dias
  sem mudança. Se as datas pararem de avançar, abrir a aba Actions e reativar o fluxo.
- Correção de um valor publicado errado: rodar o fluxo de novo depois que a fonte corrigir; o histórico fica no Git.
