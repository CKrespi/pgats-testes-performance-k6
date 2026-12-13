# Analise dos resultados de performance

## Atualizacao da execucao aberta de 13 de dezembro de 2026

A nova execucao do perfil aberto iniciou em 13/12/2026 as 12h58min58s (UTC-3) e durou 122,02 s. Ela produziu 601 iteracoes, 6686 requisicoes HTTP, zero iteracoes descartadas e 529 falhas HTTP (7,91%). Foram aprovados 38 thresholds e reprovados 8.

- O p95 global de `http_req_waiting` e `http_req_duration` foi 211,41 ms.
- `GET /products`: p95 de duracao 814,02 ms e p95 de espera 814,02 ms.
- `GET /search/products`: p95 de duracao 2006,65 ms e p95 de espera 2006,65 ms.
- `POST /orders`: 529 falhas entre 601 tentativas; 72 checkouts bem-sucedidos (11,98%).
- Os dois endpoints de catalogo responderam sem falhas HTTP nesta execucao e mesmo assim violaram o SLO.

A evidencia visual personalizada esta em [summary-open.html](./summary-open.html). O dashboard nativo k6 desta mesma execucao esta em [web-dashboard-open.html](./web-dashboard-open.html). Os dados completos estao em [summary-open.json](./summary-open.json).

## Evidencia do bonus — diagnosticos isolados de 11 de dezembro de 2026

### Conclusao

Foram encontrados dois endpoints de catalogo com latencia acima do SLO de **400 ms no p95**. Cada endpoint foi testado isoladamente contra a API local; ambos responderam HTTP 200 em todas as chamadas, sem erros HTTP nem iteracoes descartadas. Portanto, a falha observada e de desempenho, nao de disponibilidade ou resposta funcional.

| Request executada | Chamadas ao endpoint | `http_req_waiting` p95 (TTFB) | `http_req_duration` p95 | `http_req_duration` p99 / max | Resultado do SLO |
|---|---:|---:|---:|---:|---|
| `GET /products?page=1&limit=1` | 975 | 805,68 ms | 805,75 ms | 811,05 / 814,14 ms | **FALHOU** — 2,01x o limite |
| `GET /search/products?q=Notebook&page=1&limit=1` | 976 | 2.006,82 ms | 2.007,13 ms | 2.011,49 / 2.015,84 ms | **FALHOU** — 5,02x o limite |

Parametros de cada diagnostico: `constant-arrival-rate` a 65 iteracoes/s por 15 segundos, um endpoint por vez. O total bruto do k6 inclui uma chamada adicional `GET /status` feita pelo `setup()`; por isso, os relatorios brutos registram 976 requests para o primeiro diagnostico e 977 para o segundo. As chamadas ao endpoint sob investigacao sao 975 e 976, respectivamente.

### Evidencias da execucao

- [Relatorio HTML da execucao aberta](./summary-open.html) — dashboard visual com distribuicao de requests, p95 por endpoint e thresholds.
- [Resumo JSON da execucao aberta](./summary-open.json) — dados completos da carga de fluxo.
- [Analise JSON de `GET /products`](./diagnostic-products-analysis.json) e [dados brutos](./diagnostic-products.json).
- [Analise JSON de `GET /search/products`](./diagnostic-product_search-analysis.json) e [dados brutos](./diagnostic-product_search.json).

Os resultados da execucao de fluxo aberto corroboram os diagnosticos isolados: `GET /products` teve p95 de 812,3 ms e `GET /search/products` teve p95 de 2.009,9 ms. Essa execucao produziu 600 iteracoes, 6.660 requests HTTP, zero descartadas e taxa global de erro HTTP de 8,15%; os thresholds correspondentes foram sinalizados pelo k6.

### Requests e criterios usados

O teste diagnostico define e envia estas requests em [diagnostics.test.js](../diagnostics.test.js):

```javascript
const url = endpoint === 'products'
  ? `${environment.baseUrl}/products?page=1&limit=1`
  : `${environment.baseUrl}/search/products?q=Notebook&page=1&limit=1`;
const response = http.get(url, { tags: { endpoint } });
```

O criterio de aceitacao e `p(95) <= 400 ms` para TTFB e duracao total, conforme [thresholds definidos no teste](../diagnostics.test.js). A API foi consultada em `http://localhost:3000`; `BASE_URL` e `SLO_MS` podem ser alterados pelo ambiente.

Os checks de status 200 passaram em todas as chamadas (975/975 e 976/976), `http_req_failed` foi 0% e `dropped_iterations` foi zero. Mesmo assim, os thresholds de latencia falharam, gerando codigo de saida 99 do k6. Esse codigo indica que o limite de desempenho foi violado; os arquivos de evidencia foram gerados normalmente.

### Contexto da API de laboratorio

As rotas correspondentes em [app.js](../../../src/ecommerce_performance_lab_api/src/app.js) aplicam os perfis `gradual-latency` e `abrupt-latency`. A configuracao em [performance.js](../../../src/ecommerce_performance_lab_api/src/utils/performance.js) adiciona, acima de 60 requisicoes/s, 800 ms ao primeiro perfil e 2.000 ms ao segundo. Isso explica os sintomas nesta API didatica; o teste mediu os tempos observados e nao alterou o codigo da API.

Os diagnosticos foram executados sequencialmente, somente contra a instancia local, em 11/12/2026. Para reproduzi-los, inicie a API e execute `npm run diagnostic:products` e depois `npm run diagnostic:search` na raiz do repositorio. Os thresholds devem falhar intencionalmente quando a carga ultrapassa o limite preparado no laboratorio.

As secoes seguintes preservam resultados historicos de outras execucoes.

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

As requests medidas foram:

```http
GET http://localhost:3000/products?page=1&limit=1
GET http://localhost:3000/search/products?q=Notebook&page=1&limit=1
```

O teste faz ainda `GET http://localhost:3000/status` uma vez no `setup()` para verificar a disponibilidade da API. O trecho que seleciona e dispara a request está em [diagnostics.test.js](../diagnostics.test.js):

```javascript
const url = endpoint === 'products'
  ? `${environment.baseUrl}/products?page=1&limit=1`
  : `${environment.baseUrl}/search/products?q=Notebook&page=1&limit=1`;
const response = http.get(url, { tags: { endpoint } });
```

O limite esperado para o p95 de `http_req_waiting` e `http_req_duration` é `<= 400 ms`; os dois endpoints responderam HTTP 200, mas ultrapassaram esse limite. Os totais abaixo distinguem as 976 requests ao endpoint diagnosticado da chamada de setup a `/status` (977 requests HTTP no relatório bruto).

| Endpoint | Requests ao endpoint | Throughput observado (inclui setup) | `http_req_waiting` p95 / p99 | `http_req_duration` p95 / p99 | Maximo total | Resultado |
|---|---:|---:|---:|---:|---:|---|
| `GET /products?page=1&limit=1` | 976 | 61,73 req/s | 814,11 / 815,13 ms | 814,11 / 815,13 ms | 815,76 ms | HTTP 200; ambas violaram p95 <= 400 ms |
| `GET /search/products?q=Notebook&page=1&limit=1` | 976 | 57,39 req/s | 2016,32 / 2017,19 ms | 2016,46 / 2017,65 ms | 2018,62 ms | HTTP 200; ambas violaram p95 <= 400 ms |

### Sintomas observados e causas possiveis

- **Sintoma — `GET /products?page=1&limit=1`:** p95 de 814,11 ms no diagnostico a 65 iteracoes/s.
- **Possivel causa indicada pelo codigo original:** o perfil `gradual-latency` seleciona 800 ms quando a taxa global ultrapassa 60 requisicoes/s. O teste nao alterou esse mecanismo.
- **Sintoma — `GET /search/products?q=Notebook&page=1&limit=1`:** p95 de 2016,46 ms no diagnostico a 65 iteracoes/s.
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
