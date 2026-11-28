import { useEffect, useState } from 'react';

/** 'phone' = Hochformat/schmal, 'tablet' = breit genug für Seitenleiste */
export function useLayout(): 'phone' | 'tablet' {
  const get = () => (window.innerWidth >= 900 && window.innerWidth > window.innerHeight * 0.9 ? 'tablet' : 'phone');
  const [l, setL] = useState<'phone' | 'tablet'>(get);
  useEffect(() => {
    const f = () => setL(get());
    window.addEventListener('resize', f);
    window.addEventListener('orientationchange', f);
    return () => { window.removeEventListener('resize', f); window.removeEventListener('orientationchange', f); };
  }, []);
  return l;
}
