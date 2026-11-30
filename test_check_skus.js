const fs = require('fs');
const content = fs.readFileSync('./js/data.js', 'utf8');

const vm = require('vm');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(content + '\nthis.DEFAULT_STORE_DATA = DEFAULT_STORE_DATA;', sandbox);

const storeData = sandbox.DEFAULT_STORE_DATA || sandbox.window.DEFAULT_STORE_DATA;
const wmsItems = storeData.wmsItems;
const shopProducts = storeData.shopProducts;

console.log('Total WMS items:', wmsItems.length);
console.log('Total Shop items:', shopProducts.length);

function checkDupes(items, label) {
  const map = {};
  for (const it of items) {
    if (!map[it.sku]) map[it.sku] = [];
    map[it.sku].push(it.id);
  }
  const dupes = Object.entries(map).filter(([k, v]) => v.length > 1);
  console.log(label + ' dupes count:', dupes.length);
  dupes.forEach(([sku, ids]) => console.log('  ', sku, '->', ids.join(', ')));
}

checkDupes(wmsItems, 'WMS');
checkDupes(shopProducts, 'Shop');
