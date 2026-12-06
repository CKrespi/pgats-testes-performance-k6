import http from 'k6/http';
import { environment } from '../config/environment.js';
import { checkoutDuration } from '../metrics/customMetrics.js';

function authHeaders(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export function createOrder(token) {
  const started = Date.now();
  const response = http.post(`${environment.baseUrl}/orders`, null, {
    headers: authHeaders(token),
    tags: { endpoint: 'order_create' },
  });
  checkoutDuration.add(Date.now() - started, { endpoint: 'order_create' });
  return response;
}

export function getOrder(token, orderId) {
  return http.get(`${environment.baseUrl}/orders/${orderId}`, {
    headers: authHeaders(token),
    tags: { endpoint: 'order_get' },
  });
}

