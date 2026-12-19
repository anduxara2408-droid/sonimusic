import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ChevronRight, ListChecks } from 'lucide-react';
import api from '../../lib/api';

// « À faire maintenant » : ce qui demande une action de l'artiste, du plus important au moins important.
export default function TodoCard({ user }) {
  const [rel, setRel] = useState(null);
  const [lab, setLab] = useState(null);
  useEffect(() => {
    api.get('/api/releases/mine').then(({ data }) => setRel(data)).catch(() => setRel({ releases: [], strikes: [] }));
    api.get('/api/me/labels').then(({ data }) => setLab(data)).catch(() => setLab({ invitations: [] }));
  }, []);
  if (!rel || !lab) return <div className="h-24 animate-pulse rounded-2xl bg-white/5" />;

  const items = [];
  const rejected = rel.releases.filter((r) => r.status === 'REJECTED');
  if (rejected.length) items.push({ key: 'rej', tone: 'red', text: rejected.length === 1 ? `Ta sortie « ${rejected[0].title} » a été refusée. Lis le motif et corrige-la.` : `${rejected.length} sorties ont été refusées. Lis les motifs et corrige-les.`, to: '/my-songs' });
  if ((rel.strikes || []).length) items.push({ key: 'str', tone: 'red', text: `Tu as ${rel.strikes.length} avertissement${rel.strikes.length > 1 ? 's' : ''} actif${rel.strikes.length > 1 ? 's' : ''}. Vérifie les règles pour éviter une suspension.`, to: '/artistes-labels' });
  if ((lab.invitations || []).length) items.push({ key: 'inv', tone: 'amber', text: `Un label t’a invité à le rejoindre. Réponds depuis la section « Label » plus bas.`, href: '#mon-label' });
  if (!String(user?.country || '').trim()) items.push({ key: 'country', tone: 'amber', text: 'Indique ton pays pour apparaître sur DanbeMap, la carte des artistes.', to: '/settings?tab=profil' });
  const noThemes = rel.releases.filter((r) => (r.status === 'PUBLISHED' || r.status === 'PREORDER') && !(r.themes || []).length);
  if (noThemes.length) items.push({ key: 'themes', tone: 'amber', text: `Ajoute les thèmes de ${noThemes.length === 1 ? 'ta sortie' : `tes ${noThemes.length} sorties`} (amour, nostalgie…) pour que l’assistant te recommande aux auditeurs.`, to: '/my-songs' });
  const pending = rel.releases.filter((r) => r.status === 'PENDING_REVIEW').length;
  if (pending) items.push({ key: 'pend', tone: 'sky', text: `${pending} sortie${pending > 1 ? 's' : ''} en vérification. Rien à faire, nous te prévenons dès la réponse.` });

  if (!items.length) {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
        <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-emerald-400" aria-hidden="true" />
        <p className="text-sm text-gray-200"><b className="text-white">Tout est à jour.</b> Rien ne demande ton attention pour l’instant.</p>
      </section>
    );
  }
  const TONE = { red: 'text-red-300', amber: 'text-amber-300', sky: 'text-sky-300' };
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4" aria-label="À faire maintenant">
      <h2 className="flex items-center gap-2 font-bold text-white"><ListChecks className="h-5 w-5 text-amber-400" aria-hidden="true" /> À faire maintenant</h2>
      <ul className="mt-3 divide-y divide-white/5">
        {items.map((i) => {
          const inner = (
            <>
              <AlertTriangle className={`mt-0.5 h-4 w-4 flex-shrink-0 ${TONE[i.tone]}`} aria-hidden="true" />
              <span className="flex-1 text-sm text-gray-200">{i.text}</span>
              {(i.to || i.href) && <ChevronRight className="h-4 w-4 flex-shrink-0 text-gray-500" aria-hidden="true" />}
            </>
          );
          const cls = 'flex items-start gap-3 py-2.5';
          if (i.to) return <li key={i.key}><Link to={i.to} className={`${cls} hover:bg-white/[0.03]`}>{inner}</Link></li>;
          if (i.href) return <li key={i.key}><a href={i.href} className={`${cls} hover:bg-white/[0.03]`}>{inner}</a></li>;
          return <li key={i.key} className={cls}>{inner}</li>;
        })}
      </ul>
    </section>
  );
}
