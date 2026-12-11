// Run: node scripts/locstock-selftest.mjs   (no packages needed)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LOCATION_VALUES, canonLocation, locationText } from '../src/lib/locations.js';
import { normalizeUnit } from '../src/lib/text.js';
import { searchItems } from '../src/lib/search.js';
import { locDocId, supplierItemView, unlocated, isAssociated, groupByItem } from '../src/lib/stockLoc.js';
import { validateLocMove, planOutAny } from '../src/lib/moveRules.js';
import { applyHistoryFilters, resolveDateRange } from '../src/lib/historyFilter.js';
import { findItem, parseLocationsSheet, parseSuppliersSheet, planRelinks } from '../src/lib/restore.js';

// 1) the location list in the app and in firestore.rules must be identical
const rules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
for (const v of LOCATION_VALUES) assert.ok(rules.includes(`'${v}'`), `firestore.rules is missing location: ${v}`);
assert.equal(LOCATION_VALUES.length, 13);
assert.ok(!LOCATION_VALUES.includes('Mayapuri Shop > W-82/3 Upper Ground'));

// 2) ids are unique per supplier + item + location
const ids = new Set(LOCATION_VALUES.map((l) => locDocId('Arjun', 'i1', l)));
assert.equal(ids.size, 13);
assert.notEqual(locDocId('Arjun', 'i1', 'Mayapuri Shop > W-82/3'), locDocId('Arjun', 'i1', 'Mayapuri Shop > W-82/3 Upper Ground'));
assert.notEqual(locDocId('Arjun', 'i1', LOCATION_VALUES[0]), locDocId('Arjun', 'i2', LOCATION_VALUES[0]));

// 3) existing data (supplier qty, no location) shows as "No location set"
const item = { id: 'i1', name: 'Silencer', qty: 50, unit: 'pcs', bySupplier: { Arjun: 30, Bobby: 10 } };
let v = supplierItemView(item, [], 'Arjun');
assert.deepEqual(v.lines.map((l) => [l.location, l.qty]), [['', 30]]);
assert.equal(v.supplierStock, 30);
assert.equal(v.totalStock, 50);

// 4) same supplier + item at several locations: separate lines, remainder kept
const rows = [
  { id: 'a', itemId: 'i1', supplier: 'Arjun', location: 'Mayapuri Shop > W-82/2', qty: 12 },
  { id: 'b', itemId: 'i1', supplier: 'Arjun', location: 'Godown > Ground Floor', qty: 8 },
  { id: 'c', itemId: 'i1', supplier: 'Bobby', location: 'Godown > Ground Floor', qty: 10 },
];
const mine = groupByItem(rows).get('i1');
v = supplierItemView(item, mine, 'Arjun');
assert.deepEqual(v.lines.map((l) => [l.location, l.qty]), [['Godown > Ground Floor', 8], ['Mayapuri Shop > W-82/2', 12], ['', 10]]);
assert.equal(v.supplierStock, 30);
assert.equal(supplierItemView(item, mine, 'Bobby').supplierStock, 10);
assert.equal(unlocated(item, mine, 'Bobby'), 0);
assert.ok(isAssociated(item, mine, 'arjun'));
assert.ok(!isAssociated(item, mine, 'Nobody'));

// 5) validation of OUT / IN / MOVE
const ok = (e) => assert.equal(e, '');
const bad = (e) => assert.ok(e && e.length > 0);
ok(validateLocMove(item, mine, { type: 'OUT', qty: 12, supplier: 'Arjun', location: 'Mayapuri Shop > W-82/2' }));
bad(validateLocMove(item, mine, { type: 'OUT', qty: 13, supplier: 'Arjun', location: 'Mayapuri Shop > W-82/2' }));
ok(validateLocMove(item, mine, { type: 'IN', qty: 5, supplier: 'Arjun', location: 'Mayapuri Shop > W-82/4' }));
bad(validateLocMove(item, mine, { type: 'IN', qty: 5, supplier: '', location: 'Mayapuri Shop > W-82/4' }));
bad(validateLocMove(item, mine, { type: 'IN', qty: 5, supplier: 'Arjun', location: 'Nowhere' }));
// no-location OUT may only use the unlocated remainder (10)
ok(validateLocMove(item, mine, { type: 'OUT', qty: 10, supplier: 'Arjun', location: '' }));
bad(validateLocMove(item, mine, { type: 'OUT', qty: 11, supplier: 'Arjun', location: '' }));
// moves
ok(validateLocMove(item, mine, { type: 'MOVE', qty: 8, supplier: 'Arjun', location: 'Godown > Ground Floor', toLocation: 'Godown > Back Gali Shop' }));
bad(validateLocMove(item, mine, { type: 'MOVE', qty: 9, supplier: 'Arjun', location: 'Godown > Ground Floor', toLocation: 'Godown > Back Gali Shop' }));
bad(validateLocMove(item, mine, { type: 'MOVE', qty: 1, supplier: 'Arjun', location: 'Godown > Ground Floor', toLocation: 'Godown > Ground Floor' }));
ok(validateLocMove(item, mine, { type: 'MOVE', qty: 10, supplier: 'Arjun', location: '', toLocation: 'Godown > Ground Floor' }));
bad(validateLocMove(item, mine, { type: 'MOVE', qty: 11, supplier: 'Arjun', location: '', toLocation: 'Godown > Ground Floor' }));

// 6) "Any / not sure" OUT never touches located stock
assert.deepEqual(planOutAny(item, mine, 10), {}); // the 10 unassigned units go first
assert.deepEqual(planOutAny(item, mine, 20), { Arjun: 20 }); // then Arjun's stock that has no location
assert.equal(planOutAny(item, mine, 21), null); // the rest sits at locations -> must choose one

// 7) history filters work together
const G = 'Godown > Ground Floor', W = 'Mayapuri Shop > W-82/2';
const hist = [
  { id: 1, type: 'IN', by: 'u1', byName: 'Ravi', supplier: 'Arjun', itemId: 'i1', itemName: 'Silencer', location: G },
  { id: 2, type: 'OUT', by: 'u2', byName: 'Sam', supplier: 'Arjun', itemId: 'i1', itemName: 'Silencer', location: G },
  { id: 3, type: 'MOVE', by: 'u1', byName: 'Ravi', supplier: 'Arjun', itemId: 'i1', itemName: 'Silencer', location: G, toLocation: W },
  { id: 4, type: 'IN', by: 'u1', byName: 'Ravi', supplier: 'Bobby', itemId: 'i2', itemName: 'Gasket', location: W },
];
const hids = (f) => applyHistoryFilters(hist, f).map((m) => m.id);
assert.deepEqual(hids({ staff: 'u1' }), [1, 3, 4]);
assert.deepEqual(hids({ staff: 'u1', supplier: 'arjun' }), [1, 3]);
assert.deepEqual(hids({ staff: 'u1', supplier: 'Arjun', item: 'i1', location: W }), [3]); // location matches the destination of a move too
assert.deepEqual(hids({ staff: 'u1', supplier: 'Arjun', item: 'i1', location: G, type: 'IN' }), [1]);
assert.deepEqual(hids({ type: 'OUT', staff: 'u1' }), []);
assert.deepEqual(hids({ q: 'gasket', location: W }), [4]);
const r = resolveDateRange('custom', '2026-10-01', '2026-10-05');
assert.equal(r.to.getDate(), 6); // end date is included
assert.ok(resolveDateRange('custom', '2026-10-05', '2026-10-01').error);

// 8) backup / restore reading
const sup = parseSuppliersSheet([['Supplier', 'Address', 'Description'], ['Arjun', 'Delhi', 'Silencers'], ['arjun', '', ''], ['Bobby', '', '']]);
assert.deepEqual(sup.map((x) => x.name), ['Arjun', 'Bobby']);
assert.equal(sup[0].address, 'Delhi');
const locs = parseLocationsSheet([
  ['Supplier', 'Item', 'Part No', 'Location', 'Quantity', 'Unit'],
  ['Arjun', 'Silencer', 'S1', 'Godown → Ground Floor', 8, 'pcs'],
  ['Arjun', 'Silencer', 'S1', 'Mayapuri Shop → W-82/2', '12', 'pcs'],
  ['Arjun', 'Silencer', 'S1', 'Nowhere', 5, 'pcs'],
  ['Arjun', 'Silencer', 'S1', 'Godown → Back Gali Shop', 0, 'pcs'],
]);
assert.equal(locs.rows.length, 2); assert.equal(locs.invalid, 2);
assert.equal(locs.rows[0].location, 'Godown > Ground Floor');
const its = [{ id: 'a', name: 'Silencer', partNo: 'S1' }, { id: 'b', name: 'Gasket', partNo: '' }];
assert.equal(findItem(its, 'silencer ', 's1').id, 'a');
assert.equal(findItem(its, 'GASKET', '').id, 'b');
assert.equal(findItem(its, 'Nothing', ''), null);
// 9) a deleted supplier comes back on existing items, limited to stock no supplier holds
const an = { cols: { name: 0 }, supplierCols: [{ idx: 1, name: 'Adil', enabled: true }], data: [['Coupling', 8]] };
assert.deepEqual(planRelinks(an, [1], [{ id: 'c', name: 'Coupling', partNo: '', qty: 10, bySupplier: {} }])[0].add, { Adil: 8 });
assert.deepEqual(planRelinks(an, [1], [{ id: 'c', name: 'Coupling', partNo: '', qty: 10, bySupplier: { Bob: 7 } }])[0].add, { Adil: 3 });
assert.equal(planRelinks(an, [1], [{ id: 'c', name: 'Coupling', partNo: '', qty: 10, bySupplier: { adil: 8 } }]).length, 0);

// 10) renamed location + new unit
assert.equal(canonLocation('Mayapuri Shop > W-82/3 Upper Ground'), 'Mayapuri Shop > W-82/3 First Floor');
assert.equal(locationText('Mayapuri Shop > W-82/3 Upper Ground'), 'Mayapuri Shop → W-82/3 First Floor');
assert.equal(locationText('Mayapuri Shop > W-82/2 > On Big Almirah'), 'Mayapuri Shop → W-82/2 → On Big Almirah');
const old = parseLocationsSheet([['Supplier', 'Item', 'Part No', 'Location', 'Quantity'], ['Arjun', 'Silencer', '', 'Mayapuri Shop → W-82/3 Upper Ground', 4]]);
assert.equal(old.rows[0].location, 'Mayapuri Shop > W-82/3 First Floor');
assert.ok(hids({ location: 'Mayapuri Shop > W-82/3 First Floor' }) !== undefined);
const legacyHist = [{ id: 9, type: 'IN', by: 'u', supplier: 'A', itemId: 'i', itemName: 'X', location: 'Mayapuri Shop > W-82/3 Upper Ground' }];
assert.equal(applyHistoryFilters(legacyHist, { location: 'Mayapuri Shop > W-82/3 First Floor' }).length, 1);
assert.equal(validateLocMove({ unit: 'pair', qty: 5, bySupplier: { A: 5 } }, [], { type: 'IN', qty: 1, supplier: 'A', location: 'Mayapuri Shop > W-82/3 Upper Ground' }), '');
assert.ok(validateLocMove({ unit: 'pair', qty: 5, bySupplier: {} }, [], { type: 'IN', qty: 1.5, supplier: '' }));
assert.equal(normalizeUnit('Pairs'), 'pair');
assert.equal(normalizeUnit('Packets'), 'pkt');
assert.equal(normalizeUnit('Rolls'), 'roll');
assert.equal(normalizeUnit('Kits'), 'kit');
assert.ok(validateLocMove({ unit: 'kit', qty: 5, bySupplier: {} }, [], { type: 'IN', qty: 0.5, supplier: '' }));
assert.ok(validateLocMove({ unit: 'roll', qty: 5, bySupplier: {} }, [], { type: 'IN', qty: 0.5, supplier: '' }));
assert.equal(validateLocMove({ unit: 'pkt', qty: 5, bySupplier: {} }, [], { type: 'IN', qty: 2, supplier: '' }), '');

// 11) keyword search
const begun = ['Begun 030 4R Menon 4CYL N/M', 'Begun 030 4R Menon 4CYL O/M', 'Begun Std 4R Menon 4CYL N/M', 'Begun Std 4R Menon 4CYL O/M', 'Coupling Set 14 No.', 'RB-66 Brush'].map((name, i) => ({ id: 'b' + i, name, partNo: '', brand: '', model: '' }));
const found = (q) => searchItems(begun, q).map((i) => i.name);
assert.deepEqual(found('begun 4R Menon O/M'), ['Begun 030 4R Menon 4CYL O/M', 'Begun Std 4R Menon 4CYL O/M']);
assert.deepEqual(found('begun 4R menon n/m'), ['Begun 030 4R Menon 4CYL N/M', 'Begun Std 4R Menon 4CYL N/M']);
assert.equal(found('begun').length, 4);
assert.deepEqual(found('std menon'), ['Begun Std 4R Menon 4CYL N/M', 'Begun Std 4R Menon 4CYL O/M']);
assert.equal(found('rb66')[0], 'RB-66 Brush');
assert.equal(found('rb-66')[0], 'RB-66 Brush');
assert.equal(found('4 cyl').length, 4);
assert.equal(found('coupling 14').length, 1);
assert.equal(found('o').length, 0 + found('o').length); // typing one letter does not crash
console.log('LOCATION SELF-TESTS PASSED');
