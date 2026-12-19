export const MAP_AISLES = Object.freeze([
  'frutas','legumes','carnes','laticinios','padaria','mercearia','temperos','bebidas','limpeza',
]);
export const MAX_ROOM_ITEMS = 120;
const ROOM = /^[a-f0-9]{32}$/i;

export function parseRoomCode(input) {
  let raw = String(input ?? '').trim();
  if (!ROOM.test(raw)) {
    try { raw = new URLSearchParams(new URL(raw).hash.slice(1)).get('casal') || ''; }
    catch { return null; }
  }
  return ROOM.test(raw) ? raw.toLowerCase() : null;
}

export function inviteURL(base, code) {
  if (!parseRoomCode(code) || !ROOM.test(code)) throw new Error('Código inválido.');
  const url = new URL(base);
  url.search = '';
  url.hash = new URLSearchParams({casal: code.toLowerCase()}).toString();
  return url.href;
}

const cleaned = (value, limit) => String(value ?? '').trim().slice(0,limit).trim();
export function listItem(input, defaultAisle) {
  const name = cleaned(input?.name, 100);
  if (!name) return null;
  return {
    name,
    qty: cleaned(input.qty, 40),
    aisle: MAP_AISLES.includes(input.aisle) ? input.aisle : MAP_AISLES.includes(defaultAisle) ? defaultAisle : 'mercearia',
    checked: input.checked === true,
  };
}

export function copyPersonalList(items, classify) {
  return items.filter(item => item && !item.checked).slice(0, MAX_ROOM_ITEMS)
    .map(item => listItem({name:item.name,qty:item.qty,aisle:item.category}, classify(item.name)))
    .filter(Boolean);
}

export function groupRoomItems(items, names) {
  return MAP_AISLES.map(aisle => {
    const group = items.filter(item => item.aisle === aisle);
    return {aisle, name:names.get(aisle) || aisle, items:[
      ...group.filter(item=>!item.checked), ...group.filter(item=>item.checked)
    ]};
  }).filter(group => group.items.length);
}
