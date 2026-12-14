// نسخة احتياطية: بتنزّل كل الحكايات والميديا في ملف واحد، وترجّعهم تاني.
import { loadMedia, loadStories, saveMedia, saveStory, type LocalStory, type MediaItem } from './storage';

type BackupMedia = {
    id: string;
    name: string;
    kind: 'video' | 'image';
    type: string;
    size: number;
    addedAt: number;
    data: string;
};

type Backup = {
    v: 1;
    exportedAt: number;
    stories: LocalStory[];
    media: BackupMedia[];
};

function abToB64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)) as unknown as number[]);
    }
    return btoa(binary);
}

function b64ToAb(base64: string): ArrayBuffer {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
}

export async function buildBackup(): Promise<Blob> {
    const [stories, media] = await Promise.all([loadStories(), loadMedia()]);
    const payload: Backup = {
        v: 1,
        exportedAt: Date.now(),
        stories,
        media: media.map((item) => ({
            id: item.id,
            name: item.name,
            kind: item.kind,
            type: item.type,
            size: item.size,
            addedAt: item.addedAt,
            data: abToB64(item.data),
        })),
    };
    return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

export async function restoreBackup(file: File): Promise<{ stories: number; media: number }> {
    const text = await file.text();
    const parsed = JSON.parse(text) as Backup;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.stories)) {
        throw new Error('bad-file');
    }
    for (const item of parsed.media || []) {
        const media: MediaItem = {
            id: item.id,
            name: item.name || 'ملف',
            kind: item.kind === 'video' ? 'video' : 'image',
            type: item.type || '',
            size: item.size || 0,
            addedAt: item.addedAt || Date.now(),
            data: b64ToAb(item.data),
        };
        await saveMedia(media);
    }
    for (const story of parsed.stories) {
        await saveStory(story);
    }
    return { stories: parsed.stories.length, media: (parsed.media || []).length };
}

export function downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}
