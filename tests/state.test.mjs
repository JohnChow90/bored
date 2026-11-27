// 任务 9：本地状态适配层测试（含测试替身）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  defaultState,
  createMemoryStorage,
  createLocalStorageStore,
  detectStorage,
  loadState,
  saveState,
} from '../src/core/state.js';

test('内存存储：读写往返', async () => {
  const storage = createMemoryStorage();
  const state = { seenIds: ['p001', 'p002'], lastId: 'p002', usageCount: 3, lastOpenedAt: 1700000000000 };
  assert.equal(await saveState(storage, state), true);
  const loaded = await loadState(storage);
  assert.deepEqual(loaded, state);
});

test('空存储返回默认状态', async () => {
  const loaded = await loadState(createMemoryStorage());
  assert.deepEqual(loaded, defaultState());
});

test('部分数据与默认状态合并，非法字段被清洗', async () => {
  const storage = createMemoryStorage();
  await storage.set(STORAGE_KEY, { seenIds: ['p001', 42, 'p002'], lastId: 7, usageCount: 'x', lastOpenedAt: 123 });
  const state = await loadState(storage);
  assert.deepEqual(state, {
    seenIds: ['p001', 'p002'],
    lastId: null,
    usageCount: 0,
    lastOpenedAt: 123,
  });
});

test('存储读取抛错时静默降级为默认状态', async () => {
  const broken = {
    kind: 'broken',
    async get() { throw new Error('storage unavailable'); },
    async set() { throw new Error('storage unavailable'); },
  };
  const state = await loadState(broken);
  assert.deepEqual(state, defaultState());
  assert.equal(await saveState(broken, defaultState()), false);
});

test('localStorage 测试替身：JSON 往返', async () => {
  const backing = new Map();
  const fakeLocalStorage = {
    getItem: k => (backing.has(k) ? backing.get(k) : null),
    setItem: (k, v) => backing.set(k, String(v)),
  };
  const storage = createLocalStorageStore(fakeLocalStorage);
  const state = { seenIds: ['p006'], lastId: 'p006', usageCount: 1, lastOpenedAt: 42 };
  await saveState(storage, state);
  assert.deepEqual(JSON.parse(backing.get(STORAGE_KEY)), state);
  assert.deepEqual(await loadState(storage), state);
});

test('localStorage 数据损坏时当作空状态', async () => {
  const backing = new Map([[STORAGE_KEY, '{broken json']]);
  const storage = createLocalStorageStore({
    getItem: k => backing.get(k) ?? null,
    setItem: (k, v) => backing.set(k, v),
  });
  assert.deepEqual(await loadState(storage), defaultState());
});

test('chrome.storage 测试替身：对象往返', async () => {
  const backing = new Map();
  const fakeChrome = {
    storage: {
      local: {
        async get(key) {
          return backing.has(key) ? { [key]: backing.get(key) } : {};
        },
        async set(obj) {
          for (const [k, v] of Object.entries(obj)) backing.set(k, v);
        },
      },
    },
  };
  const { createChromeStorage } = await import('../src/core/state.js');
  const storage = createChromeStorage(fakeChrome);
  const state = { seenIds: ['p010'], lastId: 'p010', usageCount: 2, lastOpenedAt: null };
  await saveState(storage, state);
  assert.deepEqual(await loadState(storage), state);
});

test('detectStorage 返回满足契约的存储实现', () => {
  const storage = detectStorage();
  assert.ok(storage && typeof storage.get === 'function' && typeof storage.set === 'function');
  assert.ok(typeof storage.kind === 'string');
});
