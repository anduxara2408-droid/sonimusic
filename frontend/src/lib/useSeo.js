import { useEffect } from 'react';

// Donne à la page un titre et une description propres (affichés par Google). Sans titre, ne change rien.
export default function useSeo(title, description) {
  useEffect(() => {
    if (!title) return;
    document.title = `${title} | DANBE MUSIC`;
    if (description) {
      let el = document.head.querySelector('meta[name="description"]');
      if (!el) { el = document.createElement('meta'); el.setAttribute('name', 'description'); document.head.appendChild(el); }
      el.setAttribute('content', String(description).replace(/\s+/g, ' ').slice(0, 160));
    }
  }, [title, description]);
}
