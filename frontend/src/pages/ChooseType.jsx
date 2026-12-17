import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, Headphones, Mic2, Music } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { PASSWORD_HINT, passwordProblem } from '../lib/password';
import PasswordInput from '../components/PasswordInput';
import { Alert, AuthShell, Field, inputClass, SubmitButton } from '../components/AuthShell';
import CommunitySelect from '../components/CommunitySelect';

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
  const [sp] = useSearchParams();
  const onlyPassword = sp.get('etape') === 'mot-de-passe';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [role, setRole] = useState('LISTENER');
  const [artistName, setArtistName] = useState('');
  const [country, setCountry] = useState('');
  const [community, setCommunity] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== confirm) return setError('Les deux mots de passe ne sont pas identiques.');
    setLoading(true);
    try {
      const { data } = await api.post('/api/account/choose-type', { role: onlyPassword ? 'LISTENER' : role, artistName, country, password, community });
      if (data.token) setSessionToken(data.token);
      await refreshUser();
      navigate(HOME[data.user?.role || role] || '/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Impossible pour le moment. Réessaie.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title={onlyPassword ? 'Crée ton mot de passe' : 'Finalise ton compte'} subtitle={onlyPassword ? 'Ton compte vient de Google ou Facebook. Un mot de passe solide protège ton compte et tes revenus.' : 'Choisis ton type de compte (une seule fois) et crée un mot de passe solide pour protéger ton compte.'}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        {!onlyPassword && <div className="grid grid-cols-2 gap-2 sm:gap-3">
          {roles.map((r) => (
            <button key={r.id} type="button" onClick={() => setRole(r.id)} aria-pressed={role === r.id}
              className={`rounded-2xl border p-3 text-left transition sm:p-4 ${role === r.id ? 'border-amber-500 bg-amber-500/10' : 'border-white/10 bg-white/[0.03] hover:border-white/25'}`}>
              <r.icon className={`h-6 w-6 ${role === r.id ? 'text-amber-400' : 'text-gray-400'}`} />
              <p className="mt-2 text-sm font-bold text-white">{r.title}</p>
              <p className="mt-0.5 text-xs leading-snug text-gray-400">{r.text}</p>
            </button>
          ))}
        </div>}
        {!onlyPassword && role !== 'LISTENER' && (
          <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">Un compte artiste, beatmaker ou label s’ouvre après vérification : ton compte démarre en auditeur, puis tu envoies le lien de ta chaîne depuis ton espace.</p>
        )}
        {!onlyPassword && role !== 'LISTENER' && (
          <Field label={role === 'LABEL' ? 'Nom du label' : role === 'BEATMAKER' ? 'Nom de beatmaker' : 'Nom d’artiste'}>
            <input required minLength={2} maxLength={100} value={artistName} onChange={(e) => setArtistName(e.target.value)} className={inputClass} placeholder={role === 'LABEL' ? 'Ex. : Sahel Records' : 'Ton nom de scène'} />
          </Field>
        )}
        {!onlyPassword && (role === 'ARTIST' || role === 'BEATMAKER') && (
          <Field label="Ta communauté (facultatif)">
            <CommunitySelect value={community} onChange={setCommunity} className={inputClass} />
          </Field>
        )}
        {!onlyPassword && role === 'LABEL' && (
          <Field label="Pays du label">
            <input required maxLength={100} value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass} placeholder="Mauritanie, Sénégal, Mali…" />
          </Field>
        )}
        <Field label="Mot de passe" hint={PASSWORD_HINT}>
          <PasswordInput required minLength={10} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Répète le mot de passe">
          <PasswordInput required minLength={10} maxLength={72} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} />
        </Field>
        <SubmitButton loading={loading}>Continuer</SubmitButton>
      </form>
    </AuthShell>
  );
};

export default ChooseType;
