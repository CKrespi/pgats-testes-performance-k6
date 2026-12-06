import { check } from 'k6';

export function parseJson(response) {
  try {
    return response.json();
  } catch (_) {
    return null;
  }
}

export function checkResponse(response, endpoint, expectedStatuses, conditions = {}) {
  const body = parseJson(response);
  const checks = {
    [`${endpoint}: status esperado`]: ({ response: r }) => expectedStatuses.includes(r.status),
    [`${endpoint}: JSON valido`]: ({ body: b }) => b !== null,
  };
  Object.keys(conditions).forEach((name) => {
    checks[name] = conditions[name];
  });
  return check(
    { response, body },
    checks,
  );
}

