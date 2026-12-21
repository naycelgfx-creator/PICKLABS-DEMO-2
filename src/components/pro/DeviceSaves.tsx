import { useEffect, useRef, useState } from 'react';
import { get, put, clearProfile, isGuest, type Saved } from './engine/store';
import { readPicks, writePicks, type MyPick } from './data';
import { GUEST } from '../../lib/profile';
import { isCloudSession, pushSaves, pullSaves } from '../../lib/cloudAuth';

/*
 * Saves kept on this device: export to a file, import a file, clear, and (for a signed-in profile) copy in the
 * guest's saves from before signing in. Nothing is uploaded. Every change fires 'pl-saves-changed' so the Pick
 * Builder and the Saved list reload.
 */
export const SAVES_CHANGED = 'pl-saves-changed';
const FORMAT = 'picklabs-device-saves';
const VERSION = 1;
const MAX_BYTES = 2_000_000;

interface Bundle { format: typeof FORMAT; version: number; exportedAt: string; picks: MyPick[]; saved: Saved[] }

const str = (v: unknown, max = 300): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const num = (v: unknown) => v === undefined || (typeof v === 'number' && Number.isFinite(v));
function validPick(x: unknown): x is MyPick { const p = x as MyPick; return !!p && str(p.id) && str(p.label) && typeof p.sub === 'string' && p.sub.length <= 300; }
function validSaved(x: unknown): x is Saved {
    const s = x as Saved;
    return !!s && str(s.id, 500) && ['ev', 'arb', 'mid'].includes(s.kind) && str(s.label) && typeof s.sub === 'string' && typeof s.start === 'string'
        && typeof s.savedAt === 'number' && Number.isFinite(s.savedAt) && [s.price, s.fairProb, s.ev, s.lastPrice, s.lastFairProb, s.lastSeen].every(num);
}
/** Check a file and say exactly what was accepted and rejected. Unknown fields are dropped. */
export function parseBundle(text: string): { picks: MyPick[]; saved: Saved[]; rejected: number } {
    let data: unknown;
    try { data = JSON.parse(text); } catch { throw new Error('This file is not a PickLabs saves file (it could not be read as JSON).'); }
    const b = data as Partial<Bundle>;
    if (!b || b.format !== FORMAT) throw new Error('This file is not a PickLabs saves file.');
    if (typeof b.version !== 'number' || b.version > VERSION) throw new Error('This saves file is from a newer version of PickLabs.');
    const picksIn = Array.isArray(b.picks) ? b.picks : [], savedIn = Array.isArray(b.saved) ? b.saved : [];
    const picks = picksIn.filter(validPick).map((p) => ({ id: p.id, label: p.label, sub: p.sub }));
    const saved = savedIn.filter(validSaved).map((s) => ({ id: s.id, kind: s.kind, label: s.label, sub: s.sub, savedAt: s.savedAt, start: s.start, price: s.price, fairProb: s.fairProb, ev: s.ev, bookKey: typeof s.bookKey === 'string' ? s.bookKey.slice(0, 60) : undefined, lastPrice: s.lastPrice, lastFairProb: s.lastFairProb, lastSeen: s.lastSeen, closed: !!s.closed }));
    return { picks, saved, rejected: picksIn.length - picks.length + savedIn.length - saved.length };
}
const mergeById = <T extends { id: string }>(a: T[], b: T[]) => { const m = new Map(a.map((x) => [x.id, x])); for (const x of b) if (!m.has(x.id)) m.set(x.id, x); return [...m.values()]; };
const changed = () => window.dispatchEvent(new Event(SAVES_CHANGED));

export function DeviceSaves() {
    const [msg, setMsg] = useState('');
    const [guestCount, setGuestCount] = useState(0);
    const file = useRef<HTMLInputElement>(null);
    const guest = isGuest();

    useEffect(() => {
        if (guest) return;
        let live = true;
        void get<Saved[]>('saved', [], GUEST).then((s) => live && setGuestCount(s.length + readPicks(GUEST).length));
        return () => { live = false; };
    }, [guest]);

    const exportFile = async () => {
        const bundle: Bundle = { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), picks: readPicks(), saved: await get<Saved[]>('saved', []) };
        const url = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = `picklabs-saves-${bundle.exportedAt.slice(0, 10)}.json`; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMsg(`Exported ${bundle.picks.length} picks and ${bundle.saved.length} saved opportunities.`);
    };
    const importFile = async (f: File) => {
        try {
            if (!/\.json$/i.test(f.name)) throw new Error('Choose a .json file exported from PickLabs.');
            if (f.size > MAX_BYTES) throw new Error('This file is too large to be a PickLabs saves file.');
            const r = parseBundle(await f.text());
            writePicks(mergeById(readPicks(), r.picks));
            await put('saved', mergeById(await get<Saved[]>('saved', []), r.saved));
            changed();
            setMsg(`Imported ${r.picks.length} picks and ${r.saved.length} saved opportunities${r.rejected ? `. ${r.rejected} items were not valid and were skipped` : ''}. Items you already had were kept.`);
        } catch (e) { setMsg((e as Error).message); }
    };
    const cloudOn = isCloudSession();
    const syncUp = async () => {
        const bundle: Bundle = { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), picks: readPicks(), saved: await get<Saved[]>('saved', []) };
        const r = await pushSaves(bundle).catch((e) => ({ ok: false, message: (e as Error).message }));
        setMsg(r.ok ? `Synced ${bundle.picks.length} picks and ${bundle.saved.length} saved opportunities to your account.` : r.message);
    };
    const syncDown = async () => {
        const r = await pullSaves().catch((e) => ({ ok: false, message: (e as Error).message, data: undefined, at: undefined }));
        if (!r.ok || !r.data) { setMsg(r.message); return; }
        try {
            const b = parseBundle(JSON.stringify(r.data));
            writePicks(mergeById(readPicks(), b.picks)); await put('saved', mergeById(await get<Saved[]>('saved', []), b.saved)); changed();
            setMsg(`Loaded ${b.picks.length} picks and ${b.saved.length} saved opportunities from your account (synced ${r.at ? new Date(r.at).toLocaleString() : 'earlier'}). Items already here were kept.`);
        } catch (e) { setMsg((e as Error).message); }
    };
    const clear = async () => {
        if (!window.confirm('Remove every pick, saved opportunity and price history kept for this profile on this device? This cannot be undone. Export first if you want a copy.')) return;
        writePicks([]); await clearProfile(); changed();
        setMsg('Cleared. Saves for other profiles on this device were not touched.');
    };
    const copyGuest = async () => {
        writePicks(mergeById(readPicks(), readPicks(GUEST)));
        await put('saved', mergeById(await get<Saved[]>('saved', []), await get<Saved[]>('saved', [], GUEST)));
        changed(); setGuestCount(0);
        setMsg('Copied. The guest saves stay on this device too, in case someone else uses it signed out.');
    };

    return (
        <section className="dev-saves" aria-label="Saved on this device">
            <div>
                <h3>{cloudOn ? 'Saved on this device, synced when you choose' : 'Saved on this device'}</h3>
                <p className="pro-muted">{guest ? 'You are browsing as a guest. Picks and saved opportunities stay in this browser only; they are not backed up or synced.' : cloudOn ? 'Your saves live in this browser. Use Sync to account to copy them to your PickLabs account, and Load from account on another device.' : 'Your saves for this account stay in this browser only. This is a browser-only profile, so they do not move to your other devices.'}</p>
            </div>
            <div className="dev-saves__act">
                <button className="pro-btn ghost" onClick={() => void exportFile()}>Export</button>
                <button className="pro-btn ghost" onClick={() => file.current?.click()}>Import</button>
                <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f); }} />
                <button className="pro-btn ghost" onClick={() => void clear()}>Clear</button>
                {cloudOn && <button className="pro-btn" onClick={() => void syncUp()}>Sync to account</button>}
                {cloudOn && <button className="pro-btn ghost" onClick={() => void syncDown()}>Load from account</button>}
                {!guest && guestCount > 0 && <button className="pro-btn" onClick={() => void copyGuest()}>Copy {guestCount} guest save{guestCount === 1 ? '' : 's'} into this account</button>}
            </div>
            {msg && <p className="pro-note" role="status">{msg}</p>}
        </section>
    );
}
