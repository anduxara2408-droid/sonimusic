import React, { useEffect, useRef, useState } from 'react';
import { Loader, Play } from 'lucide-react';
import api from '../../lib/api';
import { decryptFile } from '../../lib/e2e';
import { DownloadIcon, FileIcon } from './Icons';

const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`);
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

// Télécharge le fichier chiffré, le déchiffre dans le navigateur et renvoie un Blob.
const fetchPlain = async (att) => {
  const { data } = await api.get(`/api/chat/attachments/${att.id}/url`);
  const res = await fetch(data.url);
  if (!res.ok) throw new Error('Fichier introuvable (conservé 30 jours)');
  const plain = await decryptFile(await res.arrayBuffer(), att.k, att.iv);
  return new Blob([plain], { type: att.m || 'application/octet-stream' });
};

export default function Attachment({ att, mine }) {
  const [url, setUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const audio = useRef(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const load = async (then) => {
    setBusy(true); setErr('');
    try {
      const blob = await fetchPlain(att);
      const u = URL.createObjectURL(blob);
      setUrl(u);
      then?.(u, blob);
    } catch (e) { setErr(e.message?.startsWith('Fichier') ? e.message : 'Impossible d’ouvrir ce fichier.'); }
    setBusy(false);
  };
  const save = () => {
    const go = (u) => { const a = document.createElement('a'); a.href = u; a.download = att.n || 'fichier'; a.click(); };
    if (url) go(url); else load(go);
  };
  const tone = mine ? 'bg-black/15' : 'bg-white/10';

  if (att.t === 'voice') {
    return (
      <div className="flex min-w-[200px] items-center gap-3">
        {url ? <audio ref={audio} src={url} controls autoPlay className="h-9 max-w-[220px]" />
          : (
            <>
              <button onClick={() => load()} disabled={busy} className={`flex h-10 w-10 items-center justify-center rounded-full ${tone}`} aria-label="Écouter le vocal">
                {busy ? <Loader className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              </button>
              <span className="text-sm">Message vocal · {mmss(att.d || 0)}</span>
            </>
          )}
        {err && <span className="text-xs text-red-500">{err}</span>}
      </div>
    );
  }
  return (
    <div className="flex min-w-[200px] items-center gap-3">
      <span className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg ${tone}`}><FileIcon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{att.n || 'Fichier'}</span><span className="text-xs opacity-70">{size(att.s || 0)}</span>{err && <span className="block text-xs text-red-500">{err}</span>}</span>
      <button onClick={save} disabled={busy} className={`flex h-9 w-9 items-center justify-center rounded-full ${tone}`} aria-label="Télécharger">{busy ? <Loader className="h-4 w-4 animate-spin" /> : <DownloadIcon className="h-4 w-4" />}</button>
    </div>
  );
}
