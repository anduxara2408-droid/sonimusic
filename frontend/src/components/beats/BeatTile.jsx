import React from 'react';
import CoverTile, { PriceLine, ageLabel } from '../CoverTile';
import { PlayBtn, mru } from './BeatCard';

// Statut du beat sous la pochette : gratuit (avec ce qui est permis), payant, ou les deux.
const Status = ({ b }) => {
  const paid = b.priceFrom != null;
  if (b.free && !paid) return <p className="mt-1 text-xs font-bold text-emerald-400">Gratuit<span className="font-normal text-gray-400"> · {b.freeDistribution ? 'Spotify permis' : 'YouTube seulement'}</span></p>;
  if (b.free) return <p className="mt-1 text-xs font-bold text-emerald-400">Gratuit <span className="text-amber-400">· ou dès {mru(b.priceFrom)}</span></p>;
  return <PriceLine from price={b.priceFrom} />;
};

// Carte couverture d'un beat : même style que les titres et projets.
const BeatTile = ({ b }) => (
  <CoverTile to={`/beat/${b.id}`} cover={b.cover} title={b.title} subtitle={b.beatmakerName} subtitleTo={`/user/${b.beatmakerId}`}
    age={ageLabel(b.createdAt)} type="Beat"
    overlay={<div className="absolute bottom-2.5 right-2.5"><PlayBtn id={b.id} size="h-11 w-11" /></div>}>
    <Status b={b} />
    <p className="mt-0.5 truncate text-[11px] text-gray-500">{[b.genre, b.bpm && `${b.bpm} BPM`, b.musicKey].filter(Boolean).join(' · ')}</p>
  </CoverTile>
);

export default BeatTile;
