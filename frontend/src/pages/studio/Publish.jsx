import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, Check, CheckCircle, CheckCircle2, ChevronRight, Clock, CreditCard, Save, Disc3, FileWarning, Image, Loader, Music, Pause, Play, ShieldCheck, Trash2, Upload, X,
} from 'lucide-react';
import api, { API_URL } from '../../lib/api';
import { FeaturingPicker, LabelPicker } from '../../components/studio/PeoplePicker';
import { useAuth } from '../../context/AuthContext';
import { analyzeAudio, analyzeCover, describeAudioChecks, makePreview, sha256File } from '../../lib/mediaChecks';
import { AUDIO_ACCEPT, isAudioFile, prepareCover } from '../../lib/autoFix';
import NameList from '../../components/studio/NameList';
import { errorMessage, uploadFile } from '../../lib/upload';
import { artistNet, conversions, formatMRU, PAYOUT_MIN, useRates } from '../../lib/money';

import ThemePicker from '../../components/ThemePicker';
const GENRES = ['Afrobeat', 'Rap / Hip-hop', 'R&B / Soul', 'Mbalax', 'Pop', 'Reggae', 'Dancehall', 'Coupé-décalé', 'Zouk / Kompa', 'Gospel', 'Musique traditionnelle', 'Électro', 'Jazz', 'Rock', 'Instrumental / Beat', 'Autre'];
const LANGUAGES = ['Français', 'Anglais', 'Hassaniya', 'Arabe', 'Wolof', 'Pulaar', 'Soninké', 'Bambara', 'Instrumental', 'Autre'];
const KINDS = {
  SINGLE: { label: 'Single', hint: '1 à 3 titres', min: 1, max: 3 },
  EP: { label: 'EP', hint: '2 à 7 titres', min: 2, max: 7 },
  MIXTAPE: { label: 'Mixtape', hint: '3 à 40 titres', min: 3, max: 40 },
  ALBUM: { label: 'Album', hint: '6 à 30 titres', min: 6, max: 30 },
};
const BEAT_SOURCES = [
  { id: 'own', label: 'Je l’ai produit moi-même', hint: 'La production est 100 % à moi ou à mon équipe.' },
  { id: 'exclusive', label: 'Acheté en licence exclusive', hint: 'Le beatmaker m’a cédé l’exclusivité.' },
  { id: 'lease', label: 'Licence non exclusive (lease)', hint: 'Vérifie que ta licence autorise la vente.' },
  { id: 'free', label: 'Beat gratuit avec autorisation', hint: 'Le producteur autorise l’usage commercial par écrit.' },
];
const LABEL_ACCESS = [
  { id: 'CREDIT', title: 'Nom seulement', text: 'Le nom du label apparaît sur la sortie.' },
  { id: 'STATS', title: 'Nom + statistiques', text: 'Le label voit aussi les écoutes et les j’aime de cette sortie.' },
  { id: 'FULL', title: 'Nom + statistiques + ventes', text: 'Le label voit aussi les ventes et les revenus de cette sortie.' },
];
const DRAFT_KEY = 'sonimusic:lastDraft';
const isrcOk = (v) => !v || /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(String(v).toUpperCase().replace(/[-\s]/g, ''));
const trackComplete = (t) => Boolean(t.title.trim() && t.composer.trim() && t.producer.trim() && isrcOk(t.isrc));
const featText = (list) => (list || []).map((f) => f.name).join(', ');
const STEPS = ['Type', 'Audio', 'Pochette', 'Infos', 'Récapitulatif'];

const input = 'w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white placeholder-gray-500 outline-none transition focus:border-amber-500 focus:bg-white/[0.06]';
const label = 'mb-1.5 block text-sm font-medium text-gray-300';
const fmtTime = (s) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
const fmtSize = (b) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} Mo` : `${Math.round(b / 1024)} Ko`);
let uid = 0;

const Issues = ({ errors = [], warnings = [] }) => (
  (errors.length || warnings.length) ? (
    <ul className="mt-3 space-y-1.5 text-sm">
      {errors.map((e) => <li key={e} className="flex gap-2 text-red-300"><X className="mt-0.5 h-4 w-4 flex-shrink-0" />{e}</li>)}
      {warnings.map((w) => <li key={w} className="flex gap-2 text-amber-300"><AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />{w}</li>)}
    </ul>
  ) : null
);

const AUDIO_NOTICE = "Ce son n'est pas conforme aux normes du site. DANBE MUSIC le convertit automatiquement, tu n'as rien à faire. Patiente quelques instants et ne quitte pas la page.";
const COVER_NOTICE = "Cette image n'est pas conforme (format, taille ou forme). DANBE MUSIC l'ajuste automatiquement, tu n'as rien à faire. Patiente quelques instants.";
const Notice = ({ text }) => (
  <p className="mt-3 flex gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-200"><Loader className="mt-0.5 h-4 w-4 flex-shrink-0 animate-spin" />{text}</p>
);
const Converted = ({ text }) => (
  <p className="mt-3 flex gap-2 text-sm text-sky-200"><CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />{text}</p>
);

const FixTag = () => <span className="rounded-full bg-red-500/15 px-2.5 py-1 text-xs font-semibold text-red-300">À corriger</span>;

const StatusPill = ({ state }) => {
  const map = {
    analyzing: ['Analyse…', 'bg-white/10 text-gray-300'],
    converting: ['Conversion en cours…', 'bg-sky-500/15 text-sky-300'],
    uploading: ['Envoi…', 'bg-white/10 text-gray-300'],
    checking: ['Vérification…', 'bg-white/10 text-gray-300'],
    ok: ['Conforme', 'bg-emerald-500/15 text-emerald-300'],
    warn: ['À vérifier', 'bg-amber-500/15 text-amber-300'],
    error: ['Refusé', 'bg-red-500/15 text-red-300'],
  };
  const [text, cls] = map[state] || map.analyzing;
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{['analyzing', 'converting', 'uploading', 'checking'].includes(state) && <Loader className="h-3 w-3 animate-spin" />}{text}</span>;
};

const Dropzone = ({ accept, multiple, onFiles, children, disabled }) => {
  const ref = useRef(null);
  const [over, setOver] = useState(false);
  return (
    <div
      role="button" tabIndex={0}
      onClick={() => !disabled && ref.current?.click()}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !disabled) ref.current?.click(); }}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) onFiles([...e.dataTransfer.files]); }}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${over ? 'border-amber-500 bg-amber-500/5' : 'border-white/15 hover:border-white/30'} ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      <input ref={ref} type="file" accept={accept} multiple={multiple} className="hidden" onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
      {children}
    </div>
  );
};

const Publish = () => {
  const { user } = useAuth();
  const rates = useRates();
  const [params, setParams] = useSearchParams();
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState(null);
  const [kind, setKind] = useState('SINGLE');
  const [tracks, setTracks] = useState([]);
  const [cover, setCover] = useState(null);
  const [info, setInfo] = useState({
    title: '', primaryArtist: user?.artistName || user?.name || '', featuring: [], genre: '', language: 'Français', themes: [],
    label: null, labelAccess: 'STATS', downloadAt: '',
    releaseDate: new Date().toISOString().slice(0, 10), preorder: false, description: '', explicit: false, upc: '',
    previewSeconds: 30, price: '', beatSource: '', beatProducer: '', beatLicense: '',
  });
  const [proofs, setProofs] = useState([]);
  const [note, setNote] = useState('');
  const [decl, setDecl] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyText, setBusyText] = useState('');
  const [done, setDone] = useState(null);
  const [playing, setPlaying] = useState(null);
  const audioRef = useRef(null);
  const topRef = useRef(null);
  // Brouillon enregistré automatiquement.
  const [draft, setDraft] = useState(null); // { id, number }
  const [saveState, setSaveState] = useState('');
  const saveStateRef = useRef('');
  saveStateRef.current = saveState;
  const [drafts, setDrafts] = useState(null);
  const [resumed, setResumed] = useState(null);
  const [ownNames, setOwnNames] = useState([]); // noms que le label peut publier sans justificatif
  const [rejection, setRejection] = useState(null); // demande de correction après un refus
  const loadedRef = useRef(false);

  const setI = (k) => (e) => setInfo((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const updateTrack = (id, patch) => setTracks((ts) => ts.map((t) => (t.id === id ? { ...t, ...(typeof patch === 'function' ? patch(t) : patch) } : t)));

  // Parties à corriger demandées par l'équipe après un refus.
  const fixParts = rejection?.parts || {};
  const fixTrack = (i) => Boolean(fixParts.tracks?.includes(i + 1));
  const stepFix = (i) => Boolean(rejection) && ((i === 1 && (fixParts.tracks?.length > 0)) || (i === 2 && fixParts.cover) || (i === 3 && (fixParts.info || fixParts.proofs || fixParts.tracks?.length > 0)));

  // Avertit avant de quitter la page en cours de publication.
  // (Le brouillon est enregistré automatiquement ; on ne prévient que si un envoi ou une sauvegarde est en cours.)
  const uploading = tracks.some((t) => ['analyzing', 'converting', 'uploading', 'checking'].includes(t.state)) || ['uploading', 'checking', 'analyzing', 'converting'].includes(cover?.state);
  const unsaved = ['pending', 'saving', 'error'].includes(saveStateRef.current);
  useEffect(() => {
    const dirty = !done && (uploading || (tracks.length > 0 && unsaved));
    const h = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [tracks.length, done, uploading, unsaved]);

  useEffect(() => { topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [step]);
  useEffect(() => {
    if (user?.role !== 'LABEL') return;
    const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    api.get('/api/label/own-names').then(({ data }) => setOwnNames((data.names || []).map(norm).filter(Boolean))).catch(() => {});
  }, [user?.role]);

  // ---------- BROUILLONS ----------
  const serialize = useCallback(() => ({
    mode, kind, info, note, decl, rejection,
    tracks: tracks.map((t) => ({
      uploadId: t.uploadId || null, fileName: t.fileName || t.file?.name, fileSize: t.fileSize || t.file?.size, state: t.state,
      meta: t.meta, warnings: t.warnings, duration: t.duration, title: t.title, featuring: (t.featuring || []).map((f) => ({ id: f.id, name: f.name })), isrc: t.isrc, explicit: t.explicit,
      composer: t.composer, lyricist: t.lyricist, producer: t.producer, performers: t.performers,
      previewStart: t.previewStart, previewId: t.previewId, previewBuiltFrom: t.previewBuiltFrom,
    })).filter((t) => t.uploadId),
    cover: cover?.uploadId ? { uploadId: cover.uploadId, url: `${API_URL}/api/media/${cover.uploadId}`, width: cover.width, height: cover.height, warnings: cover.warnings, state: cover.state, fileName: cover.fileName || cover.file?.name, fileSize: cover.fileSize || cover.file?.size } : null,
    proofs: proofs.filter((p) => p.uploadId).map((p) => ({ uploadId: p.uploadId, fileName: p.fileName || p.file?.name, state: p.state })),
  }), [mode, kind, info, note, decl, rejection, tracks, cover, proofs]);

  const hydrate = (d, missing = []) => {
    const data = d.data || {};
    const gone = new Set(missing);
    setMode(data.mode || null);
    setKind(data.kind || 'SINGLE');
    setInfo((s) => ({ ...s, ...(data.info || {}), featuring: Array.isArray(data.info?.featuring) ? data.info.featuring : [] }));
    setNote(data.note || '');
    setDecl(data.decl || {});
    setRejection(data.rejection || null);
    setTracks((data.tracks || []).map((t) => ({
      ...t, id: ++uid, file: null, buffer: null, progress: 1, errors: gone.has(t.uploadId) ? ['Fichier expiré : retire ce titre et renvoie-le.'] : [],
      state: gone.has(t.uploadId) ? 'error' : t.state, uploadId: gone.has(t.uploadId) ? null : t.uploadId,
      featuring: Array.isArray(t.featuring) ? t.featuring : [], previewId: gone.has(t.previewId) ? null : t.previewId,
    })));
    setCover(data.cover && !gone.has(data.cover.uploadId) ? { ...data.cover, previewUrl: data.cover.url, errors: [], progress: 1 } : null);
    setProofs((data.proofs || []).filter((p) => !gone.has(p.uploadId)).map((p) => ({ ...p, id: ++uid })));
    setStep(Math.min(d.step || 0, 4));
    setDraft({ id: d.id, number: d.number });
    try { localStorage.setItem(DRAFT_KEY, String(d.id)); } catch { /* ignore */ }
  };

  const openDraft = async (id, auto = false) => {
    try {
      const { data } = await api.get(`/api/releases/drafts/${id}`);
      loadedRef.current = false;
      hydrate(data, data.missingUploads);
      setResumed({ number: data.number, auto });
      setTimeout(() => { loadedRef.current = true; }, 0);
      return true;
    } catch {
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      return false;
    }
  };

  // À l'ouverture : ?draft=ID (notification), sinon le dernier brouillon de cet appareil.
  useEffect(() => {
    (async () => {
      const fromUrl = Number(params.get('draft'));
      let last = null;
      try { last = Number(localStorage.getItem(DRAFT_KEY)); } catch { /* ignore */ }
      if (fromUrl) await openDraft(fromUrl, false);
      else if (last) await openDraft(last, true);
      loadedRef.current = true;
      api.get('/api/releases/drafts').then(({ data }) => setDrafts(data)).catch(() => setDrafts([]));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sauvegarde automatique 1,5 s après chaque changement (dès que le type est choisi).
  const saving = useRef(Promise.resolve());
  useEffect(() => {
    if (!loadedRef.current || done || !mode) return undefined;
    setSaveState('pending');
    const t = setTimeout(() => {
      saving.current = saving.current.then(async () => {
        setSaveState('saving');
        try {
          const { data } = await api.put(`/api/releases/drafts${draft?.id ? `/${draft.id}` : ''}`, { data: serialize(), step });
          if (!draft?.id || draft.id !== data.id) {
            setDraft({ id: data.id, number: data.number });
            try { localStorage.setItem(DRAFT_KEY, String(data.id)); } catch { /* ignore */ }
          }
          setSaveState('saved');
        } catch {
          setSaveState('error');
        }
      });
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialize, step, done]);

  const startOver = async () => {
    if (!window.confirm('Recommencer une nouvelle publication ? Ton brouillon reste disponible dans « Mes brouillons ».')) return;
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    if (params.get('draft')) { params.delete('draft'); setParams(params, { replace: true }); }
    window.location.reload();
  };
  const deleteDraft = async (id) => {
    if (!window.confirm('Supprimer ce brouillon ?')) return;
    await api.delete(`/api/releases/drafts/${id}`).catch(() => {});
    setDrafts((ds) => (ds || []).filter((d) => d.id !== id));
    if (draft?.id === id) {
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      window.location.reload();
    }
  };

  // ---------- AUDIO ----------
  const addAudio = async (files) => {
    setError('');
    const max = KINDS[kind].max;
    const accepted = files.filter(isAudioFile);
    if (accepted.length < files.length) setError('Certains fichiers ont été ignorés : ce ne sont pas des fichiers audio.');
    const room = max - tracks.length;
    if (room <= 0) { setError(`Un ${KINDS[kind].label} contient au maximum ${max} titres.`); return; }
    const list = accepted.slice(0, room).map((file) => ({
      id: ++uid, file, state: 'analyzing', progress: 0, errors: [], warnings: [], meta: null,
      title: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 120),
      featuring: [], isrc: '', explicit: false, composer: '', lyricist: '', producer: '', performers: '',
      previewStart: null, previewId: null, buffer: null, duration: null,
    }));
    setTracks((ts) => [...ts, ...list]);
    for (const t of list) {
      // eslint-disable-next-line no-await-in-loop
      await processTrack(t);
    }
  };

  const processTrack = async (t) => {
    try {
      let analysis = { duration: null, checks: {}, fingerprint: null, buffer: null };
      try { analysis = await analyzeAudio(t.file); } catch { /* le navigateur ne sait pas décoder : le serveur vérifiera */ }
      const local = describeAudioChecks(analysis.checks, analysis.duration);
      updateTrack(t.id, {
        duration: analysis.duration, buffer: analysis.buffer, warnings: local.warnings, errors: local.errors,
        previewStart: analysis.duration ? Math.round(Math.min(60, analysis.duration * 0.3)) : 0,
      });
      if (local.errors.length) { updateTrack(t.id, { state: 'error' }); return; }
      updateTrack(t.id, { state: 'uploading' });
      const sha = await sha256File(t.file).catch(() => null);
      const res = await uploadFile(t.file, 'audio', {
        sha256: sha, fingerprint: analysis.fingerprint, landmarks: analysis.landmarks, clientChecks: analysis.checks, buffer: analysis.buffer,
        onNotice: () => updateTrack(t.id, { state: 'converting', notice: AUDIO_NOTICE }),
        onProgress: (p) => updateTrack(t.id, { progress: p, state: p >= 1 ? 'checking' : 'uploading' }),
      });
      updateTrack(t.id, {
        uploadId: res.ok ? res.uploadId : null, meta: res.meta, errors: res.errors,
        warnings: [...new Set([...(res.warnings || [])])], state: !res.ok ? 'error' : res.warnings?.length ? 'warn' : 'ok',
        duration: res.meta?.duration || analysis.duration, notice: '', converted: Boolean(res.converted),
      });
    } catch (err) {
      updateTrack(t.id, { state: 'error', errors: [errorMessage(err, "L'envoi a échoué.")] });
    }
  };

  // Remplace seulement le fichier audio d'un titre : son nom, ses crédits et sa place sont conservés.
  const replaceAudio = async (id, files) => {
    const file = files?.[0];
    if (!file) return;
    if (!isAudioFile(file)) { setError("Ce fichier n'est pas un son."); return; }
    setError('');
    if (playing === id) { audioRef.current?.pause(); setPlaying(null); }
    updateTrack(id, {
      file, fileName: file.name, fileSize: file.size, uploadId: null, previewId: null, previewBuiltFrom: null, meta: null,
      errors: [], warnings: [], state: 'analyzing', progress: 0, buffer: null, duration: null, converted: false, notice: '',
    });
    await processTrack({ id, file });
  };

  const removeTrack = (id) => {
    if (playing === id) { audioRef.current?.pause(); setPlaying(null); }
    setTracks((ts) => ts.filter((t) => t.id !== id));
  };
  const move = (i, d) => setTracks((ts) => {
    const n = [...ts]; const j = i + d;
    if (j < 0 || j >= n.length) return ts;
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });

  const togglePlay = (t, from = 0) => {
    const a = audioRef.current;
    if (!a || !t.file) return;
    if (playing === t.id) { a.pause(); setPlaying(null); return; }
    if (a.dataset.src) URL.revokeObjectURL(a.dataset.src);
    const url = URL.createObjectURL(t.file);
    a.dataset.src = url; a.src = url; a.currentTime = from;
    a.play().then(() => setPlaying(t.id)).catch(() => setPlaying(null));
  };

  // ---------- POCHETTE ----------
  const addCover = async (files) => {
    const file = files[0];
    if (!file) return;
    setError('');
    const c = { file, state: 'analyzing', progress: 0, errors: [], warnings: [] };
    setCover(c);
    // Image non carrée, trop petite, WebP… : elle est mise aux normes automatiquement, sans rien demander.
    let ready = file;
    try { ready = await prepareCover(file, { onFix: () => setCover({ ...c, state: 'converting' }) }); } catch (err) {
      setCover({ ...c, state: 'error', errors: [errorMessage(err, "Cette image n'a pas pu être lue.")] });
      return;
    }
    const a = await analyzeCover(ready);
    const converted = ready !== file;
    setCover({ ...c, file: ready, ...a, converted, state: a.errors.length ? 'error' : 'uploading' });
    if (a.errors.length) return;
    try {
      const res = await uploadFile(ready, 'cover', {
        prepared: true, clientChecks: { blurry: a.blurry },
        onNotice: () => setCover((s) => (s ? { ...s, state: 'converting' } : s)),
        onProgress: (p) => setCover((s) => (s ? { ...s, progress: p, state: p >= 1 ? 'checking' : 'uploading' } : s)),
      });
      setCover((s) => ({
        ...s, converted: s?.converted || Boolean(res.converted), uploadId: res.ok ? res.uploadId : null, errors: res.errors, warnings: [...new Set([...(res.warnings || []), ...a.warnings])],
        state: !res.ok ? 'error' : (res.warnings?.length || a.warnings.length) ? 'warn' : 'ok',
      }));
    } catch (err) {
      setCover((s) => ({ ...s, state: 'error', errors: [errorMessage(err, "L'envoi a échoué.")] }));
    }
  };

  // ---------- JUSTIFICATIFS ----------
  const addProofs = async (files) => {
    setError('');
    const list = files.slice(0, Math.max(0, 6 - proofs.length)).map((file) => ({ id: ++uid, file, state: 'uploading', progress: 0 }));
    setProofs((p) => [...p, ...list]);
    for (const p of list) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const res = await uploadFile(p.file, 'proof', { onProgress: (v) => setProofs((ps) => ps.map((x) => (x.id === p.id ? { ...x, progress: v } : x))) });
        setProofs((ps) => ps.map((x) => (x.id === p.id ? { ...x, state: res.ok ? 'ok' : 'error', uploadId: res.ok ? res.uploadId : null, errors: res.errors } : x)));
      } catch (err) {
        setProofs((ps) => ps.map((x) => (x.id === p.id ? { ...x, state: 'error', errors: [errorMessage(err)] } : x)));
      }
    }
  };

  // ---------- VALIDATION PAR ÉTAPE ----------
  const audioReady = tracks.length >= KINDS[kind].min && tracks.length <= KINDS[kind].max && tracks.every((t) => t.uploadId && ['ok', 'warn'].includes(t.state));
  const coverReady = cover?.uploadId && ['ok', 'warn'].includes(cover.state);
  const infoErrors = useMemo(() => {
    const e = [];
    if (!info.title.trim()) e.push('Titre de la sortie');
    if (!info.primaryArtist.trim()) e.push("Nom d'artiste");
    if (!info.genre) e.push('Genre');
    tracks.forEach((t, i) => {
      if (!t.title.trim()) e.push(`Nom du titre ${i + 1}`);
      if (!t.composer.trim()) e.push(`Compositeur (titre ${i + 1})`);
      if (!t.producer.trim()) e.push(`Producteur (titre ${i + 1})`);
      if (t.isrc && !/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(t.isrc.toUpperCase().replace(/[-\s]/g, ''))) e.push(`ISRC invalide (titre ${i + 1})`);
    });
    if (info.upc && !/^\d{12,13}$/.test(info.upc.replace(/\s/g, ''))) e.push('UPC : 12 ou 13 chiffres');
    if (mode === 'SALE') {
      const p = Number(info.price);
      if (!Number.isInteger(p) || p < 10 || p > 100000) e.push('Prix (10 à 100 000 MRU)');
      if (!info.beatSource) e.push('Origine du beat');
      if (info.beatSource && info.beatSource !== 'own' && !info.beatProducer.trim()) e.push('Nom du beatmaker');
    }
    return e;
  }, [info, tracks, mode]);

  const declarations = mode === 'SALE'
    ? [
      ['rights', 'Je certifie détenir 100 % des droits sur ces enregistrements, ou disposer de toutes les autorisations écrites nécessaires, y compris l’accord de mon label ou de mon distributeur si j’en ai un.'],
      ['samples', 'Ces titres ne contiennent aucun sample, extrait ou reprise non autorisé.'],
      ['beat', 'La production (beat) est à moi ou ma licence autorise explicitement la vente. Je peux le prouver à la demande.'],
      ['accuracy', 'Les crédits et informations fournis sont exacts. Une fausse déclaration entraîne le retrait et un avertissement.'],
      ['commission', `J’accepte le partage des ventes : je reçois 60 % du prix de chaque vente confirmée, DANBE MUSIC conserve 40 %. Mes gains me sont versés manuellement par DANBE MUSIC à partir de ${PAYOUT_MIN} MRU.`],
      ['terms', 'J’accepte les conditions d’utilisation et la charte artistes.'],
    ]
    : [
      ['rights', 'Je certifie détenir les droits sur ces enregistrements, ou disposer des autorisations nécessaires, y compris l’accord de mon label ou de mon distributeur si j’en ai un.'],
      ['samples', 'Ces titres ne contiennent aucun sample, extrait ou reprise non autorisé.'],
      ['accuracy', 'Les crédits et informations fournis sont exacts. DANBE MUSIC peut retirer un titre signalé et donner un avertissement (3 avertissements = publication suspendue).'],
      ['terms', 'J’accepte les conditions d’utilisation et la charte artistes.'],
    ];
  const allDeclared = declarations.every(([k]) => decl[k]);
  const isLabelUser = user?.role === 'LABEL';
  const normName = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const labelOwnsArtist = !isLabelUser || !normName(info.primaryArtist) || ownNames.includes(normName(info.primaryArtist));
  const proofsNeeded = (mode === 'SALE' && info.beatSource && info.beatSource !== 'own') || (isLabelUser && !labelOwnsArtist);
  const proofsOk = proofs.every((p) => p.state !== 'uploading') && (!proofsNeeded || proofs.some((p) => p.state === 'ok'));
  const canPublish = audioReady && coverReady && infoErrors.length === 0 && allDeclared && proofsOk && !busy;

  const canNext = [Boolean(mode), audioReady, coverReady, infoErrors.length === 0][step] ?? true;

  // Extraits d'écoute pour la vente (générés dans le navigateur, puis envoyés).
  const buildPreviews = async () => {
    for (let i = 0; i < tracks.length; i += 1) {
      const t = tracks[i];
      if (info.previewSeconds === 0) continue;
      const builtKey = `${t.previewStart}:${info.previewSeconds}`;
      if (t.previewId && t.previewBuiltFrom === builtKey) continue;
      if (!t.buffer && !t.file) throw new Error(`Titre ${i + 1} : pour préparer l’extrait, retire ce titre à l’étape « Audio » et renvoie le fichier (brouillon repris sur un autre appareil ou après fermeture de la page).`);
      if (!t.buffer) throw new Error(`Titre ${i + 1} : fichier trop lourd pour préparer l’extrait dans le navigateur. Envoie une version MP3 320 kbit/s.`);
      setBusyText(`Préparation de l’extrait ${i + 1}/${tracks.length}…`);
      // eslint-disable-next-line no-await-in-loop
      const file = await makePreview(t.buffer, t.previewStart || 0, info.previewSeconds);
      // eslint-disable-next-line no-await-in-loop
      const res = await uploadFile(file, 'preview');
      if (!res.ok) throw new Error(res.errors?.[0] || 'Extrait refusé.');
      updateTrack(t.id, { previewId: res.uploadId, previewBuiltFrom: builtKey });
    }
  };

  const next = async () => {
    setError('');
    if (step === 3 && mode === 'SALE') {
      setBusy(true);
      try { await buildPreviews(); } catch (err) { setError(errorMessage(err, err.message)); setBusy(false); setBusyText(''); return; }
      setBusy(false); setBusyText('');
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const submit = async () => {
    if (!canPublish) return;
    setBusy(true); setError(''); setBusyText('Publication…');
    try {
      const { data } = await api.post('/api/releases', {
        mode, kind, ...info, preorder: mode === 'SALE' && info.preorder === true, label: undefined, labelId: info.label?.id || null, labelAccess: info.labelAccess,
        featuring: info.featuring.map((f) => ({ id: f.id, name: f.name })),
        downloadAt: mode === 'SALE' && info.downloadAt ? new Date(info.downloadAt).toISOString() : null, draftId: draft?.id,
        price: mode === 'SALE' ? Number(info.price) : undefined, previewSeconds: mode === 'SALE' ? info.previewSeconds : undefined, upc: info.upc.replace(/\s/g, ''),
        coverUploadId: cover.uploadId, noteToTeam: note,
        proofUploadIds: proofs.filter((p) => p.state === 'ok').map((p) => p.uploadId),
        declarations: Object.fromEntries(declarations.map(([k]) => [k, true])),
        tracks: tracks.map((t) => ({
          audioUploadId: t.uploadId, previewUploadId: mode === 'SALE' && info.previewSeconds === 0 ? undefined : t.previewId || undefined, title: t.title, featuring: t.featuring,
          isrc: t.isrc, explicit: t.explicit,
          credits: { composer: t.composer, lyricist: t.lyricist, producer: t.producer, performers: t.performers },
        })),
      }, { timeout: 60000 });
      audioRef.current?.pause();
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      setDone(data);
    } catch (err) {
      setError(errorMessage(err, 'La publication a échoué. Réessaie.'));
    } finally {
      setBusy(false); setBusyText('');
    }
  };

  // ---------- RENDU ----------
  if (done) {
    const live = done.status === 'PUBLISHED';
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <span className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ${live ? 'bg-emerald-500/15' : 'bg-amber-500/15'}`}>
          {live ? <CheckCircle className="h-10 w-10 text-emerald-400" /> : <ShieldCheck className="h-10 w-10 text-amber-400" />}
        </span>
        <h1 className="mt-6 text-3xl font-black text-white">{live ? 'C’est en ligne !' : 'Sortie envoyée'}</h1>
        <p className="mt-3 text-gray-300">
          {live
            ? 'Ta musique a passé les contrôles automatiques et est disponible pour tous.'
            : 'Notre équipe vérifie les droits, les crédits et la qualité. Tu recevras un e-mail avec la décision, en général sous 72 heures.'}
        </p>
        <p className="mt-4 text-sm text-gray-400">Référence : <span className="font-bold tracking-wider text-amber-400">{done.ref}</span></p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/artist-dashboard" className="rounded-xl bg-amber-500 px-6 py-3 text-sm font-bold text-black hover:bg-amber-400">Voir mon Espace artiste</Link>
          <button onClick={() => window.location.reload()} className="rounded-xl border border-white/15 px-6 py-3 text-sm font-semibold text-white hover:bg-white/5">Publier autre chose</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6" ref={topRef}>
      <audio ref={audioRef} onEnded={() => setPlaying(null)} className="hidden" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">Studio</p>
          <h1 className="mt-1 text-3xl font-black text-white">Publier de la musique</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {draft && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${saveState === 'error' ? 'bg-red-500/15 text-red-300' : 'bg-white/5 text-gray-300'}`}>
              {saveState === 'saving' || saveState === 'pending' ? <Loader className="h-3 w-3 animate-spin" /> : saveState === 'error' ? <AlertCircle className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
              Brouillon n°{draft.number} · {saveState === 'error' ? 'non enregistré, vérifie ta connexion' : saveState === 'saving' || saveState === 'pending' ? 'enregistrement…' : 'enregistré'}
            </span>
          )}
          {mode && <span className="rounded-full border border-white/10 px-3 py-1.5 text-xs font-semibold text-gray-300">{mode === 'SALE' ? 'À vendre' : 'Gratuit'} · {KINDS[kind].label}</span>}
        </div>
      </div>

      {resumed && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          <span className="flex items-center gap-2"><Save className="h-4 w-4" /> Brouillon n°{resumed.number} repris là où tu l’avais laissé.</span>
          <button type="button" onClick={startOver} className="font-semibold text-white underline-offset-2 hover:underline">Commencer une nouvelle publication</button>
        </div>
      )}
      {!draft && drafts?.length > 0 && step === 0 && (
        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-white"><Clock className="h-4 w-4 text-amber-400" /> Mes brouillons</p>
          <ul className="mt-2 divide-y divide-white/5">
            {drafts.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-2">
                {d.summary.coverUrl ? <img src={d.summary.coverUrl} alt="" className="h-10 w-10 rounded-lg object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/5"><Disc3 className="h-5 w-5 text-gray-500" /></span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-white">N°{d.number} · {d.title || 'Sans titre'}</span>
                  <span className="block text-xs text-gray-400">{d.summary.tracks} titre{d.summary.tracks > 1 ? 's' : ''} · étape {d.step + 1}/5 · modifié le {new Date(d.updatedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </span>
                <button type="button" onClick={() => openDraft(d.id)} className="rounded-full bg-amber-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-amber-400">Reprendre</button>
                <button type="button" onClick={() => deleteDraft(d.id)} className="rounded-lg p-1.5 text-gray-500 hover:text-red-400" aria-label="Supprimer le brouillon"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-gray-500">Les brouillons sont gardés 30 jours après la dernière modification.</p>
        </div>
      )}

      {/* Progression */}
      {rejection && (
        <div className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-4">
          <p className="flex items-center gap-2 font-bold text-red-200"><AlertCircle className="h-5 w-5 flex-shrink-0" />Ce projet a été refusé : corrige seulement ce qui est demandé</p>
          {rejection.reason && <p className="mt-2 whitespace-pre-line text-sm text-red-100">{rejection.reason}</p>}
          {(fixParts.cover || fixParts.info || fixParts.proofs || fixParts.tracks?.length > 0) && (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-white">
              <span className="font-semibold">À corriger :</span>
              {fixParts.cover && <span className="rounded-full bg-red-500/20 px-2.5 py-1 text-xs font-semibold text-red-200">La pochette</span>}
              {(fixParts.tracks || []).map((n) => <span key={n} className="rounded-full bg-red-500/20 px-2.5 py-1 text-xs font-semibold text-red-200">Le titre {n}</span>)}
              {fixParts.info && <span className="rounded-full bg-red-500/20 px-2.5 py-1 text-xs font-semibold text-red-200">Les informations</span>}
              {fixParts.proofs && <span className="rounded-full bg-red-500/20 px-2.5 py-1 text-xs font-semibold text-red-200">Les preuves de licence</span>}
            </p>
          )}
          <p className="mt-3 text-xs text-gray-300">Tout ce que tu avais envoyé est conservé. Change seulement la partie concernée, puis va au « Récapitulatif » et renvoie le projet.</p>
        </div>
      )}
      <ol className="mt-8 grid grid-cols-5 gap-2">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              disabled={i > step && !rejection}
              onClick={() => (i < step || rejection) && setStep(i)}
              className="w-full text-left disabled:cursor-default"
            >
              <span className={`block h-1.5 rounded-full ${stepFix(i) ? 'bg-red-400' : i <= step || rejection ? 'bg-amber-500' : 'bg-white/10'}`} />
              <span className={`mt-2 hidden text-xs font-semibold sm:block ${i === step ? 'text-white' : i < step ? 'text-amber-400' : 'text-gray-500'}`}>{i + 1}. {s}{stepFix(i) && <span className="ml-1 inline-block h-2 w-2 rounded-full bg-red-400" />}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs font-semibold text-gray-400 sm:hidden">Étape {step + 1} sur {STEPS.length} : {STEPS[step]}{stepFix(step) ? ' · à corriger' : ''}</p>

      <div className="mt-6 rounded-3xl border border-white/10 bg-[#121212] p-5 sm:p-8">
        {/* ÉTAPE 1 : TYPE */}
        {step === 0 && (
          <div>
            <h2 className="text-xl font-bold text-white">Comment veux-tu diffuser ce projet ?</h2>
            <p className="mt-1 text-sm text-gray-400">Le formulaire s’adapte à ton choix. Tout est enregistré automatiquement : tu peux quitter la page et reprendre plus tard.</p>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { id: 'FREE', icon: Music, title: 'Gratuit', text: 'Écoute libre pour tous. En ligne dès que les contrôles automatiques sont validés.' },
                { id: 'SALE', icon: CreditCard, title: 'À vendre', text: 'Les auditeurs écoutent un court extrait que tu choisis (ou rien du tout), puis achètent. Vérification complète par l’équipe.' },
              ].map((m) => (
                <button key={m.id} type="button" onClick={() => setMode(m.id)} aria-pressed={mode === m.id}
                  className={`rounded-2xl border p-5 text-left transition ${mode === m.id ? 'border-amber-500 bg-amber-500/10' : 'border-white/10 bg-white/[0.03] hover:border-white/25'}`}>
                  <div className="flex items-center justify-between">
                    <m.icon className={`h-7 w-7 ${mode === m.id ? 'text-amber-400' : 'text-gray-400'}`} />
                    {mode === m.id && <Check className="h-5 w-5 text-amber-400" />}
                  </div>
                  <p className="mt-3 text-lg font-bold text-white">{m.title}</p>
                  <p className="mt-1 text-sm text-gray-400">{m.text}</p>
                </button>
              ))}
            </div>
            <h3 className="mt-8 text-sm font-semibold text-gray-300">Format</h3>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Object.entries(KINDS).map(([id, k]) => (
                <button key={id} type="button" onClick={() => setKind(id)} aria-pressed={kind === id}
                  className={`rounded-2xl border p-4 text-left transition ${kind === id ? 'border-amber-500 bg-amber-500/10' : 'border-white/10 bg-white/[0.03] hover:border-white/25'}`}>
                  <Disc3 className={`h-5 w-5 ${kind === id ? 'text-amber-400' : 'text-gray-500'}`} />
                  <p className="mt-2 font-bold text-white">{k.label}</p>
                  <p className="text-xs text-gray-400">{k.hint}</p>
                </button>
              ))}
            </div>
            {mode === 'SALE' && (
              <div className="mt-6 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-100">
                Pour vendre, prépare : les noms du compositeur et du producteur de chaque titre, et si le beat n’est pas de toi, une preuve de licence (contrat, reçu ou capture d’écran).
              </div>
            )}
          </div>
        )}

        {/* ÉTAPE 2 : AUDIO */}
        {step === 1 && (
          <div>
            <h2 className="text-xl font-bold text-white">Fichiers audio</h2>
            <p className="mt-1 text-sm text-gray-400">Envoie ton son tel quel : MP3, WAV, FLAC, mais aussi M4A ou un son reçu sur WhatsApp. DANBE MUSIC le met aux normes automatiquement.</p>
            <div className="mt-5">
              <Dropzone accept={AUDIO_ACCEPT} multiple={kind !== 'SINGLE' || tracks.length === 0} onFiles={addAudio} disabled={tracks.length >= KINDS[kind].max}>
                <Upload className="h-8 w-8 text-amber-400" />
                <p className="mt-3 font-semibold text-white">Glisse tes fichiers ici ou clique pour choisir</p>
                <p className="mt-1 text-xs text-gray-500">{tracks.length}/{KINDS[kind].max} titres · minimum {KINDS[kind].min}</p>
              </Dropzone>
            </div>
            {mode === 'SALE' && (
              <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="font-semibold text-white">Écoute gratuite avant l’achat</p>
                <p className="mt-1 text-xs text-gray-400">C’est toi qui décides combien de temps les auditeurs peuvent écouter chaque titre. Le reste du titre n’est jamais accessible sans achat.</p>
                <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Durée de l’extrait">
                  {[[0, 'Aucune écoute'], [10, '10 secondes'], [20, '20 secondes'], [30, '30 secondes'], [60, '1 minute']].map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={info.previewSeconds === v} onClick={() => setInfo((s) => ({ ...s, previewSeconds: v }))}
                      className={`rounded-full px-4 py-2 text-sm font-semibold transition ${info.previewSeconds === v ? 'bg-amber-500 text-black' : 'bg-white/10 text-gray-200 hover:bg-white/15'}`}>{l}</button>
                  ))}
                </div>
                {info.previewSeconds === 0 && <p className="mt-2 text-xs text-amber-300">Sans extrait, les auditeurs ne peuvent pas écouter avant d’acheter. Ils verront seulement la pochette, le titre et le prix.</p>}
              </div>
            )}
            <ul className="mt-5 space-y-3">
              {tracks.map((t, i) => (
                <li key={t.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex flex-col">
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-0.5 text-gray-500 hover:text-white disabled:opacity-20" aria-label="Monter"><ChevronRight className="h-4 w-4 -rotate-90" /></button>
                      <span className="text-center text-xs font-bold text-gray-500">{i + 1}</span>
                      <button type="button" onClick={() => move(i, 1)} disabled={i === tracks.length - 1} className="rounded p-0.5 text-gray-500 hover:text-white disabled:opacity-20" aria-label="Descendre"><ChevronRight className="h-4 w-4 rotate-90" /></button>
                    </div>
                    <button type="button" onClick={() => togglePlay(t)} disabled={!t.file} title={!t.file ? 'Écoute indisponible pour un titre repris d’un brouillon' : undefined} className="flex h-11 disabled:opacity-30 w-11 flex-shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-amber-500 hover:text-black" aria-label="Écouter">
                      {playing === t.id ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-semibold text-white">{t.fileName || t.file?.name}</p>
                        <StatusPill state={t.state} />
                        {fixTrack(i) && <FixTag />}
                      </div>
                      <p className="mt-0.5 text-xs text-gray-400">
                        {(t.fileSize || t.file?.size) ? `${fmtSize(t.fileSize || t.file.size)} · ` : ''}{fmtTime(t.duration)}
                        {t.meta && ` · ${t.meta.format?.toUpperCase()} · ${(t.meta.sampleRate / 1000).toString().replace('.', ',')} kHz${t.meta.bitsPerSample ? ` · ${t.meta.bitsPerSample} bits` : ''}${t.meta.bitrate && t.meta.format === 'mp3' ? ` · ${t.meta.bitrate} kbit/s` : ''}`}
                      </p>
                      {['uploading', 'checking'].includes(t.state) && (
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-amber-500 transition-all" style={{ width: `${Math.round(t.progress * 100)}%` }} /></div>
                      )}
                      {t.state === 'converting' && <Notice text={t.notice || AUDIO_NOTICE} />}
                      {t.converted && t.state !== 'converting' && <Converted text="Ce son a été converti automatiquement pour respecter les normes du site." />}
                      <Issues errors={t.errors} warnings={t.warnings} />
                      {mode === 'SALE' && info.previewSeconds > 0 && t.duration > 0 && ['ok', 'warn'].includes(t.state) && (
                        <div className="mt-4 rounded-xl bg-black/30 p-3">
                          <p className="text-xs font-semibold text-gray-300">Passage écouté gratuitement ({info.previewSeconds} s) : début à {fmtTime(t.previewStart)}</p>
                          {t.buffer ? (
                            <div className="mt-2 flex items-center gap-3">
                              <input type="range" min={0} max={Math.max(0, Math.floor(t.duration - info.previewSeconds))} value={t.previewStart || 0}
                                onChange={(e) => updateTrack(t.id, { previewStart: Number(e.target.value) })} className="player-range flex-1" aria-label="Début de l'extrait" />
                              <button type="button" onClick={() => togglePlay(t, t.previewStart || 0)} className="text-xs font-semibold text-amber-400 hover:underline">Tester</button>
                            </div>
                          ) : <p className="mt-1 text-xs text-amber-300">Fichier trop lourd pour préparer l’extrait ici : envoie plutôt une version MP3 320 kbit/s de ce titre.</p>}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-shrink-0 flex-col items-end gap-1">
                      <label className="cursor-pointer rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-white/5">
                        Remplacer le son
                        <input type="file" accept={AUDIO_ACCEPT} className="hidden" onChange={(e) => { replaceAudio(t.id, [...e.target.files]); e.target.value = ''; }} />
                      </label>
                      <button type="button" onClick={() => removeTrack(t.id)} className="rounded-lg p-2 text-gray-500 hover:bg-white/5 hover:text-red-400" aria-label="Retirer"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {tracks.some((t) => t.state === 'error') && <p className="mt-4 text-sm text-red-300">Certains fichiers n’ont pas pu être mis aux normes. Retire-les, puis renvoie-les.</p>}
          </div>
        )}

        {/* ÉTAPE 3 : POCHETTE */}
        {step === 2 && (
          <div>
            <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold text-white">Pochette {rejection && fixParts.cover && <FixTag />}</h2>
            <p className="mt-1 text-sm text-gray-400">Envoie ton image comme elle est : si elle n’est pas carrée, trop petite ou dans un autre format, DANBE MUSIC l’ajuste automatiquement, sans la couper. Idéal : 3000 × 3000 px. Pas de texte flou, de logo de marque, de lien web, de numéro de téléphone ni de contenu choquant.</p>
            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-[240px_1fr]">
              <div className="aspect-square overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                {cover?.previewUrl ? <img src={cover.previewUrl} alt="Aperçu de la pochette" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center"><Image className="h-12 w-12 text-gray-600" /></div>}
              </div>
              <div>
                <Dropzone accept="image/*" onFiles={addCover}>
                  <Upload className="h-7 w-7 text-amber-400" />
                  <p className="mt-2 font-semibold text-white">{cover ? 'Remplacer la pochette' : 'Choisir une image'}</p>
                </Dropzone>
                {cover && (
                  <div className="mt-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill state={cover.state} />
                      {cover.width && <span className="text-xs text-gray-400">{cover.width} × {cover.height} px{(cover.fileSize || cover.file?.size) ? ` · ${fmtSize(cover.fileSize || cover.file.size)}` : ''}</span>}
                    </div>
                    {['uploading', 'checking'].includes(cover.state) && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-amber-500" style={{ width: `${Math.round(cover.progress * 100)}%` }} /></div>}
                    {cover.state === 'converting' && <Notice text={COVER_NOTICE} />}
                    {cover.converted && cover.state !== 'converting' && <Converted text="Cette image a été ajustée automatiquement (format carré, taille minimale)." />}
                    <Issues errors={cover.errors} warnings={cover.warnings} />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ÉTAPE 4 : INFOS */}
        {step === 3 && (
          <div className="space-y-8">
            <section>
              <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold text-white">Informations de la sortie {rejection && fixParts.info && <FixTag />}</h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2"><label className={label} htmlFor="r-title">Titre de la sortie</label><input id="r-title" className={input} maxLength={120} value={info.title} onChange={setI('title')} placeholder={kind === 'SINGLE' ? 'Souvent le nom du titre principal' : 'Nom du projet'} />
                  <p className="mt-1 text-xs text-gray-500">{kind === 'SINGLE' ? 'Pour un single, c’est le nom du titre.' : 'C’est le nom du projet entier (de l’EP, de l’album ou de la mixtape), pas le nom d’un titre. Les noms des titres se remplissent plus bas.'}</p></div>
                <div><label className={label} htmlFor="r-artist">Artiste principal</label><input id="r-artist" className={input} maxLength={100} value={info.primaryArtist} onChange={setI('primaryArtist')} />
                  <p className="mt-1 text-xs text-gray-500">L’artiste à qui appartient le projet.</p>
                  {isLabelUser && !labelOwnsArtist && <p className="mt-1 text-xs text-amber-300">Cet artiste n’est pas dans ton label : un justificatif sera demandé à la fin.</p>}</div>
                <div className="sm:col-span-2"><label className={label} htmlFor="r-feat">Featuring (facultatif, jusqu’à 10 artistes)</label><FeaturingPicker id="r-feat" value={info.featuring} selfId={user?.id} onChange={(v) => setInfo((s) => ({ ...s, featuring: v }))} />
                  <p className="mt-1 text-xs text-gray-500">{tracks.length > 1 ? 'Ici, mets seulement les artistes invités sur le projet en général (par exemple ceux qu’on veut afficher sur la pochette). Le featuring de chaque titre se met plus bas, titre par titre : ne répète pas tout ici.' : 'Les artistes invités sur ce titre. Tu peux aussi les indiquer plus bas, dans les crédits du titre.'}</p></div>
                <div><label className={label} htmlFor="r-genre">Genre <span className="text-amber-400">*</span></label>
                  <select id="r-genre" className={input} value={info.genre} onChange={setI('genre')}><option value="">Choisir…</option>{GENRES.map((g) => <option key={g}>{g}</option>)}</select></div>
                <div><label className={label} htmlFor="r-lang">Langue principale</label>
                  <select id="r-lang" className={input} value={info.language} onChange={setI('language')}>{LANGUAGES.map((g) => <option key={g}>{g}</option>)}</select></div>
                <div className="sm:col-span-2"><span className={label}>Thèmes des paroles <span className="text-xs font-normal text-gray-500">(3 au plus, facultatif)</span></span>
                  <ThemePicker value={info.themes} onChange={(themes) => setInfo((s) => ({ ...s, themes }))} />
                  <p className="mt-1 text-xs text-gray-500">Cela aide les auditeurs à te trouver, par exemple « chansons d’amour en soninké ».</p></div>
                <div><label className={label} htmlFor="r-date">Date de sortie</label><input id="r-date" type="date" className={input} value={info.releaseDate} min={info.preorder ? new Date(Date.now() + 86400000).toISOString().slice(0, 10) : undefined} max={info.preorder ? new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10) : undefined} onChange={setI('releaseDate')} /></div>
                {mode === 'SALE' && (
                  <label className="flex items-start gap-3 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-sm text-gray-200 sm:col-span-2">
                    <input type="checkbox" checked={info.preorder} onChange={(e) => setInfo((s) => ({ ...s, preorder: e.target.checked, releaseDate: e.target.checked && s.releaseDate <= new Date().toISOString().slice(0, 10) ? new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10) : s.releaseDate }))} className="mt-0.5 h-4 w-4 accent-amber-500" />
                    <span><b className="text-white">Ouvrir la précommande</b><br /><span className="text-xs text-gray-400">Les fans achètent dès la validation, et les titres sortent à la date choisie (dans 60 jours maximum). Ton argent est ajouté à ton solde le jour de la sortie. Si tu annules la sortie, les fans sont remboursés.</span></span>
                  </label>
                )}
                <div><label className={label} htmlFor="r-upc">Code UPC/EAN (facultatif)</label><input id="r-upc" inputMode="numeric" className={input} maxLength={14} value={info.upc} onChange={setI('upc')} placeholder="Si tu en as déjà un" /></div>
                <div className="sm:col-span-2"><label className={label} htmlFor="r-desc">Description (facultatif)</label><textarea id="r-desc" rows={3} className={`${input} resize-y`} maxLength={2000} value={info.description} onChange={setI('description')} placeholder="L’histoire du projet, les remerciements…" /></div>
                <label className="flex items-center gap-3 text-sm text-gray-300 sm:col-span-2"><input type="checkbox" checked={info.explicit} onChange={setI('explicit')} className="h-4 w-4 accent-amber-500" />Contenu explicite (langage cru, violence…)</label>
              </div>
              <p className="mt-3 text-xs text-gray-500">Pas de code UPC ? Ce n’est pas obligatoire : DANBE MUSIC attribue une référence interne à chaque sortie.</p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
              <h3 className="text-lg font-bold text-white">Label (facultatif)</h3>
              <p className="mt-1 text-sm text-gray-400">Si tu es signé, choisis ton label. Il reçoit une notification et un e-mail, et doit confirmer pour que son nom apparaisse sur la sortie.</p>
              <div className="mt-3"><LabelPicker id="r-label" value={info.label} onChange={(v) => setInfo((s) => ({ ...s, label: v }))} /></div>
              {info.label?.id && (
                <div className="mt-4">
                  <p className={label}>Ce que le label peut voir (modifiable plus tard)</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {LABEL_ACCESS.map((a) => (
                      <button key={a.id} type="button" onClick={() => setInfo((s) => ({ ...s, labelAccess: a.id }))} aria-pressed={info.labelAccess === a.id}
                        className={`rounded-xl border p-3 text-left transition ${info.labelAccess === a.id ? 'border-amber-500 bg-amber-500/10' : 'border-white/10 hover:border-white/25'}`}>
                        <p className="text-sm font-semibold text-white">{a.title}</p><p className="mt-0.5 text-xs text-gray-400">{a.text}</p>
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-gray-500">Le label ne peut jamais modifier, retirer ta musique ni toucher à tes gains.</p>
                </div>
              )}
            </section>

            {mode === 'SALE' && (
              <section className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.04] p-5">
                <h3 className="text-lg font-bold text-white">Vente et droits</h3>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div><label className={label} htmlFor="r-price">Prix {kind === 'SINGLE' ? 'du single' : 'du projet'} (MRU, ouguiyas)</label><input id="r-price" inputMode="numeric" className={input} value={info.price} onChange={(e) => setInfo((s) => ({ ...s, price: e.target.value.replace(/\D/g, '').slice(0, 6) }))} placeholder={kind === 'SINGLE' ? 'Ex. 50' : 'Ex. 200'} />
                    {Number(info.price) >= 10 && (
                      <p className="mt-1 text-xs text-gray-400">
                        ≈ {conversions(info.price, rates).join(' · ')}<br />
                        Tu reçois environ <b className="text-amber-300">{formatMRU(artistNet(info.price))}</b> par vente (60 % du prix).
                      </p>
                    )}</div>
                  <div><label className={label} htmlFor="r-dl">Téléchargement possible à partir du (facultatif)</label>
                    <input id="r-dl" type="datetime-local" className={input} value={info.downloadAt} min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)} onChange={setI('downloadAt')} />
                    <p className="mt-1 text-xs text-gray-400">Avant cette date, les acheteurs peuvent seulement écouter sur DANBE MUSIC, sans télécharger. Pratique si tu vends le projet avant sa sortie sur YouTube.</p></div>
                </div>
                <p className={`${label} mt-5`}>Origine de la production (beat)</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {BEAT_SOURCES.map((b) => (
                    <button key={b.id} type="button" onClick={() => setInfo((s) => ({ ...s, beatSource: b.id }))} aria-pressed={info.beatSource === b.id}
                      className={`rounded-xl border p-3 text-left transition ${info.beatSource === b.id ? 'border-amber-500 bg-amber-500/10' : 'border-white/10 hover:border-white/25'}`}>
                      <p className="text-sm font-semibold text-white">{b.label}</p><p className="mt-0.5 text-xs text-gray-400">{b.hint}</p>
                    </button>
                  ))}
                </div>
                {info.beatSource && info.beatSource !== 'own' && (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div><label className={label} htmlFor="r-bp">Beatmaker / producteur</label><input id="r-bp" className={input} maxLength={120} value={info.beatProducer} onChange={setI('beatProducer')} /></div>
                    <div><label className={label} htmlFor="r-bl">Détails de la licence</label><input id="r-bl" className={input} maxLength={500} value={info.beatLicense} onChange={setI('beatLicense')} placeholder="Plateforme, date, type de licence" /></div>
                    <p className="text-xs text-amber-200 sm:col-span-2">Tu devras joindre la preuve de licence à l’étape suivante.</p>
                  </div>
                )}
              </section>
            )}

            <section>
              <h3 className="text-lg font-bold text-white">{tracks.length > 1 ? 'Informations de chaque titre' : 'Titres et crédits'}</h3>
              {tracks.length > 1 && (
                <p className="mt-1 text-sm text-gray-400">
                  Remplis les informations du titre 1, puis du titre 2, et ainsi de suite. Le nom, le compositeur et le producteur sont obligatoires pour chaque titre. La pochette est commune à tout le projet. Le featuring se met ici, sur le titre où l’artiste invité chante.
                </p>
              )}
              {tracks.length > 1 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {tracks.map((t, i) => {
                    const complete = trackComplete(t);
                    return (
                      <a key={t.id} href={`#titre-${t.id}`} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${complete ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-amber-500/40 bg-amber-500/10 text-amber-200'}`}>
                        {complete ? <Check className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}Titre {i + 1}
                      </a>
                    );
                  })}
                </div>
              )}
              <div className="mt-4 space-y-4">
                {tracks.map((t, i) => (
                  <details key={t.id} id={`titre-${t.id}`} open={tracks.length <= 7 || i === 0} className="group scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.02]">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4">
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-amber-500 text-sm font-black text-black">{i + 1}</span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-white">{t.title || 'Sans titre'}</span>
                          <span className="block text-xs text-gray-400">Titre {i + 1} sur {tracks.length}</span>
                        </span>
                      </span>
                      <span className="flex flex-shrink-0 items-center gap-2">
                        {fixTrack(i) && <FixTag />}
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${trackComplete(t) ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>{trackComplete(t) ? 'Complet' : 'À compléter'}</span>
                        <ChevronRight className="h-4 w-4 text-gray-500 transition group-open:rotate-90" />
                      </span>
                    </summary>
                    <div className="grid grid-cols-1 gap-4 border-t border-white/5 p-4 sm:grid-cols-2">
                      <div><label className={label}>Nom du titre</label><input className={input} maxLength={120} value={t.title} onChange={(e) => updateTrack(t.id, { title: e.target.value })} /></div>
                      <div className="sm:col-span-2"><label className={label}>Featuring sur ce titre</label><FeaturingPicker value={t.featuring} selfId={user?.id} onChange={(v) => updateTrack(t.id, { featuring: v })} /></div>
                      <div><label className={label}>Compositeur(s) *</label><NameList inputClass={input} value={t.composer} onChange={(v) => updateTrack(t.id, { composer: v })} placeholder="Nom réel ou de scène" /></div>
                      <div><label className={label}>Auteur(s) des paroles</label><NameList inputClass={input} value={t.lyricist} onChange={(v) => updateTrack(t.id, { lyricist: v })} placeholder="Nom réel ou de scène" /></div>
                      <div><label className={label}>Producteur / beatmaker *</label><NameList inputClass={input} value={t.producer} onChange={(v) => updateTrack(t.id, { producer: v })} placeholder="Nom du beatmaker" /></div>
                      <div><label className={label}>Code ISRC (facultatif)</label><input className={input} maxLength={15} value={t.isrc} onChange={(e) => updateTrack(t.id, { isrc: e.target.value.toUpperCase() })} placeholder="FR-XXX-26-00001" /></div>
                      <div className="sm:col-span-2"><label className={label}>Interprète(s) (facultatif)</label><NameList inputClass={input} value={t.performers} onChange={(v) => updateTrack(t.id, { performers: v })} placeholder="Qui chante sur ce titre" /></div>
                      <label className="flex items-center gap-3 text-sm text-gray-300"><input type="checkbox" checked={t.explicit || info.explicit} disabled={info.explicit} onChange={(e) => updateTrack(t.id, { explicit: e.target.checked })} className="h-4 w-4 accent-amber-500" />Titre explicite</label>
                    </div>
                  </details>
                ))}
              </div>
            </section>
            {infoErrors.length > 0 && <p className="text-sm text-gray-400">À compléter : {infoErrors.slice(0, 6).join(', ')}{infoErrors.length > 6 ? '…' : ''}</p>}
          </div>
        )}

        {/* ÉTAPE 5 : RÉCAPITULATIF */}
        {step === 4 && (
          <div className="space-y-8">
            <section className="flex flex-col gap-5 sm:flex-row">
              {cover?.previewUrl && <img src={cover.previewUrl} alt="" className="h-40 w-40 flex-shrink-0 rounded-2xl object-cover" />}
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">{KINDS[kind].label} · {mode === 'SALE' ? `À vendre · ${formatMRU(info.price)}` : 'Gratuit'}</p>
                <h2 className="mt-1 text-2xl font-black text-white">{info.title}</h2>
                <p className="text-gray-300">{info.primaryArtist}{info.featuring.length > 0 && ` feat. ${featText(info.featuring)}`}</p>
                {info.label?.id && <p className="text-sm text-gray-400">Label : {info.label.name} ({LABEL_ACCESS.find((a) => a.id === info.labelAccess)?.title.toLowerCase()}, à confirmer par le label)</p>}
                {mode === 'SALE' && info.downloadAt && <p className="text-sm text-gray-400">Téléchargement à partir du {new Date(info.downloadAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}</p>}
                <p className="mt-1 text-sm text-gray-400">{info.genre} · {info.language} · sortie le {new Date(info.releaseDate).toLocaleDateString('fr-FR')}{info.explicit ? ' · Explicite' : ''}</p>
                <ol className="mt-3 space-y-1 text-sm text-gray-300">
                  {tracks.map((t, i) => <li key={t.id} className="flex justify-between gap-4"><span className="truncate">{i + 1}. {t.title}</span><span className="text-gray-500">{fmtTime(t.duration)}</span></li>)}
                </ol>
              </div>
            </section>

            {(tracks.some((t) => t.warnings?.length) || cover?.warnings?.length) && (
              <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
                <p className="flex items-center gap-2 font-semibold text-amber-200"><FileWarning className="h-4 w-4" />Points d’attention</p>
                <ul className="mt-2 space-y-1 text-sm text-amber-100/90">
                  {tracks.flatMap((t, i) => (t.warnings || []).map((w) => <li key={`${t.id}${w}`}>Titre {i + 1} : {w}</li>))}
                  {(cover?.warnings || []).map((w) => <li key={w}>Pochette : {w}</li>)}
                </ul>
                <p className="mt-2 text-xs text-amber-100/70">Tu peux publier quand même ; certains points peuvent entraîner une vérification manuelle.</p>
              </section>
            )}

            <section>
              <h3 className="text-lg font-bold text-white">Message à l’équipe {mode === 'SALE' ? '' : '(facultatif)'}</h3>
              <p className="mt-1 text-sm text-gray-400">Explique ce qui peut aider à vérifier tes droits : contexte, contrats, liens vers tes autres plateformes…</p>
              <textarea rows={4} className={`${input} mt-3 resize-y`} maxLength={3000} value={note} onChange={(e) => setNote(e.target.value)} />
              <h4 className="mt-5 text-sm font-semibold text-gray-300">Justificatifs {rejection && fixParts.proofs && <FixTag />} {proofsNeeded ? <span className="text-amber-400">({isLabelUser && !labelOwnsArtist ? 'obligatoires' : 'preuve de licence obligatoire'})</span> : '(facultatif)'}</h4>
              {isLabelUser && !labelOwnsArtist && (
                <p className="mt-1 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-200">
                  L’artiste « {info.primaryArtist} » n’est pas rattaché à ton label. Ajoute un justificatif de ton droit de distribuer ses titres : contrat signé, accord écrit ou message de l’artiste. Le plus simple est de l’inviter depuis ton <Link to="/label-dashboard" className="underline">espace label</Link>.
                </p>
              )}
              <p className="mt-1 text-xs text-gray-500">Captures d’écran, contrats ou reçus : JPG, PNG, WEBP ou PDF, 10 Mo maximum, 6 fichiers. Visibles uniquement par l’équipe.</p>
              <div className="mt-3">
                <Dropzone accept="image/jpeg,image/png,image/webp,application/pdf" multiple onFiles={addProofs} disabled={proofs.length >= 6}>
                  <Upload className="h-6 w-6 text-amber-400" /><p className="mt-2 text-sm font-semibold text-white">Ajouter des justificatifs</p>
                </Dropzone>
              </div>
              {proofs.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {proofs.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2 text-sm">
                      <span className="truncate text-gray-200">{p.fileName || p.file?.name}</span>
                      <span className="flex items-center gap-2">
                        {p.state === 'uploading' ? <span className="text-xs text-gray-400">{Math.round(p.progress * 100)} %</span> : <StatusPill state={p.state} />}
                        <button type="button" onClick={() => setProofs((ps) => ps.filter((x) => x.id !== p.id))} className="text-gray-500 hover:text-red-400" aria-label="Retirer"><X className="h-4 w-4" /></button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h3 className="text-lg font-bold text-white">Déclarations</h3>
              <div className="mt-3 space-y-3">
                {declarations.map(([k, text]) => (
                  <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition ${decl[k] ? 'border-amber-500/40 bg-amber-500/5 text-white' : 'border-white/10 text-gray-300 hover:border-white/20'}`}>
                    <input type="checkbox" checked={Boolean(decl[k])} onChange={(e) => setDecl((d) => ({ ...d, [k]: e.target.checked }))} className="mt-0.5 h-4 w-4 flex-shrink-0 accent-amber-500" />
                    <span>{text}</span>
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs text-gray-500">
                {mode === 'SALE' ? 'Un projet à vendre est toujours vérifié à 100 % par l’équipe avant sa mise en vente.' : 'Un titre gratuit conforme est mis en ligne immédiatement. Un titre signalé peut être retiré.'}
                {' '}Voir les <Link to="/cgu" className="text-amber-400 hover:underline">conditions</Link> et la <Link to="/artistes-labels" className="text-amber-400 hover:underline">charte artistes</Link>.
              </p>
            </section>
          </div>
        )}

        {error && <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-white/5 pt-6">
          <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || busy}
            className="flex items-center gap-1 rounded-xl px-4 py-3 text-sm font-semibold text-gray-300 hover:bg-white/5 disabled:invisible">
            <ChevronRight className="h-4 w-4 rotate-180" />Retour
          </button>
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={next} disabled={!canNext || busy}
              className="flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-bold text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40">
              {busy ? <><Loader className="h-4 w-4 animate-spin" />{busyText || 'Patiente…'}</> : <>Continuer<ChevronRight className="h-4 w-4" /></>}
            </button>
          ) : (
            <button type="button" onClick={submit} disabled={!canPublish}
              title={!canPublish ? 'Coche toutes les déclarations pour publier' : undefined}
              className="flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-bold text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40">
              {busy ? <><Loader className="h-4 w-4 animate-spin" />{busyText}</> : mode === 'SALE' ? 'Envoyer pour vérification' : 'Publier'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default Publish;
