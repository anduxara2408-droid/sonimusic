import React from 'react';

// Petites icônes dessinées ici (certaines ne sont pas dans la bibliothèque d'icônes du site).
const base = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
export const DownloadIcon = (p) => <svg {...base} {...p}><path d="M12 3v12" /><path d="m7 11 5 5 5-5" /><path d="M5 21h14" /></svg>;
export const CheckIcon = (p) => <svg {...base} {...p}><path d="m5 12 5 5L20 7" /></svg>;
export const LyricsIcon = (p) => <svg {...base} {...p}><path d="M4 6h16" /><path d="M4 11h16" /><path d="M4 16h10" /></svg>;
export const SignalIcon = (p) => <svg {...base} {...p}><path d="M4 20v-4" /><path d="M10 20v-8" /><path d="M16 20V8" /><path d="M22 20V4" /></svg>;
