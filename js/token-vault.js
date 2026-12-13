// The admin's GitHub token, encrypted while it is kept for this tab (AES-GCM 256, Web Crypto).
// - A new key is made at each login. It is non-extractable: the browser can use it but never hands out its bytes,
//   and it is kept in IndexedDB only so a reload of this tab can decrypt the token again.
// - The ciphertext is in sessionStorage, which the browser deletes when the tab is closed; logout and session
//   expiry delete the key as well.
// What this protects: the token is never readable as plain text in the browser's storage (DevTools, an extension
// or a tool reading the profile on disk sees ciphertext). What it cannot protect: a script running inside the page
// can still ask the page to decrypt. That is what the strict CSP, SRI on CDN files and escaping are for.
// Without Web Crypto or IndexedDB (some private modes) the token stays in memory only: a reload asks to log in again.

const DB = 'portfolio-vault', STORE = 'keys', KEY_ID = 'admin-token-key';
const toB64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

function openDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function keyStore(mode, fn) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => { db.close(); resolve(req?.result); };
        tx.onerror = () => { db.close(); reject(tx.error); };
    });
}

// Encrypts the token with a new key; returns the sealed text to keep in sessionStorage, or null if not possible
export async function sealToken(token) {
    try {
        const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(token));
        await keyStore('readwrite', s => s.put(key, KEY_ID));
        return JSON.stringify({ v: 1, iv: toB64(iv), ct: toB64(ct) });
    } catch {
        return null;
    }
}

// The token from the sealed text, or null (no key, another tab's key, tampered text, no Web Crypto)
export async function openToken(sealed) {
    try {
        const { v, iv, ct } = JSON.parse(sealed);
        if (v !== 1) return null;
        const key = await keyStore('readonly', s => s.get(KEY_ID));
        if (!key) return null;
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(ct));
        return new TextDecoder().decode(plain);
    } catch {
        return null;
    }
}

export async function forgetKey() {
    try { await keyStore('readwrite', s => s.delete(KEY_ID)); } catch { /* nothing stored */ }
}
