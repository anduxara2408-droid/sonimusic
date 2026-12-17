import React from 'react';
import { COMMUNITIES } from '../lib/communities';

// Choix facultatif de la communauté. Le choix est définitif : ensuite seul le service client peut le modifier.
const CommunitySelect = ({ value, onChange, className = '' }) => (
  <div>
    <select value={value} onChange={(e) => onChange(e.target.value)} className={className} aria-label="Ta communauté (facultatif)">
      <option value="">Je préfère ne rien indiquer</option>
      {COMMUNITIES.map((c) => <option key={c} value={c}>{c}</option>)}
    </select>
    <p className="mt-1 text-xs text-gray-500">Facultatif. Une fois choisie, tu ne pourras plus la changer toi-même : il faudra écrire au service client.</p>
  </div>
);

export default CommunitySelect;
