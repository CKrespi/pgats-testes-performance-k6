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

  const htmlRows = Object.keys(data.metrics).map((name) => {
    const metric = data.metrics[name];
    const values = JSON.stringify(metric.values || {})
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const results = Object.keys(metric.thresholds || {}).map((threshold) =>
      `${threshold}: ${metric.thresholds[threshold].ok ? 'PASSOU' : 'FALHOU'}`,
    ).join('; ') || '—';
    const escapedResults = results.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<tr><td>${name}</td><td><code>${values}</code></td><td>${escapedResults}</td></tr>`;
  }).join('');

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório k6</title>
<style>body{font-family:Arial;margin:24px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:8px;text-align:left}th{background:#eee}</style>
</head><body><h1>Relatório k6 - Ecommerce Performance Lab</h1>
<p>Perfil: ${environment.testProfile} | SLO: ${environment.sloMs} ms | Base: ${environment.baseUrl}</p>
<table><thead><tr><th>Métrica</th><th>Valores</th><th>Thresholds</th></tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;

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

