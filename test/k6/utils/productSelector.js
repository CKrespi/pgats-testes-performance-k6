export function selectAvailableProduct(products, virtualUserId, iterationId) {
  if (!Array.isArray(products) || products.length === 0) return null;

  const availableProducts = products.filter((product) =>
    product && Number.isInteger(product.id) && Number.isInteger(product.stock) && product.stock > 0,
  );
  if (availableProducts.length === 0) return null;

  const offset = (virtualUserId + iterationId) % availableProducts.length;
  return availableProducts[offset];
}

