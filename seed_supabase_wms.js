const https = require('https');
const fs = require('fs');
const vm = require('vm');

const dataContent = fs.readFileSync('./js/data.js', 'utf8');
const storageContent = fs.readFileSync('./js/storage.js', 'utf8');

const sandbox = {
  window: {},
  document: { addEventListener: () => {} },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
};
vm.createContext(sandbox);
vm.runInContext(dataContent + '\nthis.DEFAULT_STORE_DATA = DEFAULT_STORE_DATA;', sandbox);
vm.runInContext(storageContent + '\nthis.Storage = Storage; this.SUPABASE_ANON_KEY = SUPABASE_ANON_KEY;', sandbox);

const storeData = sandbox.DEFAULT_STORE_DATA;
const Storage = sandbox.Storage;

const SUPABASE_URL = "https://urijgftkzmgsiaxvakcc.supabase.co";
const SUPABASE_KEY = sandbox.SUPABASE_ANON_KEY;

console.log("Supabase URL:", SUPABASE_URL);
console.log("Supabase Key loaded:", Boolean(SUPABASE_KEY));
console.log("Loaded WMS items:", storeData.wmsItems.length);
console.log("Loaded Shop items:", storeData.shopProducts.length);

function supabaseRequest(path, method, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(SUPABASE_URL + path);
    const headers = {
      'apikey': SUPABASE_KEY,
      'Authorization': 'Bearer ' + SUPABASE_KEY,
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal'
    };
    if (method === 'POST') {
      headers['Prefer'] = 'resolution=merge-duplicates';
    }

    const req = https.request(url, {
      method: method,
      headers: headers
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ status: res.statusCode, data });
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runSeed() {
  try {
    console.log("Seeding WMS warehouse_records to Supabase...");
    const wmsPayloads = storeData.wmsItems.map(w => Storage.wmsToCloud(w));
    
    // Upsert in batches of 50
    for (let i = 0; i < wmsPayloads.length; i += 50) {
      const batch = wmsPayloads.slice(i, i + 50);
      const res = await supabaseRequest('/rest/v1/warehouse_records', 'POST', batch);
      console.log(`  Upserted WMS records ${i + 1} - ${i + batch.length}: HTTP ${res.status}`);
    }

    console.log("Seeding Shop products to Supabase...");
    const prodPayloads = storeData.shopProducts.map(p => Storage.productToCloud(p));
    for (let i = 0; i < prodPayloads.length; i += 50) {
      const batch = prodPayloads.slice(i, i + 50);
      const res = await supabaseRequest('/rest/v1/products', 'POST', batch);
      console.log(`  Upserted Shop products ${i + 1} - ${i + batch.length}: HTTP ${res.status}`);
    }

    // Verify counts
    const countWms = await new Promise((resolve, reject) => {
      const url = new URL(SUPABASE_URL + '/rest/v1/warehouse_records?select=id');
      https.get(url, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': 'Bearer ' + SUPABASE_KEY,
          'Range-Unit': 'items',
          'Range': '0-299'
        }
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const arr = JSON.parse(data);
            resolve(arr.length);
          } catch(e) { resolve(data); }
        });
      }).on('error', reject);
    });

    const countProd = await new Promise((resolve, reject) => {
      const url = new URL(SUPABASE_URL + '/rest/v1/products?select=id');
      https.get(url, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': 'Bearer ' + SUPABASE_KEY,
          'Range-Unit': 'items',
          'Range': '0-299'
        }
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const arr = JSON.parse(data);
            resolve(arr.length);
          } catch(e) { resolve(data); }
        });
      }).on('error', reject);
    });

    console.log(`\n🎉 Verification:`);
    console.log(`  Supabase warehouse_records count: ${countWms}`);
    console.log(`  Supabase products count: ${countProd}`);

  } catch (err) {
    console.error("❌ Seed Error:", err);
  }
}

runSeed();
