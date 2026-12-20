import React from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import VerifiedBadge from '../components/VerifiedBadge';
import { useAuth } from '../context/AuthContext';

const Card = ({ title, children }) => (
  <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
    <h2 className="text-lg font-bold text-white">{title}</h2>
    <div className="mt-2 text-sm leading-relaxed text-gray-300">{children}</div>
  </section>
);
const Li = ({ children }) => <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-400" />{children}</li>;

// Page publique pour inviter les artistes, labels et beatmakers à rejoindre la plateforme.
const Join = () => {
  const { user } = useAuth();
  const cta = user ? '/certification' : '/register';
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <div className="text-center">
        <h1 className="text-3xl font-black text-white sm:text-4xl">Rejoins <span className="text-amber-400">DANBE MUSIC</span></h1>
        <p className="mx-auto mt-3 max-w-xl text-gray-300">La plateforme des musiques de Mauritanie et d’Afrique de l’Ouest, ouverte à toutes les communautés. Publie tes morceaux, vends tes beats et fais-toi connaître, depuis ton téléphone.</p>
        <Link to={cta} className="mt-6 inline-block rounded-full bg-amber-500 px-8 py-3 font-bold text-black hover:bg-amber-400">{user ? 'Demander ma certification' : 'Créer mon compte gratuit'}</Link>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card title="Pour les artistes">
          <ul className="space-y-1.5">
            <Li>Un profil à ton nom, avec un lien à partager</Li>
            <Li>Publie tes morceaux et albums</Li>
            <Li>Reçois des abonnés et des messages</Li>
            <Li>Vends ta musique par Bankily, Masrvi ou Wave</Li>
          </ul>
        </Card>
        <Card title="Pour les beatmakers et labels">
          <ul className="space-y-1.5">
            <Li>Boutique de beats avec écoute avant achat</Li>
            <Li>Page de label avec tes artistes</Li>
            <Li>Contact direct avec les artistes</Li>
          </ul>
        </Card>
      </div>

      <section className="mt-4 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white"><VerifiedBadge className="h-6 w-6" /> Le badge certifié</h2>
        <p className="mt-2 text-sm text-gray-200">Comme sur Facebook ou Instagram, le badge bleu montre que ton compte est sérieux et vérifié. Il s’obtient après la vérification de ton identité par l’équipe.</p>
        <ul className="mt-3 space-y-1.5 text-sm text-gray-200">
          <Li>Badge bleu visible sur ton profil</Li>
          <Li>Appels et messages vocaux entre comptes certifiés</Li>
          <Li>Envoi de fichiers sécurisé</Li>
          <Li>Connexion par empreinte ou visage</Li>
        </ul>
        <p className="mt-3 text-sm text-gray-200"><b className="text-white">7 jours gratuits</b>, puis <b className="text-white">250 MRU</b> le premier mois et <b className="text-white">500 MRU</b> par mois ensuite.</p>
      </section>

      <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
        <h2 className="text-lg font-bold text-white">Comment commencer</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-gray-300">
          <li>Crée ton compte gratuit et confirme ton e-mail.</li>
          <li>Complète ton profil et publie ton premier morceau.</li>
          <li>Ouvre la page Certification, lance l’essai gratuit et envoie ta pièce d’identité.</li>
        </ol>
        <Link to={cta} className="mt-4 inline-block rounded-full bg-white/10 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/15">{user ? 'Ouvrir la certification' : 'Je m’inscris'}</Link>
      </section>
    </div>
  );
};

export default Join;
