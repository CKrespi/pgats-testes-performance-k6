import { Counter, Gauge, Rate, Trend } from 'k6/metrics';

export const registrationDuration = new Trend('registration_duration', true);
export const loginDuration = new Trend('login_duration', true);
export const productSearchDuration = new Trend('product_search_duration', true);
export const checkoutDuration = new Trend('checkout_duration', true);
export const registrationSuccessRate = new Rate('registration_success_rate');
export const checkoutSuccessRate = new Rate('checkout_success_rate');
export const successfulRegistrations = new Counter('successful_registrations');
export const successfulOrders = new Counter('successful_orders');
export const businessErrors = new Counter('business_errors');
export const activeCartItems = new Gauge('active_cart_items');

