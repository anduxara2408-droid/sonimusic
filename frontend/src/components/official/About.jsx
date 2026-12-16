import React from 'react';
import { Link } from 'react-router-dom';
import { Globe2, HeartHandshake, Mic2, ShieldCheck } from 'lucide-react';

const Block = ({ icon: Icon, title, children }) => (
  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
    <h3 className="flex items-center gap-2 font-extrabold text-white"><Icon className="h-4 w-4 text-amber-400" />{title}</h3>
    <div className="mt-2 space-y-2 text-sm leading-relaxed text-gray-300">{children}</div>
  </div>
);

// Notre histoire : pourquoi DANBE MUSIC existe et d'où vient son nom.
const About = () => (
  <section className="space-y-4">
    <div>
      <h2 className="text-lg font-extrabold text-white">Notre histoire</h2>
      <p className="mt-1 text-sm text-gray-400">Qui nous sommes, et pourquoi DANBE MUSIC existe.</p>
    </div>
    <Block icon={Mic2} title="Pourquoi DANBE MUSIC">
      <p>DANBE MUSIC est une plateforme indépendante de musique soninké et mauritanienne. Elle est née pour que les artistes, les beatmakers et les labels aient un endroit à eux, simple et juste, pour partager leur musique et en vivre.</p>
    </Block>
    <Block icon={Globe2} title="D’où vient le nom">
      <p>Danbé est un mot de plusieurs langues d’Afrique de l’Ouest. Il parle de dignité et d’honneur : c’est la valeur que nous mettons au centre, en respectant les artistes et leur travail.</p>
      <p>Ce choix n’est pas fait pour exclure les autres. DANBE MUSIC fait le pont entre toutes les communautés : chacun, d’où qu’il vienne et quelle que soit sa langue, y est le bienvenu, pour jouer, découvrir et écouter.</p>
    </Block>
    <Block icon={HeartHandshake} title="Ce que nous promettons">
      <p>L’artiste garde ses droits et fixe ses prix. Sur chaque vente, 60 % du montant net lui revient. Les écoutes sont comptées honnêtement, et les titres sont vérifiés pour protéger les créateurs.</p>
    </Block>
    <Block icon={ShieldCheck} title="Indépendance">
      <p>DANBE MUSIC est indépendante : elle n’appartient à aucune maison de disques. Nos règles sont publiques : voir la <Link to="/artistes-labels" className="font-semibold text-amber-400 hover:underline">charte artistes et labels</Link> et les <Link to="/cgu" className="font-semibold text-amber-400 hover:underline">conditions d’utilisation</Link>.</p>
    </Block>
  </section>
);

export default About;
