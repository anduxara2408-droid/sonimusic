import React from 'react';
import CoverTile, { PriceLine, ageLabel } from '../CoverTile';
import { PlayBtn } from './BeatCard';

// Carte couverture d'un beat : même style que les titres et projets.
const BeatTile = ({ b }) => (
  <CoverTile to={`/beat/${b.id}`} cover={b.cover} title={b.title} subtitle={b.beatmakerName} subtitleTo={`/user/${b.beatmakerId}`}
    age={ageLabel(b.createdAt)} type="Beat"
    overlay={<div className="absolute bottom-2.5 right-2.5"><PlayBtn id={b.id} size="h-11 w-11" /></div>}>
    <PriceLine from price={b.priceFrom} />
    <p className="mt-0.5 truncate text-[11px] text-gray-500">{[b.genre, b.bpm && `${b.bpm} BPM`, b.musicKey].filter(Boolean).join(' · ')}</p>
  </CoverTile>
);

export default BeatTile;
