import { environment } from './environment.js';

const endpoints = [
  'status',
  'auth_register',
  'auth_login',
  'auth_me',
  'categories',
  'products',
  'product_detail',
  'product_stock',
  'product_search',
  'cart_get',
  'cart_add',
  'order_create',
  'order_get',
];

export function buildThresholds(profile) {
  const thresholds = {
    http_req_waiting: [`p(95)<=${environment.sloMs}`],
    http_req_duration: [`p(95)<=${environment.sloMs}`],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>=0.99'],
    registration_success_rate: ['rate>=0.99'],
    checkout_success_rate: ['rate>=0.99'],
  };

  for (const endpoint of endpoints) {
    thresholds[`http_req_waiting{endpoint:${endpoint}}`] = [`p(95)<=${environment.sloMs}`];
    thresholds[`http_req_duration{endpoint:${endpoint}}`] = [`p(95)<=${environment.sloMs}`];
    thresholds[`http_req_failed{endpoint:${endpoint}}`] = ['rate<0.01'];
  }

  if (profile === 'open' || profile === 'all') {
    thresholds.dropped_iterations = ['count==0'];
  }

  return thresholds;
}

