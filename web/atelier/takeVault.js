import { STYLE_PRESET_ORDER, STYLE_PRESET_STAMPS, createDefaultStampLevels } from "/static/studio/presets.js?v=air16";

/**
 * IndexedDB vault for AI-generated accompaniment takes & last hummed input.
 * Keeps up to MAX_TAKES locally so users can compare recent takes,
 * survive page refreshes, and pick any take for each greeting card.
 */

const DB_NAME = "air_de_noel_takes_v1";
const DB_VERSION = 1;
const STORE_TAKES = "takes";
const STORE_SESSION = "session";
const MAX_TAKES = 8;

function cloneBuffer(buf) {
  if (!buf) return null;
  if (buf instanceof ArrayBuffer) return buf.slice(0);
  if (ArrayBuffer.isView(buf)) {
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  }
  return null;
}

function makeTakeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `take_${crypto.randomUUID()}`;
  }
  return `take_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function openVaultDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_TAKES)) {
        db.createObjectStore(STORE_TAKES, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_SESSION)) {
        db.createObjectStore(STORE_SESSION, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

function idbGetAll(db, storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error || new Error("IDB getAll failed"));
  });
}

function idbGet(db, storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error || new Error("IDB get failed"));
  });
}

function idbPut(db, storeName, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.put(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IDB put failed"));
  });
}

function idbDelete(db, storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error("IDB delete failed"));
  });
}

function snapshotTake(record) {
  if (!record) return null;
  const preset = !record.isCustomMix && STYLE_PRESET_ORDER.includes(record.preset) ? record.preset : null;
  const levels = record.stampLevels || {};
  const stampLevels = createDefaultStampLevels();
  if (preset) {
    Object.assign(stampLevels, STYLE_PRESET_STAMPS[preset]);
  } else {
    const oldIds = { piano: "gingerbread_jazz", strings: "angel_choir", saxophone: "lofi_candy" };
    for (const id of Object.keys(stampLevels)) {
      stampLevels[id] = (levels[id] ?? levels[oldIds[id]]) ? 1 : 0;
    }
  }
  return {
    id: record.id,
    index: record.index,
    createdAt: record.createdAt,
    preset,
    stampLevels,
    audioBytes: cloneBuffer(record.audioBytes),
    contentType: record.contentType || "audio/wav",
    durationSec: Number(record.durationSec || 0),
  };
}

export function createTakeVault() {
  let db = null;
  let memoryOnly = false;
  let takes = [];
  let activeTakeId = "";
  let nextIndex = 1;
  let lastInputRecord = null;
  let initPromise = null;

  async function persistSessionMeta() {
    if (!db || memoryOnly) return;
    try {
      await idbPut(db, STORE_SESSION, {
        key: "meta",
        activeTakeId,
        nextIndex,
        updatedAt: Date.now(),
      });
    } catch (err) {
      console.warn("[Snowglobe:TakeVault] Failed to persist session meta:", err);
    }
  }

  async function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      try {
        db = await openVaultDb();
        const [rawTakes, meta, inputRec] = await Promise.all([
          idbGetAll(db, STORE_TAKES),
          idbGet(db, STORE_SESSION, "meta"),
          idbGet(db, STORE_SESSION, "last_input_wav"),
        ]);

        takes = rawTakes
          .filter((r) => r && r.id && r.audioBytes)
          .sort((a, b) => (a.index || 0) - (b.index || 0) || (a.createdAt || 0) - (b.createdAt || 0));

        if (takes.length > MAX_TAKES) {
          const overflow = takes.slice(0, takes.length - MAX_TAKES);
          takes = takes.slice(takes.length - MAX_TAKES);
          for (const old of overflow) {
            idbDelete(db, STORE_TAKES, old.id).catch(() => {});
          }
        }

        const maxIdx = takes.reduce((m, r) => Math.max(m, Number(r.index || 0)), 0);
        nextIndex = Math.max(Number(meta?.nextIndex || 1), maxIdx + 1);

        if (meta?.activeTakeId && takes.some((t) => t.id === meta.activeTakeId)) {
          activeTakeId = meta.activeTakeId;
        } else if (takes.length > 0) {
          activeTakeId = takes[takes.length - 1].id;
        } else {
          activeTakeId = "";
        }

        if (inputRec && inputRec.audioBytes) {
          lastInputRecord = {
            key: "last_input_wav",
            audioBytes: cloneBuffer(inputRec.audioBytes),
            contentType: inputRec.contentType || "audio/wav",
            durationSec: Number(inputRec.durationSec || 0),
            updatedAt: Number(inputRec.updatedAt || Date.now()),
          };
        }

        console.info(
          `[Snowglobe:TakeVault] Restored ${takes.length} take(s), active=${activeTakeId || "none"}, hasInput=${Boolean(lastInputRecord)}`
        );
      } catch (err) {
        memoryOnly = true;
        db = null;
        console.warn("[Snowglobe:TakeVault] IndexedDB unavailable, using in-memory fallback:", err);
      }

      return {
        takes: getTakes(),
        activeTakeId,
        hasInput: Boolean(lastInputRecord),
      };
    })();
    return initPromise;
  }

  function getTakes() {
    return takes.map((r) => snapshotTake(r));
  }

  function getTakeById(id) {
    if (!id) return null;
    const found = takes.find((r) => r.id === id);
    return found ? snapshotTake(found) : null;
  }

  function getActiveTake() {
    return getTakeById(activeTakeId);
  }

  function getActiveTakeId() {
    return activeTakeId;
  }

  function getLastInputWav() {
    if (!lastInputRecord || !lastInputRecord.audioBytes) return null;
    return {
      bytes: cloneBuffer(lastInputRecord.audioBytes),
      contentType: lastInputRecord.contentType || "audio/wav",
      durationSec: Number(lastInputRecord.durationSec || 0),
    };
  }

  async function saveInputWavBlob(blob, durationSec = 0) {
    if (!blob) return false;
    try {
      const raw = await blob.arrayBuffer();
      const rec = {
        key: "last_input_wav",
        audioBytes: cloneBuffer(raw),
        contentType: blob.type || "audio/wav",
        durationSec: Number(durationSec || 0),
        updatedAt: Date.now(),
      };
      lastInputRecord = rec;
      if (db && !memoryOnly) {
        await idbPut(db, STORE_SESSION, rec);
      }
      return true;
    } catch (err) {
      console.warn("[Snowglobe:TakeVault] Failed to save input WAV:", err);
      return false;
    }
  }

  async function addTake({
    preset = null,
    stampLevels = {},
    audioBytes,
    contentType = "audio/wav",
    durationSec = 0,
  }) {
    const safeBytes = cloneBuffer(audioBytes);
    if (!safeBytes || safeBytes.byteLength === 0) {
      throw new Error("Cannot save empty take audioBytes");
    }

    const record = {
      id: makeTakeId(),
      index: nextIndex,
      createdAt: Date.now(),
      preset,
      stampLevels: { ...(stampLevels || {}) },
      audioBytes: safeBytes,
      contentType: contentType || "audio/wav",
      durationSec: Number(durationSec || 0),
    };
    nextIndex += 1;
    takes.push(record);

    const evicted = [];
    while (takes.length > MAX_TAKES) {
      evicted.push(takes.shift());
    }

    activeTakeId = record.id;

    if (db && !memoryOnly) {
      try {
        await idbPut(db, STORE_TAKES, record);
        for (const old of evicted) {
          await idbDelete(db, STORE_TAKES, old.id);
        }
        await persistSessionMeta();
      } catch (err) {
        console.warn("[Snowglobe:TakeVault] Failed to persist take to IDB:", err);
      }
    }

    console.info(
      `[Snowglobe:TakeVault] Saved take #${record.index} (${record.id}, preset=${record.preset}, dur=${record.durationSec.toFixed(1)}s, total=${takes.length})`
    );
    return snapshotTake(record);
  }

  async function setActiveTake(id) {
    if (!id || !takes.some((r) => r.id === id)) return null;
    activeTakeId = id;
    await persistSessionMeta();
    return getTakeById(id);
  }

  return {
    init,
    getTakes,
    getTakeById,
    getActiveTake,
    getActiveTakeId,
    getLastInputWav,
    saveInputWavBlob,
    addTake,
    setActiveTake,
  };
}
