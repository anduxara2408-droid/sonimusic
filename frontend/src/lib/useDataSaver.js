import { useEffect, useState } from 'react';
import { isDataSaver } from './dataSaver';

export const useDataSaver = () => {
  const [on, setOn] = useState(() => isDataSaver());
  useEffect(() => {
    const f = () => setOn(isDataSaver());
    window.addEventListener('sonimusic:datasaver', f);
    return () => window.removeEventListener('sonimusic:datasaver', f);
  }, []);
  return on;
};
