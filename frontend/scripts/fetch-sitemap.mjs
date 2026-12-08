// Avant chaque construction du site : télécharge le plan du site complet (artistes, titres, sorties) depuis l'API
// et le place dans public/sitemap.xml. Si l'API ne répond pas, on garde le plan de secours déjà présent.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const URL_API = process.env.SITEMAP_SOURCE || 'https://api.sonimusic.online/sitemap.xml';
const OUT = fileURLToPath(new URL('../public/sitemap.xml', import.meta.url));

for (let attempt = 1; attempt <= 2; attempt += 1) {
  try {
    const r = await fetch(URL_API, { signal: AbortSignal.timeout(60000), headers: { 'user-agent': 'sonimusic-build' } });
    const xml = await r.text();
    const count = (xml.match(/<url>/g) || []).length;
    if (r.ok && xml.includes('<urlset') && count >= 10 && xml.includes('https://sonimusic.online')) {
      writeFileSync(OUT, xml);
      console.log(`Plan du site mis à jour : ${count} pages.`);
      process.exit(0);
    }
    console.warn(`Plan du site ignoré (statut ${r.status}, ${count} pages).`);
  } catch (e) {
    console.warn(`Plan du site indisponible (essai ${attempt}) : ${e.message}`);
  }
}
console.log('Plan du site de secours conservé.');
