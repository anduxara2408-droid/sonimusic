import React, { useEffect, useRef, useState } from 'react';
import { usePlayer } from '../../context/PlayerContext';

// Index de la ligne en cours : la dernière dont le temps est passé.
const activeIndex = (lines, t) => {
  let lo = 0; let hi = lines.length - 1; let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= t + 0.15) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
};

// Paroles qui défilent avec la voix. Sans lignes synchronisées : texte simple.
// `live` = ce titre est celui qui joue (sinon le texte reste fixe).
const SyncedLyrics = ({ lines, text, live, big = false }) => {
  const { getTime, seek } = usePlayer();
  const box = useRef(null);
  const rows = useRef([]);
  const lastTouch = useRef(0);
  const [idx, setIdx] = useState(-1);

  useEffect(() => {
    if (!live || !lines?.length) { setIdx(-1); return undefined; }
    let raf = 0;
    let prev = -2;
    const loop = () => {
      const i = activeIndex(lines, getTime());
      if (i !== prev) { prev = i; setIdx(i); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [live, lines, getTime]);

  // Garde la ligne en cours au milieu, sauf si la personne fait défiler elle-même.
  useEffect(() => {
    const el = rows.current[idx];
    const c = box.current;
    if (!el || !c || Date.now() - lastTouch.current < 3000) return;
    c.scrollTo({ top: el.offsetTop - c.clientHeight / 2 + el.clientHeight / 2, behavior: 'smooth' });
  }, [idx]);

  if (!lines?.length) {
    return <div ref={box} className="max-h-full overflow-y-auto whitespace-pre-line px-1 text-center text-[17px] leading-8 text-gray-100">{text}</div>;
  }
  return (
    <div ref={box} onTouchStart={() => { lastTouch.current = Date.now(); }} onWheel={() => { lastTouch.current = Date.now(); }}
      className={`no-scrollbar relative overflow-y-auto scroll-smooth px-2 text-center ${live ? 'h-full py-[35%]' : 'max-h-[60vh] py-2'}`}>
      {lines.map((l, i) => (
        <button key={`${i}-${l.t}`} type="button" ref={(el) => { rows.current[i] = el; }}
          onClick={() => { if (live) { lastTouch.current = 0; seek(l.t); } }}
          className={`block w-full rounded-xl px-2 py-1.5 font-extrabold leading-snug transition-all duration-300 ${big ? 'text-3xl' : live ? 'text-2xl' : 'text-xl'} ${
            !live ? 'text-gray-200' : i === idx ? 'text-white' : i < idx ? 'text-white/30' : 'text-white/45'} ${live ? 'hover:text-white/80' : 'cursor-default'}`}>
          {l.text}
        </button>
      ))}
    </div>
  );
};

export default SyncedLyrics;
