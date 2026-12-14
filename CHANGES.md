# Changes: add location and change supplier from the item card

**Publish the updated `firestore.rules`** (new history type REASSIGN).

* **+ Location** button on every expanded item under a supplier: pick a location from the list and it is added with 0 quantity (then use IN or Move). No need to open Edit supplier.
* **Change supplier** button: for an item put under the wrong supplier. Choose the right supplier and ALL of the wrong supplier's stock of that item (every location) moves to it, as ONE history entry ("SUPPLIER"). The item's total stock does not change. Owner and members. Not offered when the chosen supplier already has that item (use IN / OUT / Move there) or when the wrong supplier holds no stock of it (then use the trash icon and Edit supplier).

# Changes: 3 more locations

**Publish the updated `firestore.rules`.**

* W-82/2 → Wooden Chester (3 Drawers + 1 Cabinet)
* W-82/3 → Black Wooden Chester (4 Drawers)
* W-82/4 → Wooden Wall Mounted Storage Cabinet (Near Electricity Meter)
* The rules now allow a location name up to 120 characters on history entries (the last name is longer than 80).

# Changes: drag to arrange

* **Arrange item order** now works by dragging: press the ⠿ handle of an item and move it up or down (finger or mouse). The list scrolls by itself near the top and bottom edges. Keyboard: focus the handle and use the up/down arrow keys. No rules change needed.

# Changes: edit / remove / arrange items inside a supplier

**Publish the updated `firestore.rules`** (new `itemOrder` field on suppliers, owner only).

* **Edit an item from the supplier list**: open an item under a supplier and tap the pencil. The same item form opens (rename, unit, part no., brand...). Owner and members; quantities still change only with IN / OUT.
* **Remove an item from a supplier**: trash icon next to the pencil. It asks to confirm; if the supplier still has quantity of it, it is blocked with "This item cannot be removed because its quantity is not zero...". Removing only unlinks the item from that supplier; the item stays in Stock (deleting an item is still in More, owner only).
* **Arrange item order** (owner only): "Arrange item order" button inside an expanded supplier. Move items with ▲ ▼ or Top, then Save order. Everyone sees that order; items added later appear at the end. Members cannot change it.

# Changes: unit kit

**Publish the updated `firestore.rules`.** New unit **kit** (whole numbers only; import understands kits).

# Changes: units pkt and roll

**Publish the updated `firestore.rules`.** New units **pkt** and **roll** in the unit drop-down (whole numbers only). Import also understands packet(s)/pack(s) and rolls.

# Changes: locations, members can edit items, smarter search

**Publish the updated `firestore.rules`.**

* **2 new locations** under W-82/2: Small Counter – Bottom Shelf, Front Computer Counter – Bottom Shelf.
* **+ button** no longer hides the last items: the list now scrolls far enough to clear it.
* **Members can edit stock items** (name, part no., brand, model, unit, alert level). Quantities still change only with IN / OUT; changing supplier links and deleting items stay owner-only.
* **Unit** now sits directly under Item name in the item form.
* **Search (Stock, Suppliers, History)**: a word like "O/M" must match as "O/M" (it no longer finds "N/M"); very short words ("4", "4r") match only at the start of a word; part numbers still match without dashes ("rb66" finds "RB-66"); closest names are listed first.

# Changes: pair unit, new locations, renamed location

**Publish the updated `firestore.rules`.**

* **Unit "pair"** added to the unit drop-down (whole numbers only, like pcs / set / box).
* **3 new locations**: Mayapuri Shop → W-82/2 → In Small Almirah, On Small Almirah, On Big Almirah.
* **Renamed**: Mayapuri Shop → W-82/3 → Upper Ground is now **Mayapuri Shop → W-82/3 → First Floor**. Existing stock rows and old history entries still hold the old text in the database, but the app shows (and filters, backs up and restores) them under the new name, and the rules treat both names as the same place. Nothing needs migrating and no quantity changes.

# Changes: 15-day backup, Delete history scrolling, delete a date

**Publish the updated `firestore.rules`** (copies now stay 15 days before they may be removed).

* **Automatic backup is now 15 days** (was 10): History → "Last 15 days backup". Same rules as before: owner only, no edit or delete, independent of the normal History.
* **Delete history on mobile**: the pop-up cards were being squeezed instead of scrolling, so the Delete button was cut off. The pop-up now scrolls.
* **Delete a whole date**: owner-only trash icon on each date card in the History tab. It asks twice and then deletes every entry of that date (also entries not loaded on screen). Stock, items and suppliers are untouched, and the 15-day backup keeps its own copy.

# Changes: remove-item guard, one rename entry, date cards, 10-day backup

**Publish the updated `firestore.rules` FIRST** (new RENAME history type and the new `historyBackup` collection).

* **Remove item from supplier** (Edit supplier): always asks to confirm. If the item still has quantity for that supplier, it is blocked with: "This item cannot be removed because its quantity is not zero. Please clear the entire item quantity for this supplier before removing it." Removing a location with quantity is blocked the same way.
* **Rename supplier = ONE history entry** (type RENAMED: old name → new name, number of items), instead of one per item. Older duplicate entries stay as they are (history is never edited); the owner can remove them with Delete history.
* **History tab**: one card per date; tap a date to open its entries. When a filter or search is active the dates open automatically. The Member filter lists only people who have entries.
* **Last 10 days backup** (owner only, History tab): date cards for the last 10 days. Every history entry is copied to a separate `historyBackup` collection in the same save. The app has no delete/edit for it; the rules refuse edits, and refuse deletes of anything newer than 10 days. The owner's app removes copies older than 10 days by itself and, the first time, copies the last 10 days of existing history. Deleting from the normal History does not touch it.
* Import now saves 150 items per batch (each item writes 3 documents now).

# Changes: confirm box, owner in History member filter

* The IN/OUT confirmation no longer shows the "At this location" line.
* **History → Filters → Member** always lists the owner (marked "Owner") and every member. The owner's own entries are recorded exactly like members' (same user id and name), so filtering by the owner finds them.

# Changes: search view, IN/OUT confirmation, restore fix

* **Suppliers search**: items now always start collapsed (item name + quantity), in search results too. Before, some opened by themselves depending on when they appeared.
* **IN / OUT confirmation** (Suppliers tab): a pop-up shows supplier, item (with part/brand/model), location, Old Supplier Stock, the IN/OUT quantity, New Supplier Stock and the quantity at that location. Nothing is saved until you confirm.
* **Restore fix**: the backup's "Unassigned" column was being read as a supplier named "Unassigned" (so restored stock got attached to a wrong supplier and the real supplier-location links did not rebuild). It is now ignored. The restore step was also moved into `src/lib/restoreRun.js` and tested end to end for: empty app, deleted supplier, missing locations only, deleted item, and running twice (changes nothing). The result message now lists why a location entry was skipped.

# Changes: restore reconnects suppliers, Delete moved to More, supplier rename

**Publish the updated `firestore.rules`.**

* **Restore fix**: when a supplier was deleted, its items stayed but lost the link, so a restore brought back the supplier with 0 items. Restore now reconnects existing items to the supplier (using the supplier quantities in the backup, limited to stock no supplier holds today) and then places the location quantities. Item totals never change. Run Restore again with your backup file to repair the supplier you deleted.
* **Delete supplier / Delete stock item** are now in **More → Delete supplier or stock** (owner only), and each asks **twice**. The delete icons are removed from the Suppliers tab and the stock item pop-up.
* **Supplier rename**: the owner can now change a supplier's name. It is updated on all its items and locations (quantities unchanged); old History entries keep the old name. Members can still edit address, description and items, but not the name.

# Changes: pop-up icons, history card box

* **History card**: the quantity line is now the same yellow box as the supplier item view (Last change ... at location / Old Supplier Stock ... → now ...). Old entries without supplier quantities say "Old Total Stock".
* **Save icon at the top** (next to the cross) for Edit/Add supplier, Edit item and Add item; the big bottom buttons are removed.
* **Edit and Delete icons** at the top of the stock item pop-up (owner only), like suppliers.
* **Edit supplier**: an item you add goes to the top of the list.

# Changes: History cards, Delete history, Backup & Restore

**Publish the updated `firestore.rules`** (history entries can now carry the supplier's quantity before / after).

* **History card**: item, supplier, "Supplier stock: old ± qty = new", location, member - date and time. New entries store the supplier's before / after quantity; older entries show the item's total instead ("Total stock"). The footer sentence is removed.
* **Delete history** moved to the History tab (owner only), default range Last day (24 hours), confirmation by a warning popup instead of typing. Removed from More.
* **Backup / Restore** replace Import / Export: one full backup file (stock, suppliers, locations) named Mayapuri_Stock_Backup-<date>. Restore only adds what is missing and never changes existing data. Supplier prices and the blank template are gone from the screens. File-type words (CSV / Excel) are removed from the screens.
* **Suppliers**: quantity box starts at 0 and resets to 0 after each IN / OUT; the item shows "Old Supplier Stock" for the last change.

# Changes: Suppliers tab on mobile

* The app opens on the **Suppliers** tab.
* Items under a supplier are collapsed: **item name + quantity only**. Tap an item to see locations and IN / OUT / Move; tap its name to collapse. When you search for an item, the matching items open automatically.
* **Edit** and **Delete** (owner) icons now sit in the supplier's header, next to its name, and appear when the supplier is expanded.

# Changes: tab order

* Bottom tabs are now Suppliers, Stock, History, More. The app still opens on Stock.

# Changes: "Staff" is now "Member" in the app

* All screen text, the invite page and the docs say **Member** instead of Staff. Internally the saved role value stays `staff` (database, rules, existing users), so nobody loses access and no migration is needed.
* **Access check**: only invited members (and the owner) see the app. Anyone else gets the "No access" page. If a member is removed while the app is open, they are sent to "No access" instead of keeping the old screen.
* No rules change needed.

# Changes: staff login fixes

* **Stuck on "Starting…"**: the profile listener now also hears the server's confirmation when the phone's cache says "no profile yet" (`includeMetadataChanges`), retries the profile creation once, and a listener error shows the "No access" screen with the reason instead of loading forever. If loading takes over 12 seconds, a *Try again* / *Sign out* screen appears.
* **Flicker between "No access" and Home**: once a profile exists it always wins over an earlier "denied" state.
* No rules change needed.

# Changes: Purge history can delete everything

* **More → Purge old history**: new tick box **"Also delete each item's latest history entry"** (off by default) and a new range **"All history"**. With the box ticked nothing in the chosen range is kept. Stock, items and suppliers are never touched; stock changes keep working afterwards. No rules change needed (the owner could already delete any history entry).

# Changes: History filters + staff access to Suppliers

**Publish the updated `firestore.rules`.**

* **History → Filters**: staff member, supplier, item, location (also matches where a move went), date (today / 7 / 30 days / custom range) plus the existing action buttons (IN / OUT / Moved) and search. All filters work together. The date range is applied by the server, so it reaches older entries. History records are never changed.
* **Staff can use the Suppliers tab**: view and search, set/view locations and quantities, IN / OUT / Move, add and edit suppliers, change supplier-item-location links (staff can remove only empty, 0-quantity links). Staff still cannot delete suppliers, items or history, cannot purge history, and cannot change owner/admin settings (all enforced in `firestore.rules`). Prices stay owner-only.

# Changes: Locations (Supplier → Item → Location → Quantity)

**Publish the updated `firestore.rules` BEFORE (or together with) deploying the app.** No data migration is needed.

* **New collection `locStock`**: one small document per Supplier + Item + Location holding its quantity. Location is never stored on the item. Items keep their total `qty` and `bySupplier` exactly as before, so all existing data works unchanged. Stock a supplier already holds with no location shows as **"No location set"** until it is given a location (Suppliers tab → *Set location*, owner only).
* **Locations**: the 8 predefined Godown / Mayapuri Shop locations (`src/lib/locations.js`, same list in `firestore.rules`).
* **Suppliers tab** (`src/screens/Suppliers.jsx`): Item → Location → Quantity → IN / OUT (− / + or typed quantity) per row; each row updates only its own Supplier + Item + Location quantity and writes a History entry. *Add price* and *Compare by item* removed. Every item shows **Supplier Stock** and **Total Item Stock**. Search matches supplier name or item name.
* **Add / edit supplier**: name required; address and description optional; pick existing items, each with one or more locations. Quantities are added with IN / OUT so History explains them. The supplier name is still read-only when editing.
* **Move** (new history type "MOVED"): move quantity between locations; total stock does not change.
* **Stock tab**: IN can store at a location when a supplier is chosen; OUT "Taken from" lists supplier + location. "Any / not sure" only takes stock that is not tied to a location. New item form has an optional location for opening stock.
* Deleting an item or supplier also removes its location rows (item totals are kept for suppliers, as before). History CSV has a new last column, Location.
* Old prices data, price import/export and the Prices collection are untouched (only the Suppliers-tab screens were removed).
* `npm test` also runs `scripts/locstock-selftest.mjs`.

# Changes in the latest update

* **Owner/Staff switching fixed** (`src/auth.jsx`, `src/lib/owner.js`, `vite.config.js`): the Owner view is decided from the verified sign-in email compared with `OWNER_EMAIL` (read at build time), not from a saved database record, so it cannot flip. The owner is never saved as "staff" any more, and an old wrong record is repaired automatically.
* **Purge history by date range** (`src/screens/PurgeHistory.jsx`, `src/db.js`, `firestore.rules`): Last day / 7 days / 30 days, older than 60 d / 90 d / 6 m / 1 y, or a custom date range. Only history entries inside the range are deleted; items, suppliers, prices and each item's latest history entry are kept. **Publish the updated `firestore.rules`** (the old 30-day minimum was removed).
* **Suppliers tab**: stock items per supplier use a fixed two-line row (name, part no.) with the quantity in its own column.
* **Staff invite email**: Gmail App Password support (spaces/quotes removed, clearer errors, timeouts); `SMTP_USER` falls back to `OWNER_EMAIL`. New **Copy App URL** button in More -> Members & invites.
* `package-lock.json` re-synced (it was missing `nodemailer`).

# Changes in this update

## 1. Purge old history (owner only)
* New screen: **More → Purge old history** (`src/screens/PurgeHistory.jsx`, helpers in `src/db.js`).
* Deletes only documents in the `movements` (history) collection. `items`, `suppliers`, `prices` are never queried for deletion.
* Safety: only entries older than 60 days / 90 days / 6 months / 1 year; you must type PURGE; confirmation dialog; each item's latest history entry is always kept; optional CSV backup button; at most ~5,000 deletions per run (free-plan daily limits).
* Server-side enforcement (`firestore.rules`): only the owner may delete a movement, and only if it is older than 30 days. Staff cannot, even by calling Firestore directly.

## 2. Suppliers
* **Count fixed:** the number now counts stock items whose per-supplier breakdown (`bySupplier`) contains that supplier (matching ignores case/spacing). Before, it counted price-list rows, so suppliers with no saved prices showed 0. The opened card now lists those items and quantities.
* Suppliers that only appear on stock items (no supplier record, no prices) now show up too.
* **Delete supplier** (owner): confirmation dialog stating how many items and prices are affected. Stock items and quantities are kept; the supplier name is removed from those items (quantity shows as "Other") with one EDIT history entry per item; the supplier's saved prices and the supplier record are deleted. Old history entries are untouched. Safe to retry if interrupted.
* `firestore.rules`: an owner EDIT may now remove entries from an item's `bySupplier` (never add or change one; quantity must stay equal).

## 3. Staff invitation email
* Root cause: "Send invite" only wrote an `invites` document; there was no code that sent an email.
* New Vercel function `api/send-invite.js` (+ `api/_invite.js`): verifies the caller's Firebase login is the owner, then emails the staff member the app link (SMTP via `nodemailer`). Link = `APP_URL`, else Vercel production domain, else the request origin.
* Staff screen: sends after saving the invite, shows the link if mail fails (invite still works), **Resend** button on pending invites.
* `vercel.json`: SPA rewrite no longer captures `/api/*`. `vite.config.js`: service worker never serves the app shell for `/api/*`.
* `package.json`: added `nodemailer`. `npm test` now also runs `scripts/invite-selftest.mjs`.
