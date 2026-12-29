export function normalizeSku(value) {
  return String(value ?? "").trim().toUpperCase();
}

function itemSku(item) {
  return normalizeSku(item?.product?.code || item?.code || item?.barcode || item?.barCode);
}

function stockRows(stockSucursal) {
  if (Array.isArray(stockSucursal)) {
    return stockSucursal.flatMap((entry) => Array.isArray(entry?.products)
      ? entry.products.map((row) => ({ ...row, locationCode: entry.code, locationName: entry.name }))
      : [entry]);
  }
  if (Array.isArray(stockSucursal?.locations)) return stockRows(stockSucursal.locations);
  return Array.isArray(stockSucursal?.products) ? stockSucursal.products : [];
}

function stockQuantity(row) {
  const value = Number(row?.existence ?? row?.stock);
  return Number.isFinite(value) ? value : null;
}

export function findDuplicateSkus(items, threshold = 1) {
  if (!Number.isInteger(threshold) || threshold < 1) {
    throw new Error("El umbral de duplicados debe ser un entero positivo.");
  }
  const counts = new Map();
  for (const item of items || []) {
    const sku = itemSku(item);
    if (sku) counts.set(sku, (counts.get(sku) || 0) + 1);
  }
  return new Map([...counts].filter(([, count]) => count > threshold));
}

export function auditarPedido(stockSucursal, pedidoItems) {
  const stockByLocationAndSku = new Map();
  for (const row of stockRows(stockSucursal)) {
    const sku = normalizeSku(row?.code || row?.barcode || row?.barCode);
    const stock = stockQuantity(row);
    const location = String(row?.locationName || row?.locationCode || row?.location || "Sucursal");
    if (sku && stock !== null) {
      stockByLocationAndSku.set(`${location}\u0000${sku}`, { ...row, sku, stock, location });
    }
  }

  const items = pedidoItems || [];
  const orderedSkus = new Set(items.map(itemSku).filter(Boolean));
  const orderedStockAlerts = [];
  for (const item of items) {
    const sku = itemSku(item);
    for (const row of stockByLocationAndSku.values()) {
      if (row.sku !== sku || row.stock > 0) continue;
      orderedStockAlerts.push({
        type: row.stock <= -20 ? "critical-negative" : row.stock === 0 ? "out-of-stock" : "negative-stock",
        sku,
        description: item?.product?.fullDescription || item?.description || row.description || "",
        stock: row.stock,
        location: row.location
      });
    }
  }

  const omittedStockAlerts = [...stockByLocationAndSku.values()]
    .filter((row) => (row.stock === 0 || row.stock <= -20) && !orderedSkus.has(row.sku))
    .map((row) => ({
      type: row.stock <= -20 ? "critical-negative" : "out-of-stock",
      sku: row.sku,
      description: row.description || "",
      stock: row.stock,
      location: row.location
    }));
  const duplicates = [...findDuplicateSkus(items)].map(([sku, count]) => ({ sku, count }));
  return { orderedStockAlerts, omittedStockAlerts, duplicates };
}
