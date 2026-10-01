/**
 * ──────────────────────────────────────────────────────────────
 * Paper Studio — Document Store (IndexedDB)
 * Lightweight persistence layer for the document library.
 * Each "document" is a full snapshot of a question paper.
 * ──────────────────────────────────────────────────────────────
 */

const DocStore = (() => {
  const DB_NAME = "PaperStudioDB";
  const DB_VERSION = 1;
  const STORE_NAME = "documents";
  const META_STORE = "meta";

  let _db = null;

  /**
   * Open / create the database
   */
  function init() {
    return new Promise((resolve, reject) => {
      if (_db) { resolve(_db); return; }

      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = (e) => {
        const db = e.target.result;

        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("updatedAt", "updatedAt", { unique: false });
        }

        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: "key" });
        }
      };

      req.onsuccess = (e) => {
        _db = e.target.result;
        resolve(_db);
      };

      req.onerror = (e) => {
        console.error("DocStore: IndexedDB open error", e.target.error);
        reject(e.target.error);
      };
    });
  }

  /**
   * Generate a unique document ID
   */
  function generateId() {
    return "doc_" + Date.now() + "_" + Math.random().toString(36).substring(2, 8);
  }

  /**
   * Save (insert or update) a document
   * @param {Object} doc — must have { id, title, data, options, ... }
   * @returns {Promise<string>} the document id
   */
  function saveDocument(doc) {
    return new Promise((resolve, reject) => {
      if (!_db) { reject(new Error("DB not initialized")); return; }

      doc.updatedAt = Date.now();
      if (!doc.createdAt) doc.createdAt = doc.updatedAt;

      // Derive metadata from data
      const meta = doc.data?.metadata || {};
      const questions = doc.data?.questions || [];
      if (!doc.title) {
        const subject = meta.subject || "Untitled";
        const chapter = meta.exercise || meta.chapter || "Paper";
        doc.title = `${subject} — ${chapter}`;
      }
      doc.subject = meta.subject || "";
      doc.chapter = meta.exercise || meta.chapter || "";
      doc.grade = meta.grade || "";
      doc.questionCount = questions.length;

      const tx = _db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(doc);

      req.onsuccess = () => resolve(doc.id);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Retrieve a single document by ID
   * @param {string} id
   * @returns {Promise<Object|null>}
   */
  function getDocument(id) {
    return new Promise((resolve, reject) => {
      if (!_db) { reject(new Error("DB not initialized")); return; }

      const tx = _db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);

      req.onsuccess = () => resolve(req.result || null);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Get all documents, sorted by updatedAt descending (most recent first)
   * @returns {Promise<Array>}
   */
  function getAllDocuments() {
    return new Promise((resolve, reject) => {
      if (!_db) { reject(new Error("DB not initialized")); return; }

      const tx = _db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const docs = req.result || [];
        docs.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(docs);
      };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Delete a document by ID
   * @param {string} id
   * @returns {Promise<void>}
   */
  function deleteDocument(id) {
    return new Promise((resolve, reject) => {
      if (!_db) { reject(new Error("DB not initialized")); return; }

      const tx = _db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);

      req.onsuccess = () => resolve();
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Duplicate a document — creates a copy with a new ID
   * @param {string} id
   * @returns {Promise<string>} new document id
   */
  async function duplicateDocument(id) {
    const original = await getDocument(id);
    if (!original) throw new Error("Document not found: " + id);

    const copy = JSON.parse(JSON.stringify(original));
    copy.id = generateId();
    copy.title = (original.title || "Untitled") + " (Copy)";
    copy.createdAt = Date.now();
    copy.updatedAt = Date.now();

    await saveDocument(copy);
    return copy.id;
  }

  /**
   * Save a metadata key-value (e.g. lastActiveDocId)
   */
  function setMeta(key, value) {
    return new Promise((resolve, reject) => {
      if (!_db) { reject(new Error("DB not initialized")); return; }

      const tx = _db.transaction(META_STORE, "readwrite");
      const store = tx.objectStore(META_STORE);
      store.put({ key, value });

      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Get a metadata value by key
   */
  function getMeta(key) {
    return new Promise((resolve, reject) => {
      if (!_db) { reject(new Error("DB not initialized")); return; }

      const tx = _db.transaction(META_STORE, "readonly");
      const store = tx.objectStore(META_STORE);
      const req = store.get(key);

      req.onsuccess = () => resolve(req.result ? req.result.value : null);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Get document count
   */
  function getDocumentCount() {
    return new Promise((resolve, reject) => {
      if (!_db) { reject(new Error("DB not initialized")); return; }

      const tx = _db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.count();

      req.onsuccess = () => resolve(req.result);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  return {
    init,
    generateId,
    saveDocument,
    getDocument,
    getAllDocuments,
    deleteDocument,
    duplicateDocument,
    setMeta,
    getMeta,
    getDocumentCount
  };
})();
