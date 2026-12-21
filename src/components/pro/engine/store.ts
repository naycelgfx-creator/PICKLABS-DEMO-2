/*
 * Local storage for the scanner, kept in this browser only (IndexedDB): price history, saved opportunities,
 * the EV log and alert history. Nothing is sent anywhere.
 */
const DB = 'picklabs-scanner', VER = 1, STORE = 'kv';
let dbp: Promise<IDBDatabase> | null = null;
function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
        if (typeof indexedDB === 'undefined') { rej(new Error('Storage is not available in this browser.')); return; }
        const r = indexedDB.open(DB, VER);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
}
export async function get<T>(key: string, fallback: T): Promise<T> {
    try { const d = await db(); return await new Promise<T>((res) => { const q = d.transaction(STORE).objectStore(STORE).get(key); q.onsuccess = () => res((q.result as T) ?? fallback); q.onerror = () => res(fallback); }); }
    catch { return fallback; }
}
export async function put<T>(key: string, value: T) {
    try { const d = await db(); await new Promise<void>((res, rej) => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(value, key); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
    catch { /* storage full or blocked: the scanner still works, history just isn't kept */ }
}

/* ---------- Saved opportunities ---------- */
export interface Saved { id: string; kind: 'ev' | 'arb' | 'mid'; label: string; sub: string; savedAt: number; start: string; price?: number; fairProb?: number; ev?: number; bookKey?: string; lastPrice?: number; lastFairProb?: number; lastSeen?: number; closed?: boolean }
/* ---------- EV log: every +EV row seen, first and last time, best edge ---------- */
export interface LogItem { id: string; label: string; event: string; book: string; start: string; first: number; last: number; bestEv: number; lastEv: number; price: number; gone?: number }
