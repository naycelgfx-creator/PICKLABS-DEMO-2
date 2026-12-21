/*
 * Which profile this browser is using right now: a guest (no account) or a signed-in account.
 * Saved research and preferences are kept separately per profile on this device, so two people who share
 * a computer don't see each other's saves. Nothing here is sent to a server, and nothing here grants
 * permissions: private data must still be checked on a server.
 */
import { getCurrentUser } from '../data/PickLabsAuthDB';

/** Short, stable tag for a profile, so the email address itself never ends up in storage names. */
function tag(s: string) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
}

export const GUEST = 'guest';

export function profileId(): string {
    const u = getCurrentUser();
    return u?.email ? 'u' + tag(u.email.trim().toLowerCase()) : GUEST;
}

/** A storage name for the active profile. The guest keeps the original names, so saves made before profiles existed stay visible. */
export function scoped(name: string, profile = profileId()): string {
    return profile === GUEST ? name : `${name}@${profile}`;
}

/** Forget everything kept only for this tab (odds key, alert link) when someone signs out. */
export function clearTabSecrets() {
    try { sessionStorage.removeItem('pl_odds_key'); sessionStorage.removeItem('pl_discord_hook'); sessionStorage.removeItem('pl_odds_spent'); } catch { /* storage blocked */ }
}
