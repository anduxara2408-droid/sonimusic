import React from 'react';
import Avatar from './Avatar';
import { useAuth } from '../../context/AuthContext';

// Ouvre l'assistant avec une question prête (réservé aux comptes connectés).
const AskButton = ({ question, label = 'Demander à l’assistant', className = '' }) => {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return null;
  return (
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('assistant:ask', { detail: { text: question } }))}
      className={`inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 py-1 pl-1 pr-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 ${className}`}>
      <Avatar size={22} />{label}
    </button>
  );
};

export default AskButton;
