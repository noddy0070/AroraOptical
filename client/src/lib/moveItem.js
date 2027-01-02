// Returns a copy of `list` with the item at `from` moved to position `to`.
export function moveItem(list, from, to) {
  const valid = (i) => Number.isInteger(i) && i >= 0 && i < list.length;
  if (!valid(from) || !valid(to) || from === to) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
