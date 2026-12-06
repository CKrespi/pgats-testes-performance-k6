import { sleep } from 'k6';
import http from 'k6/http';
import { environment } from './config/environment.js';
import { getAuthenticatedUser, login, registerUser } from './services/authService.js';
import { getCategories, getProducts, searchProducts, getProduct, getProductStock } from './services/productService.js';
import { addCartItem, getCart } from './services/cartService.js';
import { createOrder, getOrder } from './services/orderService.js';
import { parseJson, checkResponse } from './utils/responseUtils.js';
import { generateUniqueUser } from './utils/dataGenerator.js';

export const options = {
  vus: 1,
  iterations: 1,
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>=0.99'],
  },
};

export function setup() {
  const status = http.get(`${environment.baseUrl}/status`, { tags: { endpoint: 'status' } });
  if (status.status !== 200) throw new Error(`Smoke abortado: API indisponivel em ${environment.baseUrl}`);
  const loginResponse = login(environment.adminEmail, environment.adminPassword);
  const body = parseJson(loginResponse);
  if (loginResponse.status !== 200 || !body || !body.token) throw new Error('Smoke abortado: login inicial falhou');
  return { executionId: `smoke-${Date.now()}` };
}

export default function (data) {
  const status = http.get(`${environment.baseUrl}/status`, { tags: { endpoint: 'status' } });
  checkResponse(status, 'status', [200], {
    'status: resposta ok': ({ body }) => body && body.status === 'ok',
  });

  const user = generateUniqueUser(data.executionId, 'smoke', __VU, __ITER);
  const registration = registerUser(user);
  const registered = checkResponse(registration, 'auth_register', [201], {
    'auth_register: usuario criado': ({ body }) => body && body.user && body.user.email === user.email,
  });
  if (!registered) return;

  const loginResponse = login(user.email, user.password);
  const loginOk = checkResponse(loginResponse, 'auth_login', [200], {
    'auth_login: token presente': ({ body }) => body && typeof body.token === 'string',
  });
  if (!loginOk) return;
  const loginBody = parseJson(loginResponse);
  if (!loginBody || !loginBody.token) return;
  const token = loginBody.token;
  checkResponse(getAuthenticatedUser(token), 'auth_me', [200], {
    'auth_me: usuario corresponde': ({ body }) => body && body.user && body.user.email === user.email,
  });

  checkResponse(getCategories(), 'categories', [200], {
    'categories: lista presente': ({ body }) => body && Array.isArray(body.items),
  });
  const products = getProducts(1, 20);
  checkResponse(products, 'products', [200], {
    'products: itens presentes': ({ body }) => body && Array.isArray(body.items) && body.items.length > 0,
  });

  const productsBody = parseJson(products);
  const searchResponse = searchProducts({ q: 'Notebook', category: 'Electronics', minPrice: 500, maxPrice: 5000 });
  const searchOk = checkResponse(searchResponse, 'product_search', [200], {
    'product_search: itens presentes': ({ body }) => body && Array.isArray(body.items),
  });
  const searchBody = parseJson(searchResponse);
  let productId = null;
  if (searchOk && searchBody && searchBody.items) {
    for (let index = 0; index < searchBody.items.length; index += 1) {
      if (searchBody.items[index].stock > 0) {
        productId = searchBody.items[index].id;
        break;
      }
    }
  }
  if (!productId && productsBody && productsBody.items) {
    for (let index = 0; index < productsBody.items.length; index += 1) {
      if (productsBody.items[index].stock > 0) {
        productId = productsBody.items[index].id;
        break;
      }
    }
  }
  if (!productId) return;

  checkResponse(getProduct(productId), 'product_detail', [200], {
    'product_detail: id presente': ({ body }) => body && body.id === productId,
  });
  const stock = getProductStock(productId);
  const stockOk = checkResponse(stock, 'product_stock', [200], {
    'product_stock: estoque presente': ({ body }) => body && Number.isInteger(body.stock) && body.stock > 0,
  });
  if (!stockOk) return;

  const add = addCartItem(token, productId, 1);
  const addOk = checkResponse(add, 'cart_add', [201], {
    'cart_add: item adicionado': ({ body }) => body && Array.isArray(body.items) && body.items.length > 0,
  });
  if (!addOk) return;
  checkResponse(getCart(token), 'cart_get', [200], {
    'cart_get: item presente': ({ body }) => body && Array.isArray(body.items) && body.items.length > 0,
  });

  sleep(1.2);
  const order = createOrder(token);
  const orderOk = checkResponse(order, 'order_create', [201], {
    'order_create: pedido criado': ({ body }) => body && Number.isInteger(body.id),
  });
  if (orderOk) {
    const orderBody = parseJson(order);
    checkResponse(getOrder(token, orderBody.id), 'order_get', [200], {
      'order_get: pedido correlacionado': ({ body }) => body && body.id === orderBody.id,
    });
  }
  sleep(0.5);
}

