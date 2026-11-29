import React, { useEffect, useState } from 'react';
import { List, Loader } from 'lucide-react';
import api from '../../lib/api';
import { PageTitle, fmtDateTime } from './ui';

const LABELS = {
  'user.role': 'Type de compte modifié',
  'user.suspend': 'Compte suspendu',
  'user.unsuspend': 'Suspension levée',
  'user.verify-email': 'E-mail vérifié manuellement',
  'user.delete': 'Compte supprimé',
  'song.hide': 'Titre retiré',
  'song.restore': 'Titre rétabli',
  'ticket.reply': 'Réponse au service client',
  'label.approve': 'Label vérifié',
  'label.reject': 'Vérification de label refusée',
  'payment.confirm': 'Paiement validé',
  'payment.reject': 'Paiement refusé',
  'payment.settings': 'Numéros de paiement modifiés',
  'payout.paid': 'Versement artiste effectué',
  'payout.reject': 'Versement artiste refusé',
};
const describe = (a) => {
  const d = a.details || {};
  if (a.action === 'user.role') return `${d.from} → ${d.to}`;
  if (a.action === 'user.delete') return d.email;
  if (a.action.startsWith('song.')) return [d.title, d.reason].filter(Boolean).join(' — ');
  if (a.action === 'user.suspend') return [d.reason, d.until ? `jusqu’au ${new Date(d.until).toLocaleString('fr-FR')}` : 'sans date de fin'].filter(Boolean).join(' — ');
  if (a.action === 'label.reject' || a.action === 'payment.reject') return d.reason;
  if (a.action === 'payment.confirm') return `${d.amount} MRU · transaction ${d.txRef}`;
  if (a.action === 'payment.settings') return `actifs : ${(d.enabled || []).join(', ') || 'aucun'}`;
  if (a.action.startsWith('payout.')) return [`${d.amount} MRU`, d.reference, d.note].filter(Boolean).join(' — ');
  if (a.action === 'ticket.reply') return `statut : ${d.status}`;
  return '';
};

// Journal : qui a fait quoi dans l'administration, et quand.
const AdminAudit = () => {
  const [rows, setRows] = useState(null);
  useEffect(() => { api.get('/api/admin/audit').then(({ data }) => setRows(data)).catch(() => setRows([])); }, []);
  return (
    <div>
      <PageTitle icon={List} title="Journal des actions">Les 200 dernières actions faites dans l’administration. Ce journal ne peut pas être modifié depuis le site.</PageTitle>
      {!rows ? <Loader className="h-6 w-6 animate-spin text-amber-400" /> : (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-white/5 text-xs uppercase text-gray-400">
              <tr><th className="p-3">Date</th><th className="p-3">Admin</th><th className="p-3">Action</th><th className="p-3">Cible</th><th className="p-3">Détails</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.length === 0 && <tr><td colSpan={5} className="p-4 text-gray-500">Aucune action pour l’instant.</td></tr>}
              {rows.map((a) => (
                <tr key={a.id} className="text-gray-200">
                  <td className="whitespace-nowrap p-3 text-xs">{fmtDateTime(a.createdAt)}</td>
                  <td className="p-3">{a.adminName || '—'}</td>
                  <td className="p-3">{LABELS[a.action] || a.action}</td>
                  <td className="p-3 text-xs text-gray-400">{a.targetType} {a.targetId && `n° ${a.targetId}`}</td>
                  <td className="max-w-xs truncate p-3 text-xs text-gray-400" title={describe(a)}>{describe(a)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AdminAudit;
