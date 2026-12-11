import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowDown,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Info,
  Library,
  NotebookPen,
  Plus,
  Sparkle,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { chakras, type Chakra } from './data/chakras';
import Quiz, { loadLastResult } from './Quiz';
import { CHAKRA_HZ, loadSoundPref, playBowl, saveSoundPref, unlockAudio } from './sound';

// Traditional chakra yantras (petal counts, shapes and bija syllables) by
// Atarax42 / Holger Koch on Wikimedia Commons, CC0. See assets/chakras/SOURCES.txt.
const SIGILS = import.meta.glob('./assets/chakras/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>;

function ChakraSigil({ chakra, active = false }: { chakra: Chakra; active?: boolean }) {
  return (
    <img
      className={`sigil${active ? ' is-active' : ''}`}
      style={{ '--chakra': chakra.color } as React.CSSProperties}
      src={SIGILS[`./assets/chakras/${chakra.id}.svg`]}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

/** A ring that fills clockwise to `pct` (0..1); the shared quiz-score symbol. */
function ScoreRing({ pct, className }: { pct: number; className: string }) {
  return (
    <svg className={className} viewBox="0 0 36 36" aria-hidden="true">
      <circle className="ring-track" cx="18" cy="18" r="16" />
      <circle
        className="ring-arc"
        cx="18"
        cy="18"
        r="16"
        pathLength={100}
        strokeDasharray={`${Math.max(0, Math.min(1, pct)) * 100} 100`}
        transform="rotate(-90 18 18)"
      />
    </svg>
  );
}

/** Highest strain one chakra can score: 2 statements x "Almost always" (3). */
const MAX_CHAKRA_SCORE = 6;

/** Balance 0..1 per chakra on an absolute scale: 1 = no strain, 0 = maximum. */
const balanceOf = (totals: number[]) => totals.map((t) => Math.max(0, 1 - t / MAX_CHAKRA_SCORE));

/** "8 Dec 2026": day month year, the same everywhere the result is dated. */
function formatResultDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * The quiz entry card. If this browser has finished the quiz before, it
 * shows that result (kept only in this browser) and invites a retake.
 */
function QuizCard({ className, onOpen, last }: { className: string; onOpen: () => void; last: ReturnType<typeof loadLastResult> }) {
  if (!last) {
    return (
      <button className={className} onClick={onOpen}>
        <Compass size={20} strokeWidth={1.4} />
        <span className="quiz-cta-text">
          <strong>Take the Chakra Quiz</strong>
          <em>Find where your energy is asking for attention</em>
        </span>
        <ArrowRight size={18} strokeWidth={1.5} />
      </button>
    );
  }
  // Returning visitor, read top to bottom: what this is, the result, when it
  // was taken, then the action.
  const top = last.topIndex >= 0 ? chakras[last.topIndex] : null;
  return (
    <button className={`${className} has-result`} onClick={onOpen}>
      {top ? (
        <span className="card-symbol" style={{ '--chakra': top.color } as React.CSSProperties}>
          <ScoreRing className="card-ring" pct={balanceOf(last.totals)[last.topIndex]} />
        </span>
      ) : (
        <Compass size={20} strokeWidth={1.4} />
      )}
      <span className="quiz-cta-text">
        <span className="qc-label">Your chakra quiz result</span>
        {top ? (
          <span className="qc-result">
            <span className="ink" style={{ '--chakra': top.color } as React.CSSProperties}>
              {top.name}
            </span>{' '}
            needs more care.
          </span>
        ) : (
          <span className="qc-result">No center needs extra care.</span>
        )}
        <span className="qc-foot">
          <span className="qc-meta">Last updated {formatResultDate(last.when)}</span>
          <span className="qc-action">
            Retake quiz <ArrowRight size={16} strokeWidth={1.6} />
          </span>
        </span>
      </span>
    </button>
  );
}

type OrbPos = { top: number; x: number };

// Light motes for the two emptiest corners. Fixed values (not random) so
// the layout is the same on every load and in every check.
const MOTES = [
  // top-right
  { x: 74, y: 6, s: 10, dx: -22, dy: 30, dur: 19, delay: -3 },
  { x: 88, y: 14, s: 16, dx: 18, dy: -24, dur: 24, delay: -11 },
  { x: 95, y: 4, s: 8, dx: -30, dy: 18, dur: 17, delay: -7 },
  { x: 81, y: 24, s: 12, dx: 26, dy: 22, dur: 27, delay: -15 },
  { x: 92, y: 30, s: 7, dx: -16, dy: -28, dur: 21, delay: -2 },
  { x: 68, y: 18, s: 9, dx: 20, dy: -20, dur: 23, delay: -18 },
  { x: 85, y: 8, s: 6, dx: 14, dy: 26, dur: 16, delay: -9 },
  // bottom-left
  { x: 6, y: 92, s: 14, dx: 24, dy: -30, dur: 22, delay: -6 },
  { x: 18, y: 84, s: 9, dx: -18, dy: -22, dur: 18, delay: -13 },
  { x: 4, y: 76, s: 7, dx: 28, dy: 20, dur: 25, delay: -1 },
  { x: 26, y: 95, s: 11, dx: -24, dy: -18, dur: 20, delay: -16 },
  { x: 13, y: 70, s: 6, dx: 16, dy: -26, dur: 17, delay: -10 },
  { x: 30, y: 82, s: 15, dx: 20, dy: 24, dur: 28, delay: -21 },
  { x: 9, y: 86, s: 8, dx: -14, dy: 28, dur: 19, delay: -4 }
];

// The 11 sections of each chakra, grouped into three tabs. Any section not
// listed falls into the first tab so nothing can silently disappear.
const SECTION_TABS = [
  {
    id: 'understand',
    label: 'Understand',
    titles: ['Psychological Themes', 'Developmental Stage', 'Shadow & Blockages', 'Related Centers']
  },
  { id: 'feel', label: 'Feel', titles: ['Somatic & Physiology', 'Nervous System Links', 'Yoga Poses'] },
  {
    id: 'practice',
    label: 'Practice',
    titles: ['Practices & Meditations', 'Mantras & Sounds', 'Crystals & Stones', 'Integration & Contemplation']
  }
] as const;

type TabId = (typeof SECTION_TABS)[number]['id'];

function tabOf(title: string): TabId {
  return SECTION_TABS.find((tab) => (tab.titles as readonly string[]).includes(title))?.id ?? 'understand';
}

// Section titles are stored in Title Case; show them in sentence case.
const toSentenceCase = (title: string) => title.charAt(0) + title.slice(1).toLowerCase();

function BodyFigure({
  activeIndex,
  onSelect,
  coords,
  calibrate,
  onMove,
  burst,
  balance
}: {
  activeIndex: number;
  onSelect: (index: number) => void;
  coords: OrbPos[];
  calibrate: boolean;
  onMove: (index: number, top: number, x: number) => void;
  burst: number;
  /** 0..1 per chakra (1 = balanced); when set, orbs get score rings. */
  balance?: number[] | null;
}) {
  // The frame is locked to the artwork's aspect ratio and sized to fit the
  // viewport (letterboxed, not cropped), so orbs can be placed by percentage
  // and stay pinned to the painted orbs at any window size.
  const frameRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);

  const clamp = (v: number) => Math.max(0, Math.min(100, v));

  function moveTo(index: number, clientX: number, clientY: number) {
    const r = frameRef.current?.getBoundingClientRect();
    if (!r) return;
    onMove(index, clamp(((clientY - r.top) / r.height) * 100), clamp(((clientX - r.left) / r.width) * 100));
  }

  return (
    <div className="figure-backdrop">
      <div className={`figure-frame${calibrate ? ' calibrate' : ''}`} ref={frameRef}>
        <img
          className="figure-art"
          src={`${import.meta.env.BASE_URL}figure.webp`}
          alt="Meditating figure seated in a lotus, seven chakras glowing along the spine"
        />
        {/* Light travelling up through the painting's own streaks: a soft
            band rises root to crown, masked to the bright lines in the art. */}
        <div className="figure-art figure-glint" aria-hidden="true">
          <span />
        </div>
        {chakras.map((chakra, index) => (
          <button
            key={chakra.id}
            className={`body-chakra${index === activeIndex ? ' selected' : ''}`}
            style={
              {
                left: `${coords[index].x}%`,
                top: `${coords[index].top}%`,
                '--chakra': chakra.color,
                '--i': index
              } as React.CSSProperties
            }
            aria-pressed={index === activeIndex}
            aria-describedby={calibrate ? undefined : `orb-tip-${chakra.id}`}
            data-side={index % 2 === 0 ? 'right' : 'left'}
            onClick={() => onSelect(index)}
            onPointerDown={
              calibrate
                ? (event) => {
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    dragging.current = index;
                    onSelect(index);
                  }
                : undefined
            }
            onPointerMove={
              calibrate
                ? (event) => {
                    if (dragging.current !== index) return;
                    moveTo(index, event.clientX, event.clientY);
                  }
                : undefined
            }
            onPointerUp={calibrate ? () => (dragging.current = null) : undefined}
            aria-label={`Select ${chakra.name}`}
          >
            <span className="orb" />
            {balance && <ScoreRing className="orb-ring" pct={balance[index]} />}
            {calibrate && <span className="orb-crosshair" />}
            {!calibrate && (
              // Anatomy-plate label: a dotted leader line out to the name,
              // alternating sides so neighbours never collide.
              <span className="orb-tip" role="tooltip" id={`orb-tip-${chakra.id}`}>
                <span className="orb-tip-line" />
                <span className="orb-tip-text">
                  {/* English name + themes: the Sanskrit name is already in the
                      list and the heading, so it isn't repeated here. */}
                  <span>
                    <span className="orb-tip-id">{chakra.id}</span> {chakra.keywords.split('+')[0].trim()}
                  </span>
                  <em>{chakra.keywords.split('+').slice(1).map((k) => k.trim().toLowerCase()).join(' · ')}</em>
                </span>
              </span>
            )}
          </button>
        ))}
        {!calibrate && burst > 0 && (
          <span
            key={burst}
            className="orb-bloom"
            style={
              {
                left: `${coords[activeIndex].x}%`,
                top: `${coords[activeIndex].top}%`,
                '--chakra': chakras[activeIndex].color
              } as React.CSSProperties
            }
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}

function CalibratePanel({ coords, onReset }: { coords: OrbPos[]; onReset: () => void }) {
  const text = chakras
    .map((c, i) => `${c.id} ${c.name.padEnd(14)} top: ${coords[i].top.toFixed(1)}, x: ${coords[i].x.toFixed(1)}`)
    .join('\n');
  const [copied, setCopied] = useState(false);

  return (
    <div className="calibrate-panel">
      <div className="calibrate-title">Orb Calibration</div>
      <p className="calibrate-hint">
        Drag each glowing dot onto its painted orb. When they all line up, copy the numbers below and
        paste them to me.
      </p>
      <pre className="calibrate-coords">{text}</pre>
      <div className="calibrate-actions">
        <button
          onClick={() => {
            navigator.clipboard?.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? 'Copied ✓' : 'Copy coordinates'}
        </button>
        <button onClick={onReset}>Reset</button>
      </div>
    </div>
  );
}

function JournalOverlay({ chakra, onClose }: { chakra: Chakra; onClose: () => void }) {
  const storageKey = `path-to-self-journal-${chakra.id}`;
  const [entry, setEntry] = useState(() => localStorage.getItem(storageKey) ?? '');

  useEffect(() => {
    setEntry(localStorage.getItem(storageKey) ?? '');
  }, [storageKey]);

  function update(value: string) {
    setEntry(value);
    localStorage.setItem(storageKey, value);
  }

  const prompts =
    chakra.sections.find((section) => section.title === 'Integration & Contemplation')?.list ?? [];

  return (
    <div className="about-overlay" role="dialog" aria-modal="true" aria-label="Journal" onClick={onClose}>
      <div className="about-card" onClick={(event) => event.stopPropagation()}>
        <button className="about-close" onClick={onClose} aria-label="Close">
          <X size={18} strokeWidth={1.6} />
        </button>
        <div className="micro-row">
          <Sparkle size={16} strokeWidth={1.4} />
          <span>Journal · {chakra.id}</span>
        </div>
        <h3>{chakra.name}</h3>
        <div className="journal-prompts">
          {prompts.map((prompt) => (
            <p key={prompt}>{prompt}</p>
          ))}
        </div>
        <textarea
          className="journal-entry"
          value={entry}
          onChange={(event) => update(event.target.value)}
          placeholder="Write freely. No one reads this but you."
          rows={9}
        />
        <div className="about-hint">Saved privately in this browser, one page per chakra.</div>
      </div>
    </div>
  );
}

const library = [
  {
    group: 'Traditional Sources',
    books: [
      'The Serpent Power — Arthur Avalon (Sir John Woodroffe); the classic translation of the Sat-Cakra-Nirupana',
      'Kundalini Tantra — Swami Satyananda Saraswati; the Bihar school’s practice manual',
      'The Radiance Sutras — Lorin Roche; a poet’s rendering of the Vijnana Bhairava Tantra'
    ]
  },
  {
    group: 'The Psychological Bridge',
    books: [
      'Wheels of Life — Anodea Judith; the fullest modern map of the chakra system',
      'Eastern Body, Western Mind — Anodea Judith; chakras read through developmental psychology',
      'The Body Keeps the Score — Bessel van der Kolk; trauma, memory, and the body'
    ]
  },
  {
    group: 'Body & Nervous System',
    books: [
      'Light on Yoga — B.K.S. Iyengar; the reference for the asanas named in this site',
      'The Polyvagal Theory — Stephen Porges; the science behind the nervous-system links',
      'Waking the Tiger — Peter Levine; completing what the body could not finish'
    ]
  }
];

function LibraryOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="about-overlay" role="dialog" aria-modal="true" aria-label="Library" onClick={onClose}>
      <div className="about-card" onClick={(event) => event.stopPropagation()}>
        <button className="about-close" onClick={onClose} aria-label="Close">
          <X size={18} strokeWidth={1.6} />
        </button>
        <div className="micro-row">
          <Sparkle size={16} strokeWidth={1.4} />
          <span>Library</span>
        </div>
        <h3>Further Reading</h3>
        {library.map((shelf) => (
          <div key={shelf.group} className="library-shelf">
            <div className="library-group">{shelf.group}</div>
            <ul>
              {shelf.books.map((book) => (
                <li key={book}>{book}</li>
              ))}
            </ul>
          </div>
        ))}
        <p className="library-note">
          These books, like this site, are a guide to supplement your learning, not a replacement
          for it. Read with curiosity, try what resonates, and lean on qualified teachers,
          practitioners and clinicians where you need deeper support.
        </p>
      </div>
    </div>
  );
}

function AboutOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="about-overlay" role="dialog" aria-modal="true" aria-label="About this system" onClick={onClose}>
      <div className="about-card" onClick={(event) => event.stopPropagation()}>
        <button className="about-close" onClick={onClose} aria-label="Close">
          <X size={18} strokeWidth={1.6} />
        </button>
        <div className="micro-row">
          <Sparkle size={16} strokeWidth={1.4} />
          <span>About This System</span>
        </div>
        <h3>An Anatomy of Consciousness</h3>
        <p>
          The chakra system is a map from the yogic traditions of India, first described in tantric
          texts over a thousand years ago. It charts seven centers along the spine, each associated
          with an element, a stage of development, a set of psychological themes, and a region of
          the body.
        </p>
        <p>
          This site treats the chakras as a contemplative map, not a claim of physical anatomy —
          a way of organizing attention toward the full range of human experience: safety, feeling,
          will, love, truth, insight, and meaning. Where the material touches physiology and the
          nervous system, it draws on contemporary somatic and contemplative research as a
          complement to the traditional framework.
        </p>
        <p className="about-note">
          Nothing here is medical or psychological advice. Practices are invitations — move at the
          pace of your own body, and seek qualified support where support is needed.
        </p>
        <div className="about-hint">Navigate with the arrow keys, or select any center on the figure.</div>
      </div>
    </div>
  );
}

// Below this width the panels stack vertically (see the 1120px block in
// styles.css), so selecting a chakra must scroll its content into view.
const STACKED_QUERY = '(max-width: 1120px)';

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export default function App() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [openSection, setOpenSection] = useState<number | null>(0);
  const [activeTab, setActiveTab] = useState<TabId>('understand');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [overlay, setOverlay] = useState<'about' | 'journal' | 'library' | null>(null);
  const [view, setView] = useState<'map' | 'quiz'>('map');
  const calibrate =
    typeof window !== 'undefined' && window.location.hash.toLowerCase().includes('calibrate');
  const [coords, setCoords] = useState<OrbPos[]>(() => chakras.map((c) => ({ top: c.top, x: c.x })));
  const [burst, setBurst] = useState(0);
  const active = chakras[activeIndex];
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const viewRef = useRef(view);
  viewRef.current = view;

  const stacked = useMediaQuery(STACKED_QUERY);

  // Sound remembered as "on" from a previous visit: browsers only allow audio
  // after a tap, so unlock on the visitor's first one.
  useEffect(() => {
    if (!soundRef.current) return;
    const first = () => unlockAudio(soundRef.current);
    window.addEventListener('pointerdown', first, { once: true });
    return () => window.removeEventListener('pointerdown', first);
  }, []);

  // Opening moment, once per page load: the figure fades in, the orbs light
  // one by one from root to crown, and the title comes into focus. Purely
  // visual: everything is clickable throughout. Skipped with reduced motion.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const root = document.documentElement;
    root.classList.add('intro-play');
    const done = window.setTimeout(() => root.classList.remove('intro-play'), 2900);
    return () => {
      window.clearTimeout(done);
      root.classList.remove('intro-play');
    };
  }, []);

  // Pause the ambient animations while the tab is hidden.
  useEffect(() => {
    const sync = () => document.documentElement.classList.toggle('page-hidden', document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  // Cursor light: a small glow that drifts after the mouse, over the figure on
  // the map and anywhere on the quiz (mouse/trackpad only, not with reduced
  // motion). Re-attached on every view switch: each view renders its own
  // light element, so a one-time hookup went dead after visiting the quiz.
  const cursorLightRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!window.matchMedia('(hover: hover)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = cursorLightRef.current;
    if (!el) return;
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, placed = false;
    function step() {
      cx += (tx - cx) * 0.14;
      cy += (ty - cy) * 0.14;
      el!.style.transform = `translate(${cx}px, ${cy}px)`;
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.4 ? requestAnimationFrame(step) : 0;
    }
    function onMove(event: PointerEvent) {
      const overFigure =
        event.pointerType === 'mouse' &&
        !!(event.target as HTMLElement | null)?.closest?.(view === 'quiz' ? '.quiz-shell' : '.figure-backdrop') &&
        !document.querySelector('[role=dialog]');
      el!.classList.toggle('on', overFigure);
      if (!overFigure) return;
      tx = event.clientX;
      ty = event.clientY;
      if (!placed) {
        cx = tx; // first appearance: start under the pointer, not from a corner
        cy = ty;
        placed = true;
      }
      if (!raf) raf = requestAnimationFrame(step);
    }
    function onLeave() {
      el!.classList.remove('on');
      placed = false;
    }
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      cancelAnimationFrame(raf);
    };
  }, [view]);

  // Pause the figure's own animations (orb pulses, glint) while it's scrolled
  // out of view on phones and tablets: nothing visible changes.
  useEffect(() => {
    const frame = document.querySelector('.figure-frame');
    if (!frame || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([entry]) =>
      document.documentElement.classList.toggle('figure-offscreen', !entry.isIntersecting)
    );
    io.observe(frame);
    return () => io.disconnect();
  }, []);

  // Spotlight cards: a soft light under the pointer (mouse/trackpad only).
  useEffect(() => {
    if (!window.matchMedia('(hover: hover)').matches) return;
    function onMove(event: PointerEvent) {
      const card = (event.target as HTMLElement | null)?.closest?.<HTMLElement>('.spotlight');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - r.left}px`);
      card.style.setProperty('--my', `${event.clientY - r.top}px`);
    }
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  const headerRef = useRef<HTMLDivElement>(null);
  const rightPanelRef = useRef<HTMLElement>(null);
  const [revealTick, setRevealTick] = useState(0);
  const [showBar, setShowBar] = useState(false);

  const [quizLead, setQuizLead] = useState(-1);
  const [lastResult, setLastResult] = useState(loadLastResult);
  const [showResultGlow, setShowResultGlow] = useState(() => {
    try {
      return localStorage.getItem('pts-result-glow') !== 'off';
    } catch {
      return true;
    }
  });
  function toggleResultGlow() {
    const next = !showResultGlow;
    setShowResultGlow(next);
    try {
      localStorage.setItem('pts-result-glow', next ? 'on' : 'off');
    } catch {
      // not remembered; fine
    }
  }
  // Re-read after the quiz, so the card reflects a result just finished.
  useEffect(() => {
    if (view === 'map') setLastResult(loadLastResult());
    else setQuizLead(-1);
  }, [view]);
  const [soundOn, setSoundOn] = useState(loadSoundPref);
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    saveSoundPref(next);
    unlockAudio(next);
    if (next) playBowl(CHAKRA_HZ[activeIndexRef.current]); // a preview of the tone
  }

  // Map <-> quiz: a short cross-fade (View Transitions API) instead of a
  // hard cut. Falls back to an instant switch where unsupported or when the
  // visitor prefers reduced motion.
  function switchView(next: 'map' | 'quiz') {
    if (viewRef.current === next) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    type VT = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => VT };
    if (!doc.startViewTransition || reduce || document.hidden) {
      setView(next);
      return;
    }
    const transition = doc.startViewTransition(() => flushSync(() => setView(next)));
    // A transition interrupted by another (quick double switch) rejects
    // these promises; the view still switches, so just swallow it.
    const ignore = () => {};
    transition.ready.catch(ignore);
    transition.finished.catch(ignore);
    transition.updateCallbackDone.catch(ignore);
  }

  function chooseChakra(index: number) {
    if (soundRef.current && index !== activeIndexRef.current) playBowl(CHAKRA_HZ[index]);
    setActiveIndex(index);
    setActiveTab('understand');
    setOpenSection(0);
    setBurst((n) => n + 1);
  }

  // Select a chakra and, on stacked layouts, bring its content on screen so
  // the tap visibly does something. Desktop keeps everything in view already.
  function revealChakra(index: number) {
    chooseChakra(index);
    if (stacked) setRevealTick((n) => n + 1);
  }

  useEffect(() => {
    if (!revealTick) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    headerRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }, [revealTick]);

  // Sticky chakra bar: shown on stacked layouts once the chakra header has
  // scrolled away but the reader is still inside the chakra's content.
  useEffect(() => {
    if (!stacked) {
      setShowBar(false);
      return;
    }
    function update() {
      const header = headerRef.current?.getBoundingClientRect();
      const panel = rightPanelRef.current?.getBoundingClientRect();
      if (!header || !panel) return;
      setShowBar(header.bottom < 0 && panel.bottom > 120);
    }
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [stacked, activeIndex]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOverlay(null);
        switchView('map');
        return;
      }
      if (viewRef.current !== 'map') return;
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, [role="tab"]')) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
        event.preventDefault();
        chooseChakra(Math.min(chakras.length - 1, activeIndexRef.current + 1));
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        event.preventDefault();
        chooseChakra(Math.max(0, activeIndexRef.current - 1));
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // The quiz tints the mist toward whichever center is leading; before any
  // answer it rests on the site's gold.
  const mistColor = view === 'quiz' ? (quizLead >= 0 ? chakras[quizLead].color : '#c9a45c') : active.color;
  const ambient = (
    <>
      <div
        className="mist"
        style={{ '--mist': mistColor } as React.CSSProperties}
        aria-hidden="true"
      >
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="motes" aria-hidden="true">
        {MOTES.map((m, i) => (
          <span
            key={i}
            className="mote"
            style={
              {
                left: `${m.x}%`,
                top: `${m.y}%`,
                '--s': `${m.s}px`,
                '--dx': `${m.dx}px`,
                '--dy': `${m.dy}px`,
                '--dur': `${m.dur}s`,
                '--delay': `${m.delay}s`
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <span className="cursor-light" ref={cursorLightRef} aria-hidden="true" />
    </>
  );

  if (view === 'quiz') {
    return (
      <>
        {ambient}
        <Quiz
          onLead={setQuizLead}
          onClose={() => switchView('map')}
          onExplore={(index) => {
            chooseChakra(index);
            switchView('map');
          }}
        />
      </>
    );
  }

  return (
    <main className="app-shell">
      {ambient}
      <section className="left-panel">
        <header className="micro-row site-eyebrow">
          <Sparkle size={20} strokeWidth={1.4} />
          <span>An Anatomy of Consciousness</span>
        </header>

        <h1 className="panel-title">
          Path
          <br />{' '}
          <span className="h1-to">to</span> Self
        </h1>
        <div className="rule" />
        <p className="intro">
          An interactive journey through the chakras, the energy centers that shape our physiology,
          psychology and spiritual evolution.
        </p>

        {/* Journey: start with the quiz, or go straight to a chakra. */}
        <QuizCard className="quiz-cta spotlight" onOpen={() => switchView('quiz')} last={lastResult} />

        <div className="map-label">
          <Sparkle size={18} strokeWidth={1.2} />
          <strong>Or explore a chakra</strong>
          <ArrowDown size={16} strokeWidth={1.4} />
        </div>

        <nav className="chakra-list" aria-label="Chakra navigation">
          {chakras.map((chakra, index) => (
            <button
              key={chakra.id}
              className={index === activeIndex ? 'active' : ''}
              style={{ '--chakra': chakra.color } as React.CSSProperties}
              aria-current={index === activeIndex ? 'true' : undefined}
              onClick={() => revealChakra(index)}
            >
              <span className="nav-id">{chakra.id}</span>
              <ChakraSigil chakra={chakra} active={index === activeIndex} />
              <strong>{chakra.name}</strong>
            </button>
          ))}
        </nav>

        <footer>
          <button className="footer-link" onClick={() => setOverlay('journal')}>
            <NotebookPen size={15} strokeWidth={1.5} /> Journal
          </button>
          <button className="footer-link" onClick={() => setOverlay('library')}>
            <Library size={15} strokeWidth={1.5} /> Library
          </button>
          <button className="footer-link" onClick={() => setOverlay('about')}>
            <Info size={15} strokeWidth={1.5} /> About
          </button>
          <button className="footer-link sound-toggle" onClick={toggleSound} aria-pressed={soundOn}>
            {soundOn ? <Volume2 size={15} strokeWidth={1.5} /> : <VolumeX size={15} strokeWidth={1.5} />} Sound
          </button>
        </footer>
      </section>

      <section className="center-panel">
        {/* Desktop: the page title sits centred above the figure, like the
            title on a book plate. The left-panel h1 takes over on smaller
            layouts; CSS shows exactly one of the two. */}
        <h1 className="hero-masthead">
          Path <span className="h1-to">to</span> Self
        </h1>
        <QuizCard className="quiz-cta quiz-cta-mobile spotlight" onOpen={() => switchView('quiz')} last={lastResult} />
        <p className="tap-hint">Or tap a chakra to explore</p>
        <BodyFigure
          activeIndex={activeIndex}
          onSelect={revealChakra}
          coords={coords}
          calibrate={calibrate}
          onMove={(index, top, x) =>
            setCoords((prev) => prev.map((p, i) => (i === index ? { top, x } : p)))
          }
          burst={burst}
          balance={showResultGlow && lastResult ? balanceOf(lastResult.totals) : null}
        />
        <div className="chakra-chips" role="group" aria-label="Choose a chakra">
          {chakras.map((chakra, index) => (
            <button
              key={chakra.id}
              className={`chakra-chip${index === activeIndex ? ' active' : ''}`}
              style={{ '--chakra': chakra.color } as React.CSSProperties}
              aria-pressed={index === activeIndex}
              aria-label={`${chakra.id} ${chakra.name}`}
              onClick={() => revealChakra(index)}
            >
              <span className="chip-dot" aria-hidden="true" />
              <span className="chip-id" aria-hidden="true">{chakra.id}</span>
            </button>
          ))}
        </div>
        {lastResult && (
          // Says exactly what the rings mean, so they never read as decoration.
          // After the chips: on phones the chip row overlaps the figure's foot,
          // so anything placed before it gets covered.
          <button className="result-chip" onClick={toggleResultGlow} aria-pressed={showResultGlow}>
            {showResultGlow ? (
              <>
                Unfilled rings are asking for more care.
                <span className="result-chip-action">Hide quiz results</span>
              </>
            ) : (
              <span className="result-chip-action">See quiz results</span>
            )}
          </button>
        )}
      </section>

      <section className="right-panel" ref={rightPanelRef}>
        <div className="right-inner" key={active.id}>
        <div className="right-header" ref={headerRef}>
          <div className="active-kicker">Active Chakra</div>
          <div className="chakra-lockup">
            <span className="chakra-number ink" style={{ '--chakra': active.color } as React.CSSProperties}>{active.id}</span>
            <div>
              <h2 className={active.name.length > 11 ? 'name-long' : active.name.length > 8 ? 'name-mid' : undefined}>
                {active.name}
              </h2>
              <p className="subtitle ink" style={{ '--chakra': active.color } as React.CSSProperties}>{active.subtitle}</p>
            </div>
          </div>
          <p className="meaning">{active.meaning}</p>

          <dl className="facts">
            <div>
              <dt>Element</dt>
              <dd>{active.element}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{active.location}</dd>
            </div>
            <div>
              <dt>Gland</dt>
              <dd>{active.gland}</dd>
            </div>
            <div>
              <dt>Mantra</dt>
              <dd>{active.mantra}</dd>
            </div>
          </dl>
        </div>

        <div className="right-scroll">
        {/* Arrives word by word on each new chakra; read as one sentence. */}
        <p className="summary" key={active.id}>
          <span className="sr-only">{active.summary}</span>
          {active.summary.split(' ').map((word, i) => (
            <span key={i} className="summary-word" aria-hidden="true" style={{ animationDelay: `${120 + i * 32}ms` }}>
              {word}{' '}
            </span>
          ))}
        </p>

        <div className="section-tabs" role="tablist" aria-label="Ways into this chakra">
          {SECTION_TABS.map((tab, i) => (
            <button
              key={tab.id}
              ref={(el) => (tabRefs.current[i] = el)}
              id={`tab-${tab.id}`}
              role="tab"
              className={`section-tab${activeTab === tab.id ? ' active' : ''}`}
              style={{ '--chakra': active.color } as React.CSSProperties}
              aria-selected={activeTab === tab.id}
              aria-controls="section-panel"
              tabIndex={activeTab === tab.id ? 0 : -1}
              onClick={() => {
                setActiveTab(tab.id);
                setOpenSection(0);
              }}
              onKeyDown={(event) => {
                const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                if (!step) return;
                event.preventDefault();
                const next = (i + step + SECTION_TABS.length) % SECTION_TABS.length;
                setActiveTab(SECTION_TABS[next].id);
                setOpenSection(0);
                tabRefs.current[next]?.focus();
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="accordion" id="section-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
          {active.sections
            .filter((section) => tabOf(section.title) === activeTab)
            .map((section, index) => (
            <div key={section.title} className={`accordion-item${openSection === index ? ' open' : ''}`}>
              <button
                className="accordion-row"
                aria-expanded={openSection === index}
                onClick={() => setOpenSection(openSection === index ? null : index)}
              >
                <span>{String(index + 1).padStart(2, '0')}</span>
                <strong>{toSentenceCase(section.title)}</strong>
                <Plus size={19} strokeWidth={1.5} />
              </button>
              <div className="accordion-content">
                <div className="accordion-inner">
                  <p>{section.body}</p>
                  {section.list && (
                    <ul>
                      {section.list.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {activeIndex < chakras.length - 1 ? (
          <button className="coming-soon spotlight" onClick={() => revealChakra(activeIndex + 1)}>
            <span>Continue the path</span>
            <strong>
              {chakras[activeIndex + 1].id} – {chakras[activeIndex + 1].name}
            </strong>
            <em>{chakras[activeIndex + 1].keywords.toLowerCase().split(' + ').join(' · ')}</em>
            <ArrowRight size={16} strokeWidth={1.5} />
          </button>
        ) : (
          <button className="coming-soon spotlight" onClick={() => revealChakra(0)}>
            <span>The path returns</span>
            <strong>01 – Muladhara</strong>
            <em>begin again at the root</em>
            <ArrowRight size={16} strokeWidth={1.5} />
          </button>
        )}
        </div>
        </div>
      </section>

      {stacked && (
        <div className={`chakra-bar${showBar ? ' visible' : ''}`} aria-hidden={!showBar}>
          <button
            className="bar-step"
            onClick={() => revealChakra((activeIndex + chakras.length - 1) % chakras.length)}
            aria-label={`Previous: ${chakras[(activeIndex + chakras.length - 1) % chakras.length].name}`}
            tabIndex={showBar ? 0 : -1}
          >
            <ChevronLeft size={20} strokeWidth={1.6} />
          </button>
          <button
            className="bar-title"
            style={{ '--chakra': active.color } as React.CSSProperties}
            onClick={() => setRevealTick((n) => n + 1)}
            aria-label={`${active.name}, back to top of section`}
            tabIndex={showBar ? 0 : -1}
          >
            <span className="chip-dot" aria-hidden="true" />
            <span className="ink">{active.id}</span>
            <strong>{active.name}</strong>
          </button>
          <button
            className="bar-step"
            onClick={() => revealChakra((activeIndex + 1) % chakras.length)}
            aria-label={`Next: ${chakras[(activeIndex + 1) % chakras.length].name}`}
            tabIndex={showBar ? 0 : -1}
          >
            <ChevronRight size={20} strokeWidth={1.6} />
          </button>
        </div>
      )}

      <footer className="mobile-footer">
        <button className="footer-link" onClick={() => setOverlay('journal')}>
          <NotebookPen size={15} strokeWidth={1.5} /> Journal
        </button>
        <button className="footer-link" onClick={() => setOverlay('library')}>
          <Library size={15} strokeWidth={1.5} /> Library
        </button>
        <button className="footer-link" onClick={() => setOverlay('about')}>
          <Info size={15} strokeWidth={1.5} /> About
        </button>
        <button className="footer-link sound-toggle" onClick={toggleSound} aria-pressed={soundOn}>
          {soundOn ? <Volume2 size={15} strokeWidth={1.5} /> : <VolumeX size={15} strokeWidth={1.5} />} Sound
        </button>
      </footer>

      {/* Phones and tablets: the title, huge, dissolving into the bottom of the page. */}
      <div className="wordmark" aria-hidden="true">
        <span>Path to Self</span>
      </div>

      {overlay === 'about' && <AboutOverlay onClose={() => setOverlay(null)} />}
      {overlay === 'journal' && <JournalOverlay chakra={active} onClose={() => setOverlay(null)} />}
      {overlay === 'library' && <LibraryOverlay onClose={() => setOverlay(null)} />}
      {calibrate && (
        <CalibratePanel
          coords={coords}
          onReset={() => setCoords(chakras.map((c) => ({ top: c.top, x: c.x })))}
        />
      )}
    </main>
  );
}
