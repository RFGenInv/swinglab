import { openDB, type IDBPDatabase } from 'idb';
import type { Session } from './types';

let dbp: Promise<IDBPDatabase> | null = null;

function db() {
  if (!dbp) {
    dbp = openDB('swinglab', 1, {
      upgrade(d) {
        const store = d.createObjectStore('sessions', { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt');
      },
    });
  }
  return dbp;
}

export async function saveSession(s: Session) {
  await (await db()).put('sessions', s);
}

export async function getSessions(): Promise<Session[]> {
  const all = (await (await db()).getAll('sessions')) as Session[];
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteSession(id: string) {
  await (await db()).delete('sessions', id);
}

export async function exportBackup(): Promise<Blob> {
  const sessions = await getSessions();
  const data = { app: 'SwingLab', version: 1, exportedAt: new Date().toISOString(), sessions };
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

/** Adds sessions from a backup file. Existing sessions with the same id are replaced. */
export async function importBackup(file: File): Promise<number> {
  const data = JSON.parse(await file.text());
  const list: Session[] = Array.isArray(data) ? data : data.sessions;
  if (!Array.isArray(list)) throw new Error('This file is not a SwingLab backup.');
  const d = await db();
  const tx = d.transaction('sessions', 'readwrite');
  let n = 0;
  for (const s of list) {
    if (s && typeof s.id === 'string' && typeof s.createdAt === 'number') {
      await tx.store.put(s);
      n++;
    }
  }
  await tx.done;
  return n;
}

/** Asks the browser not to clear our data when the phone runs low on space. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* ignore */
  }
  return false;
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
