import React from 'react';
import { useLocation } from 'react-router-dom';
import Avatar from './Avatar';
import { ASSISTANT_NAME } from '../../lib/assistant';

// Bouton de l'assistant, rangé dans l'en-tête à côté des messages et des notifications.
// Il n'est plus collé en bas de l'écran : il ne gêne plus aucune page.
const AssistantButton = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/messages') || pathname.startsWith('/call')) return null;
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event('assistant:toggle'))} aria-label={`Ouvrir ${ASSISTANT_NAME}`} title={ASSISTANT_NAME}
      className="rounded-full p-0.5 transition hover:scale-105 hover:bg-white/10">
      <Avatar size={32} />
    </button>
  );
};

export default AssistantButton;
