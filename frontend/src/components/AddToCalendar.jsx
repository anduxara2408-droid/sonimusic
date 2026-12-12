import React from 'react';
import { trackTool } from '../lib/api';
import { downloadIcs, googleCalendarUrl } from '../lib/calendar';

const CalIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
);

// Rappel de sortie : Google Calendar ou fichier pour Apple / téléphone.
const AddToCalendar = ({ title, date, url, details }) => {
  if (!date) return null;
  const ev = { title, date, url, details };
  const btn = 'inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-sm font-semibold text-gray-200 hover:bg-white/10';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={googleCalendarUrl(ev)} onClick={() => trackTool('cal_google')} target="_blank" rel="noopener noreferrer" className={btn}><CalIcon /> Google Calendar</a>
      <button type="button" onClick={() => { trackTool('cal_ics'); downloadIcs(ev); }} className={btn}><CalIcon /> Apple / autre</button>
    </div>
  );
};

export default AddToCalendar;
