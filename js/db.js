/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — IndexedDB Layer
   Handles all database operations with promise-based API
   ═══════════════════════════════════════════════════════════ */

const DB_NAME = 'gate_mocktest_db';
const DB_VERSION = 1;
let db = null;

/**
 * Open (or create/upgrade) the IndexedDB database.
 * Creates all object stores and indexes on first run.
 * @returns {Promise<IDBDatabase>}
 */
function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
            const database = event.target.result;

            // ── Questions Store ──
            // Stores individual questions from imported JSON files
            if (!database.objectStoreNames.contains('questions')) {
                const questionsStore = database.createObjectStore('questions', { 
                    keyPath: 'qid', 
                    autoIncrement: true 
                });
                questionsStore.createIndex('subject', 'subject', { unique: false });
                questionsStore.createIndex('topic', 'topic', { unique: false });
                questionsStore.createIndex('type', 'type', { unique: false });
                questionsStore.createIndex('bankId', 'bankId', { unique: false });
                questionsStore.createIndex('marks', 'marks', { unique: false });
            }

            // ── Question Banks Store ──
            // Metadata for each imported JSON file
            if (!database.objectStoreNames.contains('questionBanks')) {
                const banksStore = database.createObjectStore('questionBanks', { 
                    keyPath: 'id', 
                    autoIncrement: true 
                });
                banksStore.createIndex('name', 'name', { unique: false });
                banksStore.createIndex('importDate', 'importDate', { unique: false });
            }

            // ── Test Templates Store ──
            // Saved test configurations (custom tests)
            if (!database.objectStoreNames.contains('testTemplates')) {
                const templatesStore = database.createObjectStore('testTemplates', { 
                    keyPath: 'id', 
                    autoIncrement: true 
                });
                templatesStore.createIndex('name', 'name', { unique: false });
                templatesStore.createIndex('createdDate', 'createdDate', { unique: false });
            }

            // ── Test Attempts Store ──
            // Completed test results with per-question responses
            if (!database.objectStoreNames.contains('testAttempts')) {
                const attemptsStore = database.createObjectStore('testAttempts', { 
                    keyPath: 'id', 
                    autoIncrement: true 
                });
                attemptsStore.createIndex('testName', 'testName', { unique: false });
                attemptsStore.createIndex('date', 'date', { unique: false });
                attemptsStore.createIndex('bankId', 'bankId', { unique: false });
            }

            // ── Meta Store ──
            // Key-value store for migration flags, app version, etc.
            if (!database.objectStoreNames.contains('meta')) {
                database.createObjectStore('meta');
            }
        };

        request.onsuccess = (event) => {
            db = event.target.result;

            // Handle database connection errors
            db.onerror = (e) => {
                console.error('Database error:', e.target.error);
            };

            resolve(db);
        };

        request.onerror = (event) => {
            console.error('Failed to open database:', event.target.error);
            reject(event.target.error);
        };
    });
}

/**
 * Ensure database is open before performing operations
 * @returns {Promise<IDBDatabase>}
 */
async function ensureDB() {
    if (!db) {
        await openDB();
    }
    return db;
}

/**
 * Add a new record to an object store
 * @param {string} storeName - Name of the object store
 * @param {Object} data - Data to store
 * @returns {Promise<number>} - Generated key/id
 */
function dbAdd(storeName, data) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.add(data);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Get a single record by key
 * @param {string} storeName - Name of the object store
 * @param {*} key - Record key
 * @returns {Promise<Object|undefined>}
 */
function dbGet(storeName, key) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Get all records from an object store
 * @param {string} storeName - Name of the object store
 * @returns {Promise<Array>}
 */
function dbGetAll(storeName) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Query records by index value
 * @param {string} storeName - Name of the object store
 * @param {string} indexName - Name of the index
 * @param {*} value - Index value to match
 * @returns {Promise<Array>}
 */
function dbGetByIndex(storeName, indexName, value) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const index = store.index(indexName);
        const request = index.getAll(value);
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Update an existing record (or insert if not found)
 * @param {string} storeName - Name of the object store
 * @param {Object} data - Data to store (must include keyPath field)
 * @returns {Promise<*>}
 */
function dbUpdate(storeName, data) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.put(data);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Put a value into a key-value store (like 'meta')
 * @param {string} storeName - Name of the object store
 * @param {*} key - Key
 * @param {*} value - Value to store
 * @returns {Promise<void>}
 */
function dbPut(storeName, key, value) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

/**
 * Delete a record by key
 * @param {string} storeName - Name of the object store
 * @param {*} key - Record key
 * @returns {Promise<void>}
 */
function dbDelete(storeName, key) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

/**
 * Clear all records in a store
 * @param {string} storeName - Name of the object store
 * @returns {Promise<void>}
 */
function dbClear(storeName) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

/**
 * Count records in a store
 * @param {string} storeName - Name of the object store
 * @returns {Promise<number>}
 */
function dbCount(storeName) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Count records by index value
 * @param {string} storeName - Name of the object store
 * @param {string} indexName - Name of the index
 * @param {*} value - Index value to match
 * @returns {Promise<number>}
 */
function dbCountByIndex(storeName, indexName, value) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const index = store.index(indexName);
        const request = index.count(value);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Add multiple records in a single transaction (batch insert)
 * @param {string} storeName - Name of the object store
 * @param {Array} items - Array of data objects to insert
 * @returns {Promise<Array>} - Array of generated keys
 */
function dbAddBatch(storeName, items) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const keys = [];

        items.forEach(item => {
            const request = store.add(item);
            request.onsuccess = () => keys.push(request.result);
        });

        tx.oncomplete = () => resolve(keys);
        tx.onerror = () => reject(tx.error);
    });
}

/**
 * Get all unique values from an index
 * @param {string} storeName - Name of the object store
 * @param {string} indexName - Name of the index
 * @returns {Promise<Array>} - Array of unique values
 */
function dbGetUniqueIndexValues(storeName, indexName) {
    return new Promise(async (resolve, reject) => {
        await ensureDB();
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const index = store.index(indexName);
        const values = new Set();
        const cursorReq = index.openKeyCursor(null, 'nextunique');

        cursorReq.onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor) {
                values.add(cursor.key);
                cursor.continue();
            } else {
                resolve([...values]);
            }
        };
        cursorReq.onerror = () => reject(cursorReq.error);
    });
}
