import React, { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import api from '../lib/api';
import WhatsAppChannel from '../components/home/WhatsAppChannel';

// Actualités de DANBE MUSIC, publiées depuis l'administration.
export default function News() {
  const [items, setItems] = useState(null);
  useEffect(() => { api.get('/api/announcements').then(({ data }) => setItems(data)).catch(() => setItems([])); }, []);
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="flex items-center gap-2 text-3xl font-black text-white"><Bell className="h-7 w-7 text-amber-400" /> Actualités</h1>
      <p className="mt-1 text-sm text-gray-400">Les nouvelles de DANBE MUSIC.</p>
      <WhatsAppChannel cycle={false} space="pt-4" />
      {items === null ? <p className="mt-8 text-sm text-gray-500">Chargement…</p>
        : items.length === 0 ? <p className="mt-10 text-center text-gray-400">Aucune actualité pour le moment.</p>
          : (
            <div className="mt-6 space-y-4">
              {items.map((n) => (
                <article key={n.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                  <p className="text-xs text-gray-500">{new Date(n.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                  <h2 className="mt-1 text-xl font-bold text-white">{n.title}</h2>
                  {n.body && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-300">{n.body}</p>}
                  {n.linkUrl && <a href={n.linkUrl} target={/^https?:/.test(n.linkUrl) ? '_blank' : undefined} rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-amber-400 hover:underline">{n.linkLabel || 'En savoir plus'}</a>}
                </article>
              ))}
            </div>
          )}
    </div>
  );
}
