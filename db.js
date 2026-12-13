'use strict';

window.SuiDB = (() => {
  const DB_NAME = 'suixinji';
  const DB_VERSION = 2;
  const STATE_STORE = 'state';
  const HISTORY_STORE = 'history';
  const MAX_HISTORY = 200;

  let dbPromise = null;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STATE_STORE)) {
            db.createObjectStore(STATE_STORE);
          }
          if (!db.objectStoreNames.contains(HISTORY_STORE)) {
            const store = db.createObjectStore(HISTORY_STORE, {
              keyPath: 'id',
              autoIncrement: true,
            });
            store.createIndex('savedAt', 'savedAt');
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    return dbPromise;
  }

  async function getState(key) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STATE_STORE, 'readonly');
      const request = tx.objectStore(STATE_STORE).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function setState(key, value) {
    const db = await open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STATE_STORE, 'readwrite');
      tx.objectStore(STATE_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('事务被中止'));
    });
  }

  async function getFolderHandle() {
    try {
      return (await getState('folderHandle')) || null;
    } catch {
      return null;
    }
  }

  async function setFolderHandle(handle) {
    await setState('folderHandle', handle);
  }

  async function getSetting(key) {
    try {
      return await getState(key);
    } catch {
      return undefined;
    }
  }

  async function setSetting(key, value) {
    await setState(key, value);
  }

  async function addHistory(entry) {
    const db = await open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, 'readwrite');
      tx.objectStore(HISTORY_STORE).add(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('事务被中止'));
    });
    await prune();
  }

  async function listHistory() {
    const db = await open();
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, 'readonly');
      const request = tx.objectStore(HISTORY_STORE).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    return rows.sort((a, b) => b.savedAt - a.savedAt);
  }

  async function deleteHistory(id) {
    if (id == null) throw new Error('缺少记录 ID');
    const db = await open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, 'readwrite');
      tx.objectStore(HISTORY_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('事务被中止'));
    });
  }

  async function prune() {
    const db = await open();
    const count = await new Promise((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, 'readonly');
      const request = tx.objectStore(HISTORY_STORE).count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    let excess = count - MAX_HISTORY;
    if (excess <= 0) return;

    await new Promise((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, 'readwrite');
      const store = tx.objectStore(HISTORY_STORE);
      const request = store.index('savedAt').openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor && excess > 0) {
          cursor.delete();
          excess--;
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  return { getFolderHandle, setFolderHandle, getSetting, setSetting, addHistory, listHistory, deleteHistory };
})();
