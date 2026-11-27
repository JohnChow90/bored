// 本地状态适配层（任务 9 / 开发计划 §八）：
//   插件端   → chrome.storage.local
//   网页端   → localStorage
//   不可用时 → 内存兜底（静默降级，不阻断答题）
// 统一版本化 key：bored.v1.state；只保存 seenIds / lastId / usageCount / lastOpenedAt。

export const STORAGE_KEY = 'bored.v1.state';

export function defaultState() {
  return { seenIds: [], lastId: null, usageCount: 0, lastOpenedAt: null };
}

// 测试替身：进程内 Map 存储
export function createMemoryStorage() {
  const map = new Map();
  return {
    kind: 'memory',
    async get(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async set(key, value) {
      map.set(key, value);
    },
  };
}

// chrome.storage.local 包装（Manifest V3 支持 Promise）
export function createChromeStorage(chrome) {
  if (!chrome || !chrome.storage || !chrome.storage.local) return null;
  return {
    kind: 'chrome.storage.local',
    async get(key) {
      const result = await chrome.storage.local.get(key);
      return Object.prototype.hasOwnProperty.call(result, key) ? result[key] : null;
    },
    async set(key, value) {
      await chrome.storage.local.set({ [key]: value });
    },
  };
}

// localStorage 包装（网页端）
export function createLocalStorageStore(localStorageRef) {
  if (!localStorageRef || typeof localStorageRef.getItem !== 'function') return null;
  return {
    kind: 'localStorage',
    async get(key) {
      const raw = localStorageRef.getItem(key);
      if (raw == null) return null;
      try {
        return JSON.parse(raw);
      } catch {
        return null; // 数据损坏：当作空状态，静默降级
      }
    },
    async set(key, value) {
      localStorageRef.setItem(key, JSON.stringify(value));
    },
  };
}

// 运行环境探测：chrome.storage → localStorage → 内存
export function detectStorage() {
  const g = globalThis;
  try {
    const chromeStore = createChromeStorage(g.chrome);
    if (chromeStore) return chromeStore;
  } catch { /* fallthrough */ }
  try {
    if (typeof g.localStorage !== 'undefined') {
      const store = createLocalStorageStore(g.localStorage);
      if (store) return store;
    }
  } catch { /* 某些环境访问 localStorage 即抛错 */ }
  return createMemoryStorage();
}

// 读取状态：任何失败都返回默认状态（静默降级，不阻断答题）
export async function loadState(storage) {
  try {
    const raw = await storage.get(STORAGE_KEY);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultState();
    return {
      ...defaultState(),
      seenIds: Array.isArray(raw.seenIds) ? raw.seenIds.filter(id => typeof id === 'string') : [],
      lastId: typeof raw.lastId === 'string' ? raw.lastId : null,
      usageCount: Number.isInteger(raw.usageCount) && raw.usageCount >= 0 ? raw.usageCount : 0,
      lastOpenedAt: Number.isFinite(raw.lastOpenedAt) ? raw.lastOpenedAt : null,
    };
  } catch {
    return defaultState();
  }
}

// 保存状态：失败只返回 false，绝不抛异常
export async function saveState(storage, state) {
  try {
    await storage.set(STORAGE_KEY, state);
    return true;
  } catch {
    return false;
  }
}
