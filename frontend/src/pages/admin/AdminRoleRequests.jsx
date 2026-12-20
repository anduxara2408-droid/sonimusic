import React, { useCallback, useEffect, useState } from 'react';
import { Loader, UserCheck } from 'lucide-react';
import api from '../../lib/api';
import { Badge, PageTitle, Tabs, fmtDateTime, inputCls } from './ui';

const WHO = { ARTIST: 'Artiste', BEATMAKER: 'Beatmaker', LABEL: 'Label' };
const REASONS = [
  ['Noms différents', 'Le nom de ta chaîne ou de ta page est différent du nom de ton compte. Mets le même nom des deux côtés, puis refais ta demande.'],
  ['Code introuvable', 'Nous n’avons pas trouvé le code sur ta page. Écris-le dans la description, puis refais ta demande.'],
  ['Preuves insuffisantes', 'Les preuves envoyées ne suffisent pas. Ajoute une capture plus claire et refais ta demande.'],
  ['Lien invalide', 'Le lien envoyé ne mène pas à ta chaîne ou à ta page officielle. Vérifie-le et refais ta demande.'],
];
const isHttps = (u) => /^https:\/\//.test(u || '');
const Link = ({ href }) => (isHttps(href)
  ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-semibold text-amber-300 underline">{href}</a>
  : <span className="break-all text-gray-300">{href}</span>);

const AdminRoleRequests = () => {
  const [status, setStatus] = useState('PENDING');
  const [list, setList] = useState(null);
  const [reasons, setReasons] = useState({});
  const [seen, setSeen] = useState({});
  const [busy, setBusy] = useState(0);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api.get(`/api/admin/role-requests?status=${status}`).then(({ data }) => setList(data.requests)).catch(() => setMsg('Chargement impossible')), [status]);
  useEffect(() => { setList(null); load(); }, [load]);

  const decide = async (r, ok) => {
    if (!window.confirm(ok ? `Ouvrir le compte ${WHO[r.role].toLowerCase()} de ${r.name} ?` : `Refuser la demande de ${r.name} ?`)) return;
    setBusy(r.id); setMsg('');
    try {
      await api.post(`/api/admin/role-requests/${r.id}/${ok ? 'approve' : 'reject'}`, ok ? { verified: true } : { reason: reasons[r.id] || '' });
      setMsg(ok ? 'Compte ouvert. La personne est prévenue.' : 'Demande refusée. La personne est prévenue.');
      load();
    } catch (e) { setMsg(e.response?.data?.error || 'Action impossible'); }
    setBusy(0);
  };

  return (
    <div>
      <PageTitle icon={UserCheck} title="Demandes de compte">Les auditeurs qui veulent devenir artiste, beatmaker ou label. Rien ne change sur leur compte tant que tu n’as pas validé.</PageTitle>
      <Tabs items={[['PENDING', 'À traiter'], ['APPROVED', 'Acceptées'], ['REJECTED', 'Refusées']]} value={status} onChange={setStatus} />
      {msg && <p className="mt-3 text-sm text-amber-300">{msg}</p>}
      {!list ? <Loader className="mt-6 h-6 w-6 animate-spin text-amber-400" /> : list.length === 0 ? (
        <p className="mt-6 text-sm text-gray-400">Aucune demande ici.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {list.map((r) => (
            <li key={r.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="amber">{WHO[r.role] || r.role}</Badge>
                <p className="font-bold text-white">« {r.artistName} »</p>
                {r.community && <Badge tone="gray">{r.community}</Badge>}
                {r.country && <Badge tone="gray">{r.country}</Badge>}
              </div>
              <p className="mt-1 break-words text-sm text-gray-300">{r.name} · {r.email} {r.emailVerified ? '' : '(e-mail non confirmé)'}</p>
              <p className="text-xs text-gray-500">Demandé le {fmtDateTime(r.createdAt)} · compte créé le {fmtDateTime(r.userCreatedAt)}</p>
              {r.channelUrl && (
                <div className="mt-2 rounded-xl bg-black/30 p-3 text-sm">
                  <p className="text-xs text-gray-400">Lien envoyé comme preuve</p>
                  <Link href={r.channelUrl} />
                  <p className="mt-2 text-xs text-gray-400">Nom du compte et nom affiché sur la page</p>
                  <p className={`font-semibold ${r.nameMatch ? 'text-emerald-300' : 'text-red-300'}`}>« {r.artistName} » / « {r.channelName || '—'} » {r.nameMatch ? '(identiques)' : '(différents)'}</p>
                  <p className="mt-2 text-xs text-gray-400">Code à retrouver dans la page</p>
                  <p className="font-mono text-base font-black tracking-wider text-white">{r.proofCode}</p>
                </div>
              )}
              {r.partnerName && (
                <div className="mt-2 rounded-xl bg-black/30 p-3 text-sm">
                  <p className="text-xs text-gray-400">Artiste partenaire cité</p>
                  <p className="font-semibold text-white">{r.partnerName}</p>
                  <Link href={r.partnerUrl} />
                </div>
              )}
              {r.proofs?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {r.proofs.map((u, i) => (
                    <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="block h-28 w-28 overflow-hidden rounded-xl border border-white/10"><img src={u} alt={`Capture ${i + 1}`} className="h-full w-full object-cover" /></a>
                  ))}
                </div>
              )}
              {r.note && <p className="mt-2 whitespace-pre-line rounded-xl bg-black/30 p-3 text-sm text-gray-200">{r.note}</p>}
              {r.status === 'PENDING' ? (
                <>
                <label className="mt-3 flex items-start gap-2 text-xs text-gray-300">
                  <input type="checkbox" checked={Boolean(seen[r.id])} onChange={(e) => setSeen({ ...seen, [r.id]: e.target.checked })} className="mt-0.5 accent-emerald-500" />
                  <span>J’ai ouvert le lien, j’ai vu le code ci-dessus dans la page, et le nom affiché est identique au nom du compte.</span>
                </label>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {REASONS.map(([label, text]) => (
                    <button key={label} type="button" onClick={() => setReasons({ ...reasons, [r.id]: text })} className="rounded-full border border-white/15 px-3 py-1 text-xs text-gray-300 hover:bg-white/10">{label}</button>
                  ))}
                </div>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input value={reasons[r.id] || ''} onChange={(e) => setReasons({ ...reasons, [r.id]: e.target.value })} maxLength={300} placeholder="Motif du refus (facultatif)" className={`${inputCls} flex-1`} />
                  <button disabled={busy === r.id || !seen[r.id]} onClick={() => decide(r, true)} className="rounded-full bg-emerald-500 px-4 py-2 text-sm font-bold text-black hover:bg-emerald-400 disabled:opacity-50">Accepter</button>
                  <button disabled={busy === r.id} onClick={() => decide(r, false)} className="rounded-full border border-white/20 px-4 py-2 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50">Refuser</button>
                </div>
                </>
              ) : (
                <p className="mt-2 text-xs text-gray-400">Traitée le {fmtDateTime(r.decidedAt)}{r.reason ? ` · ${r.reason}` : ''}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AdminRoleRequests;
