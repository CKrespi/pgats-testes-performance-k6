import http from 'k6/http';
import { environment } from '../config/environment.js';
import { productSearchDuration } from '../metrics/customMetrics.js';

export function getCategories() {
  return http.get(`${environment.baseUrl}/categories`, {
    tags: { endpoint: 'categories' },
  });
}

export function getProducts(page = 1, limit = 20) {
  return http.get(`${environment.baseUrl}/products?page=${page}&limit=${limit}`, {
    tags: { endpoint: 'products' },
  });
}

export function searchProducts(search) {
  const query = [
    `q=${encodeURIComponent(search.q)}`,
    `category=${encodeURIComponent(search.category)}`,
    `minPrice=${encodeURIComponent(search.minPrice)}`,
    `maxPrice=${encodeURIComponent(search.maxPrice)}`,
    'page=1',
    'limit=20',
  ].join('&');
  const started = Date.now();
  const response = http.get(`${environment.baseUrl}/search/products?${query}`, {
    tags: { endpoint: 'product_search' },
  });
  productSearchDuration.add(Date.now() - started, { endpoint: 'product_search' });
  return response;
}

export function getProduct(productId) {
  return http.get(`${environment.baseUrl}/products/${productId}`, {
    tags: { endpoint: 'product_detail' },
  });
}

export function getProductStock(productId) {
  return http.get(`${environment.baseUrl}/products/${productId}/stock`, {
    tags: { endpoint: 'product_stock' },
  });
}

