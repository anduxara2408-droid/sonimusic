import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Image, Save, Trash2 } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';

// Recadre l'image au centre en carré 512 px et la compresse en JPEG.
const cropToSquare = (file, size = 512) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new window.Image();
  img.onload = () => {
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (side < 96) { URL.revokeObjectURL(url); reject(new Error('Image trop petite (96 × 96 pixels minimum).')); return; }
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    URL.revokeObjectURL(url);
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), 'image/jpeg', 0.88);
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Ce fichier n’est pas une image lisible.')); };
  img.src = url;
});

const inputCls = 'w-full rounded-xl bg-white/[0.06] px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500';

const EditProfile = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [form, setForm] = useState({ name: '', bio: '', country: '' });
  const [pic, setPic] = useState('');
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (user) {
      setForm({ name: user.name || '', bio: user.bio || '', country: user.country || '' });
      setPic(user.profilePic || '');
    }
  }, [user]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setSuccess('');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setError('Choisis une image JPG, PNG ou WebP.'); return; }
    if (file.size > 15 * 1024 * 1024) { setError('Image trop lourde (15 Mo maximum avant recadrage).'); return; }
    setUploading(true);
    try {
      const blob = await cropToSquare(file);
      const { data } = await api.post('/api/users/avatar', blob, { headers: { 'Content-Type': 'image/jpeg' } });
      setPic(data.profilePic);
      await refreshUser();
      setSuccess('Photo de profil mise à jour.');
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Envoi de la photo impossible.');
    } finally {
      setUploading(false);
    }
  };

  const removePic = async () => {
    if (!window.confirm('Supprimer ta photo de profil ?')) return;
    try {
      await api.delete('/api/users/avatar');
      setPic('');
      await refreshUser();
    } catch {
      setError('Suppression impossible.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      await api.put('/api/users/profile', form);
      await refreshUser();
      setSuccess('Profil mis à jour.');
      setTimeout(() => navigate(user.role === 'ARTIST' ? `/artist/${user.id}` : user.role === 'LABEL' ? `/label/${user.id}` : `/user/${user.id}`), 1000);
    } catch (err) {
      setError(err.response?.data?.error || 'Erreur lors de la mise à jour du profil');
    } finally {
      setLoading(false);
    }
  };

  const displayName = user?.artistName || user?.name;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <div className="rounded-3xl border border-white/10 bg-[#121212] p-5 sm:p-8">
        <h1 className="mb-6 text-2xl font-black text-white">Modifier mon profil</h1>
        {error && <div className="mb-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-400">{error}</div>}
        {success && <div className="mb-4 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-400">{success}</div>}

        <div className="mb-6 flex flex-col items-center gap-4 sm:flex-row">
          <div className="relative">
            <Avatar key={pic} src={pic} name={displayName} size={112} className="ring-4 ring-amber-500/40" />
            {uploading && <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60"><div className="h-8 w-8 animate-spin rounded-full border-t-2 border-amber-400" /></div>}
          </div>
          <div className="text-center sm:text-left">
            <p className="font-semibold text-white">Photo de profil</p>
            <p className="text-xs text-gray-400">JPG, PNG ou WebP. L'image est recadrée en carré automatiquement.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">
                <Image className="h-4 w-4" /> {pic ? 'Changer la photo' : 'Ajouter une photo'}
              </button>
              {pic && <button type="button" onClick={removePic} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm text-gray-300 hover:bg-white/5"><Trash2 className="h-4 w-4" /> Supprimer</button>}
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} className="hidden" />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm text-gray-400">Nom complet
            <input value={form.name} onChange={set('name')} minLength={2} maxLength={100} className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm text-gray-400">Bio
            <textarea value={form.bio} onChange={set('bio')} rows={3} maxLength={1000} className={`${inputCls} mt-1 resize-none`} />
          </label>
          <label className="block text-sm text-gray-400">Pays
            <input value={form.country} onChange={set('country')} maxLength={100} className={`${inputCls} mt-1`} />
          </label>
          <div className="flex gap-3 pt-2">
            <button type="submit" disabled={loading} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 font-bold text-black hover:bg-amber-400 disabled:opacity-50">
              {loading ? '…' : <><Save className="h-4 w-4" /> Enregistrer</>}
            </button>
            <Link to={user?.role === 'ARTIST' ? `/artist/${user.id}` : `/user/${user?.id}`} className="rounded-xl border border-white/15 px-6 py-2.5 text-gray-300 hover:bg-white/5">Annuler</Link>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditProfile;
