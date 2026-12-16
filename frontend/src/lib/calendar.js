// « Ajouter à mon calendrier » sans service externe : lien Google Calendar + fichier .ics (Apple, Outlook, téléphone).
const ymd = (d) => String(d).slice(0, 10).replace(/-/g, '');
const nextDay = (d) => { const x = new Date(`${String(d).slice(0, 10)}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10).replace(/-/g, ''); };
const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\;');

// Événement sur toute la journée à la date donnée (AAAA-MM-JJ).
export const googleCalendarUrl = ({ title, date, details, url }) => {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${ymd(date)}/${nextDay(date)}`, details: [details, url].filter(Boolean).join('\n') });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
};

export const downloadIcs = ({ title, date, details, url, id }) => {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DANBE MUSIC//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${id || ymd(date)}-${Date.now()}@sonimusic.online`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${ymd(date)}`, `DTEND;VALUE=DATE:${nextDay(date)}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc([details, url].filter(Boolean).join('\n'))}`,
    url ? `URL:${url}` : '', 'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
  const blob = new Blob([lines], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'sonimusic-sortie.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
