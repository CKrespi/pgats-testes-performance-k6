import http from 'k6/http';
import { environment } from '../config/environment.js';

function authHeaders(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export function getCart(token) {
  return http.get(`${environment.baseUrl}/cart`, {
    headers: authHeaders(token),
    tags: { endpoint: 'cart_get' },
  });
}

export function addCartItem(token, productId, quantity) {
  return http.post(
    `${environment.baseUrl}/cart/items`,
    JSON.stringify({ productId, quantity }),
    {
      headers: authHeaders(token),
      tags: { endpoint: 'cart_add' },
    },
  );
}

