import React from 'react';

// Icônes de réaction dessinées en SVG (pas d'emoji), style trait comme le reste du site.
const face = (mouth, extra = null) => (
  <>
    <circle cx="12" cy="12" r="10" />
    {extra}
    {mouth}
  </>
);

const paths = {
  like: <path d="M7 10v11M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.5l-2.3 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9Z" />,
  love: <path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" />,
  haha: face(<path d="M7 13h10a5 5 0 0 1-10 0Z" />, <path d="M8 8.5 9.5 9.5 8 10.5M16 8.5l-1.5 1L16 10.5" />),
  wow: face(<circle cx="12" cy="15.5" r="2.2" />, <><path d="M9 9h.01M15 9h.01" /><path d="M7.5 6.5 10 7M16.5 6.5 14 7" /></>),
  sad: face(<path d="M16 16.5s-1.5-2-4-2-4 2-4 2" />, <><path d="M9 9.5h.01M15 9.5h.01" /><path d="M8.5 6.8 10.5 7.6M15.5 6.8l-2 .8" /></>),
  angry: face(<path d="M16 16.5s-1.5-2-4-2-4 2-4 2" />, <><path d="M7.5 8 10 9.5M16.5 8 14 9.5" /><path d="M9 11h.01M15 11h.01" /></>),
};

export const REACTIONS = [
  { id: 'like', label: "J'aime", color: 'text-sky-400' },
  { id: 'love', label: "J'adore", color: 'text-rose-500' },
  { id: 'haha', label: 'Haha', color: 'text-amber-400' },
  { id: 'wow', label: 'Waouh', color: 'text-amber-400' },
  { id: 'sad', label: 'Triste', color: 'text-amber-300' },
  { id: 'angry', label: 'En colère', color: 'text-orange-600' },
];

export const ReactionIcon = ({ type, className = 'h-4 w-4', filled = false }) => (
  <svg viewBox="0 0 24 24" className={className} fill={filled && (type === 'like' || type === 'love') ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {paths[type] || paths.like}
  </svg>
);
