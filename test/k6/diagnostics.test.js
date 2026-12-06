import http from 'k6/http';
import { check } from 'k6';
import { environment } from './config/environment.js';

const endpoint = (__ENV.DIAGNOSTIC_ENDPOINT || 'products').toLowerCase();
if (!['products', 'product_search'].includes(endpoint)) {
  throw new Error('DIAGNOSTIC_ENDPOINT deve ser products ou product_search');
}

const rawRate = __ENV.DIAGNOSTIC_RATE || '65';
const rate = Number.parseInt(rawRate, 10);
if (!Number.isFinite(rate) || rate < 1) {
  throw new Error('DIAGNOSTIC_RATE deve ser um inteiro positivo');
}

export const options = {
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  scenarios: {
    endpointDiagnostic: {
      executor: 'constant-arrival-rate',
      exec: 'diagnoseEndpoint',
      rate,
      timeUnit: '1s',
      duration: '15s',
      preAllocatedVUs: Math.ceil(rate * 2.5),
      maxVUs: Math.max(rate * 3, 200),
      gracefulStop: '10s',
    },
  },
  thresholds: {
    [`http_req_waiting{endpoint:${endpoint}}`]: [`p(95)<=${environment.sloMs}`],
    [`http_req_duration{endpoint:${endpoint}}`]: [`p(95)<=${environment.sloMs}`],
    [`http_req_failed{endpoint:${endpoint}}`]: ['rate<0.01'],
    dropped_iterations: ['count==0'],
  },
};

export function setup() {
  const response = http.get(`${environment.baseUrl}/status`, {
    tags: { endpoint: 'status' },
  });
  if (response.status !== 200) {
    throw new Error(`API indisponivel em ${environment.baseUrl}: status ${response.status}`);
  }
}

export function diagnoseEndpoint() {
  const url = endpoint === 'products'
    ? `${environment.baseUrl}/products?page=1&limit=1`
    : `${environment.baseUrl}/search/products?q=Notebook&page=1&limit=1`;
  const response = http.get(url, { tags: { endpoint } });
  check(response, {
    [`${endpoint}: status 200`]: (result) => result.status === 200,
  });
}

export function handleSummary(data) {
  const waitingMetric = data.metrics[`http_req_waiting{endpoint:${endpoint}}`];
  const durationMetric = data.metrics[`http_req_duration{endpoint:${endpoint}}`];
  const failedMetric = data.metrics[`http_req_failed{endpoint:${endpoint}}`];
  const waitingValues = waitingMetric && waitingMetric.values ? waitingMetric.values : {};
  const durationValues = durationMetric && durationMetric.values ? durationMetric.values : {};
  const failedValues = failedMetric && failedMetric.values ? failedMetric.values : {};
  const droppedMetric = data.metrics.dropped_iterations;
  const droppedIterations = data.metrics.dropped_iterations
    ? data.metrics.dropped_iterations.values.count
    : null;
  const report = {
    endpoint,
    rate,
    duration: '15s',
    sloMs: environment.sloMs,
    measurements: {
      http_req_waiting: {
        description: 'Tempo até o primeiro byte da resposta (TTFB)',
        values: waitingValues,
        thresholds: waitingMetric && waitingMetric.thresholds ? waitingMetric.thresholds : {},
      },
      http_req_duration: {
        description: 'Duração total da requisição, excluindo bloqueio, conexão e TLS',
        values: durationValues,
        thresholds: durationMetric && durationMetric.thresholds ? durationMetric.thresholds : {},
      },
    },
    httpReqFailed: failedValues,
    droppedIterations,
    thresholds: {
      http_req_waiting: waitingMetric && waitingMetric.thresholds ? waitingMetric.thresholds : {},
      http_req_duration: durationMetric && durationMetric.thresholds ? durationMetric.thresholds : {},
      http_req_failed: failedMetric && failedMetric.thresholds ? failedMetric.thresholds : {},
      dropped_iterations: droppedMetric && droppedMetric.thresholds ? droppedMetric.thresholds : {},
    },
  };
  const status = (metric) => {
    const results = Object.keys(metric && metric.thresholds ? metric.thresholds : {})
      .map((name) => `${name}: ${metric.thresholds[name].ok ? 'PASSOU' : 'FALHOU'}`);
    return results.length ? results.join(', ') : 'sem threshold';
  };
  return {
    stdout: [
      `Diagnóstico ${endpoint} (SLO p95 <= ${environment.sloMs} ms):`,
      `http_req_waiting (TTFB): p95=${waitingValues['p(95)']} ms, max=${waitingValues.max} ms; ${status(waitingMetric)}`,
      `http_req_duration (duração total): p95=${durationValues['p(95)']} ms, max=${durationValues.max} ms; ${status(durationMetric)}`,
      `http_req_failed: ${JSON.stringify(failedValues)}; ${status(failedMetric)}`,
      `Iterações descartadas: ${droppedIterations}; ${status(data.metrics.dropped_iterations)}`,
      '',
    ].join('\n'),
    [`test/k6/reports/diagnostic-${endpoint}.json`]: JSON.stringify(data, null, 2),
    [`test/k6/reports/diagnostic-${endpoint}-analysis.json`]: JSON.stringify(report, null, 2),
  };
}

