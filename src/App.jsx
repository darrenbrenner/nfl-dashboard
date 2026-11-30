import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Home, Calendar, BarChart3, Landmark, RefreshCw, ChevronLeft, ChevronRight, X,
} from 'lucide-react';

// ESPN's public API blocks direct browser calls (no CORS headers) — route
// through our own serverless proxy instead. `path` is the part after the
// espn.com host, e.g. '/apis/site/v2/sports/football/nfl/scoreboard'.
const espnFetch = (path) => fetch(`/.netlify/functions/espn?path=${encodeURIComponent(path)}`).then(r => r.json());

// ─── Design tokens ──────────────────────────────────────────────────────────
// Same system as papanhl: a dark league panel for the masthead and heroes,
// a condensed scoreboard face for numbers and headings.
const INK = 'var(--text)';
const ACCENT = 'var(--accent)';
const BRAND = 'var(--brand)';
const LIVE = '#e11d48';
const WIN = '#15803d';
const RADIUS = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 };
const SHADOW = {
  sm: '0 1px 2px rgba(11,20,36,0.05), 0 2px 8px rgba(11,20,36,0.04)',
  md: '0 2px 4px rgba(11,20,36,0.05), 0 12px 28px rgba(11,20,36,0.10)',
  lg: '0 30px 80px rgba(4,10,24,0.38)',
};
const LINE = 'var(--border)';
const LINE2 = 'var(--border2)';
const DISPLAY = "'Barlow Condensed', 'Inter', system-ui, sans-serif";

const THEME_VARS = {
  bg: '#edf1f6', surface: '#ffffff', surface2: '#f3f6fa',
  border: 'rgba(11,20,36,0.08)', border2: 'rgba(11,20,36,0.16)',
  text: '#0b1424', text2: '#3e4c63', text3: '#5b6b84', text4: '#7c8aa0',
  hover: 'rgba(213,10,10,0.05)',
  accent: '#d50a0a', 'accent-soft': 'rgba(213,10,10,0.07)', 'accent-glow': 'rgba(239,68,68,0.38)',
  brand: '#061a3a', brand2: '#0f3570',
};
// League panel: navy gradient with a red glow from the top right.
const BRAND_PANEL = 'radial-gradient(120% 140% at 100% 0%, var(--accent-glow) 0%, transparent 55%), linear-gradient(135deg, var(--brand) 20%, var(--brand2) 100%)';

const GLOBAL_CSS = `
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: 'Inter', system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
    background: #edf1f6;
    color: #0b1424;
    font-size: 13px;
  }
  ::-webkit-scrollbar { width: 8px; height: 8px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: rgba(11,20,36,0.18); border-radius: 4px; }
  ::-webkit-scrollbar-thumb:hover { background: rgba(11,20,36,0.28); }
  button, input, select { font-family: inherit; }
  button { transition: filter 0.15s, transform 0.1s, background 0.15s, color 0.15s; }
  button:hover:not(:disabled) { filter: brightness(0.95); }
  button:active:not(:disabled) { transform: translateY(1px); }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .masthead :focus-visible { outline-color: #fff; }

  @keyframes fadeUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  .fade-up { animation: fadeUp 0.28s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
  @keyframes livePulse { 0% { box-shadow: 0 0 0 0 rgba(255,255,255,0.7); } 70%, 100% { box-shadow: 0 0 0 6px rgba(255,255,255,0); } }
  .live-dot { width: 6px; height: 6px; border-radius: 50%; background: #fff; animation: livePulse 1.6s ease-out infinite; flex-shrink: 0; }

  .lift { transition: box-shadow 0.18s, transform 0.18s, border-color 0.18s; }
  .lift:hover { box-shadow: 0 2px 4px rgba(11,20,36,0.05), 0 12px 28px rgba(11,20,36,0.10) !important; transform: translateY(-2px); border-color: var(--border2) !important; }

  .nav-tab {
    display: inline-flex; align-items: center; gap: 7px; flex-shrink: 0; cursor: pointer;
    border: none; background: transparent; color: rgba(255,255,255,0.68);
    padding: 10px 16px 11px; border-radius: 10px 10px 0 0;
    font-family: 'Barlow Condensed', 'Inter', sans-serif; font-size: 16px; font-weight: 600;
    letter-spacing: 0.06em; text-transform: uppercase;
  }
  .nav-tab:hover { color: #fff; background: rgba(255,255,255,0.08); filter: none !important; }
  .nav-tab[aria-current="page"] { background: var(--bg); color: var(--text); box-shadow: inset 0 3px 0 var(--accent); }
  .mast-btn {
    display: inline-flex; align-items: center; gap: 5px; cursor: pointer; white-space: nowrap;
    border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.07); color: #fff;
    padding: 6px 11px; border-radius: 8px; font-size: 12px; font-weight: 600;
  }
  .mast-btn:hover { background: rgba(255,255,255,0.16); filter: none !important; }
  .mast-btn.primary { background: var(--accent); border-color: rgba(255,255,255,0.3); }
  .mast-btn.primary:hover { background: var(--accent); filter: brightness(1.15) !important; }
  .no-scrollbar { scrollbar-width: none; }
  .no-scrollbar::-webkit-scrollbar { display: none; }

  @media (prefers-reduced-motion: reduce) {
    .fade-up, .live-dot { animation: none; }
    .lift, button { transition: none; }
    .lift:hover { transform: none; }
  }
`;

const S = {
  app: { minHeight: '100vh', background: 'var(--bg)', color: INK, fontFamily: "'Inter', system-ui, sans-serif" },
  btnGray: { padding: '6px 13px', background: 'var(--surface)', border: `1px solid ${LINE2}`, borderRadius: RADIUS.sm, color: INK, cursor: 'pointer', fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 },
  body: { maxWidth: 1400, margin: '0 auto', padding: '22px 20px' },
  bodyHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 },
  sectionTitle: { fontFamily: DISPLAY, fontSize: 30, fontWeight: 700, margin: 0, color: INK, letterSpacing: '0.02em', textTransform: 'uppercase', lineHeight: 1.1 },
  subTitle: { fontFamily: DISPLAY, fontSize: 19, fontWeight: 700, color: INK, letterSpacing: '0.05em', textTransform: 'uppercase', margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 10 },
  card: { background: 'var(--surface)', border: `1px solid ${LINE}`, borderRadius: RADIUS.lg, overflow: 'hidden', boxShadow: SHADOW.sm },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(6,12,26,0.62)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 100, overflowY: 'auto', padding: '24px 12px' },
  modal: { background: 'var(--surface)', borderRadius: RADIUS.xl, width: '100%', maxWidth: 820, boxShadow: SHADOW.lg, overflow: 'hidden' },
  modalClose: { background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.22)', color: '#fff', fontSize: 14, cursor: 'pointer', lineHeight: 1, padding: 7, borderRadius: RADIUS.pill, display: 'flex' },
  empty: { textAlign: 'center', padding: '40px 0', color: 'var(--text4)', fontSize: 12 },
  th: { padding: '6px 6px', fontSize: 10, fontWeight: 700, color: 'var(--text3)', textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap' },
  td: { padding: '5px 6px', fontSize: 12, textAlign: 'center', color: 'var(--text2)', whiteSpace: 'nowrap' },
  eyebrow: { fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.1em' },
  logoDisc: (size) => ({ width: size, height: size, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 6px 18px rgba(0,0,0,0.28)' }),
};
const ellipsis = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
const sectionHeading = { fontFamily: DISPLAY, fontSize: 15, fontWeight: 700, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '0.08em', padding: '4px 0 6px', borderBottom: `2px solid ${LINE2}`, margin: '0 0 6px' };
const rowHover = {
  onMouseEnter: e => { e.currentTarget.style.background = 'var(--hover)'; },
  onMouseLeave: e => { e.currentTarget.style.background = 'transparent'; },
};

// ─── NFL structure (stable across seasons) ─────────────────────────────────
const NFL_DIVISIONS = {
  BUF: 'AFC East', MIA: 'AFC East', NE: 'AFC East', NYJ: 'AFC East',
  BAL: 'AFC North', CIN: 'AFC North', CLE: 'AFC North', PIT: 'AFC North',
  HOU: 'AFC South', IND: 'AFC South', JAX: 'AFC South', TEN: 'AFC South',
  DEN: 'AFC West', KC: 'AFC West', LAC: 'AFC West', LV: 'AFC West',
  DAL: 'NFC East', NYG: 'NFC East', PHI: 'NFC East', WSH: 'NFC East',
  CHI: 'NFC North', DET: 'NFC North', GB: 'NFC North', MIN: 'NFC North',
  ATL: 'NFC South', CAR: 'NFC South', NO: 'NFC South', TB: 'NFC South',
  ARI: 'NFC West', LAR: 'NFC West', SF: 'NFC West', SEA: 'NFC West',
};
const DIV_ORDER = ['AFC East', 'AFC North', 'AFC South', 'AFC West', 'NFC East', 'NFC North', 'NFC South', 'NFC West'];
const CONFERENCES = [['AFC', 'American Football Conference'], ['NFC', 'National Football Conference']];

const NFL_QUOTES = [
  { quote: "Winning isn't everything, but wanting to win is.", author: 'Vince Lombardi' },
  { quote: "The measure of who we are is what we do with what we have.", author: 'Vince Lombardi' },
  { quote: "Perfection is not attainable, but if we chase perfection we can catch excellence.", author: 'Vince Lombardi' },
  { quote: "Pressure is something you feel when you don't know what the hell you're doing.", author: 'Peyton Manning' },
  { quote: "I've learned that something constructive comes from every defeat.", author: 'Tom Landry' },
  { quote: "It's not whether you get knocked down, it's whether you get up.", author: 'Vince Lombardi' },
  { quote: "Do your job.", author: 'Bill Belichick' },
  { quote: "We're on to Cincinnati.", author: 'Bill Belichick' },
  { quote: "I'm just a small-town kid who got a chance to do what he loves.", author: 'Tom Brady' },
  { quote: "Football is a game played with arms, legs and shoulders but mostly from the neck up.", author: 'Knute Rockne' },
  { quote: "The only way to prove you are a good sport is to lose.", author: 'Ernie Banks' },
  { quote: "You find out a lot about a team's character when they lose.", author: 'Joe Paterno' },
  { quote: "Football is not a contact sport, it is a collision sport. Dancing is a contact sport.", author: 'Duffy Daugherty' },
  { quote: "The will to win is important, but the will to prepare is vital.", author: 'Joe Paterno' },
  { quote: "You can't turn a good performance in on Sunday unless you practice good performances Monday through Saturday.", author: 'Chuck Noll' },
  { quote: "Iron sharpens iron.", author: 'Ray Lewis' },
  { quote: "Excuses are the nails used to build a house of failure.", author: 'Don Shula' },
  { quote: "I firmly believe that any man's finest hour is that moment when he has worked his heart out for a cause.", author: 'Vince Lombardi' },
  { quote: "You have to perform at a consistently higher level than others. That's the mark of a true professional.", author: 'Joe Montana' },
  { quote: "Champions are made from something they have deep inside them: a desire, a dream, a vision.", author: 'Muhammad Ali' },
];
function quoteOfTheDay() {
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now - startOfYear) / 86400000);
  return NFL_QUOTES[dayOfYear % NFL_QUOTES.length];
}

// ─── Helpers ────────────────────────────────────────────────────────────────
const logoFor = (team) => team?.logos?.[0]?.href ?? team?.logo ?? '';
const statFrom = (entry, type) => entry.stats?.find(s => s.type === type)?.displayValue ?? '—';
// Pull the pieces every game view needs out of an ESPN scoreboard event.
function gameParts(event) {
  const comp = event.competitions?.[0];
  const home = comp?.competitors?.find(c => c.homeAway === 'home');
  const away = comp?.competitors?.find(c => c.homeAway === 'away');
  const completed = !!event.status?.type?.completed;
  const live = event.status?.type?.state === 'in';
  const homeWin = completed && Number(home?.score) > Number(away?.score);
  const awayWin = completed && Number(away?.score) > Number(home?.score);
  return { comp, home, away, completed, live, started: completed || live, homeWin, awayWin };
}

function gameStatusText(event) {
  const t = event.status?.type;
  if (!t) return '';
  if (t.state === 'pre') {
    return new Date(event.date).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  }
  if (t.state === 'in') return t.shortDetail || 'In Progress';
  return t.detail?.includes('OT') ? 'Final/OT' : 'Final';
}

// ─── Shared pieces ──────────────────────────────────────────────────────────
// Masthead lockup: a football on an accent tile, then "papa" + "NFL".
function Wordmark() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <span style={{ width: 34, height: 34, borderRadius: 10, background: `linear-gradient(145deg, ${ACCENT}, var(--brand2))`, border: '1px solid rgba(255,255,255,0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <ellipse cx="12" cy="12" rx="10" ry="6" transform="rotate(-35 12 12)" fill="#fff" />
          <path d="M8.6 15.4l6.8-6.8M10.3 11.6l2.1 2.1M11.6 10.3l2.1 2.1M9 12.9l2.1 2.1" stroke="var(--brand)" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      </span>
      <span style={{ fontFamily: DISPLAY, fontSize: 27, lineHeight: 1, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#fff' }}>
        <span style={{ fontWeight: 500, opacity: 0.72 }}>papa</span><span style={{ fontWeight: 800 }}>NFL</span>
      </span>
    </span>
  );
}

function StatusBadge({ live, final, text, onDark }) {
  const quiet = onDark
    ? { color: '#fff', background: 'rgba(255,255,255,0.14)' }
    : { color: final ? 'var(--text2)' : ACCENT, background: final ? 'var(--surface2)' : 'var(--accent-soft)' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      fontFamily: DISPLAY, fontSize: 13, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', lineHeight: 1,
      padding: '4px 9px', borderRadius: RADIUS.pill, whiteSpace: 'nowrap',
      ...(live ? { color: '#fff', background: LIVE } : quiet),
    }}>
      {live && <span className="live-dot" />}{text}
    </span>
  );
}
const EventStatus = ({ event, onDark }) => {
  const { live, completed } = gameParts(event);
  return <StatusBadge live={live} final={completed} text={gameStatusText(event)} onDark={onDark} />;
};

function SubTitle({ children, style }) {
  return (
    <h3 style={{ ...S.subTitle, ...style }}>
      <span style={{ width: 4, height: 18, borderRadius: 2, background: ACCENT, flexShrink: 0 }} />
      <span>{children}</span>
    </h3>
  );
}

function TableTitle({ title, accent = ACCENT }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderBottom: `1px solid ${LINE}` }}>
      <span style={{ width: 4, height: 18, borderRadius: 2, background: accent, flexShrink: 0 }} />
      <span style={{ fontFamily: DISPLAY, fontSize: 18, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: INK, lineHeight: 1 }}>{title}</span>
    </div>
  );
}

// Green for a win streak, red for a losing one.
const streakColor = (s) => (/^W/.test(s) ? WIN : /^L/.test(s) ? LIVE : undefined);

// Possession marker shown next to the team with the ball.
const BallDot = () => <span title="Possession" style={{ width: 8, height: 8, borderRadius: '50%', background: ACCENT, boxShadow: '0 0 0 2px var(--surface)', flexShrink: 0 }} />;

// ─── Game Card ──────────────────────────────────────────────────────────────
function ScoreLine({ competitor, showScore, winner, loser, hasBall }) {
  const team = competitor?.team;
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
        <img src={logoFor(team)} style={{ width: 38, height: 38, objectFit: 'contain', flexShrink: 0, opacity: loser ? 0.7 : 1 }} alt="" />
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 15, color: loser ? 'var(--text3)' : 'var(--text)' }}>
            <span style={ellipsis}>{team?.displayName}</span>{hasBall && <BallDot />}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text4)' }}>{competitor?.records?.[0]?.summary ?? team?.abbreviation}</div>
        </div>
      </div>
      {showScore && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
          <span style={{ fontFamily: DISPLAY, fontSize: 36, fontWeight: 700, lineHeight: 1, minWidth: 20, textAlign: 'right', color: loser ? 'var(--text4)' : 'var(--text)' }}>{competitor?.score}</span>
          <span aria-hidden="true" style={{ width: 0, height: 0, borderTop: '5px solid transparent', borderBottom: '5px solid transparent', borderRight: `7px solid ${ACCENT}`, visibility: winner ? 'visible' : 'hidden' }} />
        </div>
      )}
    </div>
  );
}

function GameCard({ event, onClick }) {
  const { comp, home, away, live, started, homeWin, awayWin } = gameParts(event);
  const possession = live ? comp?.situation?.possession : null;
  return (
    <div onClick={onClick} className="lift" style={{ ...S.card, position: 'relative', padding: '14px 16px', cursor: 'pointer' }}>
      {live && <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: LIVE }} />}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 }}>
        <EventStatus event={event} />
        <span style={{ fontSize: 11, color: 'var(--text4)', ...ellipsis }}>{comp?.venue?.fullName}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <ScoreLine competitor={away} showScore={started} winner={awayWin} loser={homeWin} hasBall={possession && possession === away?.team?.id} />
        <ScoreLine competitor={home} showScore={started} winner={homeWin} loser={awayWin} hasBall={possession && possession === home?.team?.id} />
      </div>
      {live && comp?.situation?.downDistanceText && (
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${LINE}`, fontSize: 12, color: 'var(--text2)', display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontFamily: DISPLAY, fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: ACCENT }}>Ball on</span>
          <span>{comp.situation.downDistanceText}</span>
          {comp.situation.isRedZone && <span style={{ marginLeft: 'auto', fontFamily: DISPLAY, fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#fff', background: LIVE, padding: '2px 8px', borderRadius: RADIUS.pill }}>Red zone</span>}
        </div>
      )}
    </div>
  );
}

// Compact scoreboard tile for the home page.
function ScoreTile({ event, onClick }) {
  const { comp, home, away, live, started, homeWin, awayWin } = gameParts(event);
  const possession = live ? comp?.situation?.possession : null;
  const rows = [[away, homeWin], [home, awayWin]];
  return (
    <div onClick={onClick} className="lift" style={{ ...S.card, position: 'relative', padding: '12px 14px', cursor: 'pointer' }}>
      {live && <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: LIVE }} />}
      <div style={{ display: 'flex', marginBottom: 9 }}><EventStatus event={event} /></div>
      {rows.map(([c, lost], i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '3px 0' }}>
          <img src={logoFor(c?.team)} style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0, opacity: lost ? 0.7 : 1 }} alt="" />
          <span style={{ fontFamily: DISPLAY, fontSize: 21, fontWeight: 700, letterSpacing: '0.03em', lineHeight: 1, minWidth: 40, color: lost ? 'var(--text3)' : 'var(--text)' }}>{c?.team?.abbreviation}</span>
          <span style={{ flex: 1, fontSize: 11, color: 'var(--text4)', ...ellipsis }}>{c?.records?.[0]?.summary}</span>
          {possession && possession === c?.team?.id && <BallDot />}
          {started && <span style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 700, lineHeight: 1, color: lost ? 'var(--text4)' : 'var(--text)' }}>{c?.score}</span>}
        </div>
      ))}
    </div>
  );
}

// ─── Standings ──────────────────────────────────────────────────────────────
const byRecord = (a, b) => Number(statFrom(b, 'wins')) - Number(statFrom(a, 'wins')) || Number(statFrom(a, 'losses')) - Number(statFrom(b, 'losses'));

// Group the conference standings into divisions.
function divisionsFrom(standings) {
  const byDiv = {};
  (standings ?? []).forEach(conf => {
    (conf.standings?.entries ?? []).forEach(entry => {
      const div = NFL_DIVISIONS[entry.team.abbreviation];
      if (div) (byDiv[div] ??= []).push(entry);
    });
  });
  Object.values(byDiv).forEach(list => list.sort(byRecord));
  return byDiv;
}

const STANDINGS_COLS = [
  ['W', 'wins', true], ['L', 'losses'], ['T', 'ties'], ['PCT', 'winpercent'],
  ['PF', 'pointsfor'], ['PA', 'pointsagainst'], ['DIFF', 'differential'], ['STRK', 'streak'],
];

function DivisionTable({ name, entries, compact }) {
  const cols = compact ? STANDINGS_COLS.filter(([l]) => ['W', 'L', 'T', 'PCT', 'STRK'].includes(l)) : STANDINGS_COLS;
  const th = compact ? { ...S.th, padding: '4px 5px' } : S.th;
  const td = compact ? { ...S.td, padding: '4px 5px' } : S.td;
  return (
    <div style={{ ...S.card, borderRadius: compact ? RADIUS.md : RADIUS.lg }}>
      {compact ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px' }}>
          <span style={{ width: 4, height: 14, borderRadius: 2, background: name.startsWith('AFC') ? ACCENT : BRAND, flexShrink: 0 }} />
          <span style={{ fontFamily: DISPLAY, fontSize: 16, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', lineHeight: 1, color: INK }}>{name}</span>
        </div>
      ) : <TableTitle title={name} accent={name.startsWith('AFC') ? ACCENT : BRAND} />}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead>
            <tr style={{ background: 'var(--surface2)' }}>
              <th style={{ ...th, textAlign: 'left', paddingLeft: 12 }}>Team</th>
              {cols.map(([l, , bold]) => <th key={l} style={{ ...th, ...(bold ? { background: 'var(--accent-soft)', color: 'var(--text)' } : null) }}>{l}</th>)}
            </tr>
          </thead>
          <tbody>
            {entries.map(e => (
              <tr key={e.team.id} style={{ borderTop: `1px solid ${LINE}` }} {...rowHover}>
                <td style={{ ...td, textAlign: 'left', paddingLeft: 12, fontWeight: 700, color: 'var(--text)', fontSize: compact ? 12 : 13 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <img src={logoFor(e.team)} style={{ width: compact ? 18 : 24, height: compact ? 18 : 24, objectFit: 'contain' }} alt="" />
                    {compact ? e.team.abbreviation : e.team.displayName}
                  </span>
                </td>
                {cols.map(([l, key, bold]) => {
                  const v = statFrom(e, key);
                  const tone = key === 'streak' ? streakColor(v) : key === 'differential' ? (v.startsWith('+') ? WIN : v.startsWith('-') ? LIVE : undefined) : undefined;
                  return (
                    <td key={l} style={{ ...td, ...(bold ? { fontWeight: 800, color: 'var(--text)', background: 'var(--accent-soft)' } : null), ...(tone ? { color: tone, fontWeight: 600 } : null) }}>{v}</td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StandingsPage({ standings }) {
  if (!standings) return <p style={S.empty}>Loading standings...</p>;
  const byDiv = divisionsFrom(standings);
  return (
    <div>
      {CONFERENCES.map(([conf, confName]) => (
        <div key={conf} style={{ marginBottom: 22 }}>
          <SubTitle>{confName}</SubTitle>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 560px), 1fr))', gap: 14 }}>
            {DIV_ORDER.filter(d => d.startsWith(conf)).map(name => byDiv[name] && <DivisionTable key={name} name={name} entries={byDiv[name]} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Teams ──────────────────────────────────────────────────────────────────
function TeamsGrid({ teams }) {
  if (!teams) return <p style={S.empty}>Loading teams...</p>;
  const byDiv = {};
  teams.forEach(({ team }) => (byDiv[NFL_DIVISIONS[team.abbreviation] ?? 'Other'] ??= []).push(team));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {CONFERENCES.map(([conf, confName]) => (
        <div key={conf}>
          <SubTitle>{confName}</SubTitle>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 14 }}>
            {DIV_ORDER.filter(d => d.startsWith(conf)).map(div => (
              <div key={div} style={S.card}>
                <TableTitle title={div} accent={conf === 'AFC' ? ACCENT : BRAND} />
                {(byDiv[div] ?? []).sort((a, b) => a.displayName.localeCompare(b.displayName)).map((team, i, arr) => (
                  <div key={team.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', borderBottom: i < arr.length - 1 ? `1px solid ${LINE}` : 'none', boxShadow: `inset 4px 0 0 #${team.color || '013369'}` }}>
                    <img src={logoFor(team)} style={{ width: 38, height: 38, objectFit: 'contain', flexShrink: 0 }} alt="" />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)', ...ellipsis }}>{team.displayName}</div>
                      <div style={{ fontSize: 11, color: 'var(--text4)' }}>{team.abbreviation}</div>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Home ───────────────────────────────────────────────────────────────────
function HomeHero({ week, games, quote }) {
  const total = games?.length;
  const live = (games ?? []).filter(e => gameParts(e).live).length;
  const final = (games ?? []).filter(e => gameParts(e).completed).length;
  const summary = total == null
    ? 'Loading the slate...'
    : total === 0
      ? 'No games this week'
      : [`${total} game${total === 1 ? '' : 's'}`, live > 0 && `${live} live`, final > 0 && `${final} final`].filter(Boolean).join(' · ');
  return (
    <div style={{ position: 'relative', overflow: 'hidden', borderRadius: RADIUS.xl, background: BRAND_PANEL, color: '#fff', boxShadow: SHADOW.md, padding: '26px 28px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '20px 32px' }}>
      {/* Faint yard lines behind the banner. */}
      <svg aria-hidden="true" width="420" height="300" viewBox="0 0 420 300" style={{ position: 'absolute', right: -40, top: -40, opacity: 0.08, pointerEvents: 'none' }}>
        {[0, 1, 2, 3, 4, 5, 6].map(i => <line key={i} x1={30 + i * 60} y1="0" x2={30 + i * 60} y2="300" stroke="#fff" strokeWidth={i === 3 ? 6 : 3} />)}
      </svg>
      <div style={{ position: 'relative', flex: '1 1 300px', minWidth: 0 }}>
        <div style={{ ...S.eyebrow, fontSize: 11, color: 'rgba(255,255,255,0.7)' }}>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</div>
        <div style={{ fontFamily: DISPLAY, fontSize: 52, fontWeight: 800, lineHeight: 1, letterSpacing: '0.01em', textTransform: 'uppercase', margin: '6px 0 12px' }}>
          Week {week ?? ''} in the NFL
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {live > 0 && <StatusBadge live text="Live now" />}
          <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.85)' }}>{summary}</span>
        </div>
      </div>
      <figure style={{ position: 'relative', flex: '1 1 340px', minWidth: 0, margin: 0, paddingLeft: 22, borderLeft: '2px solid rgba(255,255,255,0.22)' }}>
        <div style={{ ...S.eyebrow, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>Quote of the day</div>
        <blockquote style={{ margin: 0, fontSize: 15, fontStyle: 'italic', lineHeight: 1.5, color: 'rgba(255,255,255,0.92)' }}>&ldquo;{quote.quote}&rdquo;</blockquote>
        <figcaption style={{ marginTop: 8, fontFamily: DISPLAY, fontSize: 16, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.75)' }}>— {quote.author}</figcaption>
      </figure>
    </div>
  );
}

function HomePage({ standings, weekGames, week, onGameClick }) {
  const todayQuote = useMemo(() => quoteOfTheDay(), []);
  const byDiv = divisionsFrom(standings);
  return (
    <div>
      <HomeHero week={week} games={weekGames} quote={todayQuote} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: '26px 28px', alignItems: 'start', marginTop: 24 }}>
        <div>
          <SubTitle>Scoreboard</SubTitle>
          {!weekGames && <p style={S.empty}>Loading games...</p>}
          {weekGames?.length === 0 && <div style={S.card}><p style={S.empty}>No games found.</p></div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 10 }}>
            {(weekGames ?? []).map(event => <ScoreTile key={event.id} event={event} onClick={() => onGameClick(event)} />)}
          </div>
        </div>
        <div>
          <SubTitle>Standings</SubTitle>
          {!standings && <div style={S.card}><p style={S.empty}>Loading standings...</p></div>}
          {standings && CONFERENCES.map(([conf]) => (
            <div key={conf} style={{ marginBottom: 16 }}>
              <div style={{ ...S.eyebrow, fontSize: 11, margin: '0 0 7px' }}>{conf}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10, alignItems: 'start' }}>
                {DIV_ORDER.filter(d => d.startsWith(conf)).map(name => byDiv[name] && <DivisionTable key={name} name={name.replace(`${conf} `, '')} entries={byDiv[name]} compact />)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Games page ─────────────────────────────────────────────────────────────
function GamesPage({ games, week, onGameClick }) {
  return (
    <div>
      <div style={S.bodyHeader}>
        <h2 style={S.sectionTitle}>Games <span style={{ fontFamily: "'Inter', sans-serif", fontSize: 13, fontWeight: 500, color: 'var(--text3)', letterSpacing: 0, textTransform: 'none', marginLeft: 8 }}>Week {week ?? ''}</span></h2>
      </div>
      {!games && <p style={S.empty}>Loading games...</p>}
      {games && games.length === 0 && <p style={{ ...S.empty, padding: '60px 0' }}>No games this week.</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: 12 }}>
        {(games ?? []).map(event => <GameCard key={event.id} event={event} onClick={() => onGameClick(event)} />)}
      </div>
    </div>
  );
}

// ─── Game Modal (gamecast: win prob, team stats, player stats, drives) ─────
const GAME_STAT_ROWS = [
  ['firstDowns', '1st Downs'], ['totalYards', 'Total Yards'], ['netPassingYards', 'Pass Yards'],
  ['rushingYards', 'Rush Yards'], ['thirdDownEff', '3rd Down'], ['turnovers', 'Turnovers'],
  ['totalPenaltiesYards', 'Penalties'], ['possessionTime', 'Possession'],
];

function GameStatsCompare({ boxAway, boxHome }) {
  if (!boxAway || !boxHome) return null;
  const statOf = (box, name) => box.statistics?.find(s => s.name === name)?.displayValue ?? '—';
  const big = { flex: 1, fontFamily: DISPLAY, fontSize: 20, fontWeight: 700, color: 'var(--text)' };
  return (
    <div>
      {GAME_STAT_ROWS.map(([name, label]) => (
        <div key={name} style={{ display: 'flex', alignItems: 'center', padding: '7px 0', borderBottom: `1px solid ${LINE}` }}>
          <span style={big}>{statOf(boxAway, name)}</span>
          <span style={{ ...S.eyebrow, width: 130, textAlign: 'center', flexShrink: 0 }}>{label}</span>
          <span style={{ ...big, textAlign: 'right' }}>{statOf(boxHome, name)}</span>
        </div>
      ))}
    </div>
  );
}

function WinProbBar({ winprobability, awayTeam, homeTeam }) {
  const last = winprobability?.[winprobability.length - 1];
  if (!last) return null;
  const homePct = Math.round(last.homeWinPercentage * 100);
  const awayPct = 100 - homePct;
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 6 }}>
        <span style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 700, color: 'var(--text)', lineHeight: 1 }}>{awayTeam?.abbreviation} {awayPct}%</span>
        <span style={S.eyebrow}>Win probability</span>
        <span style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 700, color: 'var(--text)', lineHeight: 1 }}>{homePct}% {homeTeam?.abbreviation}</span>
      </div>
      <div style={{ display: 'flex', height: 9, gap: 3 }}>
        <div style={{ width: `${awayPct}%`, background: `#${awayTeam?.color || '64748b'}`, borderRadius: RADIUS.pill }} />
        <div style={{ flex: 1, background: `#${homeTeam?.color || '013369'}`, borderRadius: RADIUS.pill }} />
      </div>
    </div>
  );
}

const PLAYER_CATEGORIES = ['passing', 'rushing', 'receiving'];

function PlayerStatCategory({ category }) {
  if (!category?.athletes?.length) return null;
  return (
    <div style={{ overflowX: 'auto', marginBottom: 10 }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr style={{ background: 'var(--surface2)' }}>
            <th style={{ ...S.th, textAlign: 'left' }}>{category.text}</th>
            {category.labels.map(l => <th key={l} style={S.th}>{l}</th>)}
          </tr>
        </thead>
        <tbody>
          {category.athletes.map(a => (
            <tr key={a.athlete.id} style={{ borderTop: `1px solid ${LINE}` }}>
              <td style={{ ...S.td, textAlign: 'left', fontWeight: 600, color: 'var(--text)' }}>{a.athlete.displayName}</td>
              {a.stats.map((s, i) => <td key={i} style={S.td}>{s}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TeamPlayerStats({ team, playersByTeam }) {
  const teamStats = playersByTeam?.find(t => t.team.id === team?.id);
  if (!teamStats) return null;
  const cats = PLAYER_CATEGORIES.map(name => teamStats.statistics?.find(s => s.name === name)).filter(c => c?.athletes?.length);
  if (cats.length === 0) return null;
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 800, color: 'var(--text)', marginBottom: 6 }}>
        <img src={logoFor(team)} style={{ width: 22, height: 22, objectFit: 'contain' }} alt="" />{team.displayName}
      </div>
      {cats.map(c => <PlayerStatCategory key={c.name} category={c} />)}
    </div>
  );
}

function PlayByPlay({ drives }) {
  const items = [];
  for (const drive of [...(drives?.previous ?? [])].reverse()) {
    for (const play of [...(drive.plays ?? [])].reverse()) {
      items.push({ play, team: drive.team });
    }
  }
  if (items.length === 0) return <p style={S.empty}>No plays yet.</p>;
  return (
    <div>
      {items.map(({ play, team }) => (
        <div key={play.id} style={{ padding: '9px 0', borderBottom: `1px solid ${LINE}`, display: 'flex', gap: 10 }}>
          <img src={logoFor(team)} style={{ width: 18, height: 18, objectFit: 'contain', flexShrink: 0, marginTop: 2 }} alt="" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, alignItems: 'center', marginBottom: 2 }}>
              <span style={{ fontSize: 11, color: 'var(--text4)' }}>Q{play.period?.number} {play.clock?.displayValue}</span>
              {play.type?.text && <span style={{ ...S.eyebrow, fontSize: 10 }}>{play.type.text}</span>}
              {play.scoringPlay && (
                <span style={{ fontFamily: DISPLAY, fontSize: 13, fontWeight: 700, background: ACCENT, color: '#fff', padding: '1px 7px', borderRadius: RADIUS.pill }}>
                  {play.awayScore}–{play.homeScore}
                </span>
              )}
              {play.statYardage != null && play.statYardage !== 0 && (
                <span style={{ fontSize: 11, fontWeight: 600, color: play.statYardage > 0 ? WIN : LIVE, marginLeft: 'auto' }}>
                  {play.statYardage > 0 ? '+' : ''}{play.statYardage} yds
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.45 }}>{play.text}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function DrivesFeed({ drives }) {
  const list = [...(drives?.previous ?? [])].reverse();
  if (list.length === 0) return <p style={S.empty}>No drive data yet.</p>;
  return (
    <div>
      {list.map(d => (
        <div key={d.id} style={{ display: 'flex', gap: 10, padding: '9px 0', borderBottom: `1px solid ${LINE}`, alignItems: 'center' }}>
          <img src={logoFor(d.team)} style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }} alt="" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{d.team?.shortDisplayName} — {d.displayResult}</div>
            <div style={{ fontSize: 11, color: 'var(--text4)' }}>{d.description}</div>
          </div>
          {d.isScore && <span style={{ fontFamily: DISPLAY, fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#fff', background: WIN, padding: '2px 8px', borderRadius: RADIUS.pill }}>Score</span>}
        </div>
      ))}
    </div>
  );
}

// Dark scoreboard banner at the top of the game modal.
function MatchupHeader({ event, onClose }) {
  const { comp, home, away, started } = gameParts(event);
  const side = (c) => (
    <div style={{ textAlign: 'center', flex: 1, minWidth: 0 }}>
      <div style={{ ...S.logoDisc(72), margin: '0 auto 9px' }}><img src={logoFor(c?.team)} style={{ width: 50, height: 50, objectFit: 'contain' }} alt="" /></div>
      <div style={{ fontFamily: DISPLAY, fontSize: 20, fontWeight: 700, letterSpacing: '0.03em', textTransform: 'uppercase', lineHeight: 1.1 }}>{c?.team?.displayName}</div>
      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', marginTop: 3 }}>{c?.records?.[0]?.summary}</div>
    </div>
  );
  const a = Number(away?.score);
  const h = Number(home?.score);
  return (
    <div style={{ padding: '14px 20px 18px', background: BRAND_PANEL, color: '#fff' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <EventStatus event={event} onDark />
        <button style={S.modalClose} onClick={onClose} aria-label="Close"><X size={14} /></button>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 6 }}>
        {side(away)}
        <div style={{ fontFamily: DISPLAY, fontWeight: 700, lineHeight: 1, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 14 }}>
          {started ? (
            <>
              <span style={{ fontSize: 68, opacity: a < h ? 0.55 : 1 }}>{away?.score}</span>
              <span style={{ fontSize: 30, opacity: 0.35 }}>–</span>
              <span style={{ fontSize: 68, opacity: h < a ? 0.55 : 1 }}>{home?.score}</span>
            </>
          ) : <span style={{ fontSize: 24, letterSpacing: '0.1em', opacity: 0.55 }}>AT</span>}
        </div>
        {side(home)}
      </div>
      {comp?.venue?.fullName && <div style={{ textAlign: 'center', fontSize: 11, color: 'rgba(255,255,255,0.6)', marginTop: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{comp.venue.fullName}</div>}
    </div>
  );
}

function GameModal({ event, onClose }) {
  const [summary, setSummary] = useState(null);
  const { home, away, live, started } = gameParts(event);

  useEffect(() => {
    const load = () => espnFetch(`/apis/site/v2/sports/football/nfl/summary?event=${event.id}`).then(setSummary).catch(() => {});
    load();
    if (!live) return;
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, [event.id, live]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const boxTeams = summary?.boxscore?.teams ?? [];
  const boxAway = boxTeams.find(t => t.team.id === away?.team.id);
  const boxHome = boxTeams.find(t => t.team.id === home?.team.id);
  const playersByTeam = summary?.boxscore?.players ?? [];

  return (
    <div style={S.overlay} onClick={onClose}>
      <div className="fade-up" style={S.modal} onClick={e => e.stopPropagation()}>
        <MatchupHeader event={event} onClose={onClose} />
        <div style={{ padding: '18px 20px 20px', maxHeight: '65vh', overflowY: 'auto' }}>
          {!summary && <p style={S.empty}>Loading gamecast...</p>}
          {summary && (
            <>
              {started && <WinProbBar winprobability={summary.winprobability} awayTeam={away?.team} homeTeam={home?.team} />}
              {started && boxAway && boxHome && (
                <div style={{ marginBottom: 20 }}>
                  <div style={sectionHeading}>Team Stats</div>
                  <GameStatsCompare boxAway={boxAway} boxHome={boxHome} />
                </div>
              )}
              {playersByTeam.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <div style={sectionHeading}>Player Stats</div>
                  <div style={{ marginTop: 10 }}>
                    <TeamPlayerStats team={away?.team} playersByTeam={playersByTeam} />
                    <TeamPlayerStats team={home?.team} playersByTeam={playersByTeam} />
                  </div>
                </div>
              )}
              {started && summary.drives && (
                <div style={{ marginBottom: 20 }}>
                  <div style={sectionHeading}>Drives</div>
                  <DrivesFeed drives={summary.drives} />
                </div>
              )}
              {started && summary.drives && (
                <div>
                  <div style={sectionHeading}>Play by Play</div>
                  <PlayByPlay drives={summary.drives} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main App ───────────────────────────────────────────────────────────────
export default function App() {
  const [mainTab, setMainTab] = useState('home');
  const [season, setSeason] = useState(null); // { year, type }
  const [week, setWeek] = useState(null);
  const [games, setGames] = useState(null);
  const [standings, setStandings] = useState(null);
  const [teams, setTeams] = useState(null);
  const [selectedGameId, setSelectedGameId] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(null);
  // Derived (not a snapshot) so the modal's header score/status stays in
  // sync as `games` gets silently refreshed by the 20s poll.
  const selectedGame = games?.find(g => g.id === selectedGameId) ?? null;

  // Layout effect so the first paint already has its colours.
  useLayoutEffect(() => {
    const root = document.documentElement;
    Object.entries(THEME_VARS).forEach(([k, v]) => root.style.setProperty(`--${k}`, v));
    document.body.style.background = THEME_VARS.bg;
    document.body.style.color = THEME_VARS.text;

    const styleId = 'nfl-global-css';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = GLOBAL_CSS;
      document.head.appendChild(style);
    }
  }, []);

  // Initial scoreboard load — discover current week/season from ESPN.
  useEffect(() => {
    espnFetch('/apis/site/v2/sports/football/nfl/scoreboard')
      .then(d => {
        setGames(d.events ?? []);
        setLastRefresh(new Date());
        setWeek(d.week?.number ?? 1);
        setSeason({ year: d.season?.year ?? new Date().getFullYear(), type: d.season?.type ?? 2 });
      })
      .catch(() => {});
  }, []);

  const fetchWeek = (s, w) => espnFetch(`/apis/site/v2/sports/football/nfl/scoreboard?week=${w}&seasontype=${s.type}&year=${s.year}`)
    .then(d => { setGames(d.events ?? []); setLastRefresh(new Date()); })
    .catch(() => {});
  const fetchStandings = () => espnFetch('/apis/v2/sports/football/nfl/standings')
    .then(d => setStandings(d.children ?? []))
    .catch(() => {});

  // Refetch games whenever week/season changes (after the initial discovery).
  useEffect(() => {
    if (!season || week == null) return;
    fetchWeek(season, week);
  }, [season, week]);

  // Live score polling: silently refetch the currently-viewed week every 20s
  // so in-progress games update without a manual refresh. Refs avoid a stale
  // week/season closure inside the interval callback.
  const seasonRef = useRef(season);
  const weekRef = useRef(week);
  useEffect(() => { seasonRef.current = season; }, [season]);
  useEffect(() => { weekRef.current = week; }, [week]);
  useEffect(() => {
    const id = setInterval(() => {
      const s = seasonRef.current;
      const w = weekRef.current;
      if (!s || w == null) return;
      fetchWeek(s, w);
    }, 20_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    fetchStandings();
    espnFetch('/apis/site/v2/sports/football/nfl/teams?limit=40')
      .then(d => setTeams(d.sports?.[0]?.leagues?.[0]?.teams ?? []))
      .catch(() => {});
  }, []);

  const changeWeek = (delta) => {
    setWeek(w => Math.max(1, (w ?? 1) + delta));
    setMainTab(t => (t === 'home' ? t : 'games'));
  };
  const refresh = () => {
    if (season && week != null) fetchWeek(season, week);
    fetchStandings();
  };
  const liveCount = (games ?? []).filter(e => gameParts(e).live).length;

  const tabs = [
    ['home', <><Home size={15} /> Home</>],
    ['games', <><Calendar size={15} /> Games</>],
    ['standings', <><BarChart3 size={15} /> Standings</>],
    ['teams', <><Landmark size={15} /> Teams</>],
  ];

  return (
    <div style={S.app}>
      {/* Masthead: brand + controls on top, navigation below. Sticky as one block. */}
      <div className="masthead" style={{ position: 'sticky', top: 0, zIndex: 50, background: BRAND_PANEL, color: '#fff', boxShadow: '0 6px 24px rgba(6,12,26,0.22)' }}>
        <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 20px' }}>
          <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '12px 0 10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: 'inherit', fontWeight: 'inherit', display: 'flex' }}><Wordmark /></h1>
              {liveCount > 0 && <StatusBadge live text={`${liveCount} live`} />}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button className="mast-btn" style={{ padding: 6 }} onClick={() => changeWeek(-1)} aria-label="Previous week" title="Previous week"><ChevronLeft size={15} /></button>
              <span style={{ fontFamily: DISPLAY, fontSize: 18, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', minWidth: 76, textAlign: 'center' }}>Week {week ?? ''}</span>
              <button className="mast-btn" style={{ padding: 6 }} onClick={() => changeWeek(1)} aria-label="Next week" title="Next week"><ChevronRight size={15} /></button>
              <button className="mast-btn primary" onClick={refresh}><RefreshCw size={13} /> Refresh</button>
              {lastRefresh && (
                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', whiteSpace: 'nowrap', marginLeft: 4 }}>
                  Updated {lastRefresh.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
            </div>
          </header>
          <nav className="no-scrollbar" aria-label="Sections" style={{ display: 'flex', gap: 2, overflowX: 'auto' }}>
            {tabs.map(([id, label]) => (
              <button key={id} className="nav-tab" aria-current={mainTab === id ? 'page' : undefined} onClick={() => setMainTab(id)}>{label}</button>
            ))}
          </nav>
        </div>
      </div>

      <div style={S.body}>
        {mainTab === 'home' && (
          <HomePage standings={standings} weekGames={games} week={week} onGameClick={(e) => setSelectedGameId(e.id)} />
        )}
        {mainTab === 'games' && (
          <GamesPage games={games} week={week} onGameClick={(e) => setSelectedGameId(e.id)} />
        )}
        {mainTab === 'standings' && (
          <div>
            <div style={S.bodyHeader}><h2 style={S.sectionTitle}>Standings</h2></div>
            <StandingsPage standings={standings} />
          </div>
        )}
        {mainTab === 'teams' && (
          <div>
            <div style={S.bodyHeader}><h2 style={S.sectionTitle}>Teams</h2></div>
            <TeamsGrid teams={teams} />
          </div>
        )}
        <p style={{ textAlign: 'center', fontSize: 11, color: 'var(--text4)', margin: '36px 0 6px' }}>Data from ESPN · papanfl</p>
      </div>

      {selectedGame && <GameModal event={selectedGame} onClose={() => setSelectedGameId(null)} />}
    </div>
  );
}
