import { getRowVal } from "./SheetService";

/*
 * Works out which transaction each "Settled" row closed, so a history list can show
 * the closed transaction once (in gray, with its close date) instead of listing the
 * Settled row as a second entry.
 *
 * - A Settled row from a transaction's Close button carries [ref:<id>]: it closes that one.
 * - A "Full payment to close account" row closes everything still open for that person
 *   before it.
 * - A Settled row that closed nothing (for example a part payment) is left visible.
 *
 * Returns { closedOn: Map<id, date>, hiddenIds: Set<id> } with ids as trimmed strings.
 */
export function computeCloseInfo(rows) {
  const closedOn = new Map();
  const hiddenIds = new Set();

  const idOf = (r) => String(getRowVal(r, 0, "id", "")).trim();
  const allIds = new Set((rows || []).map(idOf));

  // Oldest first, so a settlement only closes what came before it.
  const ordered = [...(rows || [])].sort(
    (a, b) => (Number(getRowVal(a, 0, "id", 0)) || 0) - (Number(getRowVal(b, 0, "id", 0)) || 0)
  );

  const openByPerson = {}; // person -> ids still open, oldest first

  ordered.forEach((r) => {
    const id = idOf(r);
    const person = String(getRowVal(r, 1, "person", "")).trim().toLowerCase();
    const type = String(getRowVal(r, 3, "type", "")).toLowerCase();
    const notesRaw = String(getRowVal(r, 5, "notes", ""));
    const notes = notesRaw.toLowerCase();
    const date = getRowVal(r, 4, "date", "");
    const open = openByPerson[person] || (openByPerson[person] = []);

    if (!type.includes("settled")) {
      if (id) open.push(id);
      return;
    }

    const refMatch = notesRaw.match(/(?:ID|ref):\s*([^\s)•\]]+)/i);
    const ref = String(r.relatedId || r.refId || (refMatch && refMatch[1]) || "").trim();
    if (ref && allIds.has(ref)) {
      closedOn.set(ref, date);
      openByPerson[person] = open.filter((o) => o !== ref);
      hiddenIds.add(id);
      return;
    }

    if (notes.includes("full payment") || notes.includes("close account")) {
      if (open.length) {
        open.forEach((o) => closedOn.set(o, date));
        openByPerson[person] = [];
        hiddenIds.add(id);
      }
    }
  });

  return { closedOn, hiddenIds };
}
