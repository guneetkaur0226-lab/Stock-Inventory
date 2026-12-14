# Test checklist

Use the owner's phone (A) and a staff phone (B). Tick each line.

## 1. Staff entries appear on the owner's phone
- [ ] Staff (B) opens an item → **Stock OUT** 1 → Save. Owner (A) sees the new quantity **within a few seconds** without refreshing.
- [ ] Staff adds a new item "TEST ITEM" with opening stock 10. It appears on A.
- [ ] On A, **History** shows both entries with staff name, date/time, quantity, "left" stock, note.
- [ ] Staff tries OUT larger than stock → red message, cannot save.
- [ ] Item at or below its alert level (or 0) shows orange "Low stock / Out of stock" and appears under **Low / out**.

## 2. Staff are blocked from owner things
- [ ] Member phone has the Suppliers tab (no Delete supplier button, no prices); More has **no Import / Export / Staff** rows; no Edit/Delete in an item.
- [ ] *Server check:* in Firebase console → Firestore → **Rules → Rules playground**, simulate **get** on `/prices/test` signed in as a staff user → **Denied**. (Or: staff signed-in phone never shows prices.)
- [ ] Staff cannot see "History CSV download".

## 3. History cannot be edited
- [ ] No edit/delete button exists anywhere on History.
- [ ] Rules playground: simulate **update** and **delete** on `/movements/anyid` as the **owner** → **Denied**.
- [ ] Owner deletes "TEST ITEM": item disappears, History still shows its entries plus a "DELETED" entry.

## 4. Import
- [ ] More → Import → Stock → `STOCK_MANAGEMENT_MAYAPURI.xlsx` → preview "25 new, 0 skipped, 0 invalid" with 5 supplier columns.
- [ ] Confirm. Items appear. Item "Silencer Mahindra DI" shows 96 pcs, "Arjun: 96".
- [ ] Import the same file again → "0 new, 25 skipped".
- [ ] Import a file with a bad row (blank name, or quantity "abc") → counted as **invalid** with a reason, not imported.
- [ ] Sheet with more than 500 rows → blocked with a clear message.
- [ ] Supplier prices: import a sheet (Supplier, Item, Part No, Rate) → "N new". Change one rate and import again → "1 price changed"; the price list shows "was ₹…". Import again unchanged → all skipped.
- [ ] Download **template** from Import or Export screen.

## 5. Export
- [ ] More → Export → Stock CSV and Excel open in Excel; headings: Name, Part No, Brand, Model, Qty, Unit, Min Stock + one column per supplier.
- [ ] Supplier prices CSV; History CSV (also from the History tab).
- [ ] Import the exported Stock file back → everything "skipped" (already exists).

## 6. Offline
- [ ] Install app. Turn on **Airplane mode**. Open the app: stock list still shows. Record an OUT → header says "Offline · 1 waiting".
- [ ] Turn internet back on → "Synced"; the owner's phone shows the change.

## 7. Staff management
- [ ] Owner invites staff Gmail → staff signs in → works.
- [ ] Owner **Remove** → staff phone shows "No access" / cannot load data.
- [ ] A Gmail that was never invited sees "No access".

## 8. Suppliers (owner)
- [ ] Add price Arjun / Silencer 407 / ₹1,250 and Sanjay / Silencer 407 / ₹1,180.50. **Compare by item** "silencer 407" shows both, cheapest marked **Lowest**.
- [ ] Search supplier "arjun" lists all his items with prices. Typing suggests existing supplier / item names.
- [ ] Edit a price → shows "was ₹…".

## 9. Look and feel
- [ ] More → Appearance: Light / Dark / Auto all readable.
- [ ] Dates look like `19 Oct`, money like `₹1,25,000`.


## 9. Purge old history (owner only)
- [ ] Member phone: More has **no** "Purge old history" row.
- [ ] Owner: More → Purge old history shows total and "older than …" counts; **Delete old history** stays greyed out until you type PURGE.
- [ ] Choosing 60 days with only recent test data shows 0 old entries (nothing can be deleted).
- [ ] After a purge, the Stock tab and every quantity are unchanged; History only lost the old entries; each item still has its latest entry.
- [ ] Rules Playground: delete `movements/<id>` as a staff user → **denied**; as owner on an entry newer than 30 days → **denied**.

## 10. Suppliers: count and delete (owner)
- [ ] A supplier that has stock items shows the right "N items" (not 0) and lists them when opened.
- [ ] **Delete supplier** asks for confirmation naming the number of items and prices.
- [ ] After deleting: the supplier is gone, its stock items still exist with the same quantity (shown as "Other"), its prices are gone, History shows an EDIT line per affected item.

## 11. Invitation email
- [ ] Owner: Members & invites → Send invite → toast says the email was sent; the staff member receives a mail whose button opens the Vercel app address.
- [ ] Pending invite → **Resend** sends it again. Member phone cannot call the function (returns "Only the owner…").

## Locations (Supplier → Item → Location → Quantity)
- [ ] Suppliers → open a supplier that already had stock: its quantity shows under "No location set"; item total unchanged.
- [ ] *Set location* moves part/all of it to e.g. Godown → Ground Floor. Total and Supplier Stock stay the same; History shows "Moved".
- [ ] IN 5 / OUT 2 on a location row changes only that row, Supplier Stock and Total Item Stock; History shows the location.
- [ ] Same item at two locations for one supplier: two separate rows. Same item under two suppliers: Total Item Stock counts both.
- [ ] OUT larger than the row's quantity is refused. Stock tab "Any / not sure" cannot take located stock.
- [ ] Search by supplier name and by item name; searched item shows both quantities.
- [ ] Add supplier: name required; address/description optional; adding a duplicate name is refused.
- [ ] Rules playground: staff update of `/locStock/x` without a matching movement → Denied.

## History filters / staff on Suppliers
- [ ] History → Filters: choose staff + supplier + item + location + custom dates together; only matching entries remain. Clear all filters restores the list.
- [ ] Member: Suppliers tab opens; can add/edit a supplier, set a location, IN / OUT / Move. No Delete supplier button.
- [ ] Member: Rules playground delete of `/suppliers/x`, `/items/x`, `/movements/x` → Denied. Delete of a `/locStock` row with quantity above 0 → Denied.

## Backup, Restore, Delete history, History cards
- [ ] More → Backup → Download full backup → file is named Mayapuri_Stock_Backup-<date>; it has Stock, Suppliers and Locations sheets.
- [ ] More → Restore with that file on an EMPTY test project: items, suppliers and location quantities come back; supplier and total stock match.
- [ ] Restore again on the same data: "Nothing new to restore".
- [ ] History tab (owner): "Delete history" opens; default range is Last day (24 hours); a warning popup asks to confirm (no typing). Members do not see the button.
- [ ] History card order: item, supplier, "Supplier stock: old + qty = new", location, member - date time. Old entries show "Total stock".
- [ ] Suppliers: quantity box starts at 0; after IN / OUT the item shows "Old Supplier Stock".

## Delete / rename / restore repair
- [ ] More → Delete supplier or stock: deleting a supplier or item asks twice; Cancel at either step deletes nothing.
- [ ] Delete a test supplier, then More → Restore with a backup taken before: supplier returns WITH its items and location quantities.
- [ ] Edit supplier (owner): change the name; items and locations show the new name, quantities unchanged. Member sees the name as read-only.

## Search view, IN/OUT confirmation, restore
- [ ] Suppliers → search an item: every supplier shows the item collapsed (name + quantity).
- [ ] Suppliers → IN or OUT: a confirmation shows supplier, item, location, old stock, qty, new stock. Cancel saves nothing.
- [ ] Take a backup, delete a test supplier, Restore: supplier, its items and its location quantities are back; no supplier named "Unassigned" appears.

## Remove item guard, rename entry, date cards, 15-day backup
- [ ] Edit supplier → Remove item with quantity: blocked with the message. With 0 quantity: asks "Remove item?".
- [ ] Rename a supplier with several items: History shows ONE "RENAMED" entry.
- [ ] History: date cards open/close; Member filter shows only people with entries.
- [ ] Owner: History → Last 15 days backup shows date cards for the last 15 days, no delete buttons. Members do not see the button.
- [ ] Do an IN, then delete that entry with Delete history: it disappears from History but is still in the 15-day backup.
- [ ] Rules playground: owner delete of a /historyBackup doc from today → Denied; update → Denied; member read → Denied.

## Pair unit, new locations, rename
- [ ] Add/Edit item: unit list has "pair"; decimals are refused for pair.
- [ ] Location list shows the 3 new W-82/2 locations and "W-82/3 First Floor" (no "Upper Ground").
- [ ] Stock that was at "Upper Ground" now shows at "First Floor"; IN / OUT / Move on it works; old History entries show the new name.

## Locations, member edit, search
- [ ] Search "begun 4R Menon O/M" lists only the O/M items. "rb66" finds RB-66.
- [ ] Member: open a stock item, tap Edit, change the unit/name, save. No Delete shown.
- [ ] Scroll to the end of Stock / Suppliers: the last item's count is not under the + button.

## Items inside a supplier
- [ ] Supplier → open an item → pencil: change the unit, save; the item shows the new unit in Stock too.
- [ ] Trash on an item with quantity: blocked with the message. With 0 quantity: asks to confirm, then it disappears from that supplier only.
- [ ] Owner: Arrange item order → drag the ⠿ handle of items up/down (the list scrolls near the edges) → Save order; reopen: same order. Member: no Arrange button, order is the same as the owner set.

## Add location / change supplier on the item card
- [ ] Suppliers → item → "+ Location": pick one; a row with 0 appears; IN works on it. Already-present locations are not offered.
- [ ] Suppliers → item → "Change supplier": pick the right supplier; confirm. The item disappears from the old supplier and appears under the new one with the same locations and quantities; Total Item Stock unchanged; History shows ONE entry.
