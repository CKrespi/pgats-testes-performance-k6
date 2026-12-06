function positiveInt(name, fallback) {
  const raw = __ENV[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) {
    throw new Error(`Variavel ${name} deve ser um inteiro positivo`);
  }
  return value;
}

export const environment = {
  baseUrl: (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  vus: positiveInt('VUS', 10),
  rate: positiveInt('RATE', 5),
  adminEmail: __ENV.ADMIN_EMAIL || 'admin@ecommerce.local',
  adminPassword: __ENV.ADMIN_PASSWORD || '123456',
  testProfile: (__ENV.TEST_PROFILE || 'closed').toLowerCase(),
  sloMs: positiveInt('SLO_MS', 400),
};

if (!['closed', 'open', 'all'].includes(environment.testProfile)) {
  throw new Error('TEST_PROFILE deve ser closed, open ou all');
}

