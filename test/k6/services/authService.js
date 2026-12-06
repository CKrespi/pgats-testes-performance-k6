import http from 'k6/http';
import { environment } from '../config/environment.js';
import { registrationDuration, loginDuration } from '../metrics/customMetrics.js';

function headers(token) {
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}

export function registerUser(user) {
  const started = Date.now();
  const response = http.post(
    `${environment.baseUrl}/auth/register`,
    JSON.stringify(user),
    { headers: headers(), tags: { endpoint: 'auth_register' } },
  );
  registrationDuration.add(Date.now() - started, { endpoint: 'auth_register' });
  return response;
}

export function login(email, password) {
  const started = Date.now();
  const response = http.post(
    `${environment.baseUrl}/auth/login`,
    JSON.stringify({ email, password }),
    { headers: headers(), tags: { endpoint: 'auth_login' } },
  );
  loginDuration.add(Date.now() - started, { endpoint: 'auth_login' });
  return response;
}

export function getAuthenticatedUser(token) {
  return http.get(`${environment.baseUrl}/auth/me`, {
    headers: headers(token),
    tags: { endpoint: 'auth_me' },
  });
}

