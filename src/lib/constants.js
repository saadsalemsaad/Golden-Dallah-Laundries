export const ITEMS = [
  { id: 'duvet_b',    sec: 1, ar: 'غطاء لحاف كبير',    en: 'Duvet cover (B)' },
  { id: 'duvet_s',    sec: 1, ar: 'غطاء لحاف صغير',    en: 'Duvet cover (S)' },
  { id: 'sheet_b',    sec: 1, ar: 'مفرش سرير كبير',     en: 'Bed sheet (B)' },
  { id: 'sheet_s',    sec: 1, ar: 'مفرش سرير صغير',     en: 'Bed sheet (S)', hotelOnly: true },
  { id: 'pillow_c',   sec: 1, ar: 'غطاء مخدة',          en: 'Pillow case' },
  { id: 'pillow',     sec: 1, ar: 'مخدة',                en: 'Pillow' },
  { id: 'pillow_c_colored', sec: 1, ar: 'كيس مخدة ملون', en: 'Colored pillow case' },
  { id: 'colored_bedsheet', sec: 1, ar: 'مفرش سرير ملون', en: 'Colored bedsheet' },
  { id: 'bath_t',     sec: 2, ar: 'منشفة',               en: 'Bath towel' },
  { id: 'bath_t_s',   sec: 2, ar: 'منشفة صغيرة',         en: 'Small towel', hotelOnly: true },
  { id: 'bath_t_l',   sec: 2, ar: 'منشفة كبيرة',         en: 'Large towel', hotelOnly: true },
  { id: 'face_t',     sec: 2, ar: 'منشفة وجه',           en: 'Face towel' },
  { id: 'blanket',    sec: 2, ar: 'بطانية',              en: 'Blanket' },
  { id: 'napkin',     sec: 2, ar: 'منديل قماش',          en: 'Napkin' },
  { id: 'carpet',     sec: 2, ar: 'سجاد',                en: 'Carpet' },
]

export const SECTIONS = [
  { id: 1, label: 'مفارش الأسرّة والوسائد' },
  { id: 2, label: 'المناشف والمستلزمات' },
  { id: 3, label: 'الملابس وأخرى' },
]

export const ARABIC_MONTHS = [
  'يناير','فبراير','مارس','أبريل','مايو','يونيو',
  'يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'
]

// ── Hotel custom items registry ──────────────────────────────────────────────
// Filled by ItemsContext so non-React helpers (Excel export, invoices, reports)
// can resolve names of hotel-added items. Always empty for laundry accounts.
let customItemsRegistry = []

export function setCustomItemsRegistry(list) {
  customItemsRegistry = Array.isArray(list) ? list : []
}

export function getAllItems() {
  return [...ITEMS, ...customItemsRegistry]
}

export function getItemName(itemId) {
  return getAllItems().find(item => item.id === itemId)?.ar || itemId
}
