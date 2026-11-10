// Tiny IndexedDB wrapper. All data lives in the browser (people + unions stores).
const DB_NAME = 'family-tree';
const DB_VERSION = 1;
const STORES = ['people', 'unions'];

let dbPromise;

function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      for (const s of STORES) {
        if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const done = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

export async function loadAll() {
  const db = await openDb();
  const tx = db.transaction(STORES, 'readonly');
  const getAll = (store) =>
    new Promise((resolve, reject) => {
      const r = tx.objectStore(store).getAll();
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  const [people, unions] = await Promise.all(STORES.map(getAll));
  return { people, unions };
}

export async function applyChanges({ putPeople = [], putUnions = [], delPeople = [], delUnions = [] }, replace = false) {
  const db = await openDb();
  const tx = db.transaction(STORES, 'readwrite');
  const people = tx.objectStore('people');
  const unions = tx.objectStore('unions');
  if (replace) {
    people.clear();
    unions.clear();
  }
  for (const p of putPeople) people.put(p);
  for (const u of putUnions) unions.put(u);
  for (const id of delPeople) people.delete(id);
  for (const id of delUnions) unions.delete(id);
  return done(tx);
}
