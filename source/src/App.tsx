import React, { useEffect, useRef, useState } from 'react';
import { openStories } from './crypto';
import { parseStories, sectionize, excerpt, wordCount } from './stories';
import type { Block, Story } from './stories';
import { MEDIA } from './media';

const MEDIA_MAP: Record<string, string> = {
    'videos/sample-loop.mp4': MEDIA.loop,
    'images/sample-poster.jpg': MEDIA.poster,
    'videos/sample-inline.mp4': MEDIA.inlineVideo,
    'images/sample-inline.jpg': MEDIA.inlineImage,
};

function resolveMedia(src: string): string {
    return MEDIA_MAP[src.replace(/^\.?\//, '')] || '';
}

function Inline({ src, caption }: { src: string; caption: string }) {
    const url = resolveMedia(src);
    if (!url) return null;
    return (
        <figure className="hk-fig">
            {url.indexOf('data:video') === 0
                ? <video className="hk-inline" src={url} controls playsInline preload="metadata" />
                : <img className="hk-inline" src={url} alt={caption} loading="lazy" />}
            {caption ? <figcaption className="hk-cap">{caption}</figcaption> : null}
        </figure>
    );
}

function BlockView({ block }: { block: Block }) {
    if (block.type === 'text') return <p className="hk-p">{block.text}</p>;
    return <Inline src={block.src} caption={block.caption} />;
}

function Backdrop() {
    const ref = useRef<HTMLVideoElement | null>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.muted = true;
        const play = el.play();
        if (play && typeof play.catch === 'function') play.catch(() => undefined);
    }, []);
    return (
        <div className="hk-backdrop" aria-hidden="true">
            <img className="hk-bg-img" src={MEDIA.poster} alt="" />
            <video className="hk-bg-vid" ref={ref} src={MEDIA.loop} autoPlay muted loop playsInline preload="auto" />
            <span className="hk-veil" />
        </div>
    );
}

function Gate({ onOpen }: { onOpen: (stories: Story[]) => void }) {
    const [pw, setPw] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function submit(event?: React.FormEvent) {
        if (event) event.preventDefault();
        if (busy || !pw) return;
        setBusy(true);
        setError('');
        try {
            const text = await openStories(pw);
            const list = parseStories(text);
            if (!list.length) {
                setError('الملف اتفك لكن مفيش قصص فيه.');
                return;
            }
            setPw('');
            onOpen(list);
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

function Home({ stories, onPick }: { stories: Story[]; onPick: (story: Story) => void }) {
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
            <ul className="hk-list">
                {stories.map((story, index) => {
                    const cover = resolveMedia(story.poster) || MEDIA.poster;
                    return (
                        <li key={story.id}>
                            <button className="hk-card" type="button" onClick={() => onPick(story)}>
                                <img className="hk-card-img" src={cover} alt="" loading="lazy" />
                                <span className="hk-card-shade" aria-hidden="true" />
                                <span className="hk-card-body">
                                    <span className="hk-card-kicker">حكاية {index + 1}</span>
                                    <span className="hk-card-title">{story.title}</span>
                                    <span className="hk-card-ex">{excerpt(story)}</span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            <footer className="hk-foot">
                <button className="hk-link" type="button" onClick={() => window.location.reload()}>
                    اقفل الموقع
                </button>
                <span className="hk-note">قصة جديدة؟ ابعتها لمساعدك وهو بيضيفها.</span>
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
            {sections.map((section, index) => (
                <section className="hk-sec" key={index}>
                    <Backdrop />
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

export function App() {
    const [stories, setStories] = useState<Story[] | null>(null);
    const [current, setCurrent] = useState<Story | null>(null);

    return (
        <div className="hk-root" dir="rtl" lang="ar">
            {!stories ? <Gate onOpen={(list) => setStories(list)} /> : null}
            {stories && !current ? (
                <Home stories={stories} onPick={(story) => setCurrent(story)} />
            ) : null}
            {stories && current ? (
                <StoryView story={current} onBack={() => setCurrent(null)} />
            ) : null}
        </div>
    );
}
