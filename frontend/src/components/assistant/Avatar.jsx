import React from 'react';

// Avatar original de l'assistant : un robot MC avec casquette, casque audio et chaîne en or.
const Avatar = ({ size = 40, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 120 120" className={className} role="img" aria-label="Assistant DANBE MUSIC">
    <defs>
      <linearGradient id="av-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f59e0b" /><stop offset="1" stopColor="#b45309" /></linearGradient>
      <linearGradient id="av-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e5e7eb" /><stop offset="1" stopColor="#9ca3af" /></linearGradient>
      <linearGradient id="av-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#d97706" /></linearGradient>
    </defs>
    <circle cx="60" cy="60" r="58" fill="url(#av-bg)" />
    {/* casque */}
    <path d="M22 66c0-26 16-42 38-42s38 16 38 42" fill="none" stroke="#111827" strokeWidth="7" strokeLinecap="round" />
    <rect x="12" y="62" width="14" height="26" rx="7" fill="#111827" />
    <rect x="94" y="62" width="14" height="26" rx="7" fill="#111827" />
    {/* tête */}
    <rect x="30" y="38" width="60" height="52" rx="18" fill="url(#av-face)" />
    {/* casquette */}
    <path d="M28 50c0-16 14-26 32-26s32 10 32 26z" fill="#111827" />
    <path d="M76 48h30c0 5-6 8-14 8H76z" fill="#1f2937" />
    <circle cx="60" cy="36" r="4" fill="url(#av-gold)" />
    {/* yeux */}
    <rect x="40" y="62" width="14" height="10" rx="5" fill="#111827" />
    <rect x="66" y="62" width="14" height="10" rx="5" fill="#111827" />
    <circle cx="47" cy="66" r="2.5" fill="#fbbf24" /><circle cx="73" cy="66" r="2.5" fill="#fbbf24" />
    {/* sourire */}
    <path d="M47 80q13 8 26 0" fill="none" stroke="#111827" strokeWidth="3.5" strokeLinecap="round" />
    {/* chaîne en or */}
    <path d="M38 94q22 18 44 0" fill="none" stroke="url(#av-gold)" strokeWidth="4" strokeLinecap="round" />
    <circle cx="60" cy="106" r="7" fill="url(#av-gold)" /><path d="M57 106v-3l6 3-6 3z" fill="#111827" />
  </svg>
);

export default Avatar;
