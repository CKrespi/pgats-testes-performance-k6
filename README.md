# Testes de Performance de E-commerce com Grafana k6

Projeto da disciplina de Automação de Testes de Performance da Pós-Graduação em Automação de Testes de Software. O objetivo é avaliar uma API REST de e-commerce com smoke, carga fechada, carga aberta e execução completa.

## Entregáveis

1. [Repositório no GitHub](https://github.com/CKrespi/pgats-testes-performance-k6)
2. [Relatório QA em Word](test/k6/reports/relatorio-qa-performance.docx)
3. [Análise técnica](test/k6/reports/analysis.md)
4. [Resumo HTML personalizado da execução aberta](test/k6/reports/summary-open.html)
5. [Dashboard nativo k6 da execução aberta](test/k6/reports/web-dashboard-open.html)
6. [Resumo JSON da execução aberta](test/k6/reports/summary-open.json)

Os arquivos HTML e JSON são evidências versionadas e podem ser consultados sem executar os testes.

## Tecnologias

- Grafana k6 e JavaScript ES Modules
- Node.js 18+ e npm
- Express da API de laboratório
- Grafana, InfluxDB e Docker Compose, opcionais
- PowerShell no Windows

## API utilizada

A API oficial é [tiagotaq/ecommerce_performance_lab_api](https://github.com/tiagotaq/ecommerce_performance_lab_api). O código está preservado em `src/ecommerce_performance_lab_api/` e não foi alterado.

A documentação original está em [src/ecommerce_performance_lab_api/README.md](src/ecommerce_performance_lab_api/README.md). Swagger local: `http://localhost:3000/api-docs`.

| Método | Rota | Acesso |
|---|---|---|
| GET | `/status` | Público |
| POST | `/auth/register` | Público |
| POST | `/auth/login` | Público |
| GET | `/auth/me` | JWT |
| GET | `/categories` | Público |
| GET | `/products` | Público |
| GET | `/search/products` | Público |
| GET | `/products/:id` | Público |
| GET | `/products/:id/stock` | Público |
| POST | `/cart/items` | JWT |
| GET | `/cart` | JWT |
| POST | `/orders` | JWT |
| GET | `/orders/:id` | JWT |

## Instalação

Pré-requisitos no Windows: Node.js 18+, npm e k6. Docker é necessário apenas para Grafana/InfluxDB.

```powershell
node --version
npm --version
k6 version

npm ci
npm run api:install
npm run api:start
```

A API inicia em `http://localhost:3000`. Credenciais didáticas: `admin@ecommerce.local` / `123456`.

Não use credenciais reais.

## Estrutura

```text
src/ecommerce_performance_lab_api/  código da API
test/k6/config/                     ambiente, cenários e thresholds
test/k6/data/                       massa de dados
test/k6/services/                   requests por domínio
test/k6/scenarios/                  modelos fechado e aberto
test/k6/utils/                      dados e respostas
test/k6/diagnostics.test.js          diagnóstico por endpoint
test/k6/metrics/                    métricas customizadas
test/k6/reports/                    evidências e relatórios
test/k6/smoke.test.js               smoke test
test/k6/performance.test.js         teste principal
```

## Estratégia e execução

- Smoke: carga mínima.
- Modelo fechado: `ramping-vus`, com ramp-up de 30 s, carga estável de 150 s e ramp-down de 30 s até 10 VUs.
- Modelo aberto: `constant-arrival-rate`, 5 iterações/s por 120 s, 10 VUs pré-alocados e até 30 VUs.
- Execução completa: os dois modelos são executados sequencialmente.

```powershell
npm run smoke
npm run test:closed
npm run test:open
npm run test:all
npm run api:test
```

Alternativamente:

```powershell
k6 run test/k6/smoke.test.js
k6 run -e TEST_PROFILE=closed test/k6/performance.test.js
k6 run -e TEST_PROFILE=open test/k6/performance.test.js
k6 run -e TEST_PROFILE=all test/k6/performance.test.js
```

## SLO e critérios

- `http_req_waiting` p95 <= 400 ms.
- `http_req_duration` p95 <= 400 ms.
- Erros HTTP < 1%.
- Taxa de checks >= 99%.
- Zero iterações descartadas no modelo aberto.
- Thresholds individuais por endpoint.

`http_req_waiting` mede o TTFB. `http_req_duration` mede envio, espera e recebimento, excluindo bloqueio, conexão e TLS.

Os percentuais foram adotados pelo projeto por não terem sido definidos no enunciado acadêmico.

## Métricas customizadas

- Trends: `registration_duration`, `login_duration`, `product_search_duration`, `checkout_duration`
- Rates: `registration_success_rate`, `checkout_success_rate`
- Counters: `successful_registrations`, `successful_orders`, `business_errors`
- Gauge: `active_cart_items`

`checkout_success_rate` recebe uma amostra por iteração. Falhas antes da criação do pedido contam como insucesso.

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `BASE_URL` | `http://localhost:3000` | URL da API |
| `VUS` | `10` | Usuários virtuais |
| `RATE` | `5` | Iterações por segundo |
| `ADMIN_EMAIL` | `admin@ecommerce.local` | Login administrativo |
| `ADMIN_PASSWORD` | `123456` | Senha didática |
| `TEST_PROFILE` | `closed` | `closed`, `open` ou `all` |
| `SLO_MS` | `400` | SLO de latência |

## Relatórios

`handleSummary()` gera, sem sobrescrever:

- `summary-closed.json` e `summary-closed.html`
- `summary-open.json` e `summary-open.html`
- `summary-all.json` e `summary-all.html`

Os HTMLs são autocontidos e incluem indicadores, sucesso/falha HTTP, p95 por endpoint e resultado dos thresholds. Os arquivos históricos `summary.json` e `summary.html` permanecem preservados.

Para exportar o dashboard nativo do perfil aberto no Windows:

```powershell
$env:K6_WEB_DASHBOARD="true"
$env:K6_WEB_DASHBOARD_PORT="-1"
$env:K6_WEB_DASHBOARD_EXPORT="test/k6/reports/web-dashboard-open.html"
npm run test:open
```

## Dashboard Grafana

1. Inicie a API: `npm run api:start`
2. Inicie o stack: `docker compose up -d`
3. Execute: `npm run test:open:grafana`
4. Abra `http://localhost:3001` e use `admin` / `admin`

O dashboard provisionado usa o InfluxDB em `localhost:8086`. Para encerrar: `docker compose down`.

## Diagnósticos e bônus

Os dois diagnósticos usam uma requisição por iteração, tags estáveis por endpoint e zero iterações descartadas:

```powershell
npm run diagnostic:products
npm run diagnostic:search
```

| Endpoint | Chamadas ao endpoint | `http_req_waiting` p95 | `http_req_duration` p95 | Threshold |
|---|---:|---:|---:|---|
| `GET /products?page=1&limit=1` | 976 | 814,11 ms | 814,11 ms | Violado |
| `GET /search/products?q=Notebook&page=1&limit=1` | 976 | 2016,32 ms | 2016,46 ms | Violado |

Os resultados vêm de diagnósticos isolados a 65 iterações/s por 15 s. Evidências completas:

- [Análise de `/products`](test/k6/reports/diagnostic-products-analysis.json)
- [Dados brutos de `/products`](test/k6/reports/diagnostic-products.json)
- [Análise de `/search/products`](test/k6/reports/diagnostic-product_search-analysis.json)
- [Dados brutos de `/search/products`](test/k6/reports/diagnostic-product_search.json)

O código original associa `/products` ao perfil `gradual-latency` e `/search/products` ao perfil `abrupt-latency`. Os dados observados são compatíveis com esses atrasos configurados; a implementação da API não foi alterada.

## Execução aberta mais recente

Execução de 13/12/2026: 122,02 s, 601 iterações, 6.686 requisições HTTP, zero descartadas e 529 falhas HTTP (7,91%). Houve 72 checkouts bem-sucedidos (11,98%).

- p95 global de duração: 211,41 ms
- `GET /products`: p95 de duração 814,02 ms
- `GET /search/products`: p95 de duração 2006,65 ms
- `POST /orders`: 529 falhas de 601 tentativas
- 38 thresholds passaram e 8 falharam

O p95 global aprovado não elimina as violações individuais dos dois endpoints.

## Conceitos implementados

- Ramp-up/ramp-down: stages em [test/k6/config/scenarios.js](test/k6/config/scenarios.js)
- Think time: [test/k6/utils/thinkTime.js](test/k6/utils/thinkTime.js)
- Checks e thresholds: [test/k6/utils/responseUtils.js](test/k6/utils/responseUtils.js) e [test/k6/config/thresholds.js](test/k6/config/thresholds.js)
- Dados únicos e correlação: [test/k6/utils/dataGenerator.js](test/k6/utils/dataGenerator.js) e [test/k6/scenarios/](test/k6/scenarios/)
- Variáveis de ambiente: [test/k6/config/environment.js](test/k6/config/environment.js)
- SharedArray: [test/k6/scenarios/openModel.js](test/k6/scenarios/openModel.js)
- Setup: [test/k6/performance.test.js](test/k6/performance.test.js)
- Métricas customizadas: [test/k6/metrics/customMetrics.js](test/k6/metrics/customMetrics.js)
- Serviços modulares: [test/k6/services/](test/k6/services/)

## Referências

- [Documentação do Grafana k6](https://grafana.com/docs/k6/latest/)
- [API eCommerce oficial](https://github.com/tiagotaq/ecommerce_performance_lab_api)
