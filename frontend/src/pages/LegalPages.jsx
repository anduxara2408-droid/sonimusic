import React from 'react';
import { Link } from 'react-router-dom';
import { openCookieSettings } from '../components/CookieConsent';
import LabelCharter from '../components/label/LabelCharter';
import { ADDRESS_ONE_LINE, CONTACT_EMAIL, PHONES } from '../lib/brand';

const Page = ({ title, updated, children }) => (
  <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
    <h1 className="text-3xl font-black text-white">{title}</h1>
    {updated && <p className="mt-1 text-sm text-gray-500">Dernière mise à jour : {updated}</p>}
    <div className="legal mt-8 space-y-6 text-sm leading-relaxed text-gray-300">{children}</div>
  </div>
);

const H = ({ children }) => <h2 className="pt-2 text-lg font-bold text-white">{children}</h2>;

export const Confidentialite = () => (
  <Page title="Politique de confidentialité" updated="17 décembre 2026">
    <p>DANBE MUSIC respecte ta vie privée. Cette page explique quelles données nous collectons, pourquoi, et comment tu peux les contrôler.</p>
    <H>1. Données collectées</H>
    <ul className="list-disc space-y-1 pl-5">
      <li><b>Compte :</b> nom, adresse e-mail, mot de passe (stocké chiffré, jamais lisible), rôle (auditeur, artiste, label), photo de profil si tu en ajoutes une.</li>
      <li><b>Activité :</b> titres écoutés, j'aime, abonnements, commentaires, partages. Ces données servent aux statistiques et aux classements.</li>
      <li><b>Auditeurs non connectés :</b> pour compter les écoutes sans tricherie, nous calculons une empreinte anonyme irréversible. L'adresse IP n'est jamais enregistrée en clair.</li>
      <li><b>Achats :</b> titre, projet ou beat acheté, montant, moyen de paiement et référence de transaction. Nous ne stockons jamais de code secret ni de mot de passe de portefeuille mobile.</li>
      <li><b>Relevés PDF :</b> quand tu télécharges un relevé de tes achats ou de tes gains, nous gardons son numéro, son empreinte numérique, un résumé (nombre de lignes, totaux), la date et l'heure, et l'adresse IP de l'appareil. Cela sert à prouver qu'un relevé est authentique, sur la page « Vérifier un relevé ». Seules ces informations de contrôle sont montrées publiquement, avec ton nom abrégé.</li>
      <li><b>Labels et certification :</b> pour vérifier un label ou une certification, nous demandons une pièce d'identité et une photo du visage. Le visage et le nom légal doivent être identiques à ceux de la pièce. Ces documents sont gardés dans un espace privé, vus uniquement par l'administrateur, pour la vérification et pour résoudre d'éventuels problèmes. Ils sont effacés à la suppression définitive du compte.</li>
      <li><b>Numéro de téléphone (facultatif) :</b> si tu l'ajoutes, nous le gardons avec son pays. Nous ne t'écrivons ou ne t'appelons que si tu as coché la case d'accord. Il n'est jamais affiché, jamais vendu, et visible uniquement par l'administration. Tu peux le modifier ou le supprimer à tout moment dans tes paramètres.</li>
      <li><b>Preuve pour un compte artiste, beatmaker ou label :</b> le lien de ta chaîne ou de ta page, envoyé pour prouver que c'est bien toi, avec un code que tu y écris. Pour un label, nous demandons aussi le nom d'un artiste partenaire et des captures d'écran, gardées dans un espace privé, vues seulement par l'administration, et effacées avec le compte. Ces éléments servent uniquement à vérifier ta demande.</li>
      <li><b>Messagerie :</b> les messages privés sont chiffrés de bout en bout. Nous ne pouvons pas les lire.</li>
      <li><b>Assistant et rédacteur (IA) :</b> les questions que tu leur poses sont traitées par des services d'intelligence artificielle tiers, et nous les gardons pour améliorer les réponses. N'y écris jamais de mot de passe ni d'information personnelle sensible.</li>
      <li><b>Recommandations :</b> quand tu demandes des chansons à l'assistant, il peut s'appuyer sur ce que tu as déjà écouté, aimé ou suivi (langues, styles, artistes) pour te proposer de la musique. Il ne reçoit pas ton nom, ton e-mail ni ton téléphone.</li>
    </ul>
    <H>2. Données publiques et privées</H>
    <p>Sont <b>publics</b> : ton nom affiché, ta photo, tes commentaires et, pour les artistes, la biographie, les titres, les statistiques d'écoute et les moyens de contact qu'ils choisissent d'afficher. Restent <b>privés</b> : ton e-mail, ton numéro de téléphone, tes achats, tes messages privés et ton historique d'écoute détaillé.</p>
    <H>3. Pourquoi nous utilisons ces données</H>
    <p>Faire fonctionner ton compte, sécuriser la connexion, calculer les classements, rémunérer les artistes, répondre à tes demandes au service client. Nous ne vendons jamais tes données.</p>
    <H>4. Prestataires</H>
    <p>Nous faisons appel à des prestataires techniques (hébergement, base de données, envoi d'e-mails). Ils n'utilisent tes données que pour nous fournir leur service.</p>
    <H>5. Durée de conservation</H>
    <p>Tant que ton compte existe ; à sa suppression, ton activité est anonymisée. Les données de facturation sont gardées le temps exigé par la loi.</p>
    <H>6. Tes droits</H>
    <p>Tu peux consulter, corriger, exporter ou supprimer tes données à tout moment. Écris-nous depuis la page <Link to="/contact" className="text-amber-400">Service client</Link> ou à contact@sonimusic.online.</p>
    <H>7. Sécurité</H>
    <p>Connexion chiffrée (HTTPS), mots de passe hachés, vérification de l'adresse e-mail, limitation des tentatives de connexion et liste de tes appareils connectés. Tu peux activer la double authentification (code reçu par e-mail ou application d'authentification) dans Réglages, rubrique Sécurité.</p>
  </Page>
);

export const Cookies = () => (
  <Page title="Politique cookies" updated="2 décembre 2026">
    <p>Un cookie est un petit fichier enregistré par ton navigateur. DANBE MUSIC en utilise très peu.</p>
    <H>Cookies indispensables (toujours actifs)</H>
    <ul className="list-disc space-y-1 pl-5">
      <li><b>Connexion :</b> garde ta session ouverte.</li>
      <li><b>Choix cookies :</b> mémorise ta réponse pour ne plus te reposer la question (12 mois).</li>
      <li><b>Préférences :</b> mode ordinateur sur téléphone, thème.</li>
    </ul>
    <H>Mesure d'audience (avec ton accord)</H>
    <p>Statistiques anonymes de fréquentation pour améliorer le site.</p>
    <H>Personnalisation (avec ton accord)</H>
    <p>Recommandations de titres basées sur tes écoutes.</p>
    <H>Publicité (avec ton accord)</H>
    <p>Certaines pages peuvent afficher des pubs de sponsors, toujours marquées « Sponsorisé », et des pubs Google AdSense. Google ne charge ses pubs et ses cookies publicitaires que si tu acceptes cette catégorie. Si tu refuses, seules les pubs directes des sponsors (sans cookie) peuvent apparaître.</p>
    <button onClick={openCookieSettings} className="rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black">Gérer mes cookies</button>
  </Page>
);

export const Cgv = () => (
  <Page title="Conditions de vente et remboursement" updated="12 décembre 2026">
    <p>Cette page explique, simplement, comment fonctionnent les achats sur DANBE MUSIC : titres, albums et beats. En payant, tu acceptes ces conditions.</p>
    <H>1. Qui vend quoi</H>
    <p>DANBE MUSIC est une plateforme qui met en relation des artistes, labels et beatmakers avec leurs fans. Les contenus sont créés et mis en vente par leurs auteurs. DANBE MUSIC encaisse le paiement, te donne accès à ton achat, puis reverse leur part aux auteurs.</p>
    <H>2. Prix</H>
    <p>Les prix sont affichés en ouguiya (MRU). Avant de payer, la page de paiement te montre le montant exact à envoyer selon le moyen choisi. Si ce moyen utilise une autre monnaie (par exemple Wave en F CFA), le montant converti est affiché avant que tu paies.</p>
    <H>3. Commander et payer</H>
    <ul className="list-disc space-y-1 pl-5">
      <li>Tu choisis ton achat, puis un moyen de paiement mobile : Bankily, Masrvi ou Wave.</li>
      <li>Tu envoies le montant <b>depuis ton application</b> au numéro indiqué sur la page de paiement. DANBE MUSIC ne touche jamais à ton portefeuille et ne te demande jamais ton code secret.</li>
      <li>Tu saisis ensuite la <b>référence de la transaction</b> reçue.</li>
      <li>Ta commande est confirmée <b>seulement quand le paiement est vérifié</b> (automatiquement ou par l’équipe). Revenir sur le site après avoir payé ne suffit pas.</li>
      <li>Une commande non payée expire toute seule.</li>
    </ul>
    <H>4. Accès à ton achat</H>
    <p>Dès que le paiement est vérifié, tu reçois un e-mail et ton achat apparaît dans « Mes achats », où tu peux l’écouter et le télécharger. Les liens de téléchargement sont temporaires : reviens simplement sur « Mes achats » pour en obtenir un nouveau.</p>
    <H>5. Licences</H>
    <ul className="list-disc space-y-1 pl-5">
      <li><b>Titres et albums :</b> usage personnel. Tu n’as pas le droit de les revendre ni de les republier.</li>
      <li><b>Beats :</b> ce que tu peux faire dépend de la licence choisie (écoute, streaming, vente, vidéo…). Les conditions exactes sont affichées sur la page du beat et dans le document de licence que tu reçois après l’achat. Un beat vendu en <b>licence exclusive</b> est retiré de la vente.</li>
    </ul>
    <H>6. Remboursement</H>
    <p>Un contenu numérique est livré tout de suite : en principe, un achat dont tu as reçu l’accès n’est donc pas remboursé. Nous remboursons ou corrigeons dans ces cas :</p>
    <ul className="list-disc space-y-1 pl-5">
      <li>paiement en double ou montant débité différent du prix affiché ;</li>
      <li>fichier inaccessible, abîmé ou impossible à télécharger malgré nos corrections ;</li>
      <li>contenu qui ne correspond pas à sa description ;</li>
      <li>contenu retiré parce qu’il a été publié sans droit.</li>
    </ul>
    <p>Pour cela, écris-nous depuis le <Link to="/contact?type=paiement" className="text-amber-400">Service client</Link> dans les <b>14 jours</b> après l’achat, avec ton numéro de commande et la référence de transaction. Nous examinons la demande et te répondons par e-mail. Un remboursement est fait par le même moyen de paiement.</p>
    <p>Ces règles s’ajoutent aux droits que la loi t’accorde, qu’elles ne remplacent pas.</p>
    <H>7. Part des artistes</H>
    <p>Sur chaque vente, <b>60 %</b> du prix revient à l’artiste, au label ou au beatmaker, et <b>40 %</b> à DANBE MUSIC. Les versements aux créateurs ne sont <b>pas automatiques</b> : le créateur en fait la demande depuis son espace quand son solde atteint le minimum affiché, et l’équipe les envoie manuellement.</p>
    <H>8. Signaler un problème ou un contenu</H>
    <p>Un titre ou un beat publié sans l’accord de son auteur, ou qui ne respecte pas les règles, peut être signalé avec le lien « Signaler » présent sur sa page. Nous le retirons si le signalement est justifié.</p>
    <H>9. Nous contacter</H>
    <p>Service client : <Link to="/contact" className="text-amber-400">page Contact</Link> ou contact@sonimusic.online. Les numéros de téléphone sont indiqués sur la page Contact.</p>
  </Page>
);

export const ArtistesLabels = () => (
  <Page title="Artistes & labels : publier et vendre sur DANBE MUSIC">
    <p>DANBE MUSIC aide les artistes et labels à se faire entendre et à vivre de leur musique. Voici comment ça marche, en toute transparence.</p>
    <H>Publier gratuitement</H>
    <p>Crée un compte <b>Artiste</b> ou <b>Label</b>, puis publie tes titres depuis « Publier ». Chaque fichier est contrôlé automatiquement (format, qualité, durée, pochette, doublons). Les sorties des comptes récents, et toutes les sorties à vendre, sont ensuite vérifiées par l'équipe avant la mise en ligne.</p>
    <H>Vendre des singles, EP et albums</H>
    <ul className="list-disc space-y-1 pl-5">
      <li>Tu fixes le prix en ouguiyas (MRU), entre 10 et 100 000 MRU. Un équivalent indicatif en euros, dollars et francs CFA est affiché aux fans.</li>
      <li>Les fans peuvent écouter un extrait dont la durée est choisie par l'artiste (ou aucun extrait), puis paient directement sur les numéros officiels de DANBE MUSIC par Bankily ou Masrvi (Mauritanie) ou Wave (Sénégal, en francs CFA).</li>
      <li>Une vente n'est comptée qu'après confirmation de la réception de l'argent par l'équipe (ou par le SMS de l'opérateur). Un même identifiant de transaction ne peut servir qu'une fois.</li>
      <li>Aucun frais d'intermédiaire : le prix est partagé ainsi, <b>60 % pour toi</b>, 40 % pour DANBE MUSIC (hébergement, promotion, service client).</li>
      <li>Exemple : vente à 500 MRU, tu reçois 300 MRU.</li>
      <li>Tes gains sont enregistrés à chaque vente et visibles dans ton espace. Les versements sont faits <b>manuellement</b> par DANBE MUSIC (virement ou portefeuille mobile) dès 500 MRU de solde, avec un relevé détaillé.</li>
    </ul>
    <H>Labels</H>
    <ul className="list-disc space-y-1 pl-5">
      <li>Un label doit être vérifié par l'équipe avant d'inviter des artistes : pièce d'identité du responsable et photo de son visage (identique à la pièce). Les documents sont gardés dans un espace privé, accessible uniquement à l'administrateur.</li>
      <li>Un artiste rejoint un label seulement s'il accepte l'invitation, et peut le quitter à tout moment. Il ne peut appartenir qu'à un seul label à la fois.</li>
      <li>Le label voit les statistiques de ses artistes et dispose d'une page publique. Il ne peut pas modifier leurs comptes ni leurs titres.</li>
    </ul>
    <LabelCharter />
    <H>Tes droits</H>
    <p>Tu restes propriétaire de ta musique. Tu donnes seulement à DANBE MUSIC le droit de la diffuser et de la vendre sur la plateforme. Tu peux retirer un titre ou un projet à tout moment ; les achats déjà faits restent accessibles aux acheteurs.</p>
    <H>Tes engagements</H>
    <p>Tu garantis détenir les droits (texte, musique, samples, visuels) de ce que tu publies. Un contenu qui viole les droits d'un autre artiste est retiré et les revenus correspondants sont bloqués.</p>
    <H>Contrat avec un label ou un distributeur</H>
    <p>DANBE MUSIC n'est pas un distributeur : nous n'envoyons pas ta musique vers d'autres plateformes, et nous ne demandons pas l'exclusivité. Mais si tu as un contrat avec un label, un distributeur ou un éditeur, c'est à toi de vérifier qu'il t'autorise à publier ce titre ici. Si ce n'est pas le cas, demande-lui un accord écrit avant de publier. Une publication faite sans ce droit peut être retirée, et DANBE MUSIC ne peut pas être tenue responsable d'un désaccord entre toi et ton label. Nous ne sommes pas juristes : en cas de doute, relis ton contrat ou demande conseil.</p>
    <H>Statistiques</H>
    <p>Écoutes (comptées après 30 secondes, anti-triche), auditeurs uniques, j'aime, partages, abonnés, ventes et revenus, par jour, semaine et mois.</p>
    <p>Une question ? <Link to="/contact" className="text-amber-400">Contacte le service artistes</Link>.</p>
    <div className="flex flex-wrap gap-3 pt-2">
      <Link to="/register" className="rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black">Créer un compte artiste</Link>
      <Link to="/cgu" className="rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold text-white">Conditions d'utilisation</Link>
    </div>
  </Page>
);

export const CguPage = () => (
  <Page title="Conditions d'utilisation" updated="12 décembre 2026">
    <p>En créant un compte ou en utilisant DANBE MUSIC, tu acceptes ces conditions. Elles sont écrites simplement, pour que chacun sache ce qu'il peut faire et ce que nous faisons.</p>
    <H>1. Ton compte</H>
    <ul className="list-disc space-y-1 pl-5">
      <li>Les informations que tu donnes doivent être exactes. Ton adresse e-mail doit être vérifiée.</li>
      <li>Ton compte est personnel. Tu es responsable de ton mot de passe : ne le partage avec personne.</li>
      <li>Ton nom d'artiste ne doit pas se faire passer pour quelqu'un d'autre.</li>
    </ul>
    <H>2. Publier de la musique</H>
    <ul className="list-disc space-y-1 pl-5">
      <li>Tu publies seulement ce dont tu détiens les droits : texte, musique, samples, visuels et paroles.</li>
      <li>Si tu as un contrat avec un label ou un distributeur, tu as vérifié qu'il t'autorise à publier ici.</li>
      <li>Chaque sortie est contrôlée automatiquement, puis vérifiée par l'équipe selon ton ancienneté et le type de sortie.</li>
      <li>Un contenu non conforme reçoit un avertissement, valable 90 jours. Un contenu qui viole les droits d'un autre est retiré et les revenus correspondants sont bloqués.</li>
    </ul>
    <H>3. Propriété et licence</H>
    <p>Tu restes propriétaire de ta musique. Tu donnes à DANBE MUSIC le droit de la diffuser et, si tu la mets en vente, de la vendre sur la plateforme. Tu peux retirer un titre à tout moment ; les achats déjà faits restent accessibles aux acheteurs.</p>
    <H>4. Écoutes et statistiques</H>
    <p>Une écoute est comptée après 30 secondes. Gonfler artificiellement les écoutes, les j'aime ou les abonnés (robots, comptes multiples, échanges abusifs) est interdit. Les chiffres concernés sont retirés et le compte peut être suspendu.</p>
    <H>5. Achats et ventes</H>
    <p>Les règles de paiement, de remboursement et de partage des revenus sont dans les <Link to="/conditions-de-vente" className="text-amber-400">conditions de vente et de remboursement</Link>.</p>
    <H>6. Comportement</H>
    <p>Sont interdits : les propos haineux, les menaces et le harcèlement, les contenus choquants ou illégaux, l'usurpation d'identité, le spam, la fraude et toute tentative de piratage du site. Tu peux signaler un contenu avec le lien « Signaler ». Nous examinons chaque signalement.</p>
    <H>7. Messagerie</H>
    <p>Les messages privés sont chiffrés : nous ne pouvons pas les lire. Si tu reçois des messages abusifs, tu peux les signaler en envoyant toi-même le message concerné.</p>
    <H>8. Suspension et suppression</H>
    <p>Nous pouvons limiter, suspendre ou supprimer un compte qui ne respecte pas ces conditions, après avertissement lorsque c'est possible. Tu peux supprimer ton compte quand tu veux depuis les Réglages.</p>
    <H>9. Disponibilité du service</H>
    <p>Nous faisons de notre mieux pour que DANBE MUSIC fonctionne sans interruption, mais nous ne pouvons pas le garantir. Le service peut s'arrêter un moment pour une maintenance ou en cas de panne.</p>
    <H>10. Changements</H>
    <p>Nous pouvons modifier ces conditions. La date de mise à jour est indiquée en haut de la page, et nous te prévenons des changements importants.</p>
    <H>11. Droit applicable</H>
    <p>Ces conditions sont régies par le droit mauritanien. En cas de désaccord, nous cherchons d'abord une solution à l'amiable avec toi. À défaut, les tribunaux de Nouakchott sont compétents.</p>
    <H>12. Nous contacter</H>
    <p>Écris-nous depuis la <Link to="/contact" className="text-amber-400">page Contact</Link> ou à {CONTACT_EMAIL}.</p>
  </Page>
);

export const MentionsPage = () => (
  <Page title="Mentions légales" updated="12 décembre 2026">
    <H>Éditeur</H>
    <p>DANBE MUSIC est une plateforme de streaming et de vente de musique pour la scène hip-hop de Mauritanie et d'Afrique de l'Ouest.</p>
    <p>Adresse : {ADDRESS_ONE_LINE}</p>
    <H>Contact</H>
    <p>E-mail : {CONTACT_EMAIL}</p>
    {PHONES.map((g) => <p key={g.country}>{g.country} : {g.numbers.join(' · ')}</p>)}
    <H>Propriété</H>
    <p>Le nom, le logo et la conception de DANBE MUSIC appartiennent à DANBE MUSIC. Les titres, les textes et les visuels publiés par les artistes restent la propriété de leurs auteurs.</p>
    <H>Données personnelles</H>
    <p>Consulte la <Link to="/confidentialite" className="text-amber-400">politique de confidentialité</Link> et la <Link to="/cookies" className="text-amber-400">politique cookies</Link>.</p>
  </Page>
);
