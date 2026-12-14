import React, { useRef, useState } from 'react';
import type { LocalBlock, LocalStory, MediaItem, MediaKind } from './storage';
import { newId } from './storage';

function fmtSize(bytes: number): string {
    if (bytes > 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} ميجا`;
    return `${Math.max(1, Math.round(bytes / 1024))} كيلو`;
}

export function MediaThumb({ item, url, className, playable }: { item: MediaItem; url: string; className?: string; playable?: boolean }) {
    if (!url) return <span className={className} />;
    if (item.kind === 'video') {
        return playable
            ? <video className={className} src={url} controls playsInline preload="metadata" />
            : <video className={className} src={url} muted playsInline preload="metadata" />;
    }
    return <img className={className} src={url} alt="" loading="lazy" />;
}

type PickerProps = {
    kind: MediaKind;
    media: MediaItem[];
    urls: Map<string, string>;
    onPick: (item: MediaItem) => void;
    onUpload: (files: File[]) => void;
    onClose: () => void;
};

export function MediaPicker({ kind, media, urls, onPick, onUpload, onClose }: PickerProps) {
    const input = useRef<HTMLInputElement | null>(null);
    const list = media.filter((item) => item.kind === kind);
    return (
        <div className="hk-modal" role="dialog" aria-label="اختار من المكتبة">
            <div className="hk-modal-box">
                <div className="hk-modal-head">
                    <h2 className="hk-modal-title">{kind === 'video' ? 'اختار فيديو' : 'اختار صورة'}</h2>
                    <button className="hk-link" type="button" onClick={onClose}>اقفل</button>
                </div>
                <button className="hk-btn hk-btn-soft" type="button" onClick={() => input.current && input.current.click()}>
                    ارفع {kind === 'video' ? 'فيديو' : 'صورة'} من جهازك
                </button>
                <input
                    ref={input}
                    className="hk-hidden"
                    type="file"
                    accept={kind === 'video' ? 'video/*' : 'image/*'}
                    multiple
                    onChange={(event) => {
                        const files = Array.from(event.target.files || []);
                        event.target.value = '';
                        if (files.length) onUpload(files);
                    }}
                />
                {list.length === 0 ? (
                    <p className="hk-note">المكتبة فاضية. ارفع أول ملف من جهازك.</p>
                ) : (
                    <ul className="hk-pick-list">
                        {list.map((item) => (
                            <li key={item.id} className="hk-pick-row">
                                <MediaThumb item={item} url={urls.get(item.id) || ''} className="hk-pick-thumb" playable={item.kind === 'video'} />
                                <span className="hk-pick-name">{item.name}</span>
                                <span className="hk-pick-size">{fmtSize(item.size)}</span>
                                <button className="hk-btn hk-btn-soft hk-pick-use" type="button" onClick={() => onPick(item)}>
                                    استخدمه
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

type EditorProps = {
    story: LocalStory | null;
    media: MediaItem[];
    urls: Map<string, string>;
    onSave: (story: LocalStory) => void;
    onDelete: (id: string) => void;
    onClose: () => void;
    onUpload: (files: File[]) => Promise<MediaItem[]>;
};

export function Editor({ story, media, urls, onSave, onDelete, onClose, onUpload }: EditorProps) {
    const [title, setTitle] = useState(story ? story.title : '');
    const [backgroundId, setBackgroundId] = useState<string | null>(story ? story.backgroundId : null);
    const [blocks, setBlocks] = useState<LocalBlock[]>(story ? story.blocks.map((b) => ({ ...b })) : [{ type: 'text', text: '' }]);
    const [picker, setPicker] = useState<
        { target: 'background'; kind: MediaKind } | { target: 'block'; key: string; kind: MediaKind } | null
    >(null);
    const [busy, setBusy] = useState(false);

    const mediaById = (id: string | null) => (id ? media.find((item) => item.id === id) || null : null);

    function updateBlock(index: number, patch: Partial<LocalBlock>) {
        setBlocks((list) => list.map((block, i) => (i === index ? ({ ...block, ...patch } as LocalBlock) : block)));
    }

    function moveBlock(index: number, delta: number) {
        setBlocks((list) => {
            const next = list.slice();
            const target = index + delta;
            if (target < 0 || target >= next.length) return list;
            const [item] = next.splice(index, 1);
            next.splice(target, 0, item);
            return next;
        });
    }

    function removeBlock(index: number) {
        setBlocks((list) => list.filter((_, i) => i !== index));
    }

    function addBlock(type: 'text' | 'image' | 'video') {
        const key = newId('b');
        if (type === 'text') {
            setBlocks((list) => [...list, { type: 'text', text: '', key }]);
            return;
        }
        setBlocks((list) => [...list, { type, mediaId: '', caption: '', key } as LocalBlock]);
        setPicker({ target: 'block', key, kind: type === 'image' ? 'image' : 'video' });
    }

    function applyPick(item: { id: string }) {
        if (!picker) return;
        if (picker.target === 'background') setBackgroundId(item.id);
        else {
            const key = picker.key;
            setBlocks((list) => list.map((block) => (block.key === key ? ({ ...block, mediaId: item.id } as LocalBlock) : block)));
        }
        setPicker(null);
    }

    async function uploadAndPick(files: File[]) {
        const added = await onUpload(files);
        if (added.length) applyPick(added[0]);
    }

    function save() {
        const clean = blocks.filter((block) => (block.type === 'text' ? block.text.trim() !== '' : block.mediaId !== ''));
        if (!title.trim()) return;
        setBusy(true);
        onSave({
            id: story ? story.id : newId('story'),
            title: title.trim(),
            backgroundId,
            blocks: clean,
            updatedAt: Date.now(),
        });
        setBusy(false);
    }

    const bg = mediaById(backgroundId);

    return (
        <div className="hk-editor">
            <nav className="hk-nav">
                <button className="hk-link" type="button" onClick={onClose}>→ رجوع</button>
            </nav>
            <header className="hk-head">
                <p className="hk-kicker">كتابة</p>
                <h1 className="hk-title">{story ? 'تعديل حكاية' : 'حكاية جديدة'}</h1>
            </header>

            <label className="hk-field">
                <span className="hk-label">عنوان الحكاية</span>
                <input className="hk-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="اكتب العنوان" />
            </label>

            <div className="hk-field">
                <span className="hk-label">خلفية الحكاية</span>
                <div className="hk-bg-row">
                    {bg ? (
                        <MediaThumb item={bg} url={urls.get(bg.id) || ''} className="hk-bg-thumb" playable={bg.kind === 'video'} />
                    ) : (
                        <span className="hk-bg-thumb hk-bg-empty">مفيش خلفية</span>
                    )}
                    <div className="hk-bg-actions">
                        <button className="hk-btn hk-btn-soft" type="button" onClick={() => setPicker({ target: 'background', kind: bg && bg.kind === 'image' ? 'image' : 'video' })}>
                            اختار فيديو أو صورة
                        </button>
                        {backgroundId ? (
                            <button className="hk-link" type="button" onClick={() => setBackgroundId(null)}>شيل الخلفية</button>
                        ) : null}
                    </div>
                </div>
            </div>

            <div className="hk-field">
                <span className="hk-label">الحكاية</span>
                <ul className="hk-blocks">
                    {blocks.map((block, index) => (
                        <li className="hk-block" key={index}>
                            {block.type === 'text' ? (
                                <textarea
                                    className="hk-input hk-textarea"
                                    value={block.text}
                                    rows={4}
                                    placeholder="اكتب فقرة…"
                                    onChange={(event) => updateBlock(index, { text: event.target.value })}
                                />
                            ) : (
                                <div className="hk-block-media">
                                    {block.mediaId ? (
                                        <MediaThumb
                                            item={mediaById(block.mediaId) || ({ kind: block.type } as MediaItem)}
                                            url={urls.get(block.mediaId) || ''}
                                            className="hk-block-thumb"
                                            playable={block.type === 'video'}
                                        />
                                    ) : (
                                        <span className="hk-block-thumb hk-bg-empty">اختار ملف</span>
                                    )}
                                    <div className="hk-block-media-side">
                                        <button className="hk-btn hk-btn-soft" type="button" onClick={() => setPicker({ target: 'block', key: block.key || String(index), kind: block.type === 'image' ? 'image' : 'video' })}>
                                            {block.type === 'image' ? 'غيّر الصورة' : 'غيّر الفيديو'}
                                        </button>
                                        <input
                                            className="hk-input"
                                            value={block.caption}
                                            placeholder="تعليق تحت الملف (اختياري)"
                                            onChange={(event) => updateBlock(index, { caption: event.target.value })}
                                        />
                                    </div>
                                </div>
                            )}
                            <div className="hk-block-tools">
                                <button className="hk-link" type="button" onClick={() => moveBlock(index, -1)} aria-label="فوق">↑</button>
                                <button className="hk-link" type="button" onClick={() => moveBlock(index, 1)} aria-label="تحت">↓</button>
                                <button className="hk-link" type="button" onClick={() => removeBlock(index)}>امسح</button>
                            </div>
                        </li>
                    ))}
                </ul>
                <div className="hk-add-row">
                    <button className="hk-btn hk-btn-soft" type="button" onClick={() => addBlock('text')}>+ كلام</button>
                    <button className="hk-btn hk-btn-soft" type="button" onClick={() => addBlock('image')}>+ صورة</button>
                    <button className="hk-btn hk-btn-soft" type="button" onClick={() => addBlock('video')}>+ فيديو</button>
                </div>
            </div>

            <div className="hk-save-row">
                <button className="hk-btn" type="button" onClick={save} disabled={busy || !title.trim()}>
                    احفظ الحكاية
                </button>
                {story ? (
                    <button
                        className="hk-link hk-danger"
                        type="button"
                        onClick={() => {
                            if (confirm('تمسح الحكاية دي؟')) onDelete(story.id);
                        }}
                    >
                        امسح الحكاية
                    </button>
                ) : null}
            </div>
            <p className="hk-note">الحكاية بتتحفظ على الجهاز ده، وهتلاقيها في القايمة بعد ما تقفل الموقع وتفتحه تاني.</p>

            {picker ? (
                <MediaPicker
                    kind={picker.kind}
                    media={media}
                    urls={urls}
                    onPick={(item) => applyPick(item)}
                    onUpload={uploadAndPick}
                    onClose={() => setPicker(null)}
                />
            ) : null}
        </div>
    );
}

type LibraryProps = {
    media: MediaItem[];
    urls: Map<string, string>;
    onUpload: (files: File[]) => void;
    onDelete: (id: string) => void;
    onClose: () => void;
    onExport: () => void;
    onImport: (file: File) => void;
    backupNote: string;
};

export function MediaLibrary({ media, urls, onUpload, onDelete, onClose, onExport, onImport, backupNote }: LibraryProps) {
    const input = useRef<HTMLInputElement | null>(null);
    const backupInput = useRef<HTMLInputElement | null>(null);
    const total = media.reduce((sum, item) => sum + item.size, 0);
    return (
        <div className="hk-library">
            <nav className="hk-nav">
                <button className="hk-link" type="button" onClick={onClose}>→ رجوع</button>
            </nav>
            <header className="hk-head">
                <p className="hk-kicker">مكتبة الميديا</p>
                <h1 className="hk-title">ملفاتك</h1>
                <p className="hk-sub">{media.length} ملف · {fmtSize(total)} على الجهاز ده</p>
            </header>
            <button className="hk-btn hk-btn-soft" type="button" onClick={() => input.current && input.current.click()}>
                ارفع فيديو أو صورة
            </button>
            <input
                ref={input}
                className="hk-hidden"
                type="file"
                accept="video/*,image/*"
                multiple
                onChange={(event) => {
                    const files = Array.from(event.target.files || []);
                    event.target.value = '';
                    if (files.length) onUpload(files);
                }}
            />
            <div className="hk-backup">
                <p className="hk-label">نسخة احتياطية</p>
                <div className="hk-add-row">
                    <button className="hk-btn hk-btn-soft" type="button" onClick={onExport}>نزّل نسخة</button>
                    <button className="hk-btn hk-btn-soft" type="button" onClick={() => backupInput.current && backupInput.current.click()}>
                        استورد نسخة
                    </button>
                </div>
                <input
                    ref={backupInput}
                    className="hk-hidden"
                    type="file"
                    accept="application/json,.json"
                    onChange={(event) => {
                        const file = (event.target.files || [])[0];
                        event.target.value = '';
                        if (file) onImport(file);
                    }}
                />
                {backupNote ? <p className="hk-note">{backupNote}</p> : null}
                <p className="hk-note">
                    النسخة فيها كل حكاياتك وكل ملفات المكتبة في ملف واحد. نزّلها واحتفظ بها بره الموقع، ولو حصل حاجة استوردها
                    تاني وهي راجعة زي ما كانت.
                </p>
            </div>
            {media.length === 0 ? (
                <p className="hk-note">المكتبة فاضية. ارفع الفيديوهات والصور اللي هتستخدمها في الحكايات.</p>
            ) : (
                <ul className="hk-lib-grid">
                    {media.map((item) => (
                        <li key={item.id} className="hk-lib-item">
                            <MediaThumb item={item} url={urls.get(item.id) || ''} className="hk-lib-thumb" playable={item.kind === 'video'} />
                            <span className="hk-lib-name">{item.name}</span>
                            <span className="hk-lib-meta">{item.kind === 'video' ? 'فيديو' : 'صورة'} · {fmtSize(item.size)}</span>
                            <button
                                className="hk-link hk-danger"
                                type="button"
                                onClick={() => {
                                    if (confirm('تمسح الملف ده؟')) onDelete(item.id);
                                }}
                            >
                                امسح
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
