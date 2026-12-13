import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Headphones, Mic2, Music } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Alert, AuthShell, Field, inputClass, SubmitButton } from '../components/AuthShell';

const roles = [
  { id: 'LISTENER', icon: Headphones, title: 'Auditeur', text: 'Écouter, aimer, suivre des artistes' },
  { id: 'ARTIST', icon: Mic2, title: 'Artiste', text: 'Publier ma musique et vendre mes projets' },
  { id: 'BEATMAKER', icon: Music, title: 'Beatmaker', text: 'Vendre mes beats avec licences' },
  { id: 'LABEL', icon: Building2, title: 'Label', text: 'Gérer mes artistes et suivre leurs résultats' },
];
const HOME = { ARTIST: '/artist-dashboard', LABEL: '/label-dashboard', BEATMAKER: '/beatmaker', LISTENER: '/dashboard' };

// Étape après une inscription avec Google ou Facebook : choisir le type de compte.
const ChooseType = () => {
  const navigate = useNavigate();
  const { setSessionToken, refreshUser } = useAuth();
  const [role, setRole] = useState('LISTENER');
  const [artistName, setArtistName] = useState('');
  const [country, setCountry] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/api/account/choose-type', { role, artistName, country });
      if (data.token) setSessionToken(data.token);
      await refreshUser();
      navigate(HOME[role] || '/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Impossible pour le moment. Réessaie.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Quel type de compte ?" subtitle="Choisis une seule fois. Tu pourras changer d’adresse ou de mot de passe dans Réglages.">
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          {roles.map((r) => (
            <button key={r.id} type="button" onClick={() => setRole(r.id)} aria-pressed={role === r.id}
              className={`rounded-2xl border p-3 text-left transition sm:p-4 ${role === r.id ? 'border-amber-500 bg-amber-500/10' : 'border-white/10 bg-white/[0.03] hover:border-white/25'}`}>
              <r.icon className={`h-6 w-6 ${role === r.id ? 'text-amber-400' : 'text-gray-400'}`} />
              <p className="mt-2 text-sm font-bold text-white">{r.title}</p>
              <p className="mt-0.5 text-xs leading-snug text-gray-400">{r.text}</p>
            </button>
          ))}
        </div>
        {role !== 'LISTENER' && (
          <Field label={role === 'LABEL' ? 'Nom du label' : role === 'BEATMAKER' ? 'Nom de beatmaker' : 'Nom d’artiste'}>
            <input required minLength={2} maxLength={100} value={artistName} onChange={(e) => setArtistName(e.target.value)} className={inputClass} placeholder={role === 'LABEL' ? 'Ex. : Sahel Records' : 'Ton nom de scène'} />
          </Field>
        )}
        {role === 'LABEL' && (
          <Field label="Pays du label">
            <input required maxLength={100} value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass} placeholder="Mauritanie, Sénégal, Mali…" />
          </Field>
        )}
        <SubmitButton loading={loading}>Continuer</SubmitButton>
      </form>
    </AuthShell>
  );
};

export default ChooseType;
