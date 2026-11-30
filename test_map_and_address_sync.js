/**
 * Test Suite: Map Location, Pins, and Routing Logic Synchronization
 * TIMELESS.GO X ABADI GROSIR
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const storageMap = {};
const mockLocalStorage = {
  getItem: (k) => storageMap[k] || null,
  setItem: (k, v) => { storageMap[k] = String(v); },
  removeItem: (k) => { delete storageMap[k]; },
  clear: () => { Object.keys(storageMap).forEach(k => delete storageMap[k]); }
};

const domElements = {};
const mockDocument = {
  getElementById: (id) => domElements[id] || (domElements[id] = { id, value: '', textContent: '', innerHTML: '', disabled: false, remove: () => {}, appendChild: () => {}, classList: { add: () => {}, remove: () => {} } }),
  createElement: () => ({ appendChild: () => {}, remove: () => {}, classList: { add: () => {}, remove: () => {} } }),
  querySelector: () => null,
  querySelectorAll: () => [],
  body: {
    insertAdjacentHTML: () => {}
  },
  addEventListener: () => {}
};

const sandbox = {
  console: console,
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  navigator: {
    onLine: false,
    geolocation: {
      getCurrentPosition: (success, error, options) => {
        success({
          coords: {
            latitude: -7.9540,
            longitude: 112.6140,
            accuracy: 8.5,
            heading: null,
            speed: null
          },
          timestamp: Date.now()
        });
      },
      watchPosition: (success, error, options) => {
        success({
          coords: {
            latitude: -7.9540,
            longitude: 112.6140,
            accuracy: 8.5,
            heading: null,
            speed: null
          },
          timestamp: Date.now()
        });
        return 999;
      },
      clearWatch: (id) => {}
    }
  },
  localStorage: mockLocalStorage,
  document: mockDocument,
  BroadcastChannel: class { postMessage() {} close() {} },
  L: {
    divIcon: (opts) => ({ type: 'divIcon', ...opts }),
    latLngBounds: (pts) => ({ pts }),
    circle: (coords, opts) => ({
      coords,
      opts,
      setLatLng: () => {},
      setRadius: () => {},
      addTo: () => ({})
    }),
    map: () => {
      const m = {
        setView: () => m,
        fitBounds: () => m,
        on: () => m,
        invalidateSize: () => m,
        removeLayer: () => m,
        getZoom: () => 13
      };
      return m;
    },
    marker: (coords, opts) => {
      const m = {
        coords,
        opts,
        bindPopup: () => m,
        openPopup: () => m,
        setLatLng: (latlng) => {
          if (Array.isArray(latlng)) {
            m.coords = latlng;
          } else if (latlng && typeof latlng === 'object') {
            m.coords = [latlng.lat, latlng.lng];
          }
          return m;
        },
        getLatLng: () => ({ lat: m.coords[0], lng: m.coords[1] }),
        on: () => m,
        addTo: () => m
      };
      return m;
    },
    polyline: (wps, opts) => ({ wps, opts, addTo: () => ({}) }),
    tileLayer: () => ({ addTo: () => ({}) })
  }
};
sandbox.window = sandbox;

vm.createContext(sandbox);

// Load files
const dataContent = fs.readFileSync(path.join(__dirname, 'js/data.js'), 'utf8');
const storageContent = fs.readFileSync(path.join(__dirname, 'js/storage.js'), 'utf8');
const mapContent = fs.readFileSync(path.join(__dirname, 'js/map.js'), 'utf8');
const ordersContent = fs.readFileSync(path.join(__dirname, 'js/orders.js'), 'utf8');
const shopContent = fs.readFileSync(path.join(__dirname, 'js/shop.js'), 'utf8');
const appContent = fs.readFileSync(path.join(__dirname, 'js/app.js'), 'utf8');

vm.runInContext(dataContent + '\nthis.DEFAULT_STORE_DATA = DEFAULT_STORE_DATA;', sandbox);
vm.runInContext(storageContent + '\nthis.Storage = Storage; this.Util = Util;', sandbox);
vm.runInContext(mapContent + '\nthis.MapService = MapService;', sandbox);
vm.runInContext(ordersContent + '\nthis.Orders = Orders;', sandbox);
vm.runInContext(shopContent + '\nthis.Shop = Shop;', sandbox);
vm.runInContext(appContent + '\nthis.App = App;', sandbox);

const Storage = sandbox.Storage;
const MapService = sandbox.MapService;
const Orders = sandbox.Orders;
const Shop = sandbox.Shop;
const App = sandbox.App;

let testsPassed = 0;
let testsFailed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    testsPassed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    testsFailed++;
  }
}

async function runMapAndAddressSyncTests() {
  console.log("===============================================================");
  console.log("RUNNING MAP, PINS & ROUTING LOGIC SYNCHRONIZATION TEST SUITE");
  console.log("===============================================================\n");

  // -------------------------------------------------------------
  // TEST SUITE 1: MapService Address Validation & Error Handling
  // -------------------------------------------------------------
  console.log("Test Suite 1: Address Validation & Error Handling");
  
  const emptyVal = MapService.validateAddress("");
  assert(!emptyVal.valid && emptyVal.code === "EMPTY_ADDRESS", "Empty address rejected with clear message");

  const shortVal = MapService.validateAddress("Jl.");
  assert(!shortVal.valid && shortVal.code === "ADDRESS_TOO_SHORT", "Short address rejected with clear message");

  const validVal = MapService.validateAddress("Jl. Raya Kendalpayak No. 1A, Pakisaji, Malang");
  assert(validVal.valid && validVal.code === "VALID", "Complete address accepted as valid");

  const invalidDetails = await MapService.resolveDestinationDetails("");
  assert(invalidDetails.status === "INVALID_ADDRESS" && invalidDetails.confidence === "ESTIMATED", "Empty address returns descriptive fallback status");

  // -------------------------------------------------------------
  // TEST SUITE 2: Store Origin Address Sync
  // -------------------------------------------------------------
  console.log("\nTest Suite 2: Store Origin Address Sync");

  const defaultStore = MapService.getStoreOrigin();
  assert(
    defaultStore.name === "TIMELESS.GO X ABADI GROSIR" || defaultStore.name.includes("ABADI GROSIR"),
    `Store origin name read correctly: ${defaultStore.name}`
  );
  assert(
    Array.isArray(defaultStore.coords) && defaultStore.coords[0] === -8.0415 && defaultStore.coords[1] === 112.6315,
    `Store origin default coords match Kendalpayak Malang: [${defaultStore.coords}]`
  );

  // Admin updates store address in settings
  const customStoreAddr = "Jl. Ijen No. 25, Klojen, Kota Malang, Jawa Timur 65112";
  const customStoreCoords = [-7.9735, 112.6225]; // Ijen Malang
  
  const storeData = Storage.getData();
  storeData.profile.name = "TIMELESS.GO X ABADI GROSIR (Cabang Ijen)";
  storeData.profile.address = customStoreAddr;
  storeData.profile.coords = customStoreCoords;
  Storage.saveData(storeData);
  MapService.updateStoreOrigin(customStoreAddr, customStoreCoords, storeData.profile.name, storeData.profile.phone);

  const updatedStore = MapService.getStoreOrigin();
  assert(
    updatedStore.address === customStoreAddr,
    `Store origin address updated to: ${updatedStore.address}`
  );
  assert(
    updatedStore.coords[0] === customStoreCoords[0] && updatedStore.coords[1] === customStoreCoords[1],
    `Store origin coords updated to Ijen Malang: [${updatedStore.coords}]`
  );

  // Check dynamic store pin icon
  const storeIcon = MapService.createStorePinIcon();
  assert(storeIcon && typeof storeIcon === 'object', "createStorePinIcon produces valid Leaflet DivIcon with dynamic store name");

  // Check persistence of store settings after cache clearance (simulated reload)
  Storage._cachedData = null;
  const reloadedStoreData = Storage.getData();
  assert(
    reloadedStoreData.profile.address === customStoreAddr,
    "Custom store address persists across simulated page reload"
  );
  assert(
    reloadedStoreData.profile.coords[0] === customStoreCoords[0],
    "Custom store coordinates persist across simulated page reload"
  );

  // -------------------------------------------------------------
  // TEST SUITE 3: Customer Account Address Sync
  // -------------------------------------------------------------
  console.log("\nTest Suite 3: Customer Account Address Sync");

  // Setup logged in customer
  const testCustomer = {
    googleEmail: "budi.santoso.malang@gmail.com",
    name: "Toko Berkah Budi (Bpk. Budi Santoso)",
    phone: "0812-3344-5566",
    address: "Jl. Soekarno Hatta No. 9, Lowokwaru, Kota Malang, Jawa Timur 65141",
    coords: [-7.9450, 112.6180], // Lowokwaru / Suhat
    destinationCoords: [-7.9450, 112.6180]
  };

  Storage.clearCustomerAccount();
  const savedAcc = Storage.setCustomerAccount(testCustomer, true);
  assert(savedAcc === true, "Customer account saved successfully to device storage");

  const loggedInCust = Storage.getCustomerAccount();
  assert(loggedInCust.googleEmail === testCustomer.googleEmail, "Logged-in customer email matches");
  assert(loggedInCust.address === testCustomer.address, "Logged-in customer address matches");
  assert(loggedInCust.coords[0] === -7.9450, "Logged-in customer coordinates match Suhat Lowokwaru");

  // Test that resolveDestinationDetails automatically syncs with customer profile
  const custDetails = await MapService.resolveDestinationDetails(testCustomer.address);
  assert(
    custDetails.status === "CUSTOMER_PROFILE" || custDetails.status === "LOCAL_DICTIONARY",
    `Address resolved with high confidence status: ${custDetails.status} (${custDetails.source})`
  );
  assert(
    custDetails.coords[0] === testCustomer.coords[0] && custDetails.coords[1] === testCustomer.coords[1],
    `Coordinates match customer account exactly: [${custDetails.coords}]`
  );

  // Test updating customer account address to Kepanjen
  const newCustAddr = "Jl. Raya Kepanjen No. 100, Kepanjen, Kabupaten Malang";
  const newCustCoords = [-8.1320, 112.5720]; // Kepanjen

  loggedInCust.address = newCustAddr;
  loggedInCust.coords = newCustCoords;
  loggedInCust.destinationCoords = newCustCoords;
  Storage.setCustomerAccount(loggedInCust, true);

  const updatedCust = Storage.getCustomerAccount();
  assert(updatedCust.address === newCustAddr, `Customer account address updated to: ${newCustAddr}`);
  assert(updatedCust.coords[0] === -8.1320, `Customer account coords updated to Kepanjen: [${updatedCust.coords}]`);

  // Verify resolveDestinationDetails returns updated Kepanjen coordinates
  const updatedCustDetails = await MapService.resolveDestinationDetails(newCustAddr);
  assert(
    updatedCustDetails.coords[0] === -8.1320 && updatedCustDetails.coords[1] === 112.5720,
    `resolveDestinationDetails correctly returns updated Kepanjen coordinates: [${updatedCustDetails.coords}]`
  );

  // -------------------------------------------------------------
  // TEST SUITE 4: openRouteMapModal Uses Customer Account (No Demo Fallback)
  // -------------------------------------------------------------
  console.log("\nTest Suite 4: Route Modal Customer & Store Sync");

  // Verify that if openRouteMapModal is called with null, it uses logged in customer
  let capturedConfig = null;
  const originalRenderMap = MapService.renderSynchronizedMap;
  MapService.renderSynchronizedMap = async function(containerId, config) {
    capturedConfig = config;
    return {
      map: {},
      storeMarker: {},
      destMarker: {},
      originCoords: MapService.getStoreOrigin().coords,
      destCoords: config.destinationCoords || [-8.1320, 112.5720],
      routeInfo: { distanceKm: 14.5, durationMinutes: 25 },
      waypoints: []
    };
  };

  // Call openRouteMapModal with null parameter
  await Orders.openRouteMapModal(null);
  
  // Wait a tick for setTimeout in openRouteMapModal
  await new Promise(res => setTimeout(res, 250));

  assert(capturedConfig !== null, "renderSynchronizedMap called from openRouteMapModal");
  assert(
    capturedConfig && capturedConfig.customerAddress === newCustAddr,
    `openRouteMapModal used logged-in customer's address instead of hardcoded demo: "${capturedConfig?.customerAddress}"`
  );
  assert(
    capturedConfig && Array.isArray(capturedConfig.destinationCoords) && capturedConfig.destinationCoords[0] === -8.1320,
    `openRouteMapModal passed customer's accurate coordinates: [${capturedConfig?.destinationCoords}]`
  );

  // Restore renderSynchronizedMap
  MapService.renderSynchronizedMap = originalRenderMap;

  // -------------------------------------------------------------
  // TEST SUITE 5: Route Calculation & Geometry
  // -------------------------------------------------------------
  console.log("\nTest Suite 5: Route Calculation & Geometry");

  const origin = MapService.getStoreOrigin().coords; // [-7.9735, 112.6225]
  const destination = [-8.1320, 112.5720]; // Kepanjen
  
  const route = await MapService.calculateRoute(origin, destination);
  assert(route.distanceKm > 0, `Route distance calculated: ${route.distanceKm} km`);
  assert(route.durationMinutes > 0, `Route duration calculated: ${route.durationMinutes} menit`);
  assert(Array.isArray(route.waypoints) && route.waypoints.length >= 2, `Route waypoints generated: ${route.waypoints.length} points`);
  assert(
    route.waypoints[0][0] === origin[0] && route.waypoints[route.waypoints.length - 1][0] === destination[0],
    "Route waypoints start at origin and end at destination"
  );

  // -------------------------------------------------------------
  // TEST SUITE 6: Persistence Across Session & Re-Login
  // -------------------------------------------------------------
  console.log("\nTest Suite 6: Persistence Across Session & Re-Login");

  // Simulate logging in via Google auth session preserving customer coords
  Storage.handleSupabaseAuthSession({
    user: {
      email: "budi.santoso.malang@gmail.com",
      user_metadata: { full_name: "Bpk. Budi Santoso" }
    }
  });

  const sessionCust = Storage.getCustomerAccount();
  assert(sessionCust.googleEmail === "budi.santoso.malang@gmail.com", "Session customer email persisted");
  assert(sessionCust.address === newCustAddr, "Session customer address persisted");
  assert(sessionCust.coords && sessionCust.coords[0] === -8.1320, "Session customer coordinates preserved after session re-verification");

  // -------------------------------------------------------------
  // TEST SUITE 7: Login Page Security Check (Password Removal)
  // -------------------------------------------------------------
  console.log("\nTest Suite 7: Login Page Security Check (Password Removal)");

  const indexHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, 'js/app.js'), 'utf8');

  // Verify that the password "timeless" is not exposed in index.html in UI labels, placeholders, or hints
  const hasExposedPasswordInIndex = indexHtml.includes('("timeless")') || indexHtml.includes('password "timeless"') || indexHtml.includes('kata sandi "timeless"');
  assert(!hasExposedPasswordInIndex, 'Security verified: Password ("timeless") removed from all login cards, helper texts, and footers in index.html');

  // Verify that the password is not exposed in Google Auth modal UI in app.js
  const hasExposedPasswordInAppModal = appJs.includes('("timeless")');
  assert(!hasExposedPasswordInAppModal, 'Security verified: Password ("timeless") removed from Google Auth modal in js/app.js');

  // -------------------------------------------------------------
  // TEST SUITE 8: Complete Removal of GPS Geolocation Features
  // -------------------------------------------------------------
  console.log("\nTest Suite 8: Complete Removal of GPS Geolocation Features");

  // 1. Verify all GPS methods in MapService are removed
  assert(MapService.getUserExactLocation === undefined, "MapService.getUserExactLocation is completely removed");
  assert(MapService.startTrackingUserLocation === undefined, "MapService.startTrackingUserLocation is completely removed");
  assert(MapService.stopTrackingUserLocation === undefined, "MapService.stopTrackingUserLocation is completely removed");
  assert(MapService.createUserLivePinIcon === undefined, "MapService.createUserLivePinIcon is completely removed");

  // 2. Verify Orders & App & Shop GPS methods and buttons are removed
  assert(Orders.centerOnUserLiveGps === undefined, "Orders.centerOnUserLiveGps is completely removed");
  assert(App.detectUserExactLocation === undefined, "App.detectUserExactLocation is completely removed");
  assert(Shop.detectExactCheckoutLocation === undefined, "Shop.detectExactCheckoutLocation is completely removed");

  // 3. Verify 'GPS Saya' button is absent from Tracking Detail UI
  const sampleOrder = (Storage.getData().orders || [])[0] || {
    id: "ORD-TEST-001",
    customerName: "Toko Sembako Berkah",
    customerAddress: "Jl. Kolonel Sugiono No. 45, Gadang, Malang",
    status: "Dalam Pengiriman",
    plateNumber: "B 9821 GBA",
    driverName: "Bpk. Joko Santoso"
  };
  const trackingHtml = Orders.renderTrackingDetailHtml(sampleOrder);
  assert(!trackingHtml.includes("GPS Saya"), "'GPS Saya' button is completely removed from Lacak Pengiriman toolbar");
  assert(!trackingHtml.includes("Lokasi GPS"), "No GPS detection buttons remain in tracking toolbar");

  // -------------------------------------------------------------
  // TEST SUITE 9: Destination Address Search with 100% Exact Coordinates
  // -------------------------------------------------------------
  console.log("\nTest Suite 9: Destination Address Search with 100% Exact Coordinates");

  // 1. Test MapService.searchDestinationAddress method exists
  assert(typeof MapService.searchDestinationAddress === "function", "MapService exposes searchDestinationAddress method");

  // 2. Specific street search: Jl. Soekarno Hatta
  const suhatSearch = await MapService.searchDestinationAddress("Jl. Soekarno Hatta No. 10, Lowokwaru, Malang");
  assert(
    suhatSearch.isExact === true && suhatSearch.coords[0] === -7.9450 && suhatSearch.coords[1] === 112.6180,
    `Search "Jl. Soekarno Hatta" resolves to exact street coords [-7.9450, 112.6180]: [${suhatSearch.coords}]`
  );

  // 3. Specific street search: Jl. Kawi (must NOT be superseded by generic Klojen or Malang)
  const kawiSearch = await MapService.searchDestinationAddress("Jl. Kawi No. 15, Klojen, Kota Malang");
  assert(
    kawiSearch.isExact === true && kawiSearch.coords[0] === -7.9780 && kawiSearch.coords[1] === 112.6240,
    `Search "Jl. Kawi No. 15, Klojen" resolves to exact Jl. Kawi coords [-7.9780, 112.6240] (NOT generic Klojen): [${kawiSearch.coords}]`
  );

  // 4. Specific street search: Jl. Danau Toba Sawojajar
  const sawojajarSearch = await MapService.searchDestinationAddress("Jl. Danau Toba G9A No. 12, Sawojajar, Kota Malang");
  assert(
    sawojajarSearch.isExact === true && sawojajarSearch.coords[0] === -7.9790 && sawojajarSearch.coords[1] === 112.6620,
    `Search "Jl. Danau Toba, Sawojajar" resolves to exact Sawojajar coords [-7.9790, 112.6620]: [${sawojajarSearch.coords}]`
  );

  // 5. Specific street search: Jl. Borobudur
  const borobudurSearch = await MapService.searchDestinationAddress("Jl. Borobudur No. 25, Blimbing, Malang");
  assert(
    borobudurSearch.isExact === true && borobudurSearch.coords[0] === -7.9390 && borobudurSearch.coords[1] === 112.6360,
    `Search "Jl. Borobudur, Blimbing" resolves to exact Borobudur coords [-7.9390, 112.6360]: [${borobudurSearch.coords}]`
  );

  // 6. Landmark search: Universitas Brawijaya
  const ubSearch = await MapService.searchDestinationAddress("Universitas Brawijaya (UB) Malang");
  assert(
    ubSearch.isExact === true && ubSearch.coords[0] === -7.9525 && ubSearch.coords[1] === 112.6145,
    `Search "Universitas Brawijaya (UB)" resolves to exact landmark coords [-7.9525, 112.6145]: [${ubSearch.coords}]`
  );

  // 7. Embedded coordinate search
  const embeddedSearch = await MapService.searchDestinationAddress("Toko Berkah (-7.9610, 112.6180)");
  assert(
    embeddedSearch.isExact === true && embeddedSearch.coords[0] === -7.9610 && embeddedSearch.coords[1] === 112.6180,
    `Embedded coordinates "-7.9610, 112.6180" resolved directly: [${embeddedSearch.coords}]`
  );

  // -------------------------------------------------------------
  // TEST SUITE 10: Interactive Pin Placement & Precision Map Integration
  // -------------------------------------------------------------
  console.log("\nTest Suite 10: Interactive Pin Placement & Precision Map Integration");

  const mapCtrl = await MapService.renderSynchronizedMap("profile-route-leaflet-map", {
    customerAddress: newCustAddr,
    customerName: "Bpk. Budi Santoso",
    allowDragDestination: true
  });

  assert(mapCtrl !== null, "renderSynchronizedMap successfully initialized");
  assert(typeof mapCtrl.setDestinationCoords === "function", "Map controller exposes setDestinationCoords method");

  // Programmatic pin placement
  await mapCtrl.setDestinationCoords([-7.9780, 112.6240]);
  assert(
    mapCtrl.destCoords[0] === -7.9780 && mapCtrl.destCoords[1] === 112.6240,
    `setDestinationCoords accurately moved destination pin to [-7.9780, 112.6240]: [${mapCtrl.destCoords}]`
  );

  // Test Orders.searchAndPlaceDestinationPin()
  sandbox.window._modalMapCtrl = mapCtrl;
  const routeInput = mockDocument.getElementById("route-modal-search-input");
  routeInput.value = "Jl. Kawi No. 15, Klojen, Malang";
  await Orders.searchAndPlaceDestinationPin();

  const routeCoordsEl = mockDocument.getElementById("route-modal-dest-coords");
  assert(
    routeCoordsEl.textContent.includes("-7.9780"),
    `Orders.searchAndPlaceDestinationPin updated UI coordinates badge to Jl. Kawi [-7.9780, 112.6240]: "${routeCoordsEl.textContent}"`
  );

  // Test App.syncProfileAddressToPin()
  const custInput = mockDocument.getElementById("cust-address-input");
  custInput.value = "Jl. Soekarno Hatta No. 9, Lowokwaru, Malang";
  await App.syncProfileAddressToPin();

  assert(
    sandbox.window._profileCurrentCoords && sandbox.window._profileCurrentCoords[0] === -7.9450,
    `App.syncProfileAddressToPin placed profile pin at exact coordinates: [${sandbox.window._profileCurrentCoords}]`
  );

  // Test reverseGeocode
  const rev = await MapService.reverseGeocode(-7.9780, 112.6240);
  assert(
    rev && typeof rev.address === "string" && rev.address.length > 0,
    `reverseGeocode accurately resolves coordinates to street location: "${rev.address}"`
  );

  // Summary
  console.log("\n===============================================================");
  console.log(`TEST SUMMARY: ${testsPassed} PASSED, ${testsFailed} FAILED`);
  console.log("===============================================================");

  if (testsFailed > 0) {
    process.exit(1);
  }
}

runMapAndAddressSyncTests().catch(err => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
