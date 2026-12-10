// Unsaved admin edits kept in this browser (IndexedDB), so a closed tab, a crash or an expired session does not
// lose them: the next admin login offers to restore them. Only data.json content is stored, never the token.
const DB = 'portfolio-admin', STORE = 'drafts', KEY = 'data-json';
export const DRAFT_MAX_AGE = 14 * 24 * 60 * 60 * 1000;

function open() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function run(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => { db.close(); resolve(req?.result); };
        tx.onerror = () => { db.close(); reject(tx.error); };
    });
}

// Each one fails quietly (private mode, blocked storage): drafts are a safety net, never a requirement
export const readDraft = () => run('readonly', s => s.get(KEY)).catch(() => null);
export const writeDraft = draft => run('readwrite', s => s.put(draft, KEY)).catch(() => {});
export const clearDraft = () => run('readwrite', s => s.delete(KEY)).catch(() => {});
