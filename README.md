# Testes de Performance de E-commerce com Grafana k6

Projeto de automação de testes de performance para a disciplina de Automação de Testes de Performance da Pós-Graduação em Automação de Testes de Software.

## Objetivo

Avaliar a API REST de e-commerce por meio de testes de smoke, carga fechada, carga aberta e execuções completas, validando desempenho, disponibilidade, integridade funcional e aderência a um SLO de 400 ms.

## Contexto acadêmico

Este projeto aplica conceitos de testes de performance: stages, think time, checks, thresholds, correlação de dados, SharedArray, setup, métricas customizadas, ramping-vus e constant-arrival-rate.

## Tecnologias utilizadas

- Grafana k6
- JavaScript ES Modules
- Node.js e npm
- Express da API oficial
- PowerShell no Windows

## API utilizada

A API oficial utilizada é [tiagotaq/ecommerce_performance_lab_api](https://github.com/tiagotaq/ecommerce_performance_lab_api). Seu código original está versionado diretamente em `src/ecommerce_performance_lab_api/`, sem submódulo ou gitlink, e não foi alterado.

A documentação original preservada da API está em [src/ecommerce_performance_lab_api/README.md](src/ecommerce_performance_lab_api/README.md). Ela contém os exemplos `npm install`, `npm start`, `npm run dev`, `npm test`, autenticação e chamadas curl. O contrato também está disponível no Swagger e no OpenAPI JSON.

Endpoints usados nos fluxos:

| Método | Rota | Acesso |
|---|---|---|
| GET | `/status` | Público |
| POST | `/auth/register` | Público; `name`, `email`, `password` |
| POST | `/auth/login` | Público; `email`, `password` |
| GET | `/auth/me` | JWT Bearer |
| GET | `/categories` | Público |
| GET | `/products` | Público; filtros e paginação |
| GET | `/search/products` | Público; parâmetro `q` e filtros |
| GET | `/products/:id` | Público |
| GET | `/products/:id/stock` | Público |
| POST | `/cart/items` | JWT Bearer; `productId`, `quantity` |
| GET | `/cart` | JWT Bearer |
| POST | `/orders` | JWT Bearer |
| GET | `/orders/:id` | JWT Bearer |

## Pré-requisitos

### Windows com PowerShell

1. Instale Node.js 18 ou superior: <https://nodejs.org/>
2. Instale o k6: <https://k6.io/docs/get-started/installation/>
3. Confirme:

```powershell
node --version
npm --version
k6 version
```

## Instalação

Na raiz do projeto:

```powershell
npm ci
npm run api:install
```

O primeiro comando instala as dependências da raiz; o segundo instala as dependências da API incluída no repositório. Esses passos também são aplicáveis após uma clonagem limpa.

Para iniciar a API incluída:

```powershell
npm run api:start
```

O serviço inicia em `http://localhost:3000`; o Swagger fica em `http://localhost:3000/api-docs` e a especificação OpenAPI em `http://localhost:3000/api-docs/openapi.json`. Os comandos originais `npm start`, `npm run dev` e `npm test` também podem ser executados dentro da pasta da API.

## Configuração do ambiente

Inicie a API:

```powershell
npm run api:start
```

A API local será disponibilizada em `http://localhost:3000`. Swagger: `http://localhost:3000/api-docs`.

Credenciais locais padrão:

- E-mail: `admin@ecommerce.local`
- Senha: `123456`

Não use credenciais reais. Estas são apenas credenciais locais da API didática.

## Estrutura do projeto

```text
src/ecommerce_performance_lab_api/  código original da API
test/k6/config/                     ambiente, cenários e thresholds
test/k6/data/                       massa JSON
test/k6/services/                   requisições HTTP por domínio
test/k6/scenarios/                  fluxos fechados e abertos
test/k6/utils/                      dados, espera, respostas e seleção de produto
test/k6/diagnostics.test.js          carga diagnóstica por endpoint
test/k6/metrics/                    métricas customizadas
test/k6/reports/                    evidências e análise
test/k6/smoke.test.js               smoke test
test/k6/performance.test.js         teste principal
```

## Fluxos de negócio

### Cadastro e autenticação

Gera usuário único, registra, valida o cadastro, faz login, extrai o JWT e consulta `/auth/me`.

### Navegação e busca

Lista categorias e produtos, usa a massa externa em `/search/products`, extrai dinamicamente um ID e consulta detalhe e estoque.

### Jornada de compra

Usa um usuário autenticado único, lista produtos, seleciona um produto com estoque, adiciona ao carrinho, consulta o carrinho, cria o pedido e consulta o pedido pelo ID retornado.

## Estratégia de testes de performance

- Smoke test com carga mínima
- Modelo fechado para medir comportamento com VUs
- Modelo aberto para medir taxa de chegada
- Execução completa sequencial para evitar interferência
- Thresholds globais e por endpoint

## Modelo de carga fechado

`ramping-vus` utiliza ramp-up de 30 segundos até 10 VUs, carga estabilizada por 150 segundos e ramp-down de 30 segundos até 0 VUs.

## Modelo de carga aberto

`constant-arrival-rate` planeja 5 iterações por segundo por 120 segundos, com 10 VUs pré-alocados e até 30 VUs. Iterações por segundo não representam diretamente requisições por segundo, pois uma iteração pode emitir várias requisições.

## SLO e critérios de aceitação

- Latência até o primeiro byte (TTFB), medida por `http_req_waiting`: p95 <= 400 ms
- Duração total da requisição, medida por `http_req_duration`: p95 <= 400 ms como critério complementar
- Taxa de erros HTTP < 1%
- Taxa de sucesso dos checks >= 99%
- Zero iterações descartadas no modelo aberto
- Thresholds individuais por endpoint com tags estáveis

`http_req_waiting` mede o tempo de espera até o primeiro byte da resposta (TTFB); `http_req_duration` mede o tempo total de envio, espera e recebimento da requisição, excluindo bloqueio, conexão e negociação TLS. Os percentuais e a taxa de erro foram adotados pelo projeto por não terem sido especificados pelo enunciado acadêmico.

## Métricas customizadas

- `registration_duration`: Trend
- `login_duration`: Trend
- `product_search_duration`: Trend
- `checkout_duration`: Trend
- `registration_success_rate`: Rate, com uma amostra por iteração executada
- `checkout_success_rate`: Rate, com uma amostra por iteração executada; falhas de autenticação, ausência de produto, inclusão no carrinho, consulta do carrinho ou criação de pedido contam como insucesso
- `successful_registrations`: Counter
- `successful_orders`: Counter
- `business_errors`: Counter
- `active_cart_items`: Gauge com a quantidade de itens efetivamente retornada por `GET /cart` após uma inclusão bem-sucedida

Os fluxos registram `false` em `checkout_success_rate` antes de cada retorno antecipado. Assim, iterações que não chegam à criação do pedido não desaparecem do denominador da métrica.

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `BASE_URL` | `http://localhost:3000` | URL da API |
| `VUS` | `10` | Usuários virtuais |
| `RATE` | `5` | Iterações por segundo |
| `ADMIN_EMAIL` | `admin@ecommerce.local` | Login administrativo inicial |
| `ADMIN_PASSWORD` | `123456` | Senha didática inicial |
| `TEST_PROFILE` | `closed` | closed, open ou all |
| `SLO_MS` | `400` | SLO de latência |

Exemplo no PowerShell:

```powershell
k6 run -e BASE_URL=http://localhost:3000 -e VUS=10 -e RATE=5 -e TEST_PROFILE=open test/k6/performance.test.js
```

## Comandos de execução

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

Execução completa:

```powershell
npm run test:all
k6 run -e TEST_PROFILE=all test/k6/performance.test.js
```

Testes originais da API:

```powershell
npm run api:test
```

## Geração de relatórios

`handleSummary()` gera arquivos próprios para cada perfil em `test/k6/reports/`, sem sobrescrever os resultados dos outros perfis:

- `summary-closed.json` e `summary-closed.html`
- `summary-open.json` e `summary-open.html`
- `summary-all.json` e `summary-all.html`
- resumo de métricas e resultado de cada threshold no terminal

Os arquivos históricos `summary.json` e `summary.html` permanecem preservados. Thresholds reprovados retornam código de erro no k6 e não são removidos ou flexibilizados.

## Análise dos resultados

Os resultados reais devem ser registrados em [test/k6/reports/analysis.md](test/k6/reports/analysis.md). Não invente resultados nem confunda sintomas da API com causas.

## Investigação do bônus

As requisições diagnósticas usam tags estáveis em `endpoint`, sem IDs, tokens ou dados pessoais. Cada endpoint foi testado isoladamente para que os resultados individuais não fossem escondidos pelas métricas globais. A análise considera média, mediana, p90, p95, p99, máximo, throughput, erros HTTP e iterações descartadas.

Para investigar separadamente os endpoints lentos preparados pela API didática, execute os testes diagnósticos somente contra a instância local. A taxa padrão de 65 iterações por segundo ultrapassa os limites de carga documentados pelo laboratório e pode fazer os thresholds falharem intencionalmente:

```powershell
npm run diagnostic:products
npm run diagnostic:search
```

Cada execução dura 15 segundos e envia uma requisição por iteração. Os thresholds individuais avaliam separadamente:

- `http_req_waiting`: latência até o primeiro byte da resposta (TTFB).
- `http_req_duration`: duração total da requisição, excluindo bloqueio, conexão e negociação TLS.
- Erros HTTP e iterações descartadas.

### Endpoints que demonstram o bônus

Nesta execução local, ambos os endpoints responderam HTTP 200, mas excederam o SLO de latência. A taxa configurada foi de 65 iterações/s por 15 segundos; não houve iterações descartadas.

| Endpoint | Requisições | Throughput observado | `http_req_waiting` p95 / p99 | `http_req_duration` p95 / p99 | Máximo total | Threshold p95 |
|---|---:|---:|---:|---:|---:|---|
| `GET /products` | 977 (inclui setup) | 61,73 req/s | 814,11 / 815,13 ms | 814,11 / 815,13 ms | 815,76 ms | **Violado** (`<=400 ms`) |
| `GET /search/products` | 977 (inclui setup) | 57,39 req/s | 2016,32 / 2017,19 ms | 2016,46 / 2017,65 ms | 2018,62 ms | **Violado** (`<=400 ms`) |

Esses dois endpoints são os problemas de latência usados para comprovar o bônus. As evidências detalhadas, com as duas métricas separadas, estão em [diagnostic-products-analysis.json](test/k6/reports/diagnostic-products-analysis.json) e [diagnostic-product_search-analysis.json](test/k6/reports/diagnostic-product_search-analysis.json); os dados brutos estão em [diagnostic-products.json](test/k6/reports/diagnostic-products.json) e [diagnostic-product_search.json](test/k6/reports/diagnostic-product_search.json).

Foi observado também um problema de erro, separado dos dois endpoints acima: `POST /orders` respondeu HTTP 503 em 552 de 601 tentativas no modelo aberto (91,85% de falhas por endpoint) e em 278 de 328 no modelo fechado (84,76%). No fluxo aberto, o threshold individual `rate<0.01` para `order_create` foi violado. O resultado combinado está preservado em [summary.json](test/k6/reports/summary.json), e a análise dos três endpoints está em [test/k6/reports/analysis.md](test/k6/reports/analysis.md).

**Sintoma não é causa:** os tempos, status e thresholds acima são observações dos testes. A implementação original da API associa `/products` ao perfil `gradual-latency` (800 ms quando a taxa global passa de 60 req/s), `/search/products` ao perfil `abrupt-latency` (2 s acima de 60 req/s) e `/orders` ao perfil `abrupt-errors` (90% de erro acima de 10 req/s). Essas configurações são causas prováveis indicadas pelo código original; a API não foi alterada.

O código de saída 99 do k6 nesses testes indica que os thresholds sinalizaram os problemas encontrados. O resultado não deve ser corrigido reduzindo ou removendo os limites. Para alterar a taxa diagnóstica, por exemplo: `k6 run -e DIAGNOSTIC_ENDPOINT=products -e DIAGNOSTIC_RATE=65 test/k6/diagnostics.test.js`.

## Conceitos obrigatórios implementados

### 1. Ramp-up e Ramp-down

- **O que é:** crescimento e redução gradual da carga.
- **Por que:** representa a entrada e saída natural dos usuários.
- **Como:** stages no executor ramping-vus.
- **Arquivo:** [test/k6/config/scenarios.js](test/k6/config/scenarios.js)
- **Trecho:** `closedScenario` com stages de 30s, 150s e 30s.

### 2. Think Time

- **O que é:** pausa entre ações no modelo fechado.
- **Por que:** aproxima o fluxo de um usuário real.
- **Como:** sleep com intervalo aleatório.
- **Arquivo:** [test/k6/utils/thinkTime.js](test/k6/utils/thinkTime.js)
- **Trecho:** `sleepBetween()`.

### 3. Checks

- **O que é:** validações de status, JSON e conteúdo.
- **Por que:** separa falhas funcionais de falhas de desempenho.
- **Como:** `checkResponse()` valida status, JSON e expressões de negócio; no modelo aberto, a inclusão no carrinho exige HTTP 201 e itens retornados.
- **Arquivo:** [test/k6/utils/responseUtils.js](test/k6/utils/responseUtils.js)
- **Carrinho no modelo aberto:** [test/k6/scenarios/openModel.js](test/k6/scenarios/openModel.js)

### 4. Thresholds

- **O que é:** critérios automatizados de aceitação.
- **Por que:** transforma SLO em avaliação objetiva.
- **Como:** p95 de TTFB e duração, erro HTTP, checks e métricas customizadas.
- **Arquivo:** [test/k6/config/thresholds.js](test/k6/config/thresholds.js)

### 5. Dados únicos

- **O que é:** identificação única por execução, cenário, VU e iteração.
- **Por que:** evita conflitos de e-mail no cadastro.
- **Como:** e-mail sintético com timestamp.
- **Arquivo:** [test/k6/utils/dataGenerator.js](test/k6/utils/dataGenerator.js)
- **Trecho:** `generateUniqueUser()`.
- **Identificador do VU:** `__VU` é numérico no runtime do k6 e é combinado com `__ITER`.

### 6. Reaproveitamento de dados

- **O que é:** correlação entre respostas e requisições futuras.
- **Por que:** evita IDs fixos e testa dependências reais.
- **Como:** JWT, IDs de produtos e IDs de pedidos são extraídos e reutilizados.
- **Arquivos:** [test/k6/scenarios/closedModel.js](test/k6/scenarios/closedModel.js), [test/k6/scenarios/openModel.js](test/k6/scenarios/openModel.js)
- **Estoque:** [test/k6/utils/productSelector.js](test/k6/utils/productSelector.js) alterna produtos disponíveis para reduzir a exaustão causada pelo próprio teste.

### 7. Variáveis de ambiente

- **O que é:** parametrização por `__ENV`.
- **Por que:** permite reutilização sem alterar código.
- **Como:** validação numérica e valores padrão.
- **Arquivo:** [test/k6/config/environment.js](test/k6/config/environment.js)

### 8. SharedArray e Data-Driven

- **O que é:** massa compartilhada carregada na inicialização.
- **Por que:** evita leitura repetida e exercita vários parâmetros.
- **Como:** `SharedArray` importa `data/products.json` no callback.
- **Arquivos:** [test/k6/scenarios/closedModel.js](test/k6/scenarios/closedModel.js), [test/k6/scenarios/openModel.js](test/k6/scenarios/openModel.js)

### 9. Função setup

- **O que é:** preparação antes dos cenários.
- **Por que:** falha precocemente quando a API ou as pré-condições estão indisponíveis.
- **Como:** status, login administrativo e consulta de produtos.
- **Arquivo:** [test/k6/performance.test.js](test/k6/performance.test.js)
- **Trecho:** `setup()`.

### 10. Métricas customizadas

- **O que é:** Trends, Rates, Counters e Gauge.
- **Por que:** medem operações e eventos de negócio.
- **Como:** declarações centralizadas e alimentadas nos fluxos; `active_cart_items` registra a quantidade de itens devolvida por `GET /cart`.
- **Arquivo:** [test/k6/metrics/customMetrics.js](test/k6/metrics/customMetrics.js)

### 11. Modelo fechado

- **O que é:** carga controlada por quantidade de VUs.
- **Por que:** simula capacidade do sistema em modelagem fechada.
- **Como:** executor ramping-vus e função exportada `closedModel`.
- **Arquivos:** [test/k6/config/scenarios.js](test/k6/config/scenarios.js), [test/k6/performance.test.js](test/k6/performance.test.js)

### 12. Modelo aberto

- **O que é:** carga controlada por taxa de chegada.
- **Por que:** mede como o sistema recebe uma taxa constante de iterações.
- **Como:** constant-arrival-rate com dropped_iterations monitorado.
- **Arquivos:** [test/k6/config/scenarios.js](test/k6/config/scenarios.js), [test/k6/performance.test.js](test/k6/performance.test.js)

### 13. Modularização

- **O que é:** separação por responsabilidades.
- **Por que:** facilita manutenção e rastreabilidade.
- **Como:** ES Modules em config, services, scenarios, utils e metrics.
- **Arquivo:** estrutura descrita acima.

## Tabela de rastreabilidade

| Requisito | Arquivo | Função ou implementação | Explicação |
|---|---|---|---|
| Ramp-up/Ramp-down | [test/k6/config/scenarios.js](test/k6/config/scenarios.js) | `closedScenario`/`stages` | Rampas graduais e ramp-down |
| Think Time | [test/k6/utils/thinkTime.js](test/k6/utils/thinkTime.js) | `sleepBetween()` | Tempos variáveis no fluxo fechado |
| Checks | [test/k6/utils/responseUtils.js](test/k6/utils/responseUtils.js) | `checkResponse()` | Status, JSON e conteúdo |
| Thresholds | [test/k6/config/thresholds.js](test/k6/config/thresholds.js) | `buildThresholds()` | SLO global e por endpoint |
| Dados únicos | [test/k6/utils/dataGenerator.js](test/k6/utils/dataGenerator.js) | `generateUniqueUser()` | E-mail sintético único |
| Correlação | [test/k6/scenarios/closedModel.js](test/k6/scenarios/closedModel.js) | token, productId, orderId | Reuso de dados entre requisições |
| Ambiente | [test/k6/config/environment.js](test/k6/config/environment.js) | `environment`/`__ENV` | Parametrização central |
| SharedArray | [test/k6/scenarios/openModel.js](test/k6/scenarios/openModel.js) | `SharedArray` | Massa externa efetivamente utilizada |
| Setup | [test/k6/performance.test.js](test/k6/performance.test.js) | `setup()` | Pré-condições da execução |
| Métricas customizadas | [test/k6/metrics/customMetrics.js](test/k6/metrics/customMetrics.js) | Trends, Rates, Counter, Gauge | Medidas de negócio |
| Modelo fechado | [test/k6/scenarios/closedModel.js](test/k6/scenarios/closedModel.js) | `executeClosedIteration()` | Fluxo com ramping-vus |
| Modelo aberto | [test/k6/scenarios/openModel.js](test/k6/scenarios/openModel.js) | `executeOpenIteration()` | Fluxo com arrival rate |
| Modularização | [test/k6/services/authService.js](test/k6/services/authService.js) | Serviços HTTP | Separação por responsabilidades |

## Referências

- [Documentação do Grafana k6](https://grafana.com/docs/k6/latest/)
- [API eCommerce oficial](https://github.com/tiagotaq/ecommerce_performance_lab_api)
- Swagger da API em `http://localhost:3000/api-docs`
