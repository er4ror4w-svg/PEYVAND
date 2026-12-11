/**
 * PEYVAND Data Layer — StorageService & DataRepository
 * Loads initial Seed Data from JSON files (`data/*.json`), persists mutations in LocalStorage,
 * handles schema versioning/migration, and manages safe file preview storage.
 */

import {
  SCHEMA_VERSION,
  DB_STORAGE_KEY,
  FILE_PREVIEW_KEY,
  FILE_RULES,
  SEED_ENTITIES,
  resolvePath
} from '../config/constants.js';

let memoryDb = null;

function readRawStorage() {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.error('PEYVAND Storage read error:', err);
    return null;
  }
}

function writeRawStorage(db) {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
    return true;
  } catch (err) {
    console.error('PEYVAND Storage write error:', err);
    return false;
  }
}

function migrateIfNeeded(db) {
  if (!db) return null;
  if (db.schemaVersion === SCHEMA_VERSION) return db;
  // Future-proof migration hook: preserve existing entities and bump version
  db.schemaVersion = SCHEMA_VERSION;
  db.migratedAt = new Date().toISOString();
  writeRawStorage(db);
  return db;
}

export const StorageService = {
  async init() {
    if (memoryDb) return memoryDb;
    const existing = migrateIfNeeded(readRawStorage());
    if (existing && existing.users && existing.papers && existing.categories && existing.roles && existing.roleAssignments && existing.wisdomQuotes && existing.topicSuggestions && existing.topicHistory) {
      memoryDb = existing;
      return memoryDb;
    }
    return this.loadSeedData();
  },

  async loadSeedData() {
    const db = {
      schemaVersion: SCHEMA_VERSION,
      seededAt: new Date().toISOString()
    };

    const isFileProtocol = typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';
    const embeddedSeed = typeof window !== 'undefined' && window.__PEYVAND_SEED_DATA__ ? window.__PEYVAND_SEED_DATA__ : null;

    if (isFileProtocol && embeddedSeed) {
      SEED_ENTITIES.forEach(({ key }) => {
        db[key] = JSON.parse(JSON.stringify(embeddedSeed[key] || []));
      });
    } else {
      await Promise.all(
        SEED_ENTITIES.map(async ({ key, file }) => {
          try {
            const url = resolvePath(`data/${file}`);
            const res = await fetch(url, { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            db[key] = await res.json();
          } catch (err) {
            if (embeddedSeed && embeddedSeed[key]) {
              db[key] = JSON.parse(JSON.stringify(embeddedSeed[key]));
            } else {
              throw new Error(`خطا در بارگذاری فایل داده اولیه: ${file} (${err.message})`);
            }
          }
        })
      );
    }

    memoryDb = db;
    writeRawStorage(db);
    return db;
  },

  getDb() {
    if (!memoryDb) {
      const existing = readRawStorage();
      if (existing) memoryDb = existing;
    }
    return memoryDb;
  },

  commit() {
    if (!memoryDb) return false;
    return writeRawStorage(memoryDb);
  },

  async reset() {
    localStorage.removeItem(DB_STORAGE_KEY);
    localStorage.removeItem(FILE_PREVIEW_KEY);
    memoryDb = null;
    return this.loadSeedData();
  },

  // Safe browser-side file preview storage (for uploaded PDFs/images within quota)
  saveFilePreview(storageKey, file) {
    return new Promise((resolve) => {
      if (!file) return resolve({ stored: false, reason: 'no_file' });
      if (file.size > FILE_RULES.LOCAL_PREVIEW_MAX_BYTES) {
        return resolve({
          stored: false,
          reason: 'size_limit',
          message: 'فراداده فایل ثبت شد؛ به دلیل محدودیت حافظه مرورگر (LocalStorage)، پیش‌نمایش محلی فقط برای فایل‌های زیر ۱.۲ مگابایت ذخیره می‌شود.'
        });
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const previews = JSON.parse(localStorage.getItem(FILE_PREVIEW_KEY) || '{}');
          previews[storageKey] = {
            name: file.name,
            type: file.type,
            dataUrl: reader.result
          };
          localStorage.setItem(FILE_PREVIEW_KEY, JSON.stringify(previews));
          resolve({ stored: true });
        } catch {
          resolve({
            stored: false,
            reason: 'quota',
            message: 'حافظه LocalStorage مرورگر پر است؛ تنها فراداده فایل ذخیره شد.'
          });
        }
      };
      reader.onerror = () => resolve({ stored: false, reason: 'read_error' });
      reader.readAsDataURL(file);
    });
  },

  getFilePreview(storageKey) {
    try {
      const previews = JSON.parse(localStorage.getItem(FILE_PREVIEW_KEY) || '{}');
      return previews[storageKey] || null;
    } catch {
      return null;
    }
  },

  deleteFilePreview(storageKey) {
    try {
      const previews = JSON.parse(localStorage.getItem(FILE_PREVIEW_KEY) || '{}');
      delete previews[storageKey];
      localStorage.setItem(FILE_PREVIEW_KEY, JSON.stringify(previews));
    } catch {
      // ignore
    }
  }
};

export const DataRepository = {
  getAll(collection) {
    const db = StorageService.getDb();
    return db && Array.isArray(db[collection]) ? [...db[collection]] : [];
  },

  getById(collection, id) {
    const numId = Number(id);
    return this.getAll(collection).find((item) => item.id === numId) || null;
  },

  nextId(collection) {
    const list = this.getAll(collection);
    if (list.length === 0) return 1;
    return Math.max(...list.map((i) => Number(i.id) || 0)) + 1;
  },

  insert(collection, record) {
    const db = StorageService.getDb();
    if (!db[collection]) db[collection] = [];
    const newRecord = { ...record, id: record.id ?? this.nextId(collection) };
    db[collection].push(newRecord);
    StorageService.commit();
    return newRecord;
  },

  replaceAll(collection, records) {
    const db = StorageService.getDb();
    db[collection] = Array.isArray(records) ? records : [];
    StorageService.commit();
    return db[collection];
  },

  update(collection, id, patch) {
    const db = StorageService.getDb();
    const numId = Number(id);
    const idx = db[collection].findIndex((item) => item.id === numId);
    if (idx === -1) return null;
    db[collection][idx] = { ...db[collection][idx], ...patch, id: numId };
    StorageService.commit();
    return db[collection][idx];
  },

  remove(collection, id) {
    const db = StorageService.getDb();
    const numId = Number(id);
    const before = db[collection].length;
    db[collection] = db[collection].filter((item) => item.id !== numId);
    if (db[collection].length !== before) {
      StorageService.commit();
      return true;
    }
    return false;
  },

  removeWhere(collection, predicate) {
    const db = StorageService.getDb();
    const before = db[collection].length;
    db[collection] = db[collection].filter((item) => !predicate(item));
    const removed = before - db[collection].length;
    if (removed > 0) StorageService.commit();
    return removed;
  },

  logActivity(userId, action, entityType, entityId, description) {
    return this.insert('activityLogs', {
      user_id: userId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      description,
      created_at: new Date().toISOString()
    });
  }
};
