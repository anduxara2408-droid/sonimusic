import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import { SectionTitle } from '../SongItems';
import BeatCard, { mru } from '../beats/BeatCard';

// Profil public d'un beatmaker : ses beats en vente et les services qu'il propose.
const BeatmakerShowcase = ({ userId, name, isMe }) => {
  const [beats, setBeats] = useState(null);
  const [services, setServices] = useState(null);
  useEffect(() => {
    api.get('/api/beats', { params: { beatmaker: userId } }).then(({ data }) => setBeats(data.beats || [])).catch(() => setBeats([]));
    api.get(`/api/users/${userId}/services`).then(({ data }) => setServices(Array.isArray(data) ? data : [])).catch(() => setServices([]));
  }, [userId]);

  return (
    <>
      <section className="mt-8">
        <SectionTitle title="Beats en vente" />
        {beats === null ? null : beats.length === 0
          ? <p className="text-sm text-gray-500">Aucun beat en vente pour l’instant.</p>
          : <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{beats.map((b) => <BeatCard key={b.id} b={b} />)}</div>}
      </section>

      {services && services.length > 0 && (
        <section className="mt-8">
          <SectionTitle title="Services" />
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {services.map((s) => (
              <li key={s.id} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="break-words font-bold text-white">{s.title}</p>
                {s.description && <p className="mt-1 whitespace-pre-line break-words text-sm text-gray-300">{s.description}</p>}
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-400">
                  {s.priceFrom ? <span>À partir de <b className="text-white">{mru(s.priceFrom)}</b></span> : <span>Prix sur demande</span>}
                  {s.deliveryDays ? <span>Livraison en {s.deliveryDays} jour{s.deliveryDays > 1 ? 's' : ''}</span> : null}
                </p>
              </li>
            ))}
          </ul>
          {!isMe && <p className="mt-3 text-sm text-gray-400">Pour commander, écris à {name} avec le bouton « Message » en haut de la page.</p>}
        </section>
      )}
      {isMe && services && services.length === 0 && (
        <p className="mt-6 text-xs text-gray-500">Tu n’as pas encore de service affiché. <Link to="/beatmaker" className="text-violet-300 underline">Ajoute-en dans ton espace beatmaker</Link>.</p>
      )}
    </>
  );
};

export default BeatmakerShowcase;
