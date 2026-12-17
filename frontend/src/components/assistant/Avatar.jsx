import React from 'react';

// Avatar de l'assistant : le logo DM de DANBE MUSIC dans un médaillon sombre à liseré doré.
const Avatar = ({ size = 40, className = '' }) => (
  <span
    role="img"
    aria-label="Assistant DANBE MUSIC"
    className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
    style={{
      width: size,
      height: size,
      background: 'radial-gradient(circle at 30% 25%, #3a2410 0%, #17110c 55%, #0b0b0b 100%)',
      boxShadow: `inset 0 0 0 ${size >= 56 ? 2 : 1.5}px rgba(245,158,11,.75), inset 0 ${Math.round(size / 14)}px ${Math.round(size / 6)}px rgba(255,255,255,.08)`,
    }}
  >
    <img src="/images/logo-mark-96.png" alt="" width="43" height="34" draggable="false" style={{ width: size * 0.6, height: 'auto' }} />
  </span>
);

export default Avatar;
