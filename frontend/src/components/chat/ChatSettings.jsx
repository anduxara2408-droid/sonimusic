import React, { useEffect, useState } from 'react';
import { Loader, Monitor, ShieldCheck, Trash2 } from 'lucide-react';
import api from '../../lib/api';

// Paramètres de la messagerie : présence en ligne et appareils qui peuvent lire les messages.
const ChatSettings = () => {
  const [presence, setPresence] = useState(null);
  const [receipts, setReceipts] = useState(null);
  const [keys, setKeys] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    api.get('/api/chat/settings').then(({ data }) => { setPresence(data.showPresence); setReceipts(data.showReadReceipts !== false); }).catch(() => { setPresence(true); setReceipts(true); });
    api.get('/api/chat/keys/mine').then(({ data }) => setKeys(data)).catch(() => setKeys([]));
  }, []);
  const toggle = async () => {
    const next = !presence;
    setPresence(next);
    try { await api.post('/api/chat/settings', { showPresence: next }); setMsg('Enregistré.'); } catch { setPresence(!next); setMsg('Erreur, réessaie.'); }
  };
  const toggleReceipts = async () => {
    const next = !receipts;
    setReceipts(next);
    try { await api.post('/api/chat/settings', { showReadReceipts: next }); setMsg('Enregistré.'); } catch { setReceipts(!next); setMsg('Erreur, réessaie.'); }
  };
  const remove = async (k) => {
    if (!window.confirm(`Retirer « ${k.label || 'cet appareil'} » ? Il ne pourra plus lire les nouveaux messages tant qu’il n’ouvre pas à nouveau la messagerie.`)) return;
    await api.delete(`/api/chat/keys/${k.id}`).catch(() => {});
    setKeys((ks) => ks.filter((x) => x.id !== k.id));
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-bold text-white">Afficher quand je suis en ligne</h2>
            <p className="mt-1 text-sm text-gray-400">Les personnes avec qui tu discutes voient « En ligne » ou « Actif il y a… ». Si tu désactives, tu ne verras plus non plus la présence des autres.</p>
          </div>
          {presence === null ? <Loader className="h-5 w-5 animate-spin text-amber-400" /> : (
            <button onClick={toggle} role="switch" aria-checked={presence} className={`relative h-7 w-12 flex-shrink-0 rounded-full transition ${presence ? 'bg-emerald-500' : 'bg-white/20'}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${presence ? 'left-6' : 'left-1'}`} />
            </button>
          )}
        </div>
        {msg && <p className="mt-2 text-xs text-emerald-300">{msg}</p>}
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-bold text-white">Confirmations de lecture</h2>
            <p className="mt-1 text-sm text-gray-400">Quand c’est activé, l’autre personne voit les deux coches bleues dès que tu as lu son message. Si tu désactives, tu ne verras plus non plus les coches bleues des autres. Les coches « envoyé » et « reçu » restent toujours visibles.</p>
          </div>
          {receipts === null ? <Loader className="h-5 w-5 animate-spin text-amber-400" /> : (
            <button onClick={toggleReceipts} role="switch" aria-checked={receipts} aria-label="Confirmations de lecture" className={`relative h-7 w-12 flex-shrink-0 rounded-full transition ${receipts ? 'bg-emerald-500' : 'bg-white/20'}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${receipts ? 'left-6' : 'left-1'}`} />
            </button>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="flex items-center gap-2 font-bold text-white"><ShieldCheck className="h-5 w-5 text-emerald-400" /> Appareils de la messagerie chiffrée</h2>
        <p className="mt-1 text-sm text-gray-400">Chaque appareil a sa propre clé secrète, qui ne le quitte jamais. Seuls ces appareils peuvent lire tes nouveaux messages.</p>
        {!keys ? <Loader className="mt-3 h-5 w-5 animate-spin text-amber-400" /> : keys.length === 0 ? <p className="mt-3 text-sm text-gray-500">Aucun appareil.</p> : (
          <ul className="mt-3 divide-y divide-white/5">
            {keys.map((k) => (
              <li key={k.id} className="flex items-center gap-3 py-2.5">
                <Monitor className="h-5 w-5 text-gray-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-white">{k.label || 'Appareil'}</span>
                  <span className="text-xs text-gray-500">Ajouté le {new Date(k.createdAt).toLocaleDateString('fr-FR')} · utilisé le {new Date(k.lastUsedAt).toLocaleDateString('fr-FR')}</span>
                </span>
                <button onClick={() => remove(k)} className="p-2 text-gray-500 hover:text-red-400" aria-label="Retirer"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default ChatSettings;
