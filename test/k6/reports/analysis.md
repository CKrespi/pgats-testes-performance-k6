# Analise dos resultados de performance

## Ambiente e configuracao

- Data: 5 de dezembro de 2026
- Sistema: Windows
- API: `http://localhost:3000`, codigo original sem alteracoes
- Node.js: v20.20.0
- npm: 11.7.0
- k6: v0.49.0
- SLO: p95 <= 400 ms
- Taxa de erro aceita pelo projeto: < 1%; sucesso de checks >= 99%

`http_req_waiting` representa o tempo até o primeiro byte da resposta (TTFB). `http_req_duration` representa o tempo total de envio, espera e recebimento da requisição, excluindo bloqueio, conexão e negociação TLS. Os resultados das duas métricas são apresentados separadamente.

Foram executados smoke, modelos fechado e aberto separadamente, os diagnosticos isolados e o perfil combinado `all`. Os testes de carga foram feitos somente contra a API local.

## Smoke test

- Carga: 1 VU, 1 iteracao
- Requisicoes HTTP: 15
- Checks: 39 aprovados, 0 falhos
- Taxa de erros HTTP: 0%
- `http_req_duration`: media 14,08 ms; p95 60,60 ms; maximo 61,46 ms
- Fluxo concluido: cadastro, login, `/auth/me`, categorias, produtos, busca, detalhe, estoque, carrinho, pedido e consulta do pedido

## Modelo aberto

- Executor: `constant-arrival-rate`
- Carga: 5 iteracoes/s por 120 s; 10 VUs prealocados; maximo 30
- Iteracoes: 601; descartadas: 0
- Requisicoes: 6663; throughput observado: 54,62 requisicoes/s
- Checks: 17073 aprovados e 1104 falhos (93,93%)
- Erros HTTP: 8,28%
- `http_req_waiting`: p90 63,14 ms; p95 202,06 ms; p99 809,45 ms; maximo 2015,16 ms
- `http_req_duration`: p90 63,32 ms; p95 202,07 ms; p99 809,78 ms; maximo 2015,81 ms
- Cadastro: 601 de 601 sucessos
- Checkout: 49 pedidos criados; 552 respostas 503; taxa de sucesso 8,15%
- `http_req_failed{endpoint:order_create}`: 91,85%

O p95 global ficou abaixo de 400 ms, mas os p95 por endpoint apontam problemas que o agregado esconde.

## Modelo fechado

- Executor: `ramping-vus`
- Carga: ramp-up 30 s ate 10 VUs, estavel 150 s e ramp-down 30 s
- Iteracoes: 328
- Requisicoes: 3661; throughput observado: 17,42 requisicoes/s
- Checks: 10418 aprovados e 556 falhos (94,93%)
- Erros HTTP: 7,59%
- `http_req_waiting`: media 20,18 ms; p90 61,75 ms; p95 62,40 ms; p99 69,76 ms; maximo 220,25 ms
- `http_req_duration`: media 20,28 ms; p90 61,92 ms; p95 62,55 ms; p99 70,08 ms; maximo 220,25 ms
- Checkout: 50 pedidos criados; 278 respostas 503; taxa de sucesso 15,24%
- `http_req_failed{endpoint:order_create}`: 84,76%

## Execucao combinada `TEST_PROFILE=all`

O perfil sequencial executou o modelo fechado e, depois, o modelo aberto (start time em 3m40s). O resultado comprova que ambos os cenarios podem ser executados sem sobreposicao:

- Iteracoes: 936; requisicoes: 10432; throughput: 30,51 requisicoes/s
- Iteracoes descartadas: 0
- Checks: 27878 aprovados e 1606 falhos (94,55%)
- Erros HTTP: 7,70%
- `http_req_waiting`: p95 202,91 ms; p99 812,34 ms; maximo 2014,62 ms
- `http_req_duration`: p95 202,94 ms; p99 812,53 ms; maximo 2014,62 ms
- Checkout: 133 pedidos criados; 803 respostas 503 (85,79% de falhas em `/orders`)
- p95 por endpoint: `/products` 810,61 ms e `/search/products` 2003,47 ms

## Validacao do modelo aberto apos os ajustes

Foi feita uma execucao adicional isolada para validar os novos checks, as metricas e a saida por perfil. Ela usou `TEST_PROFILE=open`, `RATE=1`, duracao de 120 s e a API local em `http://localhost:3001`; portanto, nao substitui nem deve ser comparada diretamente ao resultado-base do modelo aberto a 5 iteracoes/s.

- Iteracoes: 120; descartadas: 0
- Checks: 3765 aprovados e 222 falhos (94,43%)
- `checkout_success_rate`: 9 sucessos e 111 falhas (7,50%); a metrica recebeu uma amostra para cada iteracao
- `POST /orders`: 9 sucessos e 111 respostas 503
- `active_cart_items`: valor observado 1, correspondente ao tamanho da lista retornada pelo carrinho
- O k6 sinalizou os thresholds de `checkout_success_rate`, checks e erros HTTP, sem alterar os limites

O resumo gerado por essa execucao esta em [summary-open.json](./summary-open.json) e [summary-open.html](./summary-open.html). O resumo combinado historico [summary.json](./summary.json) nao foi sobrescrito.

## Diagnosticos de endpoints

Cada diagnostico usou `constant-arrival-rate` a 65 iteracoes/s por 15 s, isolado e sequencialmente. Houve zero iteracoes descartadas.

| Endpoint | Requisicoes | Throughput | `http_req_waiting` p95 / p99 | `http_req_duration` p95 / p99 | Maximo total | Resultado |
|---|---:|---:|---:|---:|---:|---|
| `GET /products` | 977 (inclui setup) | 61,73 req/s | 814,11 / 815,13 ms | 814,11 / 815,13 ms | 815,76 ms | HTTP 200; ambas violaram p95 <= 400 ms |
| `GET /search/products` | 977 (inclui setup) | 57,39 req/s | 2016,32 / 2017,19 ms | 2016,46 / 2017,65 ms | 2018,62 ms | HTTP 200; ambas violaram p95 <= 400 ms |

### Sintomas observados e causas possiveis

- **Sintoma — `GET /products`:** p95 de 814,11 ms no diagnostico a 65 iteracoes/s.
- **Possivel causa indicada pelo codigo original:** o perfil `gradual-latency` seleciona 800 ms quando a taxa global ultrapassa 60 requisicoes/s. O teste nao alterou esse mecanismo.
- **Sintoma — `GET /search/products`:** p95 de 2016,46 ms no diagnostico a 65 iteracoes/s.
- **Possivel causa indicada pelo codigo original:** o perfil `abrupt-latency` adiciona 2000 ms quando a taxa global passa de 60 requisicoes/s.
- **Sintoma adicional — `POST /orders`:** 552 respostas 503 entre 601 tentativas no modelo aberto e 278 entre 328 no fechado.
- **Possivel causa indicada pelo codigo original:** a rota usa `abrupt-errors`, configurado para 90% de chance de erro acima de 10 requisicoes/s. Essa observacao foi registrada separadamente; os dois endpoints de lentidao acima ja atendem ao bonus.

As taxas do monitor da API sao globais, portanto os limites sao atingidos pela carga total do fluxo e nao apenas pelas chamadas ao endpoint diagnosticado. A causa foi inferida da configuracao fonte da API; os tempos e status sao observacoes dos testes.

## Testes originais da API

Na revisao final, `npm run api:test` concluiu com 20 testes aprovados e 1 falho: o endpoint de pedido respondeu 503 no mecanismo de falha da API. A API e seus testes originais foram preservados.

## Evidencias e thresholds

Evidencias historicas geradas por `handleSummary()` antes da separacao dos nomes por perfil:

- [summary.json](./summary.json) e [summary.html](./summary.html): execucao combinada `TEST_PROFILE=all`.
- [diagnostic-products-analysis.json](./diagnostic-products-analysis.json): resumo do diagnostico de `/products`.
- [diagnostic-product_search-analysis.json](./diagnostic-product_search-analysis.json): resumo do diagnostico de `/search/products`.

As novas execucoes geram `summary-closed.*`, `summary-open.*` ou `summary-all.*` sem substituir esses arquivos historicos. Os thresholds violados foram preservados. Os codigos de saida 99 nos modelos de carga e diagnosticos indicam thresholds reais violados, nao falha de compilacao ou do runner.

## Conclusao

O smoke validou o fluxo completo de compra. Os modelos aberto e fechado completaram suas iteracoes, mas identificaram taxa de erro acima do limite em `/orders`. Os diagnosticos confirmaram dois endpoints acima do SLO de 400 ms: `/products` e `/search/products`. Logo, o requisito de bonus foi demonstrado com dados reais.
