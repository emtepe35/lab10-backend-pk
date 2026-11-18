// fixture (id, name) - do ponownego użycia w testach adaptera bazy (Lab 08)
export const NAME_SORT_FIXTURE: Array<[number, string]> = [
  [2, "ALFA"],
  [1, "alfa"],
  [3, "Beta"],
  [4, "Zeta"],
  [5, "Alfa"],
  [6, "Łącznik"],
];
export const NAME_SORT_EXPECTED_IDS = [1, 2, 5, 3, 4, 6];

// równoważne zapisy Unicode: "Ą" (NFC) i "A" + U+0328 (NFD)
export const UNICODE_EQUIVALENT_FIXTURE: Array<[number, string]> = [
  [8, "Ą"],
  [7, "Ą"],
];
