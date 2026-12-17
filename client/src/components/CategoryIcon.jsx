import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import './category-icon.css';

/**
 * Animated category icon (from category-icons-kit-v4).
 * Files in /public/category-icons/<set>/:
 *   <name>.webp       first frame: poster, and the picture for reduced-motion users
 *   <name>-idle.mp4   seamless ambient loop, always playing
 *   <name>-hover.mp4  the full story, plays once on hover / focus / touch, then back to idle
 */
export default function CategoryIcon({ name, label, to, set = 'illustrated' }) {
  const hover = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const base = `/category-icons/${set}/${name}`;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event) => setReduced(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const play = () => {
    const video = hover.current;
    if (!video || reduced || playing) return;
    video.currentTime = 0;
    video.play().then(() => setPlaying(true)).catch(() => {});
  };
  const stop = () => { hover.current?.pause(); setPlaying(false); };

  return (
    <Link
      to={to}
      className={`cat-card${playing ? ' is-playing' : ''}`}
      onMouseEnter={play}
      onMouseLeave={stop}
      onFocus={play}
      onBlur={stop}
      onTouchStart={play}
    >
      <span className="cat-icon">
        {reduced ? (
          <img src={`${base}.webp`} alt="" />
        ) : (
          <>
            <video className="cat-idle" src={`${base}-idle.mp4`} poster={`${base}.webp`}
              autoPlay loop muted playsInline preload="auto" aria-hidden="true" />
            <video ref={hover} className="cat-hover" src={`${base}-hover.mp4`}
              muted playsInline preload="metadata" onEnded={() => setPlaying(false)} aria-hidden="true" />
          </>
        )}
      </span>
      <span className="cat-label">{label}</span>
    </Link>
  );
}
