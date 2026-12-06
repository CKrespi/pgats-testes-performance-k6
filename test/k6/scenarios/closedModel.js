import { SharedArray } from 'k6/data';
import { group } from 'k6';
import { generateUniqueUser } from '../utils/dataGenerator.js';
import { sleepBetween } from '../utils/thinkTime.js';
import { registerUser, login, getAuthenticatedUser } from '../services/authService.js';
import { getCategories, getProducts, searchProducts, getProduct, getProductStock } from '../services/productService.js';
import { addCartItem, getCart } from '../services/cartService.js';
import { createOrder, getOrder } from '../services/orderService.js';
import { checkResponse, parseJson } from '../utils/responseUtils.js';
import { selectAvailableProduct } from '../utils/productSelector.js';
import { registrationSuccessRate, checkoutSuccessRate, successfulRegistrations, successfulOrders, businessErrors, activeCartItems } from '../metrics/customMetrics.js';

const searches = new SharedArray('searches closed', () =>
  JSON.parse(open('../data/products.json')),
);

export function executeClosedIteration(executionId, setupProductPool) {
  const search = searches[(__ITER + __VU) % searches.length];
  const user = generateUniqueUser(executionId, 'closed', __VU, __ITER);

  let token = null;
  let selectedProduct = null;

  group('cadastro e autenticacao', () => {
    const registration = registerUser(user);
    const registered = checkResponse(registration, 'auth_register', [201], {
      'auth_register: usuario criado': ({ body }) => body && body.user && body.user.email === user.email,
    });
    registrationSuccessRate.add(registered);
    if (registered) successfulRegistrations.add(1);
    else businessErrors.add(1);

    sleepBetween(0.5, 1.5);
    if (registered) {
      const loginResponse = login(user.email, user.password);
      const loginOk = checkResponse(loginResponse, 'auth_login', [200], {
        'auth_login: token JWT presente': ({ body }) => body && typeof body.token === 'string' && body.token.length > 0,
      });
      if (loginOk) {
        const loginBody = parseJson(loginResponse);
        token = loginBody && loginBody.token ? loginBody.token : null;
      }
      if (token) {
        const me = getAuthenticatedUser(token);
        checkResponse(me, 'auth_me', [200], {
          'auth_me: email corresponde': ({ body }) => body && body.user && body.user.email === user.email,
        });
      }
    }
  });

  if (!token) {
    checkoutSuccessRate.add(false);
    businessErrors.add(1);
    return;
  }
  sleepBetween(0.5, 1.2);

  group('navegacao e busca', () => {
    const categories = getCategories();
    checkResponse(categories, 'categories', [200], {
      'categories: lista existe': ({ body }) => body && Array.isArray(body.items),
    });

    const products = getProducts(1, 20);
    const productsOk = checkResponse(products, 'products', [200], {
      'products: itens existem': ({ body }) => body && Array.isArray(body.items) && body.items.length > 0,
    });
    let listedProduct = null;
    if (productsOk) {
      const productsBody = parseJson(products);
      if (productsBody && productsBody.items && productsBody.items.length > 0) {
        listedProduct = selectAvailableProduct(productsBody.items, __VU, __ITER);
      }
    }

    const searchResponse = searchProducts(search);
    const searchOk = checkResponse(searchResponse, 'product_search', [200], {
      'product_search: lista existe': ({ body }) => body && Array.isArray(body.items),
    });
    if (searchOk) {
      const body = parseJson(searchResponse);
      if (body && body.items) selectedProduct = selectAvailableProduct(body.items, __VU, __ITER);
    }
    if (!selectedProduct) selectedProduct = listedProduct;
    if (!selectedProduct) selectedProduct = selectAvailableProduct(setupProductPool, __VU, __ITER);

    if (selectedProduct) {
      const detail = getProduct(selectedProduct.id);
      checkResponse(detail, 'product_detail', [200], {
        'product_detail: id corresponde': ({ body }) => body && body.id === selectedProduct.id,
      });
      const stock = getProductStock(selectedProduct.id);
      const stockOk = checkResponse(stock, 'product_stock', [200], {
        'product_stock: estoque presente': ({ body }) => body && Number.isInteger(body.stock) && body.stock > 0,
      });
      if (!stockOk) selectedProduct = null;
    }
  });

  if (!selectedProduct) {
    checkoutSuccessRate.add(false);
    businessErrors.add(1);
    return;
  }
  sleepBetween(0.8, 2);

  group('jornada de compra', () => {
    const add = addCartItem(token, selectedProduct.id, 1);
    const addOk = checkResponse(add, 'cart_add', [201], {
      'cart_add: item adicionado ao carrinho': ({ body }) =>
        body && Array.isArray(body.items) && body.items.length > 0,
    });
    if (!addOk) {
      checkoutSuccessRate.add(false);
      businessErrors.add(1);
      return;
    }

    const cart = getCart(token);
    const cartBody = parseJson(cart);
    const cartOk = checkResponse(cart, 'cart_get', [200], {
      'cart_get: itens presentes': ({ body }) => body && Array.isArray(body.items) && body.items.length > 0,
    });
    if (!cartOk) {
      checkoutSuccessRate.add(false);
      businessErrors.add(1);
      return;
    }
    activeCartItems.add(cartBody.items.length, { endpoint: 'cart_get' });

    const order = createOrder(token);
    const orderOk = checkResponse(order, 'order_create', [201], {
      'order_create: pedido criado': ({ body }) => body && Number.isInteger(body.id),
    });
    checkoutSuccessRate.add(orderOk);
    if (orderOk) {
      successfulOrders.add(1);
      const orderBody = parseJson(order);
      const lookup = getOrder(token, orderBody.id);
      checkResponse(lookup, 'order_get', [200], {
        'order_get: id corresponde': ({ body }) => body && body.id === orderBody.id,
      });
    } else {
      businessErrors.add(1);
    }
  });

  sleepBetween(1, 3);
}

