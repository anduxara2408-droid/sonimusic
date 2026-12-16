import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import VerifiedBadge, { FounderPill } from './VerifiedBadge';

const dateFr = (d) => { try { return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } };

const Modal = ({ onClose, children }) => {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={onClose} role="dialog" aria-modal="true">
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#161618] p-6 text-left shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute right-3 top-3 rounded-full p-1.5 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Fermer"><X className="h-5 w-5" /></button>
        {children}
      </div>
    </div>
  );
};

// Badge bleu cliquable : explique ce que signifie la certification.
export const CertifiedInfo = ({ name, teamVerified, className = 'h-6 w-6' }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex flex-shrink-0 rounded-full transition hover:scale-110" aria-label="Que signifie ce badge ?">
        <VerifiedBadge className={className} />
      </button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <div className="flex items-center gap-3"><VerifiedBadge className="h-10 w-10" /><h2 className="text-lg font-black text-white">Compte certifié</h2></div>
          <p className="mt-4 text-sm leading-relaxed text-gray-200">
            {teamVerified
              ? <>Le compte de <b>{name}</b> a été certifié par l’équipe DANBE MUSIC.</>
              : <><b>{name}</b> a activé la certification DANBE MUSIC.</>}
          </p>
          <p className="mt-3 text-sm font-semibold text-white">Ce que cela veut dire :</p>
          <ul className="mt-2 space-y-2 text-sm text-gray-300">
            <li>• Le compte est protégé en plus : clé de sécurité, connexion par empreinte ou visage du téléphone.</li>
            <li>• Il peut appeler et envoyer des messages vocaux et des fichiers à d’autres comptes certifiés. Les comptes non certifiés ne le peuvent pas.</li>
            <li>• Le badge reste tant que la certification est active : il disparaît si elle n’est pas renouvelée.</li>
          </ul>
          <Link to="/certification" onClick={() => setOpen(false)} className="mt-5 inline-block text-sm font-semibold text-sky-400 hover:underline">Comment obtenir la certification ?</Link>
        </Modal>
      )}
    </>
  );
};

// Pastille « Artiste fondateur » cliquable : explique pourquoi et comment le badge a été donné.
export const FounderInfo = ({ name, note, since, className = '' }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded transition hover:brightness-125" aria-label="Que signifie ce badge ?"><FounderPill className={className} /></button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <FounderPill />
          <h2 className="mt-3 text-lg font-black text-white">Artiste fondateur</h2>
          <p className="mt-3 text-sm leading-relaxed text-gray-200"><b>{name}</b> fait partie des premiers artistes qui ont rejoint DANBE MUSIC avant son lancement officiel et ont cru au projet dès le début.</p>
          <p className="mt-3 text-sm font-semibold text-white">Comment ce badge s’obtient :</p>
          <ul className="mt-2 space-y-2 text-sm text-gray-300">
            <li>• Il est donné uniquement par l’équipe DANBE MUSIC, à la main.</li>
            <li>• Il ne s’achète pas et ne se demande pas par abonnement.</li>
            <li>• Le nombre d’artistes fondateurs est limité.</li>
          </ul>
          {note && <p className="mt-4 rounded-xl bg-amber-400/10 p-3 text-sm text-amber-100"><b>Pourquoi ce badge :</b> {note}</p>}
          {since && <p className="mt-3 text-xs text-gray-400">Artiste fondateur depuis le {dateFr(since)}.</p>}
        </Modal>
      )}
    </>
  );
};
