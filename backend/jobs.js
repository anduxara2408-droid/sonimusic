// Tâches de fond alignées sur l'heure pile.
// Pourquoi : la base de données gratuite s'endort après 5 minutes sans requête, et son quota d'heures de calcul est limité.
// Si chaque tâche se réveillait à son propre rythme (toutes les 5, 10, 60 minutes...), la base ne dormirait jamais.
// En les faisant toutes tomber au même moment (heure pile), la base se réveille une seule fois par heure quand personne ne visite le site.
export function everyAligned(fn, periodMs = 60 * 60 * 1000) {
  const first = setTimeout(() => {
    fn();
    setInterval(fn, periodMs).unref?.();
  }, periodMs - (Date.now() % periodMs));
  first.unref?.();
}
