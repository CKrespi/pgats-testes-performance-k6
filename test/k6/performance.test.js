import { environment } from './config/environment.js';
import { getScenarios } from './config/scenarios.js';
import { buildThresholds } from './config/thresholds.js';
import { executeClosedIteration } from './scenarios/closedModel.js';
import { executeOpenIteration } from './scenarios/openModel.js';
import http from 'k6/http';
import { login } from './services/authService.js';
import { parseJson } from './utils/responseUtils.js';

export const options = {
  scenarios: getScenarios(environment.testProfile),
  thresholds: buildThresholds(environment.testProfile),
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export function setup() {
  const status = http.get(`${environment.baseUrl}/status`, { tags: { endpoint: 'status' } });
  if (status.status !== 200) {
    throw new Error(`API indisponivel em ${environment.baseUrl}: status ${status.status}`);
  }
  const statusBody = parseJson(status);
  if (!statusBody || statusBody.status !== 'ok') {
    throw new Error('Resposta de /status nao confirma que a API esta disponivel');
  }

  const loginResponse = login(environment.adminEmail, environment.adminPassword);
  const loginBody = parseJson(loginResponse);
  if (loginResponse.status !== 200 || !loginBody || !loginBody.token) {
    throw new Error('Falha na autenticacao inicial da API');
  }

  const products = http.get(`${environment.baseUrl}/products?page=1&limit=100`, {
    headers: { Authorization: `Bearer ${loginBody.token}` },
    tags: { endpoint: 'products' },
  });
  const productsBody = parseJson(products);
  if (products.status !== 200 || !productsBody || !Array.isArray(productsBody.items) || productsBody.items.length === 0) {
    throw new Error('Pre-condicao essencial falhou: nenhum produto disponivel');
  }

  return {
    adminToken: loginBody.token,
    executionId: `${Date.now()}-${Math.floor(Math.random() * 1000000)}`,
    productPool: productsBody.items,
  };
}

export function closedModel(data) {
  executeClosedIteration(data.executionId, data.productPool);
}

export function openModel(data) {
  executeOpenIteration(data.executionId, data.productPool);
}

export function handleSummary(data) {
  const metricNames = Object.keys(data.metrics).sort();
  const summaryMetrics = [
    'iterations',
    'http_reqs',
    'http_req_failed',
    'checks',
    'http_req_waiting',
    'http_req_duration',
    'registration_success_rate',
    'checkout_success_rate',
    'successful_registrations',
    'successful_orders',
    'business_errors',
    'dropped_iterations',
  ];
  const endpointMetrics = metricNames.filter((name) =>
    name.startsWith('http_req_waiting{endpoint:')
    || name.startsWith('http_req_duration{endpoint:')
    || name.startsWith('http_req_failed{endpoint:'),
  );
  const allSummaryMetrics = summaryMetrics.concat(endpointMetrics);
  const metricsToPrint = allSummaryMetrics.filter((name, index) =>
    data.metrics[name] && allSummaryMetrics.indexOf(name) === index,
  );
  const summaryLines = [
    'Relatório de performance - Ecommerce Performance Lab',
    `Perfil: ${environment.testProfile}`,
    `SLO configurado: ${environment.sloMs} ms`,
    `Base URL: ${environment.baseUrl}`,
    '',
    'Métricas:',
    ...metricsToPrint.map((name) => `${name}: ${JSON.stringify(data.metrics[name].values || {})}`),
    '',
    'Thresholds:',
  ];
  const thresholds = [];
  metricNames.forEach((name) => {
    const metricThresholds = data.metrics[name].thresholds || {};
    Object.keys(metricThresholds).forEach((threshold) => {
      const result = metricThresholds[threshold];
      thresholds.push(`${name} ${threshold}: ${result.ok ? 'PASSOU' : 'FALHOU'}`);
    });
  });
  summaryLines.push(...(thresholds.length > 0 ? thresholds : ['Nenhum threshold avaliado.']));
  const summaryText = `${summaryLines.join('\n')}\n`;

  const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  const valuesFor = (name) => (data.metrics[name] && data.metrics[name].values) || {};
  const formatNumber = (value, decimals) =>
    Number.isFinite(value) ? value.toFixed(decimals) : 'N/D';
  const requestCount = valuesFor('http_reqs').count || 0;
  const requestFailureRate = valuesFor('http_req_failed').rate || 0;
  const failedRequests = Math.round(requestCount * requestFailureRate);
  const successfulRequests = Math.max(0, requestCount - failedRequests);
  const successRatio = requestCount > 0 ? successfulRequests / requestCount : 0;
  const failureRatio = requestCount > 0 ? failedRequests / requestCount : 0;
  const circumference = 2 * Math.PI * 43;
  const successArc = circumference * successRatio;
  const failureArc = circumference * failureRatio;
  const checkoutValues = valuesFor('checkout_success_rate');
  const checkoutTotal = (checkoutValues.passes || 0) + (checkoutValues.fails || 0);
  const checkoutRate = checkoutValues.rate;
  const iterationCount = valuesFor('iterations').count || 0;
  const droppedIterations = valuesFor('dropped_iterations').count || 0;
  const globalP95 = valuesFor('http_req_duration')['p(95)'];
  const durationSeconds = data.state && data.state.testRunDurationMs
    ? data.state.testRunDurationMs / 1000
    : null;

  const endpointLabels = {
    status: 'GET /status',
    auth_register: 'POST /auth/register',
    auth_login: 'POST /auth/login',
    auth_me: 'GET /auth/me',
    categories: 'GET /categories',
    products: 'GET /products',
    product_detail: 'GET /products/:id',
    product_stock: 'GET /products/:id/stock',
    product_search: 'GET /search/products',
    cart_get: 'GET /cart',
    cart_add: 'POST /cart/items',
    order_create: 'POST /orders',
    order_get: 'GET /orders/:id',
  };
  const endpointRows = metricNames
    .filter((name) => name.startsWith('http_req_duration{endpoint:'))
    .map((name) => {
      const endpointMatch = /endpoint:([^}]+)}/.exec(name);
      const endpoint = endpointMatch ? endpointMatch[1] : name;
      return {
        endpoint,
        label: endpointLabels[endpoint] || endpoint,
        p95: valuesFor(name)['p(95)'],
      };
    })
    .filter((row) => Number.isFinite(row.p95))
    .sort((left, right) => right.p95 - left.p95)
    .slice(0, 6);
  const chartWidth = 470;
  const chartStart = 190;
  const chartMax = Math.max(
    environment.sloMs,
    ...endpointRows.map((row) => row.p95),
  ) * 1.12;
  const chartHeight = 58 + endpointRows.length * 45;
  const sloX = chartStart + chartWidth * environment.sloMs / chartMax;
  const endpointChart = endpointRows.length
    ? `<div class="chart-scroll"><svg class="latency-chart" viewBox="0 0 760 ${chartHeight}" role="img" aria-label="P95 da duração total das seis rotas mais lentas; linha tracejada indica o SLO de ${environment.sloMs} milissegundos">
<line class="slo-line" x1="${sloX}" y1="28" x2="${sloX}" y2="${chartHeight - 22}"></line>
<text class="slo-label" x="${sloX + 5}" y="20">SLO ${environment.sloMs} ms</text>
${endpointRows.map((row, index) => {
      const y = 55 + index * 45;
      const width = chartWidth * row.p95 / chartMax;
      const state = row.p95 <= environment.sloMs ? 'within' : 'exceeded';
      return `<text class="endpoint-label" x="0" y="${y}">${escapeHtml(row.label)}</text>
<rect class="latency-bar ${state}" x="${chartStart}" y="${y - 17}" width="${width}" height="22" rx="5"></rect>
<text class="bar-value" x="${chartStart + width + 9}" y="${y}">${formatNumber(row.p95, 1)} ms</text>`;
    }).join('')}
<text class="axis-label" x="${chartStart}" y="${chartHeight - 3}">0 ms</text>
<text class="axis-label" x="${chartStart + chartWidth}" y="${chartHeight - 3}" text-anchor="end">${formatNumber(chartMax, 0)} ms</text>
</svg></div>`
    : '<p class="empty-state">Esta execução não gerou métricas de duração por endpoint.</p>';

  const thresholdResults = [];
  metricNames.forEach((name) => {
    const thresholds = (data.metrics[name] && data.metrics[name].thresholds) || {};
    Object.keys(thresholds).forEach((threshold) => {
      thresholdResults.push({
        metric: name,
        threshold,
        passed: thresholds[threshold].ok,
      });
    });
  });
  const passedThresholds = thresholdResults.filter((item) => item.passed).length;
  const failedThresholds = thresholdResults.length - passedThresholds;
  const thresholdRows = thresholdResults.map((item) => {
    const state = item.passed ? 'passed' : 'failed';
    const status = item.passed ? 'PASSOU' : 'FALHOU';
    return `<tr><td>${escapeHtml(item.metric)}</td><td><code>${escapeHtml(item.threshold)}</code></td><td><span class="status ${state}">${status}</span></td></tr>`;
  }).join('');
  const rawRows = metricNames.map((name) => {
    const metric = data.metrics[name];
    const values = escapeHtml(JSON.stringify(metric.values || {}));
    const status = Object.keys(metric.thresholds || {}).map((threshold) =>
      `${threshold}: ${metric.thresholds[threshold].ok ? 'PASSOU' : 'FALHOU'}`,
    ).join('; ') || '—';
    return `<tr><td>${escapeHtml(name)}</td><td><code>${values}</code></td><td>${escapeHtml(status)}</td></tr>`;
  }).join('');
  const executionDuration = durationSeconds === null
    ? 'N/D'
    : `${formatNumber(durationSeconds, 1)} s`;
  const httpFailurePercent = formatNumber(requestFailureRate * 100, 2);
  const checkoutPercent = Number.isFinite(checkoutRate)
    ? formatNumber(checkoutRate * 100, 2)
    : 'N/D';
  const donutCenter = requestCount > 0
    ? `<strong>${formatNumber(successRatio * 100, 1)}%</strong><span>HTTP OK</span>`
    : '<strong>N/D</strong><span>sem requests</span>';
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Relatório de performance k6</title>
<style>
:root{font-family:Inter,"Segoe UI",Arial,sans-serif;color:#172033;background:#f3f6fb;font-synthesis:none}
*{box-sizing:border-box}body{margin:0;background:#f3f6fb}.page{max-width:1440px;margin:0 auto;padding:32px}
.hero{background:linear-gradient(120deg,#15243b,#1d3b5d);color:#fff;border-radius:18px;padding:30px 34px;box-shadow:0 12px 30px #1c2c441c}
.eyebrow{font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#9fc8f5}
h1{font-size:30px;margin:8px 0}.hero-meta{display:flex;flex-wrap:wrap;gap:10px 24px;color:#d9e5f4;font-size:14px;margin-top:18px}
.profile{display:inline-block;padding:6px 11px;background:#ffffff1a;border:1px solid #ffffff36;border-radius:999px;font-weight:700;text-transform:uppercase}
.section-heading{display:flex;align-items:end;justify-content:space-between;gap:16px;margin:30px 0 14px}.section-heading h2{margin:0;font-size:20px}.muted{color:#718096;font-size:13px}
.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.card,.panel{background:#fff;border:1px solid #e4e9f1;border-radius:14px;box-shadow:0 4px 14px #2538580a}
.card{padding:20px}.card-label{color:#69778d;font-size:13px;font-weight:600}.card-value{font-size:30px;font-weight:750;letter-spacing:-.03em;margin:10px 0 5px}.card-foot{color:#718096;font-size:12px}
.card-value.bad{color:#c53030}.card-value.good{color:#14805e}.panels{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.4fr);gap:18px}
.panel{padding:22px;min-width:0}.panel h2{font-size:17px;margin:0 0 5px}.panel-subtitle{margin:0 0 20px;color:#718096;font-size:13px}
.donut-content{display:flex;align-items:center;justify-content:center;gap:24px;min-height:250px;flex-wrap:wrap}
.donut-wrap{position:relative;width:210px;height:210px;flex:none}.donut{width:100%;height:100%;transform:rotate(-90deg)}
.ring-bg{fill:none;stroke:#e8edf4;stroke-width:14}.ring-success,.ring-failure{fill:none;stroke-width:14}.ring-success{stroke:#16a178}.ring-failure{stroke:#e0565b}
.donut-center{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column}.donut-center strong{font-size:26px}.donut-center span{font-size:12px;color:#718096}
.legend{list-style:none;padding:0;margin:0;min-width:180px}.legend li{display:flex;align-items:center;gap:9px;margin:13px 0;color:#46546a;font-size:13px}.legend strong{margin-left:auto;color:#1d293b}
.swatch{width:11px;height:11px;border-radius:3px;display:inline-block;flex:none}.swatch.success{background:#16a178}.swatch.failure{background:#e0565b}
.chart-scroll{overflow-x:auto}.latency-chart{display:block;width:100%;min-width:680px;height:auto;overflow:visible}.slo-line{stroke:#dc5964;stroke-width:2;stroke-dasharray:6 5}
.slo-label{fill:#c64350;font-size:12px;font-weight:700}.endpoint-label{fill:#4a586d;font-size:12px}.latency-bar{opacity:.92}.latency-bar.within{fill:#20a37a}.latency-bar.exceeded{fill:#df5960}.bar-value{fill:#344258;font-size:12px;font-weight:700}.axis-label{fill:#8a95a6;font-size:11px}
.threshold-summary{display:flex;gap:10px;align-items:center}.status{display:inline-block;border-radius:999px;padding:5px 9px;font-size:11px;font-weight:750;white-space:nowrap}
.status.passed{color:#137553;background:#e5f6ef}.status.failed{color:#b8323d;background:#fff0f0}
.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:13px}th{text-align:left;color:#68758a;background:#f7f9fc;font-weight:650}
th,td{padding:11px 12px;border-bottom:1px solid #edf0f5;vertical-align:top}td code{color:#334155;white-space:pre-wrap;word-break:break-word}
details{margin-top:24px}summary{cursor:pointer;color:#344258;font-weight:700;padding:16px;background:#fff;border:1px solid #e4e9f1;border-radius:12px}
.empty-state{color:#718096;padding:22px 0;text-align:center}.footer{color:#8490a2;font-size:12px;margin:24px 2px 6px}
@media(max-width:1000px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.panels{grid-template-columns:1fr}}
@media(max-width:600px){.page{padding:16px}.hero{padding:23px 20px}.hero h1{font-size:24px}.kpis{grid-template-columns:1fr 1fr;gap:10px}.card{padding:15px}.card-value{font-size:23px}.panel{padding:17px}.section-heading{align-items:start;flex-direction:column}}
@media print{body{background:#fff}.page{max-width:none;padding:0}.hero,.card,.panel{box-shadow:none}.panels{grid-template-columns:1fr 1fr}details>summary{display:none}details:not([open])>*:not(summary){display:block}}
</style></head><body><main class="page">
<header class="hero"><div class="eyebrow">k6 performance report</div><h1>Relatório de performance</h1>
<div class="hero-meta"><span class="profile">Perfil ${escapeHtml(environment.testProfile)}</span><span>SLO: p95 ≤ ${environment.sloMs} ms</span><span>Duração: ${executionDuration}</span><span>Base URL: ${escapeHtml(environment.baseUrl)}</span></div></header>
<section><div class="section-heading"><h2>Resumo da execução</h2><span class="muted">Gerado pelo k6 · dados desta execução</span></div>
<div class="kpis">
<article class="card"><div class="card-label">Requisições HTTP</div><div class="card-value">${requestCount}</div><div class="card-foot">${httpFailurePercent}% falharam · ${failedRequests} de ${requestCount}</div></article>
<article class="card"><div class="card-label">Iterações</div><div class="card-value">${iterationCount}</div><div class="card-foot">${droppedIterations} descartadas</div></article>
<article class="card"><div class="card-label">Latência global p95</div><div class="card-value ${Number.isFinite(globalP95) && globalP95 > environment.sloMs ? 'bad' : 'good'}">${formatNumber(globalP95, 1)} <small>ms</small></div><div class="card-foot">Duração total · SLO ${environment.sloMs} ms</div></article>
<article class="card"><div class="card-label">Checkouts bem-sucedidos</div><div class="card-value ${Number.isFinite(checkoutRate) && checkoutRate < 0.99 ? 'bad' : 'good'}">${checkoutPercent}%</div><div class="card-foot">${checkoutValues.passes || 0} sucessos · ${checkoutValues.fails || 0} falhas</div></article>
</div></section>
<section><div class="section-heading"><h2>Indicadores visuais</h2><span class="muted">HTTP e duração total por endpoint</span></div>
<div class="panels">
<article class="panel"><h2>Sucesso x falha nas requisições HTTP</h2><p class="panel-subtitle">Distribuição de todas as requisições desta execução</p>
<div class="donut-content"><div class="donut-wrap"><svg class="donut" viewBox="0 0 120 120" role="img" aria-label="${successfulRequests} requisições bem-sucedidas e ${failedRequests} com falha">
<circle class="ring-bg" cx="60" cy="60" r="43"></circle>
<circle class="ring-success" cx="60" cy="60" r="43" stroke-dasharray="${successArc} ${circumference}" stroke-dashoffset="0"></circle>
<circle class="ring-failure" cx="60" cy="60" r="43" stroke-dasharray="${failureArc} ${circumference}" stroke-dashoffset="${-successArc}"></circle>
</svg><div class="donut-center">${donutCenter}</div></div>
<ul class="legend"><li><span class="swatch success"></span>Sucesso <strong>${successfulRequests}</strong></li><li><span class="swatch failure"></span>Falha HTTP <strong>${failedRequests}</strong></li></ul></div></article>
<article class="panel"><h2>Endpoints mais lentos</h2><p class="panel-subtitle">p95 da duração total da requisição; linha tracejada = SLO</p>${endpointChart}</article>
</div></section>
<section><div class="section-heading"><h2>Thresholds</h2><div class="threshold-summary"><span class="status passed">${passedThresholds} passaram</span><span class="status failed">${failedThresholds} falharam</span></div></div>
<div class="panel table-wrap"><table><thead><tr><th>Métrica</th><th>Critério</th><th>Resultado</th></tr></thead><tbody>${thresholdRows || '<tr><td colspan="3">Nenhum threshold avaliado.</td></tr>'}</tbody></table></div></section>
<details><summary>Métricas completas do k6 (${metricNames.length})</summary><div class="panel table-wrap"><table><thead><tr><th>Métrica</th><th>Valores</th><th>Thresholds</th></tr></thead><tbody>${rawRows}</tbody></table></div></details>
<footer class="footer">Relatório offline e autocontido · k6 · perfil ${escapeHtml(environment.testProfile)} · SLO ${environment.sloMs} ms</footer>
</main></body></html>`;

  const profile = environment.testProfile;
  const reportData = Object.assign({}, data);
  if (reportData.setup_data) {
    reportData.setup_data = Object.assign({}, reportData.setup_data);
    delete reportData.setup_data.adminToken;
  }
  return {
    stdout: summaryText,
    [`test/k6/reports/summary-${profile}.json`]: JSON.stringify(reportData, null, 2),
    [`test/k6/reports/summary-${profile}.html`]: html,
  };
}

