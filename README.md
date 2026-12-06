# Testes de Performance E-commerce com Grafana k6

Projeto de automacao de testes de performance para a disciplina de Automacao de Testes de Performance da Pos-Graduacao em Automacao de Testes de Software.

## Objetivo

Avaliar a API REST de eCommerce por meio de testes de smoke, carga fechada, carga aberta e execucoes completas, validando desempenho, disponibilidade, integridade funcional e aderencia a um SLO de 400 ms.

## Contexto academico

Este projeto aplica conceitos de performance test: stages, think time, checks, thresholds, correlacao de dados, SharedArray, setup, metricas customizadas, ramping-vus e constant-arrival-rate.

## Tecnologias utilizadas

- Grafana k6
- JavaScript ES Modules
- Node.js e npm
- Express da API oficial
- PowerShell no Windows

## API utilizada

A API oficial utilizada e [tiagotaq/ecommerce_performance_lab_api](https://github.com/tiagotaq/ecommerce_performance_lab_api). O codigo foi clonado em `src/ecommerce_performance_lab_api/` e nao foi alterado.

A documentacao original preservada da API esta em [src/ecommerce_performance_lab_api/README.md](src/ecommerce_performance_lab_api/README.md). Ela contem os exemplos `npm install`, `npm start`, `npm run dev`, `npm test`, autenticacao e chamadas curl. O contrato tambem esta disponivel no Swagger e no OpenAPI JSON.

Endpoints usados nos fluxos:

| Metodo | Rota | Acesso |
|---|---|---|
| GET | `/status` | Publico |
| POST | `/auth/register` | Publico; `name`, `email`, `password` |
| POST | `/auth/login` | Publico; `email`, `password` |
| GET | `/auth/me` | JWT Bearer |
| GET | `/categories` | Publico |
| GET | `/products` | Publico; filtros e paginacao |
| GET | `/search/products` | Publico; parametro `q` e filtros |
| GET | `/products/:id` | Publico |
| GET | `/products/:id/stock` | Publico |
| POST | `/cart/items` | JWT Bearer; `productId`, `quantity` |
| GET | `/cart` | JWT Bearer |
| POST | `/orders` | JWT Bearer |
| GET | `/orders/:id` | JWT Bearer |

## Pre-requisitos

### Windows com PowerShell

1. Instale Node.js 18 ou superior: <https://nodejs.org/>
2. Instale o k6: <https://k6.io/docs/get-started/installation/>
3. Confirme:

```powershell
node --version
npm --version
k6 version
```

## Instalacao

Na raiz do projeto:

```powershell
npm ci
npm run api:install
```

O segundo comando instala as dependencias da API preservadas no projeto.

Comandos originais da API registrados no README do repositório:

```powershell
Set-Location src/ecommerce_performance_lab_api
npm install
npm start
npm run dev
npm test
```

O serviço inicia em `http://localhost:3000`; o Swagger fica em `http://localhost:3000/api-docs` e a especificacao OpenAPI em `http://localhost:3000/api-docs/openapi.json`.

## Configuracao do ambiente

Inicie a API:

```powershell
npm run api:start
```

A API local sera disponibilizada em `http://localhost:3000`. Swagger: `http://localhost:3000/api-docs`.

Credenciais locais padrao:

- Email: `admin@ecommerce.local`
- Senha: `123456`

Nao use credenciais reais. Estas sao apenas credenciais locais da API didatica.

## Estrutura do projeto

```text
src/ecommerce_performance_lab_api/  codigo original da API
test/k6/config/                     ambiente, cenarios e thresholds
test/k6/data/                       massa JSON
test/k6/services/                   requisicoes HTTP por dominio
test/k6/scenarios/                  fluxos fechados e abertos
test/k6/utils/                      dados, espera, respostas e selecao de produto
test/k6/diagnostics.test.js          carga diagnostica por endpoint
test/k6/metrics/                    metricas customizadas
test/k6/reports/                    evidencias e analise
test/k6/smoke.test.js               smoke test
test/k6/performance.test.js         teste principal
```

## Fluxos de negocio

### Cadastro e autenticacao

Gera usuario unico, registra, valida o cadastro, faz login, extrai o JWT e consulta `/auth/me`.

### Navegacao e busca

Lista categorias e produtos, usa a massa externa em `/search/products`, extrai dinamicamente um ID e consulta detalhe e estoque.

### Jornada de compra

Usa um usuario autenticado unico, lista produtos, seleciona um produto com estoque, adiciona ao carrinho, consulta o carrinho, cria o pedido e consulta o pedido pelo ID retornado.

## Estrategia de testes de performance

- Smoke test com carga minima
- Modelo fechado para medir comportamento com VUs
- Modelo aberto para medir taxa de chegada
- Execucao completa sequencial para evitar interferencia
- Thresholds globais e por endpoint

## Modelo de carga fechado

`ramping-vus` utiliza ramp-up de 30 segundos ate 10 VUs, carga estabilizada por 150 segundos e ramp-down de 30 segundos ate 0 VUs.

## Modelo de carga aberto

`constant-arrival-rate` planeja 5 iteracoes por segundo por 120 segundos, com 10 VUs prealocados e ate 30 VUs. Iteracoes por segundo nao representam diretamente requisicoes por segundo, pois uma iteracao pode emitir varias requisicoes.

## SLO e criterios de aceitacao

- Latencia operada por `http_req_waiting`: p95 <= 400 ms
- Duracao de requisicao: p95 <= 400 ms como criterio complementar
- Taxa de erros HTTP < 1%
- Taxa de sucesso dos checks >= 99%
- Zero iteracoes descartadas no modelo aberto
- Thresholds individuais por endpoint com tags estaveis

Estes percentuais e a taxa de erro foram adotados pelo projeto por nao terem sido especificados pelo enunciado academico.

## Metricas customizadas

- `registration_duration`: Trend
- `login_duration`: Trend
- `product_search_duration`: Trend
- `checkout_duration`: Trend
- `registration_success_rate`: Rate
- `checkout_success_rate`: Rate
- `successful_registrations`: Counter
- `successful_orders`: Counter
- `business_errors`: Counter
- `active_cart_items`: Gauge

## Variaveis de ambiente

| Variavel | Padrao | Uso |
|---|---|---|
| `BASE_URL` | `http://localhost:3000` | URL da API |
| `VUS` | `10` | Usuarios virtuais |
| `RATE` | `5` | Iteracoes por segundo |
| `ADMIN_EMAIL` | `admin@ecommerce.local` | Login administrativo inicial |
| `ADMIN_PASSWORD` | `123456` | Senha didatica inicial |
| `TEST_PROFILE` | `closed` | closed, open ou all |
| `SLO_MS` | `400` | SLO de latencia |

Exemplo no PowerShell:

```powershell
k6 run -e BASE_URL=http://localhost:3000 -e VUS=10 -e RATE=5 -e TEST_PROFILE=open test/k6/performance.test.js
```

## Comandos de execucao

Smoke:

```powershell
npm run smoke
k6 run test/k6/smoke.test.js
```

Modelo fechado:

```powershell
npm run test:closed
k6 run -e TEST_PROFILE=closed test/k6/performance.test.js
```

Modelo aberto:

```powershell
npm run test:open
k6 run -e TEST_PROFILE=open test/k6/performance.test.js
```

Execucao completa:

```powershell
npm run test:all
k6 run -e TEST_PROFILE=all test/k6/performance.test.js
```

Testes originais da API:

```powershell
npm run api:test
```

## Geracao de relatórios

`handleSummary()` gera em `test/k6/reports/`:

- `summary.json`
- `summary.html`
- resumo no terminal

Os thresholds com falha retornam codigo de erro no k6 e nao sao removidos ou flexibilizados.

## Analise dos resultados

Os resultados reais devem ser registrados em [test/k6/reports/analysis.md](test/k6/reports/analysis.md). Nao inventar resultados, nem confundir sintomas da API com causas.

## Investigacao do bonus

Os requests diagnosticos usam tags estaveis em `endpoint`, sem IDs, tokens ou dados pessoais. Cada endpoint foi testado isoladamente para que os resultados individuais nao fossem escondidos pelas metricas globais. A analise considera media, mediana, p90, p95, p99, maximo, throughput, erros HTTP e iteracoes descartadas.

Para investigar separadamente os endpoints lentos preparados pela API didatica, execute os testes diagnosticos somente contra a instancia local autorizada. A taxa padrao de 65 requisicoes por segundo ultrapassa os limites de carga documentados pelo laboratorio e pode fazer os thresholds falharem de proposito:

```powershell
npm run diagnostic:products
npm run diagnostic:search
```

Cada execucao dura 15 segundos e envia uma requisicao por iteracao. Os thresholds individuais avaliam `http_req_waiting` e `http_req_duration` com `p(95)<=400 ms`, alem de erros HTTP e iteracoes descartadas.

### Endpoints que demonstram o bonus

Nesta execucao local, ambos os endpoints responderam HTTP 200, mas excederam o SLO de latencia. A taxa configurada foi de 65 iteracoes/s por 15 segundos; nao houve iteracoes descartadas.

| Endpoint | Requisicoes | Throughput observado | p95 | p99 | Maximo | Threshold de latencia |
|---|---:|---:|---:|---:|---:|---|
| `GET /products` | 977 (inclui setup) | 61,73 req/s | 814,11 ms | 815,13 ms | 815,76 ms | **Violado** (`p(95)<=400 ms`) |
| `GET /search/products` | 977 (inclui setup) | 57,39 req/s | 2016,46 ms | 2017,65 ms | 2018,62 ms | **Violado** (`p(95)<=400 ms`) |

Esses dois endpoints sao os problemas de latencia usados para comprovar o bonus. As evidencias detalhadas estao em [diagnostic-products-analysis.json](test/k6/reports/diagnostic-products-analysis.json) e [diagnostic-product_search-analysis.json](test/k6/reports/diagnostic-product_search-analysis.json).

Foi observado tambem um problema de erro, separado dos dois endpoints acima: `POST /orders` respondeu HTTP 503 em 552 de 601 tentativas no modelo aberto (91,85% de falhas por endpoint) e em 278 de 328 no modelo fechado (84,76%). No fluxo aberto, o threshold de erro individual `rate<0.01` para `order_create` foi violado.

**Sintoma nao e causa:** os tempos, status e thresholds acima sao observacoes dos testes. A implementacao original da API associa `/products` ao perfil `gradual-latency` (800 ms quando a taxa global passa de 60 req/s), `/search/products` ao perfil `abrupt-latency` (2 s acima de 60 req/s) e `/orders` ao perfil `abrupt-errors` (90% de erro acima de 10 req/s). Essas configuracoes sao causas provaveis indicadas pelo codigo original; a API nao foi alterada.

O codigo de saida 99 do k6 nesses testes indica que os thresholds sinalizaram os problemas encontrados. O resultado nao deve ser corrigido reduzindo ou removendo os limites. Para alterar a taxa diagnostica, por exemplo: `k6 run -e DIAGNOSTIC_ENDPOINT=products -e DIAGNOSTIC_RATE=65 test/k6/diagnostics.test.js`. A configuracao e os resultados das demais execucoes estao em [test/k6/reports/analysis.md](test/k6/reports/analysis.md).

## Conceitos obrigatorios implementados

### 1. Ramp-up e Ramp-down

- **O que e:** crescimento e reducao gradual da carga.
- **Por que:** representa a entrada e saida natural dos usuarios.
- **Como:** stages no executor ramping-vus.
- **Arquivo:** [test/k6/config/scenarios.js](test/k6/config/scenarios.js)
- **Trecho:** `closedScenario` com stages de 30s, 150s e 30s.

### 2. Think Time

- **O que e:** pausa entre acoes no modelo fechado.
- **Por que:** aproxima o fluxo de um usuario real.
- **Como:** sleep com intervalo aleatorio.
- **Arquivo:** [test/k6/utils/thinkTime.js](test/k6/utils/thinkTime.js)
- **Trecho:** `sleepBetween()`.

### 3. Checks

- **O que e:** validacoes de status, JSON e conteudo.
- **Por que:** separa falhas funcionais de falhas de desempenho.
- **Como:** `checkResponse()` valida status, JSON e expressoes de negocio.
- **Arquivo:** [test/k6/utils/responseUtils.js](test/k6/utils/responseUtils.js)

### 4. Thresholds

- **O que e:** criterios automatizados de aceitacao.
- **Por que:** transforma SLO em avaliacao objetiva.
- **Como:** p95 de duracao e espera, erro HTTP, checks e metrica customizada.
- **Arquivo:** [test/k6/config/thresholds.js](test/k6/config/thresholds.js)

### 5. Dados unicos

- **O que e:** identificacao unica por execucao, cenario, VU e iteracao.
- **Por que:** evita conflitos de e-mail no cadastro.
- **Como:** e-mail sintetico com timestamp.
- **Arquivo:** [test/k6/utils/dataGenerator.js](test/k6/utils/dataGenerator.js)
- **Trecho:** `generateUniqueUser()`.
- **Identificador do VU:** `__VU` e numerico no runtime do k6 e e combinado com `__ITER`.

### 6. Reaproveitamento de dados

- **O que e:** correlacao entre respostas e requisicoes futuras.
- **Por que:** evita IDs fixos e testa dependencias reais.
- **Como:** JWT, IDs de produtos e IDs de pedidos sao extraidos e reutilizados.
- **Arquivos:** [test/k6/scenarios/closedModel.js](test/k6/scenarios/closedModel.js), [test/k6/scenarios/openModel.js](test/k6/scenarios/openModel.js)
- **Estoque:** [test/k6/utils/productSelector.js](test/k6/utils/productSelector.js) alterna produtos disponiveis para reduzir a exaustao causada pelo proprio teste.

### 7. Variaveis de ambiente

- **O que e:** parametrizacao por `__ENV`.
- **Por que:** permite reutilizacao sem alterar codigo.
- **Como:** validacao numerica e valores padrao.
- **Arquivo:** [test/k6/config/environment.js](test/k6/config/environment.js)

### 8. SharedArray e Data-Driven

- **O que e:** massa compartilhada carregada na inicializacao.
- **Por que:** evita leitura repetida e exercita varios parametros.
- **Como:** `SharedArray` importa `data/products.json` no callback.
- **Arquivos:** [test/k6/scenarios/closedModel.js](test/k6/scenarios/closedModel.js), [test/k6/scenarios/openModel.js](test/k6/scenarios/openModel.js)

### 9. Funcao setup

- **O que e:** preparacao antes dos cenarios.
- **Por que:** falha precoce quando API ou pre-condicoes estiverem indisponiveis.
- **Como:** status, login administrativo e consulta de produtos.
- **Arquivo:** [test/k6/performance.test.js](test/k6/performance.test.js)
- **Trecho:** `setup()`.

### 10. Metricas customizadas

- **O que e:** Trends, Rates, Counters e Gauge.
- **Por que:** mede operacoes e eventos de negocio.
- **Como:** declaracoes centralizadas e alimentadas nos fluxos.
- **Arquivo:** [test/k6/metrics/customMetrics.js](test/k6/metrics/customMetrics.js)

### 11. Modelo fechado

- **O que e:** carga controlada por quantidade de VUs.
- **Por que:** simula capacidade do sistema em modelagem fechada.
- **Como:** executor ramping-vus e funcao exportada `closedModel`.
- **Arquivos:** [test/k6/config/scenarios.js](test/k6/config/scenarios.js), [test/k6/performance.test.js](test/k6/performance.test.js)

### 12. Modelo aberto

- **O que e:** carga controlada por taxa de chegada.
- **Por que:** mede como o sistema recebe uma taxa constante de iteracoes.
- **Como:** constant-arrival-rate com dropped_iterations monitorado.
- **Arquivos:** [test/k6/config/scenarios.js](test/k6/config/scenarios.js), [test/k6/performance.test.js](test/k6/performance.test.js)

### 13. Modularizacao

- **O que e:** separacao por responsabilidades.
- **Por que:** facilita manutencao e rastreabilidade.
- **Como:** ES Modules em config, services, scenarios, utils e metrics.
- **Arquivo:** estrutura descrita acima.

## Tabela de rastreabilidade

| Requisito | Arquivo | Funcao ou implementacao | Explicacao |
|---|---|---|---|
| Ramp-up/Ramp-down | [test/k6/config/scenarios.js](test/k6/config/scenarios.js) | `closedScenario`/`stages` | Rampas gradual e ramp-down |
| Think Time | [test/k6/utils/thinkTime.js](test/k6/utils/thinkTime.js) | `sleepBetween()` | Tempos variaveis no fluxo fechado |
| Checks | [test/k6/utils/responseUtils.js](test/k6/utils/responseUtils.js) | `checkResponse()` | Status, JSON e conteudo |
| Thresholds | [test/k6/config/thresholds.js](test/k6/config/thresholds.js) | `buildThresholds()` | SLO global e por endpoint |
| Dados unicos | [test/k6/utils/dataGenerator.js](test/k6/utils/dataGenerator.js) | `generateUniqueUser()` | Email sintético único |
| Correlacao | [test/k6/scenarios/closedModel.js](test/k6/scenarios/closedModel.js) | token, productId, orderId | Reuso de dados entre requests |
| Ambiente | [test/k6/config/environment.js](test/k6/config/environment.js) | `environment`/`__ENV` | Parametrizacao central |
| SharedArray | [test/k6/scenarios/openModel.js](test/k6/scenarios/openModel.js) | `SharedArray` | Massa externa efetivamente utilizada |
| Setup | [test/k6/performance.test.js](test/k6/performance.test.js) | `setup()` | Pre-condicoes da execucao |
| Metricas customizadas | [test/k6/metrics/customMetrics.js](test/k6/metrics/customMetrics.js) | Trends, Rates, Counter, Gauge | Medidas de negocio |
| Modelo fechado | [test/k6/scenarios/closedModel.js](test/k6/scenarios/closedModel.js) | `executeClosedIteration()` | Fluxo com ramping-vus |
| Modelo aberto | [test/k6/scenarios/openModel.js](test/k6/scenarios/openModel.js) | `executeOpenIteration()` | Fluxo com arrival rate |
| Modularizacao | [test/k6/services/authService.js](test/k6/services/authService.js) | Servicos HTTP | Separacao por responsabilidades |

## Referencias

- [Documentacao Grafana k6](https://grafana.com/docs/k6/latest/)
- [API eCommerce oficial](https://github.com/tiagotaq/ecommerce_performance_lab_api)
- Swagger da API em `http://localhost:3000/api-docs`
