import { useEffect, useRef, useState } from 'react';
import type { Notice, Verdict } from '../types.ts';
import type { Bounds, ReceiptStatus } from '../lib/filters.ts';
import { closingIn, formatPriceRange, receiptStatus } from '../lib/filters.ts';
import { CLUSTER_BG, KIND_COLOR, KIND_LABEL, STATUS_COLOR, STATUS_SHORT, mapKind, type MapKind } from '../config/tokens.ts';

declare global {
  interface Window {
    kakao: any;
  }
}

const KEY = import.meta.env.VITE_KAKAO_JS_KEY as string | undefined;
let sdkPromise: Promise<any> | null = null;

function loadSdk(): Promise<any> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KEY}&autoload=false&libraries=clusterer,services`;
    s.onload = () => window.kakao.maps.load(() => resolve(window.kakao));
    s.onerror = () => reject(new Error('카카오맵 SDK 로드 실패 (도메인 등록·키 확인)'));
    document.head.appendChild(s);
  });
  return sdkPromise;
}

export { STATUS_COLOR, STATUS_SHORT };

const MAP_KINDS: readonly MapKind[] = ['public', 'private', 'remndr', 'rent'];

// 네이비 원형 클러스터 배지 (#263963, 기본 34x34px)
const CLUSTER_STYLES = [34, 42, 50].map((size) => ({
  width: `${size}px`,
  height: `${size}px`,
  lineHeight: `${size - 4}px`,
  borderRadius: '50%',
  background: CLUSTER_BG,
  color: '#FFFFFF',
  textAlign: 'center',
  fontWeight: '700',
  fontSize: size >= 50 ? '14px' : '13px',
  border: '2px solid rgba(255, 255, 255, 0.92)',
  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.22)',
}));

const LABEL_MAX_LEVEL = 8; // 이 확대 수준 이하에서 흰색 필(Pill) 가격 마커 표시
const LABEL_LIMIT = 120; // 한 번에 그리는 필 마커 상한
const CLUSTER_MIN_LEVEL = 9; // 이 수준 이상에서 네이비 원형 클러스터링

function dotSvg(color: string, selected = false) {
  const r = selected ? 9 : 6;
  const s = selected ? 26 : 18;
  const c = s / 2;
  const ring = selected ? `<circle cx="${c}" cy="${c}" r="${r + 2.5}" fill="none" stroke="#3B66F5" stroke-width="2" />` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${ring}<circle cx="${c}" cy="${c}" r="${r}" fill="${color}" stroke="#FFFFFF" stroke-width="2.5"/></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function markerImage(kakao: any, color: string, selected: boolean) {
  const s = selected ? 26 : 18;
  return new kakao.maps.MarkerImage(dotSvg(color, selected), new kakao.maps.Size(s, s), { offset: new kakao.maps.Point(s / 2, s / 2) });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** 흰색 필(Pill) 형태 가격 마커: 좌측 공급유형 컬러 점 + 단지명/가격 2단 표시 */
function buildPill(n: Notice, st: ReceiptStatus, today: string, selected: boolean, dim: boolean, onClick: () => void) {
  const kind = mapKind(n);
  const price = formatPriceRange(n);
  const left = closingIn(n, today);
  const sub = price
    ? price
    : left !== undefined
      ? (left === 0 ? '오늘 마감' : `마감 D-${left}`)
      : STATUS_SHORT[st];
  const isPast = st === 'closed' || st === 'waiting';
  const el = document.createElement('div');
  el.className = [
    'pin',
    selected ? 'sel' : '',
    !price && left !== undefined ? 'hot' : '',
    isPast ? 'past' : '',
    n.geoPrecision && n.geoPrecision !== 'address' ? 'approx' : '',
    dim ? 'dim' : '',
  ].filter(Boolean).join(' ');
  el.innerHTML = `<span class="pin-dot" style="background:${KIND_COLOR[kind]}"></span><span class="pin-txt"><span class="pin-name">${esc(n.name)}</span><span class="pin-sub">${esc(sub)}</span></span>`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return el;
}

interface Props {
  notices: Notice[];
  verdicts: Map<string, Verdict>;
  pastIds?: Set<string>;
  hasProfile?: boolean;
  onlyLikely?: boolean;
  today: string;
  selectedId?: string;
  onSelect: (id: string) => void;
  onBoundsChange?: (b: Bounds) => void;
}

export function KakaoMap({ notices, verdicts, pastIds, onlyLikely, today, selectedId, onSelect, onBoundsChange }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const clusterer = useRef<any>(null);
  const markerById = useRef(new Map<string, { mk: any; color: string; dim: boolean }>());
  const overlays = useRef<any[]>([]);
  const fromMarker = useRef(false);
  const [error, setError] = useState<string | null>(KEY ? null : 'no-key');
  const [ready, setReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const selectedRef = useRef(selectedId);
  const latest = useRef({ notices, verdicts, pastIds, onlyLikely, today, selectedId });
  latest.current = { notices, verdicts, pastIds, onlyLikely, today, selectedId };

  // 창·컨테이너 크기가 바뀌면 중심을 유지한 채 다시 그림
  useEffect(() => {
    if (!el.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!map.current) return;
      const c = map.current.getCenter();
      map.current.relayout();
      map.current.setCenter(c);
    });
    ro.observe(el.current);
    return () => ro.disconnect();
  }, []);

  function dimOf(n: Notice) {
    const { verdicts: v, onlyLikely: ol } = latest.current;
    if (ol && v.get(n.id) !== 'likely') return true;
    return false;
  }

  function draw() {
    const kakao = window.kakao;
    if (!kakao || !map.current) return;
    const { notices: list } = latest.current;
    clusterer.current.clear();
    markerById.current.clear();
    const markers = list
      .filter((n) => n.lat && n.lng)
      .map((n) => {
        const color = KIND_COLOR[mapKind(n)];
        const dim = dimOf(n);
        const sel = n.id === selectedRef.current;
        const mk = new kakao.maps.Marker({
          position: new kakao.maps.LatLng(n.lat, n.lng),
          title: n.name,
          image: markerImage(kakao, color, sel),
          zIndex: sel ? 10 : 0,
          opacity: dim ? 0.25 : n.geoPrecision === 'address' ? 1 : 0.65,
        });
        markerById.current.set(n.id, { mk, color, dim });
        kakao.maps.event.addListener(mk, 'click', () => {
          fromMarker.current = true;
          onSelectRef.current(n.id);
        });
        return mk;
      });
    clusterer.current.addMarkers(markers);
    refreshLabels();
  }

  /** 확대 수준이 충분하면 현재 화면 안 공고에 흰색 필 가격 마커를 올린다 */
  function refreshLabels() {
    const kakao = window.kakao;
    if (!kakao || !map.current) return;
    for (const o of overlays.current) o.setMap(null);
    overlays.current = [];
    if (map.current.getLevel() > LABEL_MAX_LEVEL) return;
    const { notices: list, today: t, selectedId: sid } = latest.current;
    const b = map.current.getBounds();
    const inView = list
      .filter((n) => n.lat && n.lng && b.contain(new kakao.maps.LatLng(n.lat, n.lng)))
      .sort((a, c) => (a.id === sid ? -1 : c.id === sid ? 1 : 0))
      .slice(0, LABEL_LIMIT);
    for (const n of inView) {
      const st = receiptStatus(n, t);
      const node = buildPill(n, st, t, n.id === sid, dimOf(n), () => {
        fromMarker.current = true;
        onSelectRef.current(n.id);
      });
      const ov = new kakao.maps.CustomOverlay({
        position: new kakao.maps.LatLng(n.lat, n.lng),
        content: node,
        yAnchor: 1.32,
        zIndex: n.id === sid ? 20 : 5,
      });
      ov.setMap(map.current);
      overlays.current.push(ov);
    }
  }

  useEffect(() => {
    if (!KEY || !el.current) return;
    let cancelled = false;
    loadSdk()
      .then((kakao) => {
        if (cancelled || !el.current) return;
        map.current = new kakao.maps.Map(el.current, { center: new kakao.maps.LatLng(36.4, 127.8), level: 13 });
        clusterer.current = new kakao.maps.MarkerClusterer({
          map: map.current,
          averageCenter: true,
          minLevel: CLUSTER_MIN_LEVEL,
          minClusterSize: 2,
          gridSize: 60,
          calculator: [10, 30],
          styles: CLUSTER_STYLES,
        });
        const report = () => {
          const b = map.current.getBounds();
          const sw = b.getSouthWest();
          const ne = b.getNorthEast();
          onBoundsChange?.({ south: sw.getLat(), west: sw.getLng(), north: ne.getLat(), east: ne.getLng() });
          refreshLabels();
        };
        kakao.maps.event.addListener(map.current, 'idle', report);
        report();
        draw();
        focusPending();
        setReady(true);
      })
      .catch((e) => setError(e.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    draw();
    focusPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notices, verdicts, pastIds, onlyLikely, today]);

  const pendingFocus = useRef<{ id: string; byMarker: boolean } | null>(null);
  function focusPending() {
    const p = pendingFocus.current;
    const kakao = window.kakao;
    if (!p || !kakao || !map.current) return;
    const n = latest.current.notices.find((x) => x.id === p.id);
    if (!n) return;
    pendingFocus.current = null;
    if (!n.lat || !n.lng) return;
    const m = markerById.current.get(n.id);
    if (m) {
      m.mk.setImage(markerImage(kakao, m.color, true));
      m.mk.setZIndex(10);
    }
    const pos = new kakao.maps.LatLng(n.lat, n.lng);
    if (!p.byMarker) {
      const target = n.geoPrecision === 'region' ? 9 : n.geoPrecision === 'district' ? 8 : 5;
      if (map.current.getLevel() > target) map.current.setLevel(target);
    }
    setTimeout(() => {
      if (!map.current) return;
      if (!map.current.getBounds().contain(pos)) map.current.panTo(pos);
      refreshLabels();
    }, 360);
  }

  const prevSelected = useRef<string | undefined>(undefined);
  useEffect(() => {
    selectedRef.current = selectedId;
    const byMarker = fromMarker.current;
    fromMarker.current = false;
    pendingFocus.current = selectedId ? { id: selectedId, byMarker } : null;
    const kakao = window.kakao;
    if (kakao && map.current) {
      for (const id of [prevSelected.current, selectedId]) {
        const m = id && markerById.current.get(id);
        if (m) {
          const sel = id === selectedId;
          m.mk.setImage(markerImage(kakao, m.color, sel));
          m.mk.setZIndex(sel ? 10 : 0);
        }
      }
      refreshLabels();
    }
    prevSelected.current = selectedId;
    focusPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const zoom = (delta: number) => {
    if (!map.current) return;
    const next = Math.max(1, Math.min(14, map.current.getLevel() + delta));
    map.current.setLevel(next, { animate: true });
  };

  const moveToMe = () => {
    if (!map.current || !window.kakao) return;
    if (!navigator.geolocation) {
      setGeoMsg('이 브라우저에서는 위치 기능을 지원하지 않습니다.');
      setTimeout(() => setGeoMsg(null), 3000);
      return;
    }
    setLocating(true);
    setGeoMsg(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        const pos = new window.kakao.maps.LatLng(coords.latitude, coords.longitude);
        if (map.current.getLevel() > 7) map.current.setLevel(6, { animate: true });
        map.current.panTo(pos);
      },
      () => {
        setLocating(false);
        setGeoMsg('위치 권한을 허용하면 내 주변 공고로 바로 이동할 수 있어요.');
        setTimeout(() => setGeoMsg(null), 3500);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  };

  if (error === 'no-key') {
    return (
      <div className="map-placeholder">
        <strong>지도 준비 중</strong>
        <p>카카오맵 JavaScript 키(VITE_KAKAO_JS_KEY)를 등록하면 공고 위치가 지도에 표시됩니다.</p>
        <p className="muted">공고 {notices.filter((n) => n.lat).length}건의 좌표가 준비되어 있습니다.</p>
      </div>
    );
  }
  return (
    <div className="map-wrap">
      <div ref={el} className="map" />
      {!ready && !error && (
        <div className="map-loading" aria-live="polite">
          <span>지도를 불러오는 중…</span>
        </div>
      )}
      {(error || geoMsg) && <div className="map-error" role="status">{error ?? geoMsg}</div>}
      {ready && (
        <div className="map-ctrl" aria-label="지도 조작">
          <div className="ctrl-group">
            <button type="button" onClick={() => zoom(-1)} aria-label="지도 확대" title="확대">+</button>
            <button type="button" onClick={() => zoom(1)} aria-label="지도 축소" title="축소">−</button>
          </div>
          <div className="ctrl-group">
            <button type="button" onClick={moveToMe} disabled={locating} aria-label="내 위치로 이동" title="내 위치">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
              </svg>
            </button>
          </div>
        </div>
      )}
      <div className="legend" aria-label="지도 공급 유형 범례">
        {MAP_KINDS.map((k) => (
          <span key={k}>
            <i style={{ background: KIND_COLOR[k] }} />
            {KIND_LABEL[k]}
          </span>
        ))}
      </div>
    </div>
  );
}
