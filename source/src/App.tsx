import React, { useEffect, useMemo, useRef, useState } from 'react';
import { openStories, openWithSavedKey } from './crypto';
import { parseStories, sectionize, excerpt, wordCount } from './stories';
import type { Block, Story } from './stories';
import { MEDIA } from './media';
import {
    clearSessionKey,
    loadSessionKey,
    saveSessionKey,
    deleteMedia as removeMedia,
    deleteStory as removeStory,
    loadMedia,
    loadStories,
    newId,
    mediaBlob,
    saveMedia,
    saveStory,
    type LocalStory,
    type MediaItem,
} from './storage';
import { Editor, MediaLibrary } from './editor';
import { buildBackup, downloadBlob, restoreBackup } from './backup';

const MEDIA_MAP: Record<string, string> = {
    'videos/sample-loop.mp4': MEDIA.loop,
    'images/sample-poster.jpg': MEDIA.poster,
    'videos/sample-inline.mp4': MEDIA.inlineVideo,
    'images/sample-inline.jpg': MEDIA.inlineImage,
};

function resolveMedia(src: string): string {
    return MEDIA_MAP[src.replace(/^\.?\//, '')] || '';
}

function seedStory(raw: Story): Story {
    return {
        ...raw,
        id: `seed:${raw.id}`,
        video: resolveMedia(raw.video),
        poster: resolveMedia(raw.poster),
        blocks: raw.blocks.map((block) =>
            block.type === 'text' ? block : { ...block, src: resolveMedia(block.src) }
        ),
    };
}

function localStory(raw: LocalStory, urls: Map<string, string>): Story {
    const blocks: Block[] = raw.blocks.map((block) =>
        block.type === 'text'
            ? { type: 'text', text: block.text }
            : { type: block.type, src: urls.get(block.mediaId) || '', caption: block.caption }
    );
    const firstImage = raw.blocks.find((block) => block.type === 'image');
    return {
        id: `local:${raw.id}`,
        title: raw.title,
        video: raw.backgroundId ? urls.get(raw.backgroundId) || '' : '',
        poster: firstImage ? urls.get(firstImage.mediaId) || '' : '',
        blocks,
    };
}

function Inline({ src, caption, kind }: { src: string; caption: string; kind: 'image' | 'video' }) {
    if (!src) return null;
    return (
        <figure className="hk-fig">
            {kind === 'video'
                ? <video className="hk-inline" src={src} controls playsInline preload="metadata" />
                : <img className="hk-inline" src={src} alt={caption} loading="lazy" />}
            {caption ? <figcaption className="hk-cap">{caption}</figcaption> : null}
        </figure>
    );
}

function BlockView({ block }: { block: Block }) {
    if (block.type === 'text') return <p className="hk-p">{block.text}</p>;
    return <Inline src={block.src} caption={block.caption} kind={block.type} />;
}

function Backdrop({ poster, video, fixed }: { poster?: string; video?: string; fixed?: boolean }) {
    const ref = useRef<HTMLVideoElement | null>(null);
    const posterSrc = poster === undefined ? MEDIA.poster : poster;
    const videoSrc = video === undefined ? MEDIA.loop : video;
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.muted = true;
        const play = el.play();
        if (play && typeof play.catch === 'function') play.catch(() => undefined);
    }, [videoSrc]);
    return (
        <div className={fixed ? 'hk-backdrop hk-backdrop--fixed' : 'hk-backdrop'} aria-hidden="true">
            {posterSrc ? <img className="hk-bg-img" src={posterSrc} alt="" /> : null}
            {videoSrc ? <video className="hk-bg-vid" ref={ref} src={videoSrc} autoPlay muted loop playsInline preload="auto" /> : null}
            <span className="hk-veil" />
        </div>
    );
}

function Gate({ onOpen }: { onOpen: (stories: Story[], key: CryptoKey) => void }) {
    const [pw, setPw] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function submit(event?: React.FormEvent) {
        if (event) event.preventDefault();
        if (busy || !pw) return;
        setBusy(true);
        setError('');
        try {
            const opened = await openStories(pw);
            const list = parseStories(opened.text);
            if (!list.length) {
                setError('الملف اتفك لكن مفيش قصص فيه.');
                return;
            }
            setPw('');
            onOpen(list, opened.key);
        } catch (err) {
            setError('الباسورد غلط، جرّب تاني.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="hk-gate">
            <Backdrop />
            <div className="hk-gate-box">
                <p className="hk-kicker">حكايات من التاريخ</p>
                <h1 className="hk-gate-title">الموقع مقفول</h1>
                <p className="hk-gate-sub">
                    اكتب الباسورد عشان تفتح الحكايات. مفيش أي حكاية أو نص بيتحمّل قبل كده.
                </p>
                <input
                    className="hk-input"
                    type="password"
                    dir="ltr"
                    value={pw}
                    onChange={(event) => setPw(event.target.value)}
                    placeholder="الباسورد"
                    aria-label="الباسورد"
                    autoComplete="current-password"
                    onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}
                />
                <button className="hk-btn" type="button" onClick={() => submit()} disabled={busy || !pw}>
                    {busy ? 'بيفتح…' : 'افتح'}
                </button>
                {error ? <p className="hk-error">{error}</p> : null}
                <p className="hk-note">
                    عايز تغيّر الباسورد؟ قول لمساعدك في المحادثة، وهو بيغيّره في دقيقة.
                </p>
            </div>
        </div>
    );
}

type HomeProps = {
    stories: Story[];
    localIds: Set<string>;
    onPick: (story: Story) => void;
    onWrite: () => void;
    onLibrary: () => void;
};

function Home({ stories, localIds, onPick, onWrite, onLibrary }: HomeProps) {
    return (
        <div className="hk-home">
            <header className="hk-head">
                <p className="hk-kicker">حكايات من التاريخ</p>
                <h1 className="hk-title">الحكايات</h1>
                <p className="hk-sub">
                    {stories.length === 1 ? 'حكاية واحدة' : `${stories.length} حكايات`}
                    {' · '}مقفولة عليك انت بس
                </p>
            </header>
            <div className="hk-actions">
                <button className="hk-btn" type="button" onClick={onWrite}>اكتب حكاية</button>
                <button className="hk-btn hk-btn-soft" type="button" onClick={onLibrary}>مكتبة الميديا</button>
            </div>
            <ul className="hk-list">
                {stories.map((story, index) => (
                    <li key={story.id}>
                        <button className="hk-card" type="button" onClick={() => onPick(story)}>
                            {story.poster || story.video ? (
                                <img className="hk-card-img" src={story.poster || undefined} alt="" loading="lazy" />
                            ) : (
                                <span className="hk-card-img hk-card-blank" />
                            )}
                            <span className="hk-card-shade" aria-hidden="true" />
                            <span className="hk-card-body">
                                <span className="hk-card-kicker">
                                    حكاية {index + 1}
                                    {localIds.has(story.id) ? ' · على الجهاز' : ''}
                                </span>
                                <span className="hk-card-title">{story.title}</span>
                                <span className="hk-card-ex">{excerpt(story)}</span>
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
            <footer className="hk-foot">
                <button
                    className="hk-link"
                    type="button"
                    onClick={() => {
                        void clearSessionKey().finally(() => window.location.reload());
                    }}
                >
                    اقفل الموقع
                </button>
            </footer>
        </div>
    );
}

function StoryView({ story, onBack }: { story: Story; onBack: () => void }) {
    const sections = sectionize(story.blocks, 8);
    const minutes = Math.max(1, Math.round(wordCount(story) / 150));

    return (
        <div className="hk-story">
            <nav className="hk-nav">
                <button className="hk-link" type="button" onClick={onBack}>
                    → كل الحكايات
                </button>
            </nav>
            <Backdrop poster={story.poster} video={story.video} fixed />
            {sections.map((section, index) => (
                <section className="hk-sec" key={index}>
                    <div className="hk-body">
                        {index === 0 ? (
                            <>
                                <p className="hk-kicker">حكاية</p>
                                <h1 className="hk-title">{story.title}</h1>
                                <p className="hk-meta">قراءة في {minutes} دقيقة</p>
                            </>
                        ) : null}
                        {section.map((block, i) => <BlockView key={i} block={block} />)}
                        {index === sections.length - 1 ? (
                            <button className="hk-link hk-end" type="button" onClick={onBack}>
                                ارجع لكل الحكايات
                            </button>
                        ) : null}
                    </div>
                </section>
            ))}
        </div>
    );
}

type View =
    | { kind: 'home' }
    | { kind: 'story'; id: string }
    | { kind: 'editor'; id: string | null }
    | { kind: 'library' };

export function App() {
    const [seeds, setSeeds] = useState<Story[] | null>(null);
    const [restoring, setRestoring] = useState(true);
    const [local, setLocal] = useState<LocalStory[]>([]);
    const [media, setMedia] = useState<MediaItem[]>([]);
    const [view, setView] = useState<View>({ kind: 'home' });
    const [backupNote, setBackupNote] = useState('');

    const urls = useMemo(() => {
        const map = new Map<string, string>();
        media.forEach((item) => map.set(item.id, URL.createObjectURL(mediaBlob(item))));
        return map;
    }, [media]);

    useEffect(() => {
        let alive = true;
        const guard = setTimeout(() => { if (alive) setRestoring(false); }, 5000);
        (async () => {
            try {
                const saved = await loadSessionKey();
                if (saved) {
                    const text = await openWithSavedKey(saved);
                    const list = parseStories(text);
                    if (alive && list.length) setSeeds(list.map(seedStory));
                }
            } catch {
                /* مفتاح قديم مش صالح: نطلب الباسورد */
            } finally {
                clearTimeout(guard);
                if (alive) setRestoring(false);
            }
        })();
        return () => { alive = false; clearTimeout(guard); };
    }, []);

    useEffect(() => {
        if (!seeds) return;
        let alive = true;
        (async () => {
            const [stories, files] = await Promise.all([loadStories(), loadMedia()]);
            if (!alive) return;
            setLocal(stories);
            setMedia(files);
        })();
        return () => { alive = false; };
    }, [seeds]);

    if (!seeds) {
        if (restoring) {
            return <div className="hk-root" dir="rtl" lang="ar" />;
        }
        return (
            <div className="hk-root" dir="rtl" lang="ar">
                <Gate
                    onOpen={(list, key) => {
                        void saveSessionKey(key);
                        setSeeds(list.map(seedStory));
                    }}
                />
            </div>
        );
    }

    const localIds = new Set(local.map((story) => `local:${story.id}`));
    const all: Story[] = [...local.map((story) => localStory(story, urls)), ...seeds];

    async function addMedia(files: File[]): Promise<MediaItem[]> {
        const added: MediaItem[] = [];
        for (const file of files) {
            const item: MediaItem = {
                id: newId('media'),
                name: file.name || 'ملف',
                kind: file.type.startsWith('video') ? 'video' : 'image',
                type: file.type,
                size: file.size,
                addedAt: Date.now(),
                data: await file.arrayBuffer(),
            };
            await saveMedia(item);
            added.push(item);
        }
        setMedia(await loadMedia());
        return added;
    }

    async function handleSave(story: LocalStory) {
        await saveStory(story);
        setLocal(await loadStories());
        setView({ kind: 'home' });
    }

    async function handleDeleteStory(id: string) {
        await removeStory(id);
        setLocal(await loadStories());
        setView({ kind: 'home' });
    }

    async function handleDeleteMedia(id: string) {
        await removeMedia(id);
        setMedia(await loadMedia());
    }

    return (
        <div className="hk-root" dir="rtl" lang="ar">
            {view.kind === 'home' ? (
                <Home
                    stories={all}
                    localIds={localIds}
                    onPick={(story) => setView({ kind: 'story', id: story.id })}
                    onWrite={() => setView({ kind: 'editor', id: null })}
                    onLibrary={() => setView({ kind: 'library' })}
                />
            ) : null}
            {view.kind === 'story' ? (
                (() => {
                    const story = all.find((item) => item.id === view.id);
                    return story ? <StoryView story={story} onBack={() => setView({ kind: 'home' })} /> : null;
                })()
            ) : null}
            {view.kind === 'editor' ? (
                <Editor
                    story={view.id ? local.find((item) => item.id === view.id) || null : null}
                    media={media}
                    urls={urls}
                    onSave={handleSave}
                    onDelete={handleDeleteStory}
                    onClose={() => setView({ kind: 'home' })}
                    onUpload={addMedia}
                />
            ) : null}
            {view.kind === 'library' ? (
                <MediaLibrary
                    media={media}
                    urls={urls}
                    onUpload={addMedia}
                    onDelete={handleDeleteMedia}
                    onClose={() => setView({ kind: 'home' })}
                    backupNote={backupNote}
                    onExport={async () => {
                        try {
                            const blob = await buildBackup();
                            const stamp = new Date().toISOString().slice(0, 10);
                            downloadBlob(blob, `حكايات-نسخة-${stamp}.json`);
                            setBackupNote('النسخة اتنزّلت. احتفظ بها بره الموقع.');
                        } catch {
                            setBackupNote('مش قادر أعمل النسخة. جرّب تاني.');
                        }
                    }}
                    onImport={async (file) => {
                        try {
                            const result = await restoreBackup(file);
                            setLocal(await loadStories());
                            setMedia(await loadMedia());
                            setBackupNote(`تم الاسترجاع: ${result.stories} حكاية و ${result.media} ملف.`);
                        } catch {
                            setBackupNote('الملف مش نسخة صالحة.');
                        }
                    }}
                />
            ) : null}
        </div>
    );
}
