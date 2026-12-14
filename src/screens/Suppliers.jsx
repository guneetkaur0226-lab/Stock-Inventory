import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { useData } from '../store.jsx';
import { addSupplierLocation, editItem, moveStock, reassignItemSupplier, recordStock, removeSupplierItem, renameSupplier, saveItemOrder, saveSupplier, validateMove } from '../db.js';
import ItemForm from './ItemForm.jsx';
import { fmtNum } from '../lib/format.js';
import { INTEGER_UNITS, clean, parseNumber, slug } from '../lib/text.js';
import { makeHaystack, matchesQuery, searchItems } from '../lib/search.js';
import { locationText } from '../lib/locations.js';
import { groupByItem, isAssociated, placeText, rowsForSupplier, supplierItemView, supplierKey } from '../lib/stockLoc.js';
import LocationSelect from '../components/LocationSelect.jsx';
import { Empty, Field, Icon, Sheet, Spinner, SuggestInput, useConfirm, useToast } from '../components/ui.jsx';

const userOf = (auth) => ({ uid: auth.fbUser.uid, name: auth.name, email: auth.fbUser.email });
const NOT_ZERO = 'This item cannot be removed because its quantity is not zero. Please clear the entire item quantity for this supplier before removing it.';
const partLine = (i) => [i.partNo, i.brand, i.model].filter(Boolean).join(' · ') || 'No part no. / brand / model';

export default function Suppliers() {
  const auth = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { suppliers, items, itemsReady, locStock } = useData();
  const [q, setQ] = useState('');
  const [editingItem, setEditingItem] = useState(null); // item opened for editing from a supplier's list
  const [locSheet, setLocSheet] = useState(null); // { item, view, supplier }: add a location to a supplier's item
  const [swapSheet, setSwapSheet] = useState(null); // { item, view, supplier }: change the supplier of an item
  const [arranging, setArranging] = useState(''); // supplier whose item order the owner is arranging
  const dq = useDeferredValue(q);
  const [open, setOpen] = useState({});
  const [supForm, setSupForm] = useState(null); // {} = new supplier, {name,...} = edit
  const [shown, setShown] = useState(30);

  const rowsByItem = useMemo(() => groupByItem(locStock), [locStock]);

  const supplierNames = useMemo(() => {
    const m = new Map();
    suppliers.forEach((s) => m.set(slug(s.name), s.name));
    items.forEach((i) => Object.keys(i.bySupplier || {}).forEach((k) => !m.has(slug(k)) && m.set(slug(k), k)));
    locStock.forEach((r) => !m.has(slug(r.supplier)) && m.set(slug(r.supplier), r.supplier));
    return [...m.values()].sort((a, b) => a.localeCompare(b));
  }, [suppliers, items, locStock]);

  const searchOptions = useMemo(() => [...supplierNames, ...new Set(items.map((i) => i.name))], [supplierNames, items]);

  // supplier -> the items it is linked to (it holds stock of them, or has a location chosen for them)
  const cards = useMemo(() => {
    const dirOf = new Map(suppliers.map((s) => [slug(s.name), s]));
    const itemById = new Map(items.map((i) => [i.id, i]));
    const linked = new Map(); // slug(supplier) -> Set(itemId)
    const link = (sup, id) => {
      const k = slug(sup);
      if (!linked.has(k)) linked.set(k, new Set());
      linked.get(k).add(id);
    };
    items.forEach((i) => Object.keys(i.bySupplier || {}).forEach((k) => link(k, i.id)));
    locStock.forEach((r) => itemById.has(r.itemId) && link(r.supplier, r.itemId));

    return supplierNames
      .map((name) => {
        const dir = dirOf.get(slug(name));
        const order = new Map((dir?.itemOrder || []).map((id, i) => [id, i])); // order arranged by the owner
        const all = [...(linked.get(slug(name)) || [])]
          .map((id) => itemById.get(id))
          .sort((a, b) => {
            const oa = order.has(a.id) ? order.get(a.id) : 1e9;
            const ob = order.has(b.id) ? order.get(b.id) : 1e9;
            return oa - ob || a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true });
          })
          .map((item) => ({ item, view: supplierItemView(item, rowsByItem.get(item.id), name) }));
        const supHay = makeHaystack(name, dir?.note, dir?.address);
        const supMatch = !dq.trim() || matchesQuery(supHay, dq);
        // a search can name the supplier, an item, or both ("arjun silencer")
        const list = supMatch ? all : all.filter(({ item }) => matchesQuery(makeHaystack(name, item.name, item.partNo, item.brand, item.model), dq));
        return { name, dir, all, list, visible: supMatch || list.length > 0, byItemOnly: !supMatch && list.length > 0 };
      })
      .filter((s) => s.visible);
  }, [supplierNames, suppliers, items, locStock, rowsByItem, dq]);

  // take one item off this supplier's list (the item and its stock stay in the app)
  async function removeFromSupplier(item, view, supplier) {
    const hasStock = view.supplierStock > 0 || view.lines.some((l) => l.qty > 0);
    if (hasStock) {
      await confirm({ title: 'Cannot remove item', message: NOT_ZERO, okText: 'OK', info: true });
      return;
    }
    const ok = await confirm({
      title: 'Remove item from supplier?',
      message: `Remove “${item.name}” from ${supplier}? The item stays in Stock. You can link it again with Edit supplier.`,
      okText: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await removeSupplierItem({ rowIds: view.lines.filter((l) => l.rowId).map((l) => l.rowId) });
      toast('Item removed from supplier');
    } catch (e) {
      toast(`Not removed: ${e.message}`, 'err');
    }
  }

  return (
    <>
      <div className="searchbar">
        <Icon name="search" />
        <SuggestInput
          id="sup-search"
          type="search"
          value={q}
          onChange={(v) => {
            setQ(v);
            setShown(30);
          }}
          options={searchOptions}
          placeholder="Search supplier or item name…"
          aria-label="Search suppliers and items"
        />
        {q && (
          <button className="icon-btn" onClick={() => setQ('')} aria-label="Clear">
            <Icon name="close" />
          </button>
        )}
      </div>

      {!itemsReady ? (
        <Spinner label="Loading suppliers…" />
      ) : cards.length === 0 ? (
        <Empty icon="tag" title="No suppliers found">
          {dq.trim() ? 'Try fewer words. You can search by supplier name or item name.' : 'Tap the + button to add a supplier.'}
        </Empty>
      ) : (
        <ul className="list">
          {cards.slice(0, shown).map((s) => {
            const isOpen = open[s.name] ?? (dq.trim() !== '' && cards.length <= 4);
            const sub = [s.dir?.address, s.dir?.note].filter(Boolean).join(' · ') || 'No address or description';
            return (
              <li key={s.name} className="card">
                <div className="card-head-row">
                  <button className="card-head" onClick={() => setOpen((o) => ({ ...o, [s.name]: !isOpen }))} aria-expanded={isOpen}>
                    <div className="sup-head-main">
                      <div className="item-name">{s.name}</div>
                      <div className="item-sub">{sub}</div>
                    </div>
                    <span className="count">
                      {s.byItemOnly ? `${s.list.length} of ${s.all.length}` : s.all.length} item{s.all.length === 1 ? '' : 's'}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="head-actions">
                      <button
                        className="icon-btn"
                        onClick={() => setSupForm({ ...(s.dir || {}), id: s.dir?.id || slug(s.name), name: s.name })}
                        aria-label={`Edit supplier ${s.name}`}
                      >
                        <Icon name="edit" size={20} />
                      </button>
                    </div>
                  )}
                </div>
                {isOpen && (
                  <div className="card-body">
                    {s.list.length === 0 && <p className="muted">No items linked to this supplier yet. Use “Edit supplier” to choose items and locations.</p>}
                    {auth.isOwner && s.all.length > 1 && !dq.trim() && arranging !== s.name && (
                      <button className="btn sm" onClick={() => setArranging(s.name)}>
                        Arrange item order
                      </button>
                    )}
                    {arranging === s.name ? (
                      <ArrangeList
                        items={s.all.map((x) => x.item)}
                        onCancel={() => setArranging('')}
                        onSave={async (ids) => {
                          try {
                            await saveItemOrder({ id: s.dir?.id || slug(s.name), name: s.name, note: s.dir?.note || '', address: s.dir?.address || '', itemOrder: ids });
                            toast('Item order saved');
                            setArranging('');
                          } catch (e) {
                            toast(`Not saved: ${e.message}`, 'err');
                          }
                        }}
                      />
                    ) : (
                      s.list.slice(0, 60).map(({ item, view }) => (
                        <SupplierItem
                          key={item.id}
                          item={item}
                          view={view}
                          supplier={s.name}
                          itemRows={rowsByItem.get(item.id) || []}
                          supplierInfo={[s.dir?.address, s.dir?.note].filter(Boolean).join(' · ')}
                          onEdit={() => setEditingItem(item)}
                          onRemove={() => removeFromSupplier(item, view, s.name)}
                          onAddLocation={() => setLocSheet({ item, view, supplier: s.name })}
                          onChangeSupplier={() => setSwapSheet({ item, view, supplier: s.name })}
                        />
                      ))
                    )}
                    {arranging !== s.name && s.list.length > 60 && <div className="muted tiny">…and {s.list.length - 60} more items. Search to narrow the list.</div>}
                  </div>
                )}
              </li>
            );
          })}
          {cards.length > shown && (
            <li>
              <button className="btn" onClick={() => setShown((n) => n + 30)}>
                Show more
              </button>
            </li>
          )}
        </ul>
      )}

      <button className="fab" onClick={() => setSupForm({})} aria-label="Add supplier">
        <Icon name="plus" size={28} />
      </button>

      {locSheet && <AddLocationSheet {...locSheet} onClose={() => setLocSheet(null)} />}
      {swapSheet && <ChangeSupplierSheet {...swapSheet} supplierNames={supplierNames} rowsByItem={rowsByItem} onClose={() => setSwapSheet(null)} />}
      {editingItem && <EditItemSheet item={items.find((i) => i.id === editingItem.id) || editingItem} onClose={() => setEditingItem(null)} />}
      {supForm && <SupplierForm start={supForm} supplierNames={supplierNames} rowsByItem={rowsByItem} onClose={() => setSupForm(null)} />}
    </>
  );
}

// ------------------------------------------------------------ one item of a supplier
function SupplierItem({ item, view, supplier, itemRows, supplierInfo = '', onEdit, onRemove, onAddLocation, onChangeSupplier }) {
  const [open, setOpen] = useState(false); // always starts collapsed (name + quantity), also in search results
  const [last, setLast] = useState(null); // { type, qty, before, after, place } of the latest IN / OUT here
  if (!open) {
    // collapsed: item name and this supplier's quantity only; tap to see locations and IN / OUT
    return (
      <button type="button" className="si si-row" onClick={() => setOpen(true)} aria-expanded="false">
        <span className="si-name">{item.name}</span>
        <span className="si-rowqty">
          <b>{fmtNum(view.supplierStock)}</b> <span>{item.unit}</span>
        </span>
      </button>
    );
  }
  return (
    <div className="si">
      <div className="si-head">
        <div className="si-titlerow">
          <button type="button" className="si-title" onClick={() => setOpen(false)} aria-expanded="true" aria-label={`Collapse ${item.name}`}>
            <span className="si-name">{item.name}</span>
            <span className="si-chev" aria-hidden="true">▴</span>
          </button>
          <div className="head-actions">
            <button type="button" className="icon-btn" onClick={onEdit} aria-label={`Edit ${item.name}`} title="Edit item details">
              <Icon name="edit" size={20} />
            </button>
            <button type="button" className="icon-btn danger" onClick={onRemove} aria-label={`Remove ${item.name} from this supplier`} title="Remove from this supplier">
              <Icon name="trash" size={20} />
            </button>
          </div>
        </div>
        <div className="si-sub">{partLine(item)}</div>
        <div className="si-totals">
          <span className="chip static">
            Supplier Stock: <b>{fmtNum(view.supplierStock)} {item.unit}</b>
          </span>
          <span className="chip static">
            Total Item Stock: <b>{fmtNum(view.totalStock)} {item.unit}</b>
          </span>
        </div>
      </div>
      {last && (
        <div className="si-last" role="status">
          <div>
            Last change: <b>{last.type} {fmtNum(last.qty)} {item.unit}</b> at {last.place}
          </div>
          <div>
            Old Supplier Stock: <b>{fmtNum(last.before)} {item.unit}</b> → now <b>{fmtNum(last.after)} {item.unit}</b>
          </div>
          <button type="button" className="si-last-x" onClick={() => setLast(null)} aria-label="Hide">×</button>
        </div>
      )}
      {view.lines.length === 0 && <div className="muted tiny">No location chosen yet. Use “Edit supplier” to add one.</div>}
      {view.lines.map((line) => (
        <LocationLine key={line.id} item={item} line={line} supplier={view.key || supplier} itemRows={itemRows} supplierStock={view.supplierStock} supplierInfo={supplierInfo} onChanged={setLast} />
      ))}
      <div className="row gap si-more">
        <button type="button" className="btn sm grow" onClick={onAddLocation}>
          <Icon name="plus" size={16} /> Location
        </button>
        <button type="button" className="btn sm grow" onClick={onChangeSupplier}>
          Change supplier
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------- one Supplier + Item + Location row, with IN / OUT
function LocationLine({ item, line, supplier, itemRows, supplierStock, supplierInfo, onChanged }) {
  const auth = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [qtyText, setQtyText] = useState('0');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(false);
  const busyTimer = useRef(null);
  const decimal = !INTEGER_UNITS.includes(item.unit);
  const hasLoc = !!line.location;

  const qty = parseNumber(qtyText);
  const bump = (d) => {
    const cur = Number.isFinite(qty) ? qty : 0;
    setQtyText(String(Math.max(0, Math.round((cur + d) * 1000) / 1000)));
    setErr('');
  };

  async function act(type) {
    if (busy) return;
    const n = Number.isFinite(qty) ? qty : NaN;
    const bad = validateMove(item, type, n, supplier, line.location, itemRows);
    if (bad) return setErr(bad);
    // ask first: show exactly what will be saved
    const r3 = (v) => Math.round(v * 1000) / 1000;
    const newSupplier = r3(type === 'IN' ? supplierStock + n : supplierStock - n);
    const lines = [
      `Supplier: ${supplier}${supplierInfo ? ` (${supplierInfo})` : ''}`,
      `Item: ${item.name}${partLine(item) !== 'No part no. / brand / model' ? ` (${partLine(item)})` : ''}`,
      `Location: ${placeText(line.location)}`,
      '',
      `Old Supplier Stock: ${fmtNum(supplierStock)} ${item.unit}`,
      `${type}: ${type === 'IN' ? '+' : '−'} ${fmtNum(n)} ${item.unit}`,
      `New Supplier Stock: ${fmtNum(newSupplier)} ${item.unit}`,
    ];
    const ok = await confirm({ title: `Confirm stock ${type}`, message: lines.join('\n'), okText: `Yes, ${type}`, danger: type === 'OUT' });
    if (!ok) return;
    try {
      recordStock({ item, type, qty: n, supplier, location: line.location, itemRows, user: userOf(auth) }).catch((e) =>
        toast(
          e.code === 'permission-denied'
            ? `NOT SAVED: ${type} ${n} ${item.unit} of "${item.name}". Stock changed on another phone meanwhile — look at the new quantity and try again.`
            : `NOT SAVED: ${e.message}`,
          'err'
        )
      );
    } catch (e) {
      return setErr(e.message);
    }
    setErr('');
    const afterSupplier = Math.round((type === 'IN' ? supplierStock + n : supplierStock - n) * 1000) / 1000;
    onChanged?.({ type, qty: n, before: supplierStock, after: afterSupplier, place: placeText(line.location) });
    setQtyText('0');
    setBusy(true); // the new quantity arrives a moment later; stops an accidental double tap
    clearTimeout(busyTimer.current);
    busyTimer.current = setTimeout(() => setBusy(false), 800);
    const after = Math.round((type === 'IN' ? line.qty + n : line.qty - n) * 1000) / 1000;
    toast(`${type} ${fmtNum(n)} ${item.unit} saved — ${placeText(line.location)} now ${fmtNum(after)}`);
  }

  const canMove = line.qty > 0;

  return (
    <div className="ll">
      <div className="ll-top">
        <div className={`ll-loc ${hasLoc ? '' : 'none'}`}>{placeText(line.location)}</div>
        <div className="ll-qty">
          <b>{fmtNum(line.qty)}</b> <span>{item.unit}</span>
        </div>
      </div>
      <div className="ll-ctl">
        <div className="ll-step">
          <button type="button" className="step" onClick={() => bump(-1)} aria-label="Decrease quantity">
            <Icon name="minus" size={20} />
          </button>
          <input
            inputMode={decimal ? 'decimal' : 'numeric'}
            value={qtyText}
            onChange={(e) => {
              setQtyText(e.target.value);
              setErr('');
            }}
            onFocus={(e) => e.target.select()}
            aria-label={`Quantity for ${placeText(line.location)}`}
          />
          <button type="button" className="step" onClick={() => bump(1)} aria-label="Increase quantity">
            <Icon name="plus" size={20} />
          </button>
        </div>
        {hasLoc && (
          <button type="button" className="btn in sm" onClick={() => act('IN')} disabled={busy}>
            IN
          </button>
        )}
        <button type="button" className="btn out sm" onClick={() => act('OUT')} disabled={busy || line.qty <= 0}>
          OUT
        </button>
        {canMove && (
          <button type="button" className="btn sm" onClick={() => setMoving(true)}>
            {hasLoc ? 'Move' : 'Set location'}
          </button>
        )}
      </div>
      {err && <div className="err" role="alert">{err}</div>}
      {moving && <MoveSheet item={item} line={line} supplier={supplier} itemRows={itemRows} onClose={() => setMoving(false)} />}
    </div>
  );
}

function MoveSheet({ item, line, supplier, itemRows, onClose }) {
  const auth = useAuth();
  const toast = useToast();
  const [to, setTo] = useState('');
  const [qtyText, setQtyText] = useState(String(line.qty));
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const hasLoc = !!line.location;

  function save() {
    const n = parseNumber(qtyText);
    const qty = Number.isFinite(n) ? n : NaN;
    if (!to) return setErr('Choose the location to move to.');
    try {
      moveStock({ item, supplier, from: line.location, to, qty, itemRows, note, user: userOf(auth) }).catch((e) =>
        toast(
          e.code === 'permission-denied'
            ? `NOT SAVED: move of "${item.name}". Stock changed on another phone meanwhile — try again.`
            : `NOT SAVED: ${e.message}`,
          'err'
        )
      );
    } catch (e) {
      return setErr(e.message);
    }
    toast(`Moved ${fmtNum(qty)} ${item.unit} to ${locationText(to)}`);
    onClose();
  }

  return (
    <Sheet title={hasLoc ? 'Move stock' : 'Set location'} onClose={onClose}>
      <div className="form">
        <div className="si-move-info">
          <b>{item.name}</b>
          <div className="muted tiny">
            {supplier} · {placeText(line.location)} · {fmtNum(line.qty)} {item.unit}
          </div>
        </div>
        <Field label="Move to" htmlFor="mv-to" error={err && !to ? err : ''}>
          <LocationSelect id="mv-to" value={to} onChange={(v) => { setTo(v); setErr(''); }} blank="Choose a location…" exclude={line.location} />
        </Field>
        <Field label={`Quantity (${item.unit})`} htmlFor="mv-qty" error={err && to ? err : ''}>
          <input id="mv-qty" inputMode="decimal" value={qtyText} onChange={(e) => { setQtyText(e.target.value); setErr(''); }} onFocus={(e) => e.target.select()} />
        </Field>
        <Field label="Note (optional)" htmlFor="mv-note">
          <input id="mv-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </Field>
        <p className="hint">The item’s total stock does not change. This is saved in History as “Moved”.</p>
        <button className="btn primary big" type="button" onClick={save}>
          {hasLoc ? 'Move stock' : 'Save location'}
        </button>
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------- add / edit supplier (owner)
function SupplierForm({ start, supplierNames, rowsByItem, onClose }) {
  const auth = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { items, locStock, online } = useData();
  const editing = !!start.name;
  const [name, setName] = useState(start.name || '');
  const [address, setAddress] = useState(start.address || '');
  const [note, setNote] = useState(start.note || '');
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [pickQ, setPickQ] = useState('');

  // picked: [{ itemId, entries: [{ key, rowId|null, location, qty }] }]
  const [picked, setPicked] = useState(() => {
    const out = [];
    for (const item of items) {
      const mine = start.name ? rowsForSupplier(rowsByItem.get(item.id), start.name) : [];
      const legacy = start.name && Object.keys(item.bySupplier || {}).some((k) => slug(k) === slug(start.name));
      if (!mine.length && !legacy) continue;
      out.push({ itemId: item.id, entries: mine.map((r) => ({ key: r.id, rowId: r.id, location: r.location, qty: Number(r.qty) || 0 })) });
    }
    return out.sort((a, b) => items.find((i) => i.id === a.itemId).name.localeCompare(items.find((i) => i.id === b.itemId).name));
  });
  const [removedRows, setRemovedRows] = useState([]);
  const keyN = useRef(0);
  const itemOf = (id) => items.find((i) => i.id === id);

  const suggestions = useMemo(() => {
    const taken = new Set(picked.map((p) => p.itemId));
    return searchItems(items.filter((i) => !taken.has(i.id)), pickQ).slice(0, 8);
  }, [items, picked, pickQ]);

  const addItem = (item) => {
    // newly added items go to the TOP so a long list needs no scrolling
    setPicked((p) => [{ itemId: item.id, entries: [{ key: `n${keyN.current++}`, rowId: null, location: '', qty: 0 }] }, ...p]);
    setPickQ('');
  };
  const setEntry = (itemId, key, patch) =>
    setPicked((p) => p.map((x) => (x.itemId === itemId ? { ...x, entries: x.entries.map((e) => (e.key === key ? { ...e, ...patch } : e)) } : x)));
  const addEntry = (itemId) =>
    setPicked((p) => p.map((x) => (x.itemId === itemId ? { ...x, entries: [...x.entries, { key: `n${keyN.current++}`, rowId: null, location: '', qty: 0 }] } : x)));
  const dropEntry = (itemId, e) => {
    if (e.rowId) setRemovedRows((r) => [...r, e.rowId]);
    setPicked((p) => p.map((x) => (x.itemId === itemId ? { ...x, entries: x.entries.filter((y) => y.key !== e.key) } : x)));
  };
  const dropItem = (p) => {
    p.entries.forEach((e) => e.rowId && setRemovedRows((r) => [...r, e.rowId]));
    setPicked((list) => list.filter((x) => x.itemId !== p.itemId));
  };
  // stock this supplier already holds for the item, with no location yet (kept as it is)
  const legacyQty = (p) => {
    const it = itemOf(p.itemId);
    return Number((it.bySupplier || {})[supplierKey(it, name)]) || 0;
  };
  // an item can only be taken off the supplier when none of its quantities would be lost
  const itemLocked = (p) => p.entries.some((e) => e.qty > 0) || legacyQty(p) > 0;
  async function askRemoveItem(p) {
    if (itemLocked(p)) {
      await confirm({ title: 'Cannot remove item', message: NOT_ZERO, okText: 'OK', info: true });
      return;
    }
    const ok = await confirm({
      title: 'Remove item?',
      message: `Remove “${itemOf(p.itemId).name}” from this supplier? You can add it again later. (Applies when you save.)`,
      okText: 'Remove',
      danger: true,
    });
    if (ok) dropItem(p);
  }
  async function askRemoveLocation(p, en) {
    if (en.qty > 0) {
      await confirm({
        title: 'Cannot remove location',
        message: 'This location cannot be removed because its quantity is not zero. Please clear the entire quantity at this location for this supplier before removing it.',
        okText: 'OK',
        info: true,
      });
      return;
    }
    dropEntry(p.itemId, en);
  }

  async function submit() {
    const e = {};
    const nm = clean(name, 200);
    if (!nm) e.name = 'Please type the supplier name.';
    else if (nm.length > 80) e.name = 'Supplier name can be at most 80 characters.';
    else if (supplierNames.some((s) => slug(s) === slug(nm) && (!editing || slug(s) !== slug(start.name)))) e.name = 'A supplier with this name already exists.';
    if (clean(address).length > 300) e.address = 'Address can be at most 300 characters.';
    if (clean(note).length > 500) e.note = 'Description can be at most 500 characters.';
    for (const p of picked) {
      const locs = p.entries.map((x) => x.location);
      if (locs.some((l) => !l)) e.items = `Choose a location for every row of “${itemOf(p.itemId).name}”, or remove the row.`;
      else if (new Set(locs).size !== locs.length) e.items = `“${itemOf(p.itemId).name}” has the same location twice.`;
      else if (!locs.length && !legacyQty(p)) e.items = `Add at least one location for “${itemOf(p.itemId).name}”, or remove the item.`;
      if (e.items) break;
    }
    setErrs(e);
    if (Object.keys(e).length) return;

    const addSlots = [];
    for (const p of picked) {
      const it = itemOf(p.itemId);
      const sup = supplierKey(it, nm);
      p.entries.filter((x) => !x.rowId).forEach((x) => addSlots.push({ supplier: sup, itemId: p.itemId, location: x.location }));
    }
    const renamed = editing && auth.isOwner && nm !== start.name;
    if (renamed) {
      if (!online) return toast('You are offline. Connect to the internet to rename a supplier.', 'err');
      const n = items.filter((i) => Object.keys(i.bySupplier || {}).some((k) => slug(k) === slug(start.name))).length;
      const ok = await confirm({
        title: `Rename “${start.name}”?`,
        message: `The name will change to “${nm}” on ${n} item${n === 1 ? '' : 's'} and all its locations. Stock quantities do not change. Old History entries keep the old name.`,
        okText: 'Rename',
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      if (renamed) {
        await renameSupplier({ oldName: start.name, newName: nm, docIds: start.id ? [start.id] : [], items, locRows: locStock, user: userOf(auth) });
      }
      await saveSupplier({ id: renamed ? slug(nm) : start.id, name: nm, note, address, itemOrder: start.itemOrder, addSlots, removeSlotIds: removedRows, user: userOf(auth) });
      toast('Supplier saved');
      onClose();
    } catch (err) {
      toast(`Could not save: ${err.message}`, 'err');
    }
    setBusy(false);
  }

  return (
    <Sheet
      title={editing ? 'Edit supplier' : 'Add supplier'}
      onClose={onClose}
      tall
      actions={
        <button type="submit" form="supplier-form" className="icon-btn save" disabled={busy} aria-label="Save supplier" title="Save supplier">
          <Icon name="check" size={24} />
        </button>
      }
    >
      <form id="supplier-form" className="form" onSubmit={(ev) => { ev.preventDefault(); submit(); }}>
        <Field
          label="Supplier name *"
          error={errs.name}
          hint={editing ? (auth.isOwner ? 'Changing the name updates it on all of this supplier’s items.' : 'Only the owner can rename a supplier.') : undefined}
          htmlFor="s-name"
        >
          <input id="s-name" value={name} onChange={(ev) => setName(ev.target.value)} readOnly={editing && !auth.isOwner} maxLength={100} autoFocus={!editing} />
        </Field>
        <Field label="Address (optional)" error={errs.address} htmlFor="s-addr">
          <input id="s-addr" value={address} onChange={(ev) => setAddress(ev.target.value)} maxLength={320} />
        </Field>
        <Field label="Description (optional)" error={errs.note} htmlFor="s-note">
          <input id="s-note" value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={520} placeholder="What they supply" />
        </Field>

        <h3 className="sec">Items and locations</h3>
        <Field label="Add an existing item" htmlFor="s-pick" error={errs.items}>
          <input id="s-pick" type="search" value={pickQ} onChange={(ev) => setPickQ(ev.target.value)} placeholder="Type item name or part no.…" autoComplete="off" />
        </Field>
        {pickQ.trim() && (
          <div className="pick-list">
            {suggestions.length === 0 ? (
              <div className="muted tiny">No matching item (or already added).</div>
            ) : (
              suggestions.map((i) => (
                <button key={i.id} type="button" className="pick-row" onClick={() => addItem(i)}>
                  <span className="si-name">{i.name}</span>
                  <span className="si-sub">{partLine(i)}</span>
                </button>
              ))
            )}
          </div>
        )}

        {picked.length === 0 && <p className="hint">No items yet. Search above to add the items this supplier supplies.</p>}
        {picked.map((p) => {
          const it = itemOf(p.itemId);
          const legacyRest = editing ? supplierItemView(it, rowsByItem.get(it.id), name).lines.find((l) => !l.rowId)?.qty || 0 : 0;
          return (
            <div className="si" key={p.itemId}>
              <div className="si-head">
                <div className="si-name">{it.name}</div>
                <div className="si-sub">{partLine(it)}</div>
              </div>
              {legacyRest > 0 && (
                <div className="muted tiny">
                  {fmtNum(legacyRest)} {it.unit} from this supplier has no location yet. After saving, use “Set location” in the list.
                </div>
              )}
              {p.entries.map((en) => (
                <div className="slot" key={en.key}>
                  {en.rowId ? (
                    <div className="slot-loc">
                      {placeText(en.location)} <span className="muted">· {fmtNum(en.qty)} {it.unit}</span>
                    </div>
                  ) : (
                    <LocationSelect value={en.location} onChange={(v) => setEntry(p.itemId, en.key, { location: v })} blank="Choose a location…" aria-label="Location" />
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => askRemoveLocation(p, en)}
                    title="Remove this location"
                    aria-label="Remove location"
                  >
                    <Icon name="close" />
                  </button>
                </div>
              ))}
              <div className="row gap">
                <button type="button" className="btn sm" onClick={() => addEntry(p.itemId)}>
                  <Icon name="plus" size={16} /> Location
                </button>
                <button
                  type="button"
                  className="btn sm danger-o"
                  onClick={() => askRemoveItem(p)}
                  title="Remove item from this supplier"
                >
                  <Icon name="trash" size={16} /> Remove item
                </button>
              </div>
            </div>
          );
        })}
        <p className="hint">Quantities are added with IN / OUT in the supplier’s item list, so History always explains them.</p>

      </form>
    </Sheet>
  );
}

// ------------------------------------------- edit an item (name, unit...) straight from a supplier's list
function EditItemSheet({ item, onClose }) {
  const auth = useAuth();
  const toast = useToast();
  const { items } = useData();
  return (
    <Sheet
      title="Edit item"
      onClose={onClose}
      tall
      actions={
        <button type="submit" form="item-form" className="icon-btn save" aria-label="Save changes" title="Save changes">
          <Icon name="check" size={24} />
        </button>
      }
    >
      <ItemForm
        mode="edit"
        item={item}
        items={items}
        supplierNames={[]}
        onSubmit={(d) => {
          const p = editItem({ item, data: d, user: userOf(auth) });
          if (!p) toast('No changes to save');
          else {
            p.catch((e) => toast(`Not saved: ${e.message}`, 'err'));
            toast('Item updated');
          }
          onClose();
        }}
      />
    </Sheet>
  );
}

// ---------------------------------------------- owner: arrange the order of a supplier's items
// Drag an item by its handle (⠿) up or down. Works with a finger or a mouse; the list scrolls by itself near the edges.
function scrollParent(el) {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return null; // the page itself
}

function ArrangeList({ items, onSave, onCancel }) {
  const [ids, setIds] = useState(() => items.map((i) => i.id));
  const [dragId, setDragId] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef(null);
  const drag = useRef({ id: '', y: 0, timer: null });
  const byId = new Map(items.map((i) => [i.id, i]));

  const putAt = (id, target) =>
    setIds((list) => {
      const from = list.indexOf(id);
      const to = list.indexOf(target);
      if (from < 0 || to < 0 || from === to) return list;
      const next = [...list];
      next.splice(from, 1);
      next.splice(to, 0, id);
      return next;
    });

  // the dragged item takes the place of the row the finger is over
  const hit = () => {
    const d = drag.current;
    if (!d.id || !box.current) return;
    for (const r of box.current.querySelectorAll('[data-arr-id]')) {
      const b = r.getBoundingClientRect();
      if (d.y >= b.top && d.y <= b.bottom) {
        const target = r.getAttribute('data-arr-id');
        if (target !== d.id) putAt(d.id, target);
        break;
      }
    }
  };

  const tick = () => {
    const d = drag.current;
    if (!d.id) return;
    const sp = box.current && scrollParent(box.current);
    const top = sp ? sp.getBoundingClientRect().top : 0;
    const bottom = sp ? sp.getBoundingClientRect().bottom : window.innerHeight;
    const edge = 90;
    let dy = 0;
    if (d.y < top + edge) dy = -Math.ceil((top + edge - d.y) / 6);
    else if (d.y > bottom - edge - 70) dy = Math.ceil((d.y - (bottom - edge - 70)) / 6);
    if (dy) (sp || window).scrollBy(0, Math.max(-24, Math.min(24, dy)));
    hit();
  };

  const stop = () => {
    clearInterval(drag.current.timer);
    drag.current = { id: '', y: 0, timer: null };
    setDragId('');
  };
  useEffect(() => () => clearInterval(drag.current.timer), []);

  const down = (e, id) => {
    e.preventDefault();
    box.current.setPointerCapture(e.pointerId); // keep receiving moves even when the row moves
    drag.current = { id, y: e.clientY, timer: setInterval(tick, 40) };
    setDragId(id);
  };
  const key = (e, id) => {
    const i = ids.indexOf(id);
    if (e.key === 'ArrowUp' && i > 0) putAt(id, ids[i - 1]);
    else if (e.key === 'ArrowDown' && i < ids.length - 1) putAt(id, ids[i + 1]);
    else return;
    e.preventDefault();
  };

  return (
    <>
      <p className="muted tiny">Press and drag the ⠿ handle of an item up or down. Tap Save order when done: everyone sees this order.</p>
      <div
        ref={box}
        className="arr-box"
        onPointerMove={(e) => {
          if (drag.current.id) {
            drag.current.y = e.clientY;
            hit();
          }
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
      >
        {ids.map((id, i) => (
          <div className={`arr-row ${dragId === id ? 'dragging' : ''}`} key={id} data-arr-id={id}>
            <button
              type="button"
              className="arr-handle"
              onPointerDown={(e) => down(e, id)}
              onKeyDown={(e) => key(e, id)}
              aria-label={`Move ${byId.get(id).name}. Drag, or use the up and down arrow keys`}
            >
              ⠿
            </button>
            <div className="si-name">
              {i + 1}. {byId.get(id).name}
            </div>
          </div>
        ))}
      </div>
      <div className="row gap">
        <button type="button" className="btn grow" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className="btn primary grow"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onSave(ids);
            setBusy(false);
          }}
        >
          Save order
        </button>
      </div>
    </>
  );
}

// ------------------------------------- add a location to a supplier's item, right from its card
function AddLocationSheet({ item, view, supplier, onClose }) {
  const auth = useAuth();
  const toast = useToast();
  const [location, setLocation] = useState('');
  const [err, setErr] = useState('');
  const have = view.lines.filter((l) => l.rowId).map((l) => l.location);

  function save(ev) {
    ev.preventDefault();
    if (!location) return setErr('Choose a location.');
    if (have.includes(location)) return setErr('This item is already at that location for this supplier.');
    addSupplierLocation({ item, supplier: view.key || supplier, location, user: userOf(auth) }).catch((e) => toast(`Not saved: ${e.message}`, 'err'));
    toast('Location added. Use IN or Move to put stock there.');
    onClose();
  }

  return (
    <Sheet
      title="Add location"
      onClose={onClose}
      actions={
        <button type="submit" form="add-loc-form" className="icon-btn save" aria-label="Add location" title="Add location">
          <Icon name="check" size={24} />
        </button>
      }
    >
      <form id="add-loc-form" className="form" onSubmit={save}>
        <div className="si-move-info">
          <b>{item.name}</b>
          <div className="muted tiny">{supplier}</div>
        </div>
        <Field label="Location" htmlFor="al-loc" error={err}>
          <LocationSelect id="al-loc" value={location} onChange={(v) => { setLocation(v); setErr(''); }} blank="Choose a location…" exclude={have} />
        </Field>
        <p className="hint">The location is added with 0 quantity. Then use IN, or Move stock from another location.</p>
      </form>
    </Sheet>
  );
}

// ------------------------------- an item was put under the wrong supplier: give it to the right one
function ChangeSupplierSheet({ item, view, supplier, supplierNames, rowsByItem, onClose }) {
  const auth = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [to, setTo] = useState('');
  const [err, setErr] = useState('');
  const itemRows = rowsByItem.get(item.id) || [];
  const options = supplierNames.filter((n) => slug(n) !== slug(supplier) && !isAssociated(item, itemRows, n));
  const noStock = view.supplierStock <= 0;

  async function save(ev) {
    ev.preventDefault();
    if (!to) return setErr('Choose the supplier this item belongs to.');
    const ok = await confirm({
      title: 'Change supplier?',
      message: `Move “${item.name}” from ${supplier} to ${to}?\n\nAll ${fmtNum(view.supplierStock)} ${item.unit} of this item (every location) moves with it. The item's total stock stays ${fmtNum(item.qty)} ${item.unit}. This is saved in History as one entry.`,
      okText: 'Yes, change supplier',
    });
    if (!ok) return;
    try {
      reassignItemSupplier({ item, from: view.key || supplier, to, itemRows, user: userOf(auth) }).catch((e) =>
        toast(e.code === 'permission-denied' ? 'NOT SAVED: stock changed on another phone meanwhile. Try again.' : `NOT SAVED: ${e.message}`, 'err')
      );
    } catch (e) {
      return setErr(e.message);
    }
    toast(`Item moved to ${to}`);
    onClose();
  }

  return (
    <Sheet
      title="Change supplier"
      onClose={onClose}
      actions={
        !noStock && (
          <button type="submit" form="swap-form" className="icon-btn save" aria-label="Change supplier" title="Change supplier">
            <Icon name="check" size={24} />
          </button>
        )
      }
    >
      <form id="swap-form" className="form" onSubmit={save}>
        <div className="si-move-info">
          <b>{item.name}</b>
          <div className="muted tiny">
            Now under {supplier} · {fmtNum(view.supplierStock)} {item.unit}
          </div>
        </div>
        {noStock ? (
          <p className="hint">
            {supplier} has no stock of this item to move. Use the trash icon to remove it from this supplier, then add it to the right supplier with Edit supplier.
          </p>
        ) : (
          <>
            <Field label="Move this item to supplier" htmlFor="cs-to" error={err}>
              <select id="cs-to" value={to} onChange={(e) => { setTo(e.target.value); setErr(''); }}>
                <option value="">Choose a supplier…</option>
                {options.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            <p className="hint">All locations and quantities of this item move to the chosen supplier. Suppliers that already have this item are not listed.</p>
          </>
        )}
      </form>
    </Sheet>
  );
}
