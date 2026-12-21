/*
 * Local storage for the scanner, kept in this browser only (IndexedDB): price history, saved opportunities,
 * the EV log and alert history. Nothing is sent anywhere.
 * Each profile on this device (the guest, or each signed-in account) has its own database.
 */
import { scoped, profileId, GUEST } from '../../../lib/profile';

const DB = 'picklabs-scanner', VER = 1, STORE = 'kv';
const open = new Map<string, Promise<IDBDatabase>>();
function db(profile = profileId()) {
    const name = scoped(DB, profile);
    let p = open.get(name);
    if (!p) {
        p = new Promise((res, rej) => {
            if (typeof indexedDB === 'undefined') { rej(new Error('Storage is not available in this browser.')); return; }
            const r = indexedDB.open(name, VER);
            r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
            r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
        });
        open.set(name, p);
        p.catch(() => open.delete(name));
    }
    return p;
}
export async function get<T>(key: string, fallback: T, profile?: string): Promise<T> {
    try { const d = await db(profile); return await new Promise<T>((res) => { const q = d.transaction(STORE).objectStore(STORE).get(key); q.onsuccess = () => res((q.result as T) ?? fallback); q.onerror = () => res(fallback); }); }
    catch { return fallback; }
}
export async function put<T>(key: string, value: T, profile?: string) {
    try { const d = await db(profile); await new Promise<void>((res, rej) => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(value, key); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
    catch { /* storage full or blocked: the scanner still works, history just isn't kept */ }
}
/** Remove everything this profile keeps in the scanner database. */
export async function clearProfile(profile?: string) {
    const d = await db(profile);
    await new Promise<void>((res, rej) => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).clear(); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
export const isGuest = () => profileId() === GUEST;

/* ---------- Saved opportunities ---------- */
export interface Saved { id: string; kind: 'ev' | 'arb' | 'mid'; label: string; sub: string; savedAt: number; start: string; price?: number; fairProb?: number; ev?: number; bookKey?: string; lastPrice?: number; lastFairProb?: number; lastSeen?: number; closed?: boolean }
/* ---------- EV log: every +EV row seen, first and last time, best edge ---------- */
export interface LogItem { id: string; label: string; event: string; book: string; start: string; first: number; last: number; bestEv: number; lastEv: number; price: number; gone?: number }
