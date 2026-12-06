export function generateUniqueUser(executionId, scenarioName, virtualUserId, iterationId) {
  const timestamp = Date.now();
  const email = `k6-${executionId}-${scenarioName}-vu${virtualUserId}-i${iterationId}-${timestamp}@ecommerce.test`;
  return {
    name: `K6 ${scenarioName} VU ${virtualUserId}`,
    email,
    password: 'K6!Teste123',
  };
}

