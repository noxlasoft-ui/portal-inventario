import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditarPedido, findDuplicateSkus, normalizeSku } from "../src/audit.js";
import { parseAvailabilityInventory } from "../src/inventory.js";

test("audits ordered low stock and omitted zero/critical SKUs across locations", () => {
  const stockSucursal = { locations: [
    { code: "N", name: "Sucursal Norte", products: [
      { code: "  a-1 ", existence: 0, description: "Artículo A" },
      { code: "B-2", existence: -20 }
    ] },
    { code: "S", name: "Sucursal Sur", products: [
      { code: "C-3", existence: -4 },
      { code: "D-4", existence: 7 }
    ] }
  ] };
  const pedidoItems = [
    { product: { code: "A-1", fullDescription: "Artículo A" } },
    { product: { code: "b-2" } },
    { product: { code: "c-3" } }
  ];

  const audit = auditarPedido(stockSucursal, pedidoItems);
  assert.deepEqual(audit.orderedStockAlerts.map(({ sku, stock, type }) => [sku, stock, type]), [
    ["A-1", 0, "out-of-stock"],
    ["B-2", -20, "critical-negative"],
    ["C-3", -4, "negative-stock"]
  ]);
  assert.deepEqual(audit.omittedStockAlerts.map(({ sku, stock }) => [sku, stock]), []);

  const withOmitted = auditarPedido(stockSucursal, [pedidoItems[0]]);
  assert.deepEqual(withOmitted.omittedStockAlerts.map(({ sku, location }) => [sku, location]), [
    ["B-2", "Sucursal Norte"]
  ]);
});

test("normalizes SKU and flags duplicate order rows while ignoring empty codes", () => {
  assert.equal(normalizeSku("  aBc-12 \n"), "ABC-12");
  assert.deepEqual([...findDuplicateSkus([
    { product: { code: " ab-1 " } },
    { barcode: "AB-1" },
    { code: "" }
  ])], [["AB-1", 2]]);
  assert.throws(() => findDuplicateSkus([], 0), /entero positivo/);
  assert.deepEqual(auditarPedido([], [
    { product: { code: " ab-1 " } },
    { product: { code: "AB-1" } }
  ]).duplicates, [{ sku: "AB-1", count: 2 }]);
});

test("parses the supplied real stock XML by branch and retains its zero and negative stock", () => {
  const xml = readFileSync(new URL("../TOMA DE INVENTARIO.xml", import.meta.url), "utf8");
  const stock = parseAvailabilityInventory(xml);
  assert.equal(stock.locationCount, 4);
  assert.equal(stock.productCount, 1660);
  const quantities = stock.locations.flatMap((location) => location.products.map(({ existence }) => existence));
  assert.equal(quantities.filter((quantity) => quantity === 0).length, 803);
  assert.equal(quantities.filter((quantity) => quantity < 0).length, 2);
});
