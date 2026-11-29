import { useEffect, useState } from 'react';
import api from './api';

// Prix stockés en ouguiyas (MRU), nombres entiers. Conversions indicatives seulement.
export const DEFAULT_RATES = { EUR: 0.0223, USD: 0.0251, XOF: 14.62 };
export const PAYMENT_FEE = 0; // paiement direct sur nos numéros : aucun frais d'intermédiaire
export const ARTIST_SHARE = 0.6; // part artiste sur le prix
export const PAYOUT_MIN = 500; // seuil de versement en MRU

export const formatMRU = (n) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')} MRU`;

export const artistNet = (price) => Math.floor((Number(price) || 0) * (1 - PAYMENT_FEE) * ARTIST_SHARE);

const fmt = (v, cur) => {
  if (cur === 'XOF') return `${Math.round(v).toLocaleString('fr-FR')} FCFA`;
  const s = v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return cur === 'EUR' ? `${s} €` : `${s} $`;
};

export const conversions = (mru, rates = DEFAULT_RATES) => ['EUR', 'USD', 'XOF']
  .filter((c) => rates[c] > 0)
  .map((c) => fmt((Number(mru) || 0) * rates[c], c));

let cache = null;
export const useRates = () => {
  const [rates, setRates] = useState(cache || DEFAULT_RATES);
  useEffect(() => {
    if (cache) return;
    api.get('/api/settings/currency').then(({ data }) => {
      if (data?.rates) { cache = data.rates; setRates(data.rates); }
    }).catch(() => {});
  }, []);
  return rates;
};
