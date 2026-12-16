import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';

const ago = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

// Actualités du compte officiel : affichées seulement sur le profil de DANBE MUSIC.
const OfficialPosts = ({ labelId }) => {
  const [posts, setPosts] = useState([]);
  useEffect(() => {
    api.get('/api/official/posts').then(({ data }) => { if (Number(data.officialId) === Number(labelId)) setPosts(data.posts || []); }).catch(() => {});
  }, [labelId]);
  if (!posts.length) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-xl font-bold text-white">Actualités</h2>
      <div className="space-y-3">
        {posts.map((p) => (
          <article key={p.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <p className="text-[11px] uppercase tracking-wider text-gray-500">{ago(p.createdAt)}</p>
            <h3 className="mt-1 text-base font-bold text-white">{p.title}</h3>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-gray-300">{p.body}</p>
            {p.linkUrl && (p.linkUrl.startsWith('/')
              ? <Link to={p.linkUrl} className="mt-3 inline-block rounded-full bg-amber-500 px-4 py-1.5 text-sm font-bold text-black hover:bg-amber-400">{p.linkLabel || 'Voir'}</Link>
              : <a href={p.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block rounded-full bg-amber-500 px-4 py-1.5 text-sm font-bold text-black hover:bg-amber-400">{p.linkLabel || 'Voir'}</a>)}
          </article>
        ))}
      </div>
    </section>
  );
};

export default OfficialPosts;
