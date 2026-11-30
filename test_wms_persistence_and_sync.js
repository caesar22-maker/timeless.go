/**
 * Test Suite: WMS & Catalog Inventory Persistence and Synchronization
 * Tests:
 * 1. Persistent & Accurate WMS Data Without Re-Syncing on Login
 * 2. Persistent Inbound Stock in WMS
 * 3. Automatic & Persistent Outbound Stock to Product Catalog / Online Shop
 * 4. Automatic & Persistent Stock Deduction on Customer Checkout
 */

const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

// Setup browser-like environment in VM
const storageMap = {};
const mockLocalStorage = {
  getItem: (k) => storageMap[k] || null,
  setItem: (k, v) => { storageMap[k] = String(v); },
  removeItem: (k) => { delete storageMap[k]; },
  clear: () => { Object.keys(storageMap).forEach(k => delete storageMap[k]); }
};

const domElements = {};
const mockDocument = {
  getElementById: (id) => domElements[id] || { value: '', classList: { add: () => {}, remove: () => {} } },
  querySelector: () => null,
  querySelectorAll: () => [],
  body: {
    insertAdjacentHTML: () => {}
  },
  addEventListener: () => {}
};

const sandbox = {
  window: {},
  document: mockDocument,
  localStorage: mockLocalStorage,
  console: console,
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  BroadcastChannel: class {
    postMessage() {}
    close() {}
  }
};
sandbox.window = sandbox;

vm.createContext(sandbox);

// Load files
const dataContent = fs.readFileSync('./js/data.js', 'utf8');
const storageContent = fs.readFileSync('./js/storage.js', 'utf8');
const wmsContent = fs.readFileSync('./js/wms.js', 'utf8');
const shopContent = fs.readFileSync('./js/shop.js', 'utf8');

vm.runInContext(dataContent + '\nthis.DEFAULT_STORE_DATA = DEFAULT_STORE_DATA;', sandbox);
vm.runInContext(storageContent + '\nthis.Storage = Storage; this.Util = Util;', sandbox);

// Mock App object
sandbox.App = {
  showToast: (msg, type) => { /* console.log(`[Toast ${type}]: ${msg}`); */ },
  closeModal: () => {},
  notifyAdminOfNewOrder: () => {}
};

vm.runInContext(wmsContent + '\nthis.WMS = WMS;', sandbox);
vm.runInContext(shopContent + '\nthis.Shop = Shop;', sandbox);

const Storage = sandbox.Storage;
const WMS = sandbox.WMS;
const Shop = sandbox.Shop;

console.log("=== STARTING AUDIT TEST SUITE ===");

let passed = 0;
let failed = 0;

function it(desc, fn) {
  try {
    fn();
    console.log(`✅ PASS: ${desc}`);
    passed++;
  } catch (err) {
    console.error(`❌ FAIL: ${desc}`);
    console.error(err);
    failed++;
  }
}

async function itAsync(desc, fn) {
  try {
    await fn();
    console.log(`✅ PASS: ${desc}`);
    passed++;
  } catch (err) {
    console.error(`❌ FAIL: ${desc}`);
    console.error(err);
    failed++;
  }
}

async function runTests() {
  // -------------------------------------------------------------
  // TEST 1: Persistent & Accurate WMS Data Without Re-Syncing on Login
  // -------------------------------------------------------------
  it("Requirement 1: WMS items are 250, unique SKUs, diverse initial stock", () => {
    const data = Storage.getData();
    assert.strictEqual(data.wmsItems.length, 250, "WMS must have 250 items");
    assert.strictEqual(data.shopProducts.length, 250, "Shop must have 250 items");

    const wmsSkus = new Set();
    data.wmsItems.forEach(w => {
      assert(!wmsSkus.has(w.sku), `Duplicate WMS SKU found: ${w.sku}`);
      wmsSkus.add(w.sku);
    });

    // Verify that stock is NOT all 220
    const stocks = new Set(data.wmsItems.map(w => w.stock));
    assert(stocks.size > 1, "WMS items must have authentic varied stock, not hardcoded 220");
    assert.strictEqual(data.wmsItems[0].stock, 270, "WMS-001 stock should be authentic default (270)");
  });

  it("Requirement 1: WMS stock does not reset or recalculate on Storage.getData() or login simulation", () => {
    const data = Storage.getData();
    // Modify a WMS item's stock to a specific number
    const testItem = data.wmsItems.find(w => w.id === "WMS-001");
    testItem.stock = 145; // arbitrary stock distinct from shop
    Storage.saveData(data);

    // Clear cache to simulate fresh page load
    Storage._cachedData = null;

    // Simulate login / role switch
    Storage.setRole("admin");
    const reloadedData1 = Storage.getData();
    assert.strictEqual(reloadedData1.wmsItems.find(w => w.id === "WMS-001").stock, 145, "WMS-001 stock must remain 145 after admin login");

    Storage._cachedData = null;
    Storage.setRole("customer");
    const reloadedData2 = Storage.getData();
    assert.strictEqual(reloadedData2.wmsItems.find(w => w.id === "WMS-001").stock, 145, "WMS-001 stock must remain 145 after customer login");
  });

  // -------------------------------------------------------------
  // TEST 2: Persistent Inbound Stock in WMS
  // -------------------------------------------------------------
  it("Requirement 2: Inbound permanently increases WMS stock and does not touch catalog stock", () => {
    const data = Storage.getData();
    const wmsItem = data.wmsItems.find(w => w.id === "WMS-002");
    const shopItem = data.shopProducts.find(p => p.sku === wmsItem.sku || p.id === "SHOP-002");

    const prevWmsStock = wmsItem.stock;
    const prevShopStock = shopItem.stock;

    const inboundQty = 35;
    const result = WMS.saveInbound({
      itemId: "WMS-002",
      qty: inboundQty,
      price: 10000,
      supplier: "PT Test Supplier",
      refDoc: "PO-TEST-001",
      operator: "Staff Penerima Gudang",
      notes: "Pengujian inbound otomatis"
    });

    assert.strictEqual(result.success, true, "Inbound should succeed");

    // Verify in memory
    const currentData = Storage.getData();
    const updatedWms = currentData.wmsItems.find(w => w.id === "WMS-002");
    const updatedShop = currentData.shopProducts.find(p => p.id === "SHOP-002");

    assert.strictEqual(updatedWms.stock, prevWmsStock + inboundQty, "WMS stock must increase by inbound qty");
    assert.strictEqual(updatedShop.stock, prevShopStock, "Shop catalog stock must NOT be altered by warehouse inbound");

    // Verify persistence across reload
    Storage._cachedData = null;
    const persistentData = Storage.getData();
    assert.strictEqual(persistentData.wmsItems.find(w => w.id === "WMS-002").stock, prevWmsStock + inboundQty, "Updated WMS stock must persist across reload");
  });

  // -------------------------------------------------------------
  // TEST 3: Automatic & Persistent Outbound Stock to Product Catalog / Online Shop
  // -------------------------------------------------------------
  it("Requirement 3: Outbound deducts WMS stock and transfers/adds quantity to Product Catalog stock atomically", () => {
    const data = Storage.getData();
    const wmsItem = data.wmsItems.find(w => w.id === "WMS-003");
    const shopItem = data.shopProducts.find(p => p.sku === wmsItem.sku || p.id === "SHOP-003");

    const prevWmsStock = wmsItem.stock;
    const prevShopStock = shopItem.stock;
    const outboundQty = 20;

    assert(prevWmsStock >= outboundQty, "WMS must have sufficient stock for test");

    // Execute outbound
    const outResult = WMS.saveOutbound({
      itemId: "WMS-003",
      qty: outboundQty,
      destination: "Etalase Toko Retail & Online Shop",
      operator: "Staff Dispatcher",
      refDoc: "TEST-OUT-001",
      notes: "Transfer internal gudang ke etalase toko"
    });

    assert.strictEqual(outResult, true, "Outbound should succeed");

    // Check data
    const updatedData = Storage.getData();
    const afterWms = updatedData.wmsItems.find(w => w.id === "WMS-003");
    const afterShop = updatedData.shopProducts.find(p => p.id === "SHOP-003");

    assert.strictEqual(afterWms.stock, prevWmsStock - outboundQty, "WMS stock must decrease by outbound qty");
    assert.strictEqual(afterShop.stock, prevShopStock + outboundQty, "Shop catalog stock must increase by outbound qty");

    // Verify persistence across reload and session switch
    Storage._cachedData = null;
    Storage.setRole("customer");
    const reloadedData = Storage.getData();
    assert.strictEqual(reloadedData.wmsItems.find(w => w.id === "WMS-003").stock, prevWmsStock - outboundQty, "WMS stock reduction must persist");
    assert.strictEqual(reloadedData.shopProducts.find(p => p.id === "SHOP-003").stock, prevShopStock + outboundQty, "Shop stock addition must persist");
  });

  // -------------------------------------------------------------
  // TEST 4: Automatic & Persistent Stock Deduction on Customer Checkout
  // -------------------------------------------------------------
  await itAsync("Requirement 4: Customer checkout validates stock and deducts from catalog and warehouse persistently", async () => {
    const data = Storage.getData();
    const targetProduct = data.shopProducts.find(p => p.id === "SHOP-005");
    const targetWms = data.wmsItems.find(w => w.id === "WMS-005" || w.sku === targetProduct.sku);

    const prevShopStock = targetProduct.stock;
    const prevWmsStock = targetWms.stock;
    const purchaseQty = 5;

    assert(prevShopStock >= purchaseQty, "Shop product must have enough stock for purchase");

    // Setup cart
    Shop.cart = [{
      productId: targetProduct.id,
      name: targetProduct.name,
      unit: targetProduct.unit,
      image: targetProduct.image,
      qty: purchaseQty
    }];

    // Mock form inputs
    domElements['order-cust-name'] = { value: 'Budi Santoso' };
    domElements['order-cust-phone'] = { value: '08123456789' };
    domElements['order-cust-address'] = { value: 'Jl. Merdeka No. 45, Malang' };
    domElements['order-delivery'] = { value: 'Kurir Motor Toko' };
    domElements['order-notes'] = { value: 'Tolong kirim siang' };

    // Set mock customer account
    Storage.setCustomerAccount({
      name: 'Budi Santoso',
      phone: '08123456789',
      address: 'Jl. Merdeka No. 45, Malang',
      googleEmail: 'budi.santoso@gmail.com'
    });

    // Call submitOrder
    const mockEvent = { preventDefault: () => {} };
    await Shop.submitOrder(mockEvent);

    // Verify stock deduction
    const afterCheckoutData = Storage.getData();
    const afterShopProd = afterCheckoutData.shopProducts.find(p => p.id === "SHOP-005");
    const afterWmsItem = afterCheckoutData.wmsItems.find(w => w.id === "WMS-005" || w.sku === targetProduct.sku);

    assert.strictEqual(afterShopProd.stock, prevShopStock - purchaseQty, "Catalog stock must decrease by purchased quantity");
    assert.strictEqual(afterWmsItem.stock, prevWmsStock - purchaseQty, "WMS warehouse stock must decrease by purchased quantity");

    // Verify persistence across fresh reload and admin login
    Storage._cachedData = null;
    Storage.setRole("admin");
    const persistentData = Storage.getData();
    const pShop = persistentData.shopProducts.find(p => p.id === "SHOP-005");
    const pWms = persistentData.wmsItems.find(w => w.id === "WMS-005" || w.sku === targetProduct.sku);

    assert.strictEqual(pShop.stock, prevShopStock - purchaseQty, "Reduced catalog stock must persist on admin reload");
    assert.strictEqual(pWms.stock, prevWmsStock - purchaseQty, "Reduced WMS stock must persist on admin reload");
  });

  it("Requirement 4: Prevents purchasing when stock is zero or insufficient", () => {
    const data = Storage.getData();
    const targetProduct = data.shopProducts.find(p => p.id === "SHOP-006");
    targetProduct.stock = 0; // set stock to 0
    Storage.saveData(data);

    let toastShown = false;
    sandbox.App.showToast = (msg, type) => {
      toastShown = true;
    };

    // Attempt to add to cart
    Shop.quickAddToCart("SHOP-006", 1);
    assert.strictEqual(Shop.cart.some(it => it.productId === "SHOP-006"), false, "Should not add out-of-stock item to cart");
    assert.strictEqual(toastShown, true, "Should show toast warning when stock is zero");
  });

  console.log(`\n=== AUDIT RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

runTests();
