import { useEffect } from 'react';

// 구글 애드센스 광고 자리. VITE_ADSENSE_CLIENT / VITE_ADSENSE_SLOT 가 없으면 아무것도 그리지 않음.
const CLIENT = import.meta.env.VITE_ADSENSE_CLIENT as string | undefined;
const SLOT_DEFAULT = import.meta.env.VITE_ADSENSE_SLOT as string | undefined;
const SLOT_INFEED = (import.meta.env.VITE_ADSENSE_SLOT_INFEED as string | undefined) || SLOT_DEFAULT;
let loaded = false;

interface Props {
  variant?: 'infeed' | 'detail';
  label?: string;
}

export function AdSlot({ variant = 'detail', label = 'AD · Google 애드센스' }: Props) {
  const slot = variant === 'infeed' ? SLOT_INFEED : SLOT_DEFAULT;
  useEffect(() => {
    if (!CLIENT || !slot) return;
    if (!loaded) {
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`;
      s.crossOrigin = 'anonymous';
      document.head.appendChild(s);
      loaded = true;
    }
    try {
      ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({});
    } catch {
      /* ignore */
    }
  }, [slot]);

  if (!CLIENT || !slot) return null;
  return (
    <aside className={`ad-box ad-${variant}`} aria-label="광고">
      <span className="ad-label">{label}</span>
      <ins
        className="adsbygoogle ad"
        style={{ display: 'block' }}
        data-ad-client={CLIENT}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
