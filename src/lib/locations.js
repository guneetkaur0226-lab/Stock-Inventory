// Where physical stock is kept. The stored value is the full path text (for example
// "Godown > First Floor > Lobby"). firestore.rules holds the SAME list - the server
// refuses any other value. If you ever change this list, change it in firestore.rules too
// (scripts/selftest.mjs checks that both lists match).

export const LOCATION_GROUPS = [
  {
    group: 'Godown',
    options: [
      { value: 'Godown > Ground Floor', label: 'Ground Floor' },
      { value: 'Godown > First Floor > Back Office Room', label: 'First Floor → Back Office Room' },
      { value: 'Godown > First Floor > Lobby', label: 'First Floor → Lobby' },
      { value: 'Godown > Back Gali Shop', label: 'Back Gali Shop' },
    ],
  },
  {
    group: 'Mayapuri Shop',
    options: [
      { value: 'Mayapuri Shop > W-82/2', label: 'W-82/2' },
      { value: 'Mayapuri Shop > W-82/2 > In Small Almirah', label: 'W-82/2 → In Small Almirah' },
      { value: 'Mayapuri Shop > W-82/2 > On Small Almirah', label: 'W-82/2 → On Small Almirah' },
      { value: 'Mayapuri Shop > W-82/2 > On Big Almirah', label: 'W-82/2 → On Big Almirah' },
      { value: 'Mayapuri Shop > W-82/2 > Small Counter – Bottom Shelf', label: 'W-82/2 → Small Counter – Bottom Shelf' },
      { value: 'Mayapuri Shop > W-82/2 > Front Computer Counter – Bottom Shelf', label: 'W-82/2 → Front Computer Counter – Bottom Shelf' },
      { value: 'Mayapuri Shop > W-82/2 > Wooden Chester (3 Drawers + 1 Cabinet)', label: 'W-82/2 → Wooden Chester (3 Drawers + 1 Cabinet)' },
      { value: 'Mayapuri Shop > W-82/3', label: 'W-82/3' },
      { value: 'Mayapuri Shop > W-82/3 First Floor', label: 'W-82/3 First Floor' },
      { value: 'Mayapuri Shop > W-82/3 > Black Wooden Chester (4 Drawers)', label: 'W-82/3 → Black Wooden Chester (4 Drawers)' },
      { value: 'Mayapuri Shop > W-82/4', label: 'W-82/4' },
      { value: 'Mayapuri Shop > W-82/4 > Wooden Wall Mounted Storage Cabinet (Near Electricity Meter)', label: 'W-82/4 → Wooden Wall Mounted Storage Cabinet (Near Electricity Meter)' },
    ],
  },
];

export const LOCATION_VALUES = LOCATION_GROUPS.flatMap((g) => g.options.map((o) => o.value));

// A location that was renamed. Stock rows and history entries saved earlier still hold the OLD text;
// everywhere in the app they are read as the NEW name (firestore.rules accepts both and treats them as the same).
export const LEGACY_LOCATIONS = {
  'Mayapuri Shop > W-82/3 Upper Ground': 'Mayapuri Shop > W-82/3 First Floor',
};

/** The current name of a stored value (an old name becomes the new one). */
export const canonLocation = (v) => LEGACY_LOCATIONS[v] || v;

/** '' (no location) or one of the allowed values. */
export const isValidLocation = (v) => v === '' || LOCATION_VALUES.includes(canonLocation(v));

/** Always returns a safe value to store: an allowed location, or ''. */
export const cleanLocation = (v) => (LOCATION_VALUES.includes(canonLocation(v)) ? canonLocation(v) : '');

/** Human text for a stored value: "Godown → First Floor → Lobby". '' when not set. */
export const locationText = (v) => {
  const c = canonLocation(v);
  return LOCATION_VALUES.includes(c) ? c.split(' > ').join(' → ') : '';
};
