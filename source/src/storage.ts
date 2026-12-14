// التخزين المحلي: الميديا والقصص اللي هو بيكتبها بنفسه في الموقع.
// بيتخزن في المتصفح على جهازه (IndexedDB)، ويفضل موجود بعد ما يقفل الصفحة.

export type MediaKind = 'video' | 'image';

export type MediaItem = {
    id: string;
    name: string;
    kind: MediaKind;
    type: string;
    size: number;
    addedAt: number;
    data: ArrayBuffer;
};

export function mediaBlob(item: MediaItem): Blob {
    return new Blob([item.data], { type: item.type || (item.kind === 'video' ? 'video/mp4' : 'image/jpeg') });
}

export type LocalBlock =
    | { type: 'text'; text: string; key?: string }
    | { type: 'image'; mediaId: string; caption: string; key?: string }
    | { type: 'video'; mediaId: string; caption: string; key?: string };

export type LocalStory = {
    id: string;
    title: string;
    backgroundId: string | null;
    blocks: LocalBlock[];
    updatedAt: number;
};

const DB_NAME = 'hk-author';
const DB_VERSION = 2;

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        // لو تاب تاني فاتح نسخة قديمة من قاعدة البيانات، الفتح بيتعلق.
        // بنرفض بعد فترة بدل ما الصفحة تفضل فاضية.
        let settled = false;
        const fail = () => {
            if (settled) return;
            settled = true;
            reject(new Error('idb-blocked'));
        };
        const timer = setTimeout(fail, 4000);
        request.onblocked = () => {
            // بنسيب المحاولة تكمل، بس من غير ما نعلّق الصفحة
            setTimeout(fail, 1500);
        };
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'id' });
            if (!db.objectStoreNames.contains('stories')) db.createObjectStore('stories', { keyPath: 'id' });
            if (!db.objectStoreNames.contains('session')) db.createObjectStore('session', { keyPath: 'id' });
        };
        request.onsuccess = () => {
            clearTimeout(timer);
            if (settled) {
                request.result.close();
                return;
            }
            settled = true;
            resolve(request.result);
        };
        request.onerror = () => {
            clearTimeout(timer);
            if (settled) return;
            settled = true;
            reject(request.error);
        };
    });
}

function done(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

async function getAll<T>(store: string): Promise<T[]> {
    const db = await openDb();
    try {
        const tx = db.transaction(store, 'readonly');
        const request = tx.objectStore(store).getAll();
        await done(tx);
        return request.result as T[];
    } finally {
        db.close();
    }
}

async function put(store: string, value: unknown): Promise<void> {
    const db = await openDb();
    try {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).put(value as never);
        await done(tx);
    } finally {
        db.close();
    }
}

async function remove(store: string, key: string): Promise<void> {
    const db = await openDb();
    try {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).delete(key);
        await done(tx);
    } finally {
        db.close();
    }
}

export async function loadMedia(): Promise<MediaItem[]> {
    const list = await getAll<MediaItem>('media');
    return list.sort((a, b) => b.addedAt - a.addedAt);
}

export function saveMedia(item: MediaItem): Promise<void> {
    return put('media', item);
}

export function deleteMedia(id: string): Promise<void> {
    return remove('media', id);
}

export async function loadStories(): Promise<LocalStory[]> {
    const list = await getAll<LocalStory>('stories');
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveStory(story: LocalStory): Promise<void> {
    return put('stories', story);
}

export function deleteStory(id: string): Promise<void> {
    return remove('stories', id);
}

export function newId(prefix: string): string {
    const rand = Math.random().toString(36).slice(2, 10);
    return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

// مفتاح الفتح المحفوظ: عشان الموقع يفضل مفتوح بعد ما يقفل الصفحة.
const SESSION_KEY = 'unlock';

export async function loadSessionKey(): Promise<CryptoKey | null> {
    const db = await openDb();
    try {
        const tx = db.transaction('session', 'readonly');
        const request = tx.objectStore('session').get(SESSION_KEY);
        await done(tx);
        const record = request.result as { key: CryptoKey; expiresAt: number } | undefined;
        if (!record) return null;
        if (record.expiresAt && record.expiresAt < Date.now()) return null;
        return record.key || null;
    } catch {
        return null;
    } finally {
        db.close();
    }
}

export async function saveSessionKey(key: CryptoKey, days = 30): Promise<void> {
    const db = await openDb();
    try {
        const tx = db.transaction('session', 'readwrite');
        tx.objectStore('session').put({ id: SESSION_KEY, key, expiresAt: Date.now() + days * 86400000 });
        await done(tx);
    } catch {
        /* لو المتصفح رفض يحفظ المفتاح، الباسورد هيتطلب تاني، وده مش مشكلة */
    } finally {
        db.close();
    }
}

export async function clearSessionKey(): Promise<void> {
    const db = await openDb();
    try {
        const tx = db.transaction('session', 'readwrite');
        tx.objectStore('session').delete(SESSION_KEY);
        await done(tx);
    } finally {
        db.close();
    }
}

export async function storageInfo(): Promise<{ usage: number; quota: number } | null> {
    if (!navigator.storage || !navigator.storage.estimate) return null;
    try {
        const est = await navigator.storage.estimate();
        return { usage: est.usage || 0, quota: est.quota || 0 };
    } catch {
        return null;
    }
}
