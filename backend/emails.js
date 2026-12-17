// Modèles d'e-mails DANBE MUSIC : un gabarit commun, compatible avec les messageries
// (tableaux et styles en ligne), puis un modèle par situation.
// Aucun emoji : des pastilles de couleur et des libellés clairs.

const SITE = (process.env.FRONTEND_URL || 'https://sonimusic.online').replace(/\/+$/, '');
const SUPPORT = process.env.SUPPORT_EMAIL || 'contact@sonimusic.online';
const LEGAL = process.env.COMPANY_LEGAL || 'DANBE MUSIC · Mauritanie';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ACCENTS = {
  gold: { main: '#f59e0b', soft: '#3a2a0c', text: '#fbbf24' },
  green: { main: '#10b981', soft: '#0d2f25', text: '#34d399' },
  red: { main: '#ef4444', soft: '#3a1414', text: '#f87171' },
  blue: { main: '#38bdf8', soft: '#0c2a3a', text: '#7dd3fc' },
};

export const fmtDate = (d) => new Date(d).toLocaleString('fr-FR', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nouakchott',
});

/**
 * Gabarit commun.
 * @param {object} o
 * @param {string} o.preheader   texte d'aperçu dans la boîte de réception
 * @param {string} o.badge       petite étiquette au-dessus du titre
 * @param {string} o.title
 * @param {string} o.bodyHtml    contenu (déjà échappé)
 * @param {{label:string,url:string}} [o.cta]
 * @param {string} [o.afterCtaHtml]
 * @param {'gold'|'green'|'red'|'blue'} [o.accent]
 * @param {string} [o.to]        destinataire (affiché dans le pied de page)
 * @param {string} [o.unsubscribeUrl]
 */
export const layout = ({ preheader = '', badge = '', title, bodyHtml, cta, afterCtaHtml = '', accent = 'gold', to = '', unsubscribeUrl = '' }) => {
  const a = ACCENTS[accent] || ACCENTS.gold;
  const button = cta ? `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px auto 8px">
      <tr><td align="center" bgcolor="${a.main}" style="border-radius:999px">
        <a href="${esc(cta.url)}" target="_blank" style="display:inline-block;padding:15px 34px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#111111;text-decoration:none;border-radius:999px">${esc(cta.label)}</a>
      </td></tr>
    </table>
    <p style="margin:10px 0 0;font-size:12px;line-height:18px;color:#8a8a8a;text-align:center">Le bouton ne marche pas ? Copie ce lien :<br><a href="${esc(cta.url)}" style="color:${a.text};word-break:break-all">${esc(cta.url)}</a></p>` : '';

  const link = (path, label) => `<a href="${SITE}${path}" style="color:#bdbdbd;text-decoration:underline">${label}</a>`;

  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#0b0a09;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#0b0a09">${esc(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0b0a09">
<tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
    <!-- En-tête -->
    <tr><td style="padding:0 8px 18px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:22px;font-weight:900;letter-spacing:3px;color:#ffffff">DANBE <span style="color:${a.main}">MUSIC</span></td>
        <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#8a8a8a">Ce qui nous lie<br>prend voix</td>
      </tr></table>
    </td></tr>
    <!-- Bandeau -->
    <tr><td bgcolor="${a.main}" style="height:6px;line-height:6px;font-size:0;border-radius:12px 12px 0 0">&nbsp;</td></tr>
    <!-- Carte -->
    <tr><td bgcolor="#161412" style="padding:36px 32px 32px;border:1px solid #2a2622;border-top:0;border-radius:0 0 18px 18px;font-family:Arial,Helvetica,sans-serif">
      ${badge ? `<p style="margin:0 0 14px"><span style="display:inline-block;padding:5px 12px;border-radius:999px;background:${a.soft};color:${a.text};font-size:11px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase">${esc(badge)}</span></p>` : ''}
      <h1 style="margin:0 0 18px;font-size:26px;line-height:32px;color:#ffffff;font-weight:800">${esc(title)}</h1>
      <div style="font-size:15px;line-height:24px;color:#d4d4d4">${bodyHtml}</div>
      ${button}
      ${afterCtaHtml}
    </td></tr>
    <!-- Pourquoi DANBE MUSIC -->
    <tr><td style="padding:26px 24px 8px;font-family:Arial,Helvetica,sans-serif">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td valign="top" width="33%" style="padding:0 6px 12px;font-size:12px;line-height:18px;color:#a3a3a3"><b style="display:block;color:#ffffff;font-size:13px;margin-bottom:4px">Découvrir</b>Les artistes de Mauritanie et d'Afrique de l'Ouest, de toutes les communautés, réunis au même endroit.</td>
        <td valign="top" width="33%" style="padding:0 6px 12px;font-size:12px;line-height:18px;color:#a3a3a3"><b style="display:block;color:#ffffff;font-size:13px;margin-bottom:4px">Soutenir</b>Chaque achat rémunère directement l'artiste : 60&nbsp;% du montant net lui revient.</td>
        <td valign="top" width="33%" style="padding:0 6px 12px;font-size:12px;line-height:18px;color:#a3a3a3"><b style="display:block;color:#ffffff;font-size:13px;margin-bottom:4px">Protéger</b>Chaque sortie est vérifiée : droits, qualité et respect de la charte.</td>
      </tr></table>
    </td></tr>
    <!-- Pied de page -->
    <tr><td align="center" style="padding:14px 24px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:20px;color:#8a8a8a">
      ${link('/', 'Accueil')} &nbsp;·&nbsp; ${link('/artistes-labels', 'Artistes &amp; labels')} &nbsp;·&nbsp; ${link('/cgu', 'Conditions')} &nbsp;·&nbsp; ${link('/confidentialite', 'Confidentialité')} &nbsp;·&nbsp; ${link('/contact', 'Aide')}
    </td></tr>
    <tr><td align="center" style="padding:12px 24px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:18px;color:#6b6b6b">
      ${to ? `Cet e-mail a été envoyé à ${esc(to)}.<br>` : ''}
      Une question ? Réponds à <a href="mailto:${SUPPORT}" style="color:#9a9a9a">${SUPPORT}</a>.
      ${unsubscribeUrl ? `<br><a href="${esc(unsubscribeUrl)}" style="color:#9a9a9a">Ne plus recevoir les nouveautés</a>` : ''}
      <br>${esc(LEGAL)} · © ${new Date().getFullYear()} DANBE MUSIC. Tous droits réservés.
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
};

const p = (html) => `<p style="margin:0 0 14px">${html}</p>`;
const hello = (name) => p(`Bonjour <b style="color:#ffffff">${esc(name || 'à toi')}</b>,`);
const box = (html, accent = 'gold') => {
  const a = ACCENTS[accent] || ACCENTS.gold;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0"><tr><td style="padding:16px 18px;border-radius:14px;background:${a.soft};border-left:4px solid ${a.main};font-size:14px;line-height:22px;color:#e5e5e5">${html}</td></tr></table>`;
};
const list = (items) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 14px">${items.map((i) => `<tr><td valign="top" style="padding:4px 10px 4px 0;color:#f59e0b;font-weight:bold">&#8226;</td><td style="padding:4px 0;font-size:14px;line-height:22px;color:#d4d4d4">${i}</td></tr>`).join('')}</table>`;
const security = p('<span style="font-size:13px;color:#9a9a9a">Ce n’est pas toi ? Ne clique sur rien et <a href="' + SITE + '/contact?type=compte" style="color:#fbbf24">préviens-nous</a>. L’équipe DANBE MUSIC ne te demandera jamais ton mot de passe.</span>');

const roleWord = (role) => ({ ARTIST: 'artiste', LABEL: 'label', ADMIN: 'administrateur' }[role] || 'auditeur');

// ---------------- Modèles ----------------

export const verifyEmailTpl = ({ name, role, url }) => ({
  subject: 'Confirme ton adresse e-mail pour activer ton compte DANBE MUSIC',
  html: layout({
    preheader: 'Plus qu’un clic pour activer ton compte.',
    badge: 'Bienvenue',
    title: 'Active ton compte DANBE MUSIC',
    bodyHtml: hello(name)
      + p(`Merci de nous rejoindre en tant que <b style="color:#ffffff">${roleWord(role)}</b>. Confirme ton adresse e-mail pour activer ton compte.`)
      + (role === 'ARTIST'
        ? box('<b>Ensuite, en tant qu’artiste :</b><br>complète ton profil (photo, bio, réseaux), publie ton premier titre depuis « Publier » et suis tes écoutes en direct.')
        : role === 'LABEL'
          ? box('<b>Ensuite, en tant que label :</b><br>fais vérifier ton label depuis ton espace (pièce d’identité et photo de ton visage), puis invite tes artistes et suis leurs résultats.', 'blue')
          : box('<b>Ensuite :</b><br>abonne-toi à tes artistes préférés, crée tes playlists et écoute la radio DANBE MUSIC 24 h/24.')),
    cta: { label: 'Confirmer mon adresse e-mail', url },
    afterCtaHtml: p('<span style="font-size:13px;color:#9a9a9a">Ce lien est valable 48 heures. Tu n’as pas créé de compte ? Ignore simplement cet e-mail.</span>'),
  }),
});

export const welcomeTpl = ({ name, role }) => ({
  subject: 'Ton compte DANBE MUSIC est activé',
  html: layout({
    preheader: 'Tout est prêt. Voici comment bien commencer.',
    badge: 'Compte activé', accent: 'green',
    title: 'Bienvenue, ton compte est confirmé',
    bodyHtml: hello(name)
      + p('Merci d’avoir confirmé ton adresse e-mail : ton compte est activé et tu fais maintenant partie de DANBE MUSIC. Voici ce que tu peux faire dès maintenant :')
      + list(role === 'ARTIST'
        ? ['Ajouter ta photo, ta bio, ton WhatsApp et tes réseaux sociaux', 'Publier un single, un EP ou un album, gratuit ou à vendre', 'Épingler tes 3 meilleurs titres en haut de ton profil', 'Suivre tes écoutes, abonnés, ventes et revenus']
        : role === 'LABEL'
          ? ['Faire vérifier ton label (pièce d’identité et photo de ton visage)', 'Inviter tes artistes et gérer ton catalogue', 'Suivre les écoutes et les ventes de tes artistes', 'Publier des sorties au nom du label']
          : ['T’abonner à tes artistes préférés', 'Créer tes playlists et ta bibliothèque', 'Écouter la radio DANBE MUSIC 24 h/24', 'Acheter les projets de tes artistes pour les soutenir']),
    cta: { label: role === 'ARTIST' ? 'Ouvrir mon espace artiste' : role === 'LABEL' ? 'Ouvrir mon espace label' : 'Découvrir la musique', url: `${SITE}${role === 'ARTIST' ? '/artist-dashboard' : role === 'LABEL' ? '/label-dashboard' : '/'}` },
  }),
});

// Petit rappel doux, une minute après l'inscription, si l'adresse n'est pas encore confirmée (même lien que le premier e-mail).
export const verifyReminderTpl = ({ name, role, url }) => ({
  subject: 'Plus qu’un clic pour entrer sur DANBE MUSIC',
  html: layout({
    preheader: 'Ton compte est prêt, il ne manque que ta confirmation.',
    badge: 'Presque fini',
    title: 'Ton compte t’attend',
    bodyHtml: hello(name)
      + p('Ton compte est bien créé. Il ne manque qu’une toute petite étape : confirmer que cette adresse est bien la tienne.')
      + p(role === 'ARTIST'
        ? 'Dès que c’est fait, tu pourras compléter ton profil et publier ton premier titre.'
        : role === 'LABEL'
          ? 'Dès que c’est fait, tu pourras ouvrir ton espace label et inviter tes artistes.'
          : role === 'BEATMAKER'
            ? 'Dès que c’est fait, tu pourras présenter tes beats et recevoir des messages d’artistes.'
            : 'Dès que c’est fait, tu pourras écouter, t’abonner à tes artistes et créer tes playlists.'),
    cta: { label: 'Confirmer mon adresse e-mail', url },
    afterCtaHtml: p('<span style="font-size:13px;color:#9a9a9a">Tu as déjà cliqué sur le bouton du premier e-mail ? Alors ignore simplement celui-ci. Ce lien reste valable 48 heures.</span>'),
  }),
});

// Trois jours plus tard : les nouveautés, et une invitation douce à confirmer l'adresse pour tout découvrir.
export const verifyNudgeTpl = ({ name, to, url, items = [], unsubscribeUrl = '' }) => ({
  subject: items.length ? 'Des nouveautés t’attendent sur DANBE MUSIC' : 'Ton compte DANBE MUSIC t’attend toujours',
  html: layout({
    preheader: items.length ? items.slice(0, 3).map((i) => `${i.title} · ${i.artist}`).join(' — ') : 'Confirme ton adresse pour entrer.',
    to, unsubscribeUrl,
    badge: 'Du nouveau',
    title: 'Il se passe des choses chez nous',
    bodyHtml: hello(name)
      + p('Depuis ton inscription, la musique n’a pas arrêté de bouger sur DANBE MUSIC. Ton compte est prêt : il suffit de confirmer ton adresse e-mail pour tout découvrir.')
      + (items.length
        ? p('Voici un aperçu de ce qui est sorti :')
          + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items.map((i) => `
        <tr><td style="padding:10px 0;border-bottom:1px solid #2a2622">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            ${i.cover ? `<td width="64" valign="top" style="padding-right:14px"><img src="${esc(i.cover)}" width="64" height="64" alt="" style="display:block;border-radius:10px;object-fit:cover"></td>` : ''}
            <td valign="middle"><span style="color:#ffffff;font-weight:bold;font-size:15px">${esc(i.title)}</span><br>
            <span style="font-size:13px;color:#9a9a9a">${esc(i.artist)}</span></td>
          </tr></table>
        </td></tr>`).join('')}</table>`
        : box('<b>Ce qui t’attend :</b><br>une radio gratuite 24 h/24, des artistes à suivre et des sorties chaque semaine.')),
    cta: { label: 'Confirmer mon adresse et tout découvrir', url },
    afterCtaHtml: p('<span style="font-size:13px;color:#9a9a9a">Ce lien est valable 7 jours. Tu n’as pas créé de compte ? Ignore simplement cet e-mail.</span>'),
  }),
});

export const resetPasswordTpl = ({ name, url }) => ({
  subject: 'Réinitialise ton mot de passe DANBE MUSIC',
  html: layout({
    preheader: 'Lien de réinitialisation valable 1 heure.',
    badge: 'Sécurité', accent: 'blue',
    title: 'Nouveau mot de passe',
    bodyHtml: hello(name) + p('Tu as demandé à réinitialiser ton mot de passe. Clique sur le bouton pour en choisir un nouveau.'),
    cta: { label: 'Choisir un nouveau mot de passe', url },
    afterCtaHtml: p('<span style="font-size:13px;color:#9a9a9a">Ce lien est valable 1 heure et ne fonctionne qu’une fois.</span>') + security,
  }),
});

export const passwordChangedTpl = ({ name, to }) => ({
  subject: 'Ton mot de passe DANBE MUSIC a été modifié',
  html: layout({
    preheader: 'Ton mot de passe vient d’être changé.', to,
    badge: 'Sécurité', accent: 'blue',
    title: 'Mot de passe modifié',
    bodyHtml: hello(name) + p(`Le mot de passe de ton compte a été modifié le ${esc(fmtDate(new Date()))}. Toutes tes autres sessions ont été déconnectées.`) + security,
  }),
});

export const emailChangeConfirmTpl = ({ name, url, newEmail }) => ({
  subject: 'Confirme ta nouvelle adresse e-mail DANBE MUSIC',
  html: layout({
    preheader: 'Confirme ta nouvelle adresse pour terminer le changement.', to: newEmail,
    badge: 'Changement d’e-mail', accent: 'blue',
    title: 'Confirme ta nouvelle adresse',
    bodyHtml: hello(name) + p(`Tu as demandé à utiliser <b style="color:#ffffff">${esc(newEmail)}</b> pour ton compte DANBE MUSIC. Confirme ce changement :`),
    cta: { label: 'Confirmer cette adresse', url },
    afterCtaHtml: p('<span style="font-size:13px;color:#9a9a9a">Ce lien est valable 24 heures. Tant que tu n’as pas confirmé, ton ancienne adresse reste active.</span>'),
  }),
});

export const emailChangeNoticeTpl = ({ name, newEmail, to, done }) => ({
  subject: done ? 'L’adresse e-mail de ton compte a été changée' : 'Demande de changement d’adresse e-mail',
  html: layout({
    preheader: done ? 'Ton adresse e-mail a été remplacée.' : 'Quelqu’un a demandé à changer ton adresse e-mail.', to,
    badge: 'Sécurité', accent: done ? 'blue' : 'red',
    title: done ? 'Adresse e-mail changée' : 'Changement d’adresse demandé',
    bodyHtml: hello(name)
      + p(done
        ? `Ton compte utilise désormais l’adresse <b style="color:#ffffff">${esc(newEmail)}</b>. Les prochains e-mails seront envoyés à cette adresse.`
        : `Une demande a été faite pour remplacer ton adresse par <b style="color:#ffffff">${esc(newEmail)}</b>. Le changement ne sera effectif que si la nouvelle adresse est confirmée.`)
      + security,
  }),
});

export const deletionScheduledTpl = ({ name, to, when }) => ({
  subject: 'Ton compte DANBE MUSIC sera supprimé dans 30 jours',
  html: layout({
    preheader: `Suppression prévue le ${fmtDate(when)}. Tu peux encore changer d’avis.`, to,
    badge: 'Suppression demandée', accent: 'red',
    title: 'Ton compte sera supprimé',
    bodyHtml: hello(name)
      + p('Nous avons bien reçu ta demande de suppression. Ton profil, tes titres et tes playlists ne sont plus visibles.')
      + box(`<b>Suppression définitive prévue le :</b><br>${esc(fmtDate(when))}`, 'red')
      + p('Jusqu’à cette date, il te suffit de te reconnecter pour récupérer ton compte, intact. Après cette date, tes données seront effacées et ne pourront plus être récupérées. Tes achats et tes revenus non versés : contacte-nous avant la date.'),
    cta: { label: 'Annuler la suppression', url: `${SITE}/login` },
  }),
});

export const deactivatedTpl = ({ name, to, when }) => ({
  subject: 'Ton compte DANBE MUSIC est désactivé',
  html: layout({
    preheader: 'Reconnecte-toi quand tu veux pour le réactiver.', to,
    badge: 'Compte désactivé', accent: 'gold',
    title: 'Ton compte est en pause',
    bodyHtml: hello(name)
      + p('Ton compte est désactivé : ton profil et tes titres sont masqués, mais rien n’est effacé.')
      + box(`Reconnecte-toi avant le <b>${esc(fmtDate(when))}</b> pour le réactiver. Sans connexion d’ici là, il sera supprimé définitivement.`)
      + p('Nous t’enverrons de temps en temps les nouveautés et un rappel avant cette date.'),
    cta: { label: 'Réactiver mon compte', url: `${SITE}/login` },
  }),
});

export const reminderTpl = ({ name, to, when, mode, daysLeft, strong, news = [] }) => {
  const newsHtml = news.length ? `<p style="margin:22px 0 8px;font-weight:bold;color:#ffffff">Pendant ton absence sur DANBE MUSIC :</p>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${news.map((n) => `<tr><td style="padding:8px 0;border-bottom:1px solid #2a2622"><a href="${esc(n.url)}" style="color:#ffffff;text-decoration:none;font-weight:bold">${esc(n.title)}</a><br><span style="font-size:13px;color:#9a9a9a">${esc(n.artist)}</span></td></tr>`).join('')}</table>` : '';
  return {
    subject: strong
      ? `Dernier avertissement : ton compte sera supprimé dans ${daysLeft} jours`
      : `Encore ${daysLeft} jours pour retrouver ton compte DANBE MUSIC`,
    html: layout({
      preheader: `Suppression définitive le ${fmtDate(when)}.`, to,
      badge: strong ? 'Avertissement' : 'Compte à rebours', accent: strong ? 'red' : 'gold',
      title: `${daysLeft} jour${daysLeft > 1 ? 's' : ''} restant${daysLeft > 1 ? 's' : ''}`,
      bodyHtml: hello(name)
        + p(mode === 'DEACTIVATED' ? 'Ton compte est toujours désactivé.' : 'Ton compte est en cours de suppression.')
        + box(`<b>Suppression définitive le ${esc(fmtDate(when))}.</b><br>Reconnecte-toi avant cette date pour tout garder : profil, titres, playlists, abonnés.`, strong ? 'red' : 'gold')
        + (strong ? p('Après cette date, nous ne pourrons plus rien récupérer.') : p('Conseil : si tu veux juste faire une pause, garde ton compte. Tu peux couper les e-mails de nouveautés dans tes paramètres.'))
        + newsHtml,
      cta: { label: 'Garder mon compte', url: `${SITE}/login` },
    }),
  };
};

export const finalWarningTpl = ({ name, to, when }) => ({
  subject: 'Ton compte DANBE MUSIC sera supprimé dans 24 heures',
  html: layout({
    preheader: `Suppression le ${fmtDate(when)}.`, to,
    badge: 'Dernières 24 heures', accent: 'red',
    title: 'Suppression dans 24 heures',
    bodyHtml: hello(name) + box(`Ton compte sera supprimé définitivement le <b>${esc(fmtDate(when))}</b> (heure de Nouakchott).`, 'red')
      + p('C’est ta dernière chance : reconnecte-toi maintenant pour tout garder.'),
    cta: { label: 'Me reconnecter maintenant', url: `${SITE}/login` },
  }),
});

export const deletedTpl = ({ name, to }) => ({
  subject: 'Ton compte DANBE MUSIC a été supprimé',
  html: layout({
    preheader: 'Tes données ont été effacées.', to,
    badge: 'Compte supprimé', accent: 'red',
    title: 'Au revoir, et merci',
    bodyHtml: hello(name) + p('Ton compte et tes données personnelles ont été supprimés définitivement. Merci d’avoir fait partie de DANBE MUSIC.')
      + p('Tu seras toujours le bienvenu : tu peux créer un nouveau compte quand tu veux.'),
    cta: { label: 'Revenir sur DANBE MUSIC', url: SITE },
  }),
});

export const restoredTpl = ({ name, to }) => ({
  subject: 'Bon retour sur DANBE MUSIC : ton compte est réactivé',
  html: layout({
    preheader: 'Ton compte est de nouveau actif.', to,
    badge: 'Compte réactivé', accent: 'green',
    title: 'Content de te revoir !',
    bodyHtml: hello(name) + p('Ton compte est de nouveau actif : profil, titres, playlists et abonnés sont visibles comme avant. La suppression prévue est annulée.') + security,
    cta: { label: 'Ouvrir DANBE MUSIC', url: SITE },
  }),
});

export const newsTpl = ({ name, to, items, unsubscribeUrl }) => ({
  subject: items.length > 1 ? `${items.length} nouveautés cette semaine sur DANBE MUSIC` : `Nouveauté : ${items[0]?.title} sur DANBE MUSIC`,
  html: layout({
    preheader: items.slice(0, 3).map((i) => `${i.title} · ${i.artist}`).join(' — '), to, unsubscribeUrl,
    badge: 'Nouveautés',
    title: 'Les nouveautés de la semaine',
    bodyHtml: hello(name) + p('Voici les dernières sorties de tes artistes et de la communauté :')
      + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items.map((i) => `
        <tr><td style="padding:10px 0;border-bottom:1px solid #2a2622">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            ${i.cover ? `<td width="64" valign="top" style="padding-right:14px"><img src="${esc(i.cover)}" width="64" height="64" alt="" style="display:block;border-radius:10px;object-fit:cover"></td>` : ''}
            <td valign="middle"><a href="${esc(i.url)}" style="color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px">${esc(i.title)}</a><br>
            <span style="font-size:13px;color:#9a9a9a">${esc(i.artist)}${i.sale ? ' · <span style="color:#fbbf24">en vente</span>' : ''}</span></td>
          </tr></table>
        </td></tr>`).join('')}</table>`,
    cta: { label: 'Tout écouter', url: `${SITE}/discover` },
  }),
});

// Gabarit générique (support, sorties, labels…).
// ---------------- Messages envoyés depuis l'administration ----------------

const linkP = (url, label) => `<a href="${url}" style="color:#fbbf24;font-weight:bold">${esc(label)}</a>`;
const noteBox = (note) => (note ? box(esc(note).replace(/\n/g, '<br>'), 'gold') : '');

// Bienvenue soignée, adaptée au type de compte. `note` : mot personnel de l'équipe (facultatif).
export const welcomeAdminTpl = ({ name, role, to = '', note = '', unsubscribeUrl = '' }) => {
  const kind = ['ARTIST', 'LABEL', 'BEATMAKER'].includes(role) ? role : 'LISTENER';
  const cfg = {
    ARTIST: {
      subject: 'Bienvenue sur DANBE MUSIC, ton espace artiste est prêt', badge: 'Bienvenue artiste', accent: 'gold', title: 'Bienvenue parmi les artistes',
      intro: 'DANBE MUSIC est la plateforme des musiques de Mauritanie et d’Afrique de l’Ouest, de toutes les communautés. Ici, tu gardes tes droits, tu fixes tes prix, et 60 % du montant net de chaque vente est pour toi.',
      steps: ['Complète ton profil : photo, biographie, pays, réseaux sociaux et WhatsApp', 'Publie ton premier titre : single, EP, album ou mixtape, gratuit ou à vendre', 'Épingle tes meilleurs titres en haut de ta page', 'Suis tes écoutes, tes abonnés et tes revenus', 'Relève tes missions et propose des collaborations à d’autres artistes'],
      cta: ['Ouvrir mon espace artiste', '/artist-dashboard'],
    },
    BEATMAKER: {
      subject: 'Bienvenue sur DANBE MUSIC, ton espace beatmaker est prêt', badge: 'Bienvenue beatmaker', accent: 'gold', title: 'Bienvenue parmi les beatmakers',
      intro: 'Sur DANBE MUSIC, tes instrumentaux sont vendus avec une licence claire, et les artistes peuvent te contacter directement.',
      steps: ['Complète ton profil et ajoute tes réseaux', 'Mets en ligne tes beats avec un extrait d’écoute et une licence', 'Indique si le beat est exclusif ou non exclusif', 'Suis tes ventes dans ton espace'],
      cta: ['Ouvrir mon espace beatmaker', '/beatmaker'],
    },
    LISTENER: {
      subject: 'Bienvenue sur DANBE MUSIC', badge: 'Bienvenue', accent: 'green', title: 'Bienvenue sur DANBE MUSIC',
      intro: 'Les musiques de Mauritanie et d’Afrique de l’Ouest sont réunies ici : des artistes à découvrir, des nouveautés chaque semaine et la radio DANBE MUSIC 24 h/24.',
      steps: ['Abonne-toi à tes artistes préférés pour ne rien manquer', 'Crée tes playlists et ta bibliothèque', 'Écoute la radio DANBE MUSIC à tout moment', 'Soutiens un artiste en achetant son projet'],
      cta: ['Découvrir la musique', '/'],
    },
    LABEL: {
      subject: 'Bienvenue sur DANBE MUSIC, ton espace label est prêt', badge: 'Bienvenue label', accent: 'blue', title: 'Bienvenue parmi les labels',
      intro: 'Merci d’avoir créé ton espace label sur DANBE MUSIC. Voici l’essentiel pour bien démarrer et pour que tes artistes soient publiés sans attente.',
      steps: [],
      cta: ['Ouvrir mon espace label', '/label-dashboard'],
    },
  }[kind];

  let body = hello(name) + noteBox(note) + p(cfg.intro);
  if (kind !== 'LABEL') {
    body += p('<b style="color:#ffffff">Pour bien commencer :</b>') + list(cfg.steps);
  } else {
    body += p('<b style="color:#ffffff">1. Fais vérifier ton label et obtiens ton badge</b>')
      + p(`Depuis ton espace label, envoie une pièce d’identité du responsable et une photo de son visage. Les documents restent dans un espace privé, vu seulement par l’administrateur. Le badge « label vérifié » rassure les artistes et leur public. Tout se passe sur la page ${linkP(`${SITE}/label-dashboard`, 'Mon espace label')}. Tu peux aussi demander la certification de ton compte : ${linkP(`${SITE}/certification`, 'voir la certification')}.`)
      + p('<b style="color:#ffffff">2. Invite tes artistes</b>')
      + p(`Dans ton espace label, cherche un artiste inscrit et envoie-lui une invitation. Il l’accepte depuis son compte et rejoint ton label ; il peut le quitter à tout moment. Un artiste n’appartient qu’à un seul label à la fois. Tu y suis aussi leurs écoutes et leurs ventes. Un artiste qui n’est pas encore inscrit peut créer son compte, puis tu l’invites.`)
      + p('<b style="color:#ffffff">3. Lis la charte des labels</b>')
      + p(`Elle dit ce que tu dois à tes artistes (contrat écrit, partage des revenus transparent, paiement à temps, publication avec leur accord) et ce qui est interdit. Un label qui ne la respecte pas perd son badge. Charte complète : ${linkP(`${SITE}/artistes-labels`, 'Artistes et labels')}.`)
      + box('<b>Publier au nom d’un artiste</b><br>Quand tu publies un titre dont l’artiste principal n’est pas rattaché à ton label sur DANBE MUSIC, nous avons besoin d’un justificatif qui montre que tu as le droit de le distribuer : contrat signé, accord écrit de l’artiste ou message de l’artiste. Tu le joins à l’étape « Justificatifs » de la publication. Le plus simple est d’inviter l’artiste dans ton label : son lien avec toi est alors confirmé automatiquement. Cette règle protège les artistes et ton label.', 'blue');
  }
  body += p(kind === 'LABEL' ? 'Si tu as une question, réponds simplement à cet e-mail : nous sommes là pour t’accompagner.' : 'Une question ? Réponds simplement à cet e-mail.');
  return {
    subject: cfg.subject,
    html: layout({
      preheader: 'Voici comment bien démarrer.', badge: cfg.badge, accent: cfg.accent, title: cfg.title, to, unsubscribeUrl,
      bodyHtml: body, cta: { label: cfg.cta[0], url: `${SITE}${cfg.cta[1]}` },
    }),
  };
};

// Message libre écrit par l'équipe (annonce, information, réponse).
export const customAdminTpl = ({ name, subject, title, message, ctaLabel = '', ctaUrl = '', to = '', unsubscribeUrl = '' }) => ({
  subject,
  html: layout({
    preheader: String(message).slice(0, 90), badge: 'DANBE MUSIC', accent: 'gold', title, to, unsubscribeUrl,
    bodyHtml: hello(name) + String(message).split(/\n{2,}/).map((para) => p(esc(para).replace(/\n/g, '<br>'))).join(''),
    ...(ctaLabel && /^https:\/\//.test(ctaUrl) ? { cta: { label: ctaLabel, url: ctaUrl } } : {}),
  }),
});

export const simpleTpl = ({ subject, title, badge, accent, bodyHtml, cta, to, preheader }) => ({
  subject,
  html: layout({ preheader: preheader || title, badge, accent, title, bodyHtml, cta, to }),
});

export { esc as escapeHtmlEmail, p as para, box, list, hello };
