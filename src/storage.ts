// CatchUpCard — offline child list (localStorage).
//
// Children are stored on this device only. No names leave the device:
// the CHW dashboard shows counts per village, never names. When a real
// Firebase project + Firestore is configured, this same list is the
// payload that syncs (see README); until then localStorage is the store.

export interface SavedChild {
  id: string;
  name: string;
  village: string;
  dob: string;
  /** ISO date the check was saved. */
  checkedOn: string;
  overdue: number;
  dueNow: number;
  done: number;
  unclear: number;
}

const KEY = 'catchupcard.children.v1';

export function loadChildren(): SavedChild[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedChild[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveChild(child: SavedChild): SavedChild[] {
  const list = loadChildren();
  const idx = list.findIndex((c) => c.id === child.id);
  if (idx >= 0) list[idx] = child;
  else list.unshift(child);
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function deleteChild(id: string): SavedChild[] {
  const list = loadChildren().filter((c) => c.id !== id);
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function clearChildren(): void {
  localStorage.removeItem(KEY);
}

/** Anonymised dashboard: counts per village. No names included. */
export interface VillageCounts {
  village: string;
  children: number;
  overdue: number;
  dueNow: number;
}

export function villageDashboard(children: SavedChild[]): VillageCounts[] {
  const map = new Map<string, VillageCounts>();
  for (const c of children) {
    const v = map.get(c.village) ?? { village: c.village, children: 0, overdue: 0, dueNow: 0 };
    v.children += 1;
    v.overdue += c.overdue;
    v.dueNow += c.dueNow;
    map.set(c.village, v);
  }
  return [...map.values()].sort((a, b) => b.overdue - a.overdue);
}
