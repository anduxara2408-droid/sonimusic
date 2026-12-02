import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import { SectionTitle } from '../SongItems';
import CoverTile, { PriceLine, ageLabel } from '../CoverTile';

const KIND = { SINGLE: 'Single', EP: 'EP', MIXTAPE: 'Mixtape', ALBUM: 'Album' };
const TABS = [['all', 'Tout'], ['ALBUM', 'Albums'], ['EP', 'EP'], ['MIXTAPE', 'Mixtapes'], ['SINGLE', 'Singles']];

const Card = ({ r, showArtist }) => (
  <CoverTile to={`/release/${r.id}`} cover={r.coverUrl} title={r.title} age={ageLabel(r.releaseDate || r.createdAt)} type={KIND[r.kind] || r.kind}
    subtitle={showArtist ? r.artistName : `${r.tracks} titre${r.tracks > 1 ? 's' : ''}`}>
    <PriceLine free={r.mode !== 'SALE'} price={r.mode === 'SALE' ? r.price : null} />
  </CoverTile>
);

// Discographie : toutes les sorties publiées de l'artiste (gratuites ou payantes), avec leur type.
const Discography = ({ artistId }) => {
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('all');
  useEffect(() => { api.get(`/api/artists/${artistId}/releases`).then(({ data }) => setD(data)).catch(() => setD({ releases: [], appearances: [] })); }, [artistId]);
  if (!d || (!d.releases.length && !d.appearances.length)) return null;
  const counts = Object.fromEntries(TABS.map(([k]) => [k, k === 'all' ? d.releases.length : d.releases.filter((r) => r.kind === k).length]));
  const list = d.releases.filter((r) => tab === 'all' || r.kind === tab);
  return (
    <>
      {d.releases.length > 0 && (
        <section className="mt-8">
          <SectionTitle title="Discographie" />
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {TABS.filter(([k]) => counts[k] > 0).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-white text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>
                {label} <span className="opacity-60">{counts[k]}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{list.map((r) => <Card key={r.id} r={r} />)}</div>
        </section>
      )}
      {d.appearances.length > 0 && (
        <section className="mt-8">
          <SectionTitle title="Apparitions (featurings)" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{d.appearances.map((r) => <Card key={r.id} r={r} showArtist />)}</div>
        </section>
      )}
    </>
  );
};

export default Discography;
