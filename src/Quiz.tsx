import { useState } from 'react';
import { ArrowLeft, ArrowRight, Sparkle, X } from 'lucide-react';
import { chakras } from './data/chakras';

// Two statements per chakra, interleaved so the pattern isn't obvious.
const questions: { chakra: number; text: string }[] = [
  { chakra: 0, text: 'I feel anxious about money, home, or security — even when things are objectively okay.' },
  { chakra: 3, text: 'I keep people at a distance to avoid being hurt.' },
  { chakra: 1, text: 'I struggle to let myself enjoy things without guilt.' },
  { chakra: 4, text: 'I swallow what I really think to keep the peace.' },
  { chakra: 2, text: 'I have trouble saying no, even when I want to.' },
  { chakra: 5, text: 'I second-guess my gut feelings, even when they turn out to be right.' },
  { chakra: 6, text: 'Life has felt flat or meaningless lately.' },
  { chakra: 0, text: 'I feel scattered or "not in my body" during the day.' },
  { chakra: 3, text: 'There is a grief I have never fully let myself feel.' },
  { chakra: 1, text: 'My emotions feel either numb or overwhelming — rarely in between.' },
  { chakra: 4, text: 'Speaking in front of others makes my throat tighten.' },
  { chakra: 2, text: 'I start things with energy but struggle to finish them.' },
  { chakra: 5, text: 'I find it hard to imagine a future that excites me.' },
  { chakra: 6, text: 'I rarely feel wonder or awe anymore.' }
];

const scale = ['Not really', 'Sometimes', 'Often', 'Almost always'];

const readings: string[] = [
  'Your answers gather at the foundation — safety, stability, and the body’s basic trust in life. Nothing above the root can settle while the ground is uncertain, so begin low and slow: weight, breath, contact, routine.',
  'Your answers point to the feeling body — pleasure, emotion, and creative flow. Something in you learned to dam the current. The way back is not force but permission: small doses of enjoyment, taken without apology.',
  'Your answers point to the fire of will — boundaries, confidence, and follow-through. The energy is there; it is either leaking through unheld boundaries or turned inward as self-criticism. One clean "no" is worth a month of resolutions.',
  'Your answers gather at the heart — love, grief, and the courage to stay open. The chest tightens around what it could not mourn. Softening is not weakness; it is the armor finally being allowed to rest.',
  'Your answers point to the throat — truth, voice, and honest expression. What goes unsaid does not disappear; it is stored. Start with one true sentence a day, spoken aloud, to someone who matters.',
  'Your answers point to the inner eye — intuition, imagination, and clear seeing. You may be overriding what you already know. The practice is not learning to see more, but trusting what is already seen.',
  'Your answers reach toward the crown — meaning, wonder, and the sense of being part of something larger. Cynicism is often exhausted longing. Begin with awe: seek what dwarfs you, and let that be a relief.'
];

type Stage = 'intro' | 'result' | number;

const STORE_KEY = 'path-to-self-quiz';

export type QuizResult = {
  /** Strain score per chakra, root to crown. */
  totals: number[];
  /** The chakra to start with (lowest of any tie), or -1 if nothing stood out. */
  topIndex: number;
  /** Every chakra sharing the top score (empty when nothing stood out). */
  tied: number[];
};

export function scoreTotals(totals: number[]): QuizResult {
  const max = Math.max(...totals);
  if (max <= 0) return { totals, topIndex: -1, tied: [] };
  const tied = totals.flatMap((t, i) => (t === max ? [i] : []));
  // Ties go to the lower center: the system is traditionally worked root first.
  return { totals, topIndex: tied[0], tied };
}

/** "a", "a and b", "a, b and c" */
function listJoin(items: string[]) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function totalsFrom(answers: number[]) {
  return chakras.map((_, i) =>
    questions.reduce((sum, q, qi) => (q.chakra === i ? sum + Math.max(0, answers[qi]) : sum), 0)
  );
}

/** The last finished quiz in this browser, if any (never leaves the browser). */
export function loadLastResult(): (QuizResult & { when: string }) | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { when?: string; totals?: number[] };
    if (!saved.when || !Array.isArray(saved.totals) || saved.totals.length !== chakras.length) return null;
    return { when: saved.when, ...scoreTotals(saved.totals) };
  } catch {
    return null;
  }
}

export default function Quiz({
  onClose,
  onExplore,
  onLead
}: {
  onClose: () => void;
  onExplore: (index: number) => void;
  /** Called with the chakra currently leading (-1 for none), to tint the mist. */
  onLead?: (index: number) => void;
}) {
  const [stage, setStage] = useState<Stage>('intro');
  const [answers, setAnswers] = useState<number[]>(Array(questions.length).fill(-1));

  function answer(value: number) {
    if (typeof stage !== 'number') return;
    const next = [...answers];
    next[stage] = value;
    setAnswers(next);
    onLead?.(scoreTotals(totalsFrom(next)).topIndex);
    if (stage + 1 < questions.length) {
      setStage(stage + 1);
    } else {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify({ when: new Date().toISOString(), totals: totalsFrom(next) }));
      } catch {
        // Private mode or storage full: the result still shows, it just isn't remembered.
      }
      setStage('result');
    }
  }

  const totals = totalsFrom(answers);
  const maxTotal = Math.max(...totals, 1);
  const result = scoreTotals(totals);
  const calm = result.topIndex < 0;
  const topIndex = calm ? 0 : result.topIndex;
  const top = chakras[topIndex];
  const alsoTied = result.tied.slice(1).map((i) => chakras[i]);

  return (
    <div className="quiz-shell">
      <header className="quiz-header">
        <div className="micro-row">
          <Sparkle size={16} strokeWidth={1.4} />
          <span>Path to Self · Chakra Quiz</span>
        </div>
        <button className="about-close" onClick={onClose} aria-label="Back to the map">
          <X size={18} strokeWidth={1.6} />
        </button>
      </header>

      {stage === 'intro' && (
        <div className="quiz-body">
          <div className="active-kicker">A Short Self-Inquiry</div>
          <h1 className="quiz-title">Where is your energy asking for attention?</h1>
          <p className="quiz-lead">
            Fourteen statements, about three minutes. For each, answer with how true it has felt
            over the last month{'\u00a0'}— first instinct, no overthinking. Your answers never leave
            this browser.
          </p>
          <button className="quiz-primary" onClick={() => setStage(0)}>
            Begin <ArrowRight size={18} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {typeof stage === 'number' && (
        <div className="quiz-body">
          <div className="quiz-progress">
            <span>
              {String(stage + 1).padStart(2, '0')} / {questions.length}
            </span>
            <div className="quiz-bar">
              <div className="quiz-bar-fill" style={{ width: `${(stage / questions.length) * 100}%` }} />
            </div>
          </div>
          <h2 className="quiz-question">{questions[stage].text}</h2>
          <div className="quiz-options">
            {scale.map((label, value) => (
              <button
                key={label}
                className={`quiz-option spotlight${answers[stage] === value ? ' chosen' : ''}`}
                onClick={() => answer(value)}
              >
                {label}
              </button>
            ))}
          </div>
          {stage > 0 && (
            <button className="quiz-back" onClick={() => setStage(stage - 1)}>
              <ArrowLeft size={14} strokeWidth={1.5} /> Previous
            </button>
          )}
        </div>
      )}

      {stage === 'result' && calm && (
        <div className="quiz-body">
          <div className="active-kicker">Your Result</div>
          <h1 className="quiz-title">Nothing is calling out loudly right now.</h1>
          <p className="quiz-lead">
            None of the statements felt true for you this past month, so no center stands out as
            asking for care. That is worth noticing in itself. Explore wherever you are drawn, or
            come back to the quiz when things feel less settled.
          </p>
          <div className="quiz-actions">
            <button className="quiz-primary" onClick={onClose}>
              Explore the chakras <ArrowRight size={18} strokeWidth={1.5} />
            </button>
            <button
              className="quiz-back"
              onClick={() => {
                setAnswers(Array(questions.length).fill(-1));
                onLead?.(-1);
                setStage('intro');
              }}
            >
              Retake the quiz
            </button>
          </div>
        </div>
      )}

      {stage === 'result' && !calm && (
        <div className="quiz-body">
          <div className="active-kicker">Your Result</div>
          <div className="quiz-result-number ink" style={{ '--chakra': top.color } as React.CSSProperties}>
            {top.id}
          </div>
          <h1 className="quiz-title" style={{ marginTop: 0 }}>
            {top.name}
          </h1>
          <p className="quiz-result-sub ink" style={{ '--chakra': top.color } as React.CSSProperties}>
            {top.subtitle}
          </p>
          <p className="quiz-lead">{readings[topIndex]}</p>
          {alsoTied.length > 0 && (
            <p className="quiz-tie">
              {alsoTied.length === chakras.length - 1
                ? 'Every center scored the same, so none is calling louder than the rest.'
                : `${listJoin(alsoTied.map((c) => `${c.id} ${c.name}`))} scored the same.`}{' '}
              When centers tie, begin with the lower one: the system is traditionally worked from the
              root up.
            </p>
          )}

          <div className="quiz-chart-head">Signs of strain, by center</div>
          <div className="quiz-chart" aria-label="Strain signals for all seven centers">
            {chakras.map((chakra, i) => (
              <div key={chakra.id} className="quiz-chart-row">
                <span
                  className={`quiz-chart-label${i === topIndex ? ' ink' : ''}`}
                  style={i === topIndex ? ({ '--chakra': chakra.color, fontWeight: 600 } as React.CSSProperties) : undefined}
                >
                  {chakra.id} {chakra.name}
                </span>
                <div className="quiz-chart-track">
                  <div
                    className="quiz-chart-fill"
                    style={{ width: `${(totals[i] / maxTotal) * 100}%`, background: chakra.color }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="quiz-chart-note">
            A longer bar means your answers showed more strain at that center — it marks where care
            is being asked for, not which center is strongest.
          </p>

          <div className="quiz-actions">
            <button className="quiz-primary" onClick={() => onExplore(topIndex)}>
              Explore {top.name} <ArrowRight size={18} strokeWidth={1.5} />
            </button>
            <button
              className="quiz-back"
              onClick={() => {
                setAnswers(Array(questions.length).fill(-1));
                onLead?.(-1);
                setStage('intro');
              }}
            >
              Retake the quiz
            </button>
          </div>
          <p className="quiz-note">
            A reflection prompt, not a diagnosis — every center deserves attention; this is simply
            where to begin.
          </p>
        </div>
      )}
    </div>
  );
}
