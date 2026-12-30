import { useEffect, useMemo, useRef, useState } from 'react';
import type { Category, Notice, NoticeFile, Overrides, Profile, Verdict } from './types.ts';
import { CATEGORY_LABEL } from './types.ts';
import { bestVerdict, evaluate, matchScore } from './lib/eligibility.ts';
import { clearProfile, DEFAULT_PROFILE, loadProfile, REGIONS, saveProfile } from './lib/profile.ts';
import { clearLocalChecklists } from './lib/account.ts';
import { dday, nextEvent, todayKST } from './lib/schedule.ts';
import type { Bounds, ReceiptStatus } from './lib/filters.ts';
import { AREA_BUCKETS, PRICE_BUCKETS, RECEIPT_LABEL, SOON_DAYS, closingFirst, closingIn, closingRank, exclusiveArea, inBounds, matchArea, matchPrice, receiptStatus, recentlyChanged } from './lib/filters.ts';
import { applyTheme, loadTheme, type ThemeMode } from './lib/theme.ts';
import { complexKey, findRelated, groupByComplex, isReoffer } from './lib/related.ts';
import { nearbyScores } from './lib/score.ts';
import { KakaoMap } from './components/KakaoMap.tsx';
import { NoticeDetail } from './components/NoticeDetail.tsx';
import { ProfileForm } from './components/ProfileForm.tsx';
import { Agenda } from './components/Agenda.tsx';
import { AdSlot } from './components/AdSlot.tsx';
import { SearchBox } from './components/SearchBox.tsx';
import { applyOverrides } from './lib/overrides.ts';
import { UI } from './config/ui.ts';
import { AccountButton, useAccount } from './components/Account.tsx';
import { downloadIcs } from './components/NoticeDetail.tsx';

type Tab = 'map' | 'list' | 'saved' | 'agenda' | 'me';
type StatusFilter = '' | ReceiptStatus; // '' = 접수 전·접수 중 전체. 접수가 끝난 공고(발표·계약 대기 포함)는 '지난 공고' 체크 시에만 표시
const SAVED_KEY = 'dash_housing.saved.v1';
const PAGE = 100;

function loadSaved(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]');
  } catch {
    return [];
  }
}
// 최종 수집 시각 표기 (한국 시간, F7)
function fmtKST(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString();
  return `${d.slice(0, 10)} ${d.slice(11, 16)}`;
}

const isDesktop = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches;

export default function App() {
  const [data, setData] = useState<NoticeFile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // 데스크톱은 지도+오른쪽 패널, 모바일은 탭 전환
  const desktop = useMemo(isDesktop, []);
  const [tab, setTab] = useState<Tab>(desktop ? 'list' : 'map');
  const [sideOpen, setSideOpen] = useState(true);
  const detailOpenedSide = useRef(false); // 닫혀 있던 패널을 공고 상세가 연 경우
  // 공유·검색 유입용 딥링크: /?id=공고ID
  const [selectedId, setSelectedId] = useState<string | undefined>(() => new URLSearchParams(location.search).get('id') ?? undefined);
  const initial = useMemo(loadProfile, []);
  const [profile, setProfile] = useState<Profile>(initial.profile);
  const [persisted, setPersisted] = useState(initial.persisted);
  const [touched, setTouched] = useState(initial.persisted);
  const [saved, setSaved] = useState<string[]>(loadSaved);
  // 계정 저장 (Supabase 설정 시에만 활성): 로그인하면 서버 값과 합치고 이후 자동 저장
  const acc = useAccount({
    profile,
    touched,
    saved,
    apply: (x) => {
      setProfile(x.profile);
      setSaved(x.saved);
      setTouched(x.touched);
    },
  });

  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | ''>('');
  const [region, setRegion] = useState('');
  const [status, setStatus] = useState<StatusFilter>('');
  const [showPast, setShowPast] = useState(false);
  const [archive, setArchive] = useState<Notice[] | null>(null);
  const [overrides, setOverrides] = useState<Overrides | null>(null);
  const [area, setArea] = useState('');
  const [price, setPrice] = useState('');
  const [onlyMatch, setOnlyMatch] = useState(false);
  const [onlyLikely, setOnlyLikely] = useState(false); // 가능성 높음만 보기 (지도 흐림 + 목록)
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [syncMap, setSyncMap] = useState(false);
  const [moreFilters, setMoreFilters] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(loadTheme);
  const [limit, setLimit] = useState(PAGE);
  const today = todayKST();

  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSys = () => applyTheme('system');
    mq.addEventListener?.('change', onSys);
    return () => mq.removeEventListener?.('change', onSys);
  }, [theme]);

  useEffect(() => {
    const base = import.meta.env.BASE_URL;
    Promise.all([
      fetch(`${base}data/notices.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))),
      fetch(`${base}data/overrides.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ])
      .then(([file, ov]: [NoticeFile, Overrides | null]) => {
        setOverrides(ov);
        setData({ ...file, notices: applyOverrides(file.notices, ov) });
      })
      .catch((e) => setLoadError(String(e.message ?? e)));
  }, []);

  // 지난 공고(보관 파일)는 첫 화면이 뜬 뒤 천천히 불러온다 — 지난 공고 보기·같은 단지 이전 공고 연결에 사용
  useEffect(() => {
    if (!data || archive) return;
    const t = setTimeout(() => {
      fetch(`${import.meta.env.BASE_URL}data/archive.json`, { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : { notices: [] }))
        .then((a: { notices: Notice[] }) => {
          const ids = new Set(data.notices.map((n) => n.id));
          const hide = new Set(overrides?.hide ?? []);
          setArchive(applyOverrides((a.notices ?? []).filter((n) => !ids.has(n.id) && !hide.has(n.id)), { patch: overrides?.patch }));
        })
        .catch(() => setArchive([]));
    }, showPast ? 0 : 1500);
    return () => clearTimeout(t);
  }, [data, archive, showPast, overrides]);

  // 날짜가 바뀐 뒤 탭으로 돌아오면 새로 불러온다 (매일 06:17 수집 데이터 + 오늘 기준 접수 상태 갱신)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && todayKST() !== today) location.reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [today]);

  // 선택한 공고를 주소창에 반영 (공유 가능한 링크)
  useEffect(() => {
    const u = new URL(location.href);
    if (selectedId) u.searchParams.set('id', selectedId);
    else u.searchParams.delete('id');
    history.replaceState(null, '', u);
  }, [selectedId]);

  useEffect(() => {
    if (persisted) saveProfile(profile);
  }, [profile, persisted]);
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    } catch {
      /* ignore */
    }
  }, [saved]);

  const current = data?.notices ?? [];
  const allNotices = useMemo(() => (archive?.length ? [...current, ...archive] : current), [current, archive]);
  const notices = showPast ? allNotices : current;
  const verdicts = useMemo(() => {
    const m = new Map<string, Verdict>();
    if (!touched) return m;
    for (const n of allNotices) m.set(n.id, bestVerdict(evaluate(n, profile)));
    return m;
  }, [allNotices, profile, touched]);

  // 지도 외 조건으로 거른 목록 (지도 마커용)
  const baseFiltered = useMemo(() => {
    const qq = q.trim();
    const ab = AREA_BUCKETS.find((b) => b.key === area)!;
    const pb = PRICE_BUCKETS.find((b) => b.key === price)!;
    const list = notices.filter((n) => {
      if (cat && n.category !== cat) return false;
      if (region && n.region !== region) return false;
      if (qq && !`${n.name} ${n.address ?? ''} ${n.region ?? ''}`.includes(qq)) return false;
      const st = receiptStatus(n, today);
      // 기본: 청약 접수일이 지난 공고는 숨김 (날짜는 매일 오늘 기준으로 다시 계산)
      if (status ? st !== status : !showPast && (st === 'closed' || st === 'waiting')) return false;
      if (!matchArea(n, ab) || !matchPrice(n, pb)) return false;
      return true;
    });
    return list;
  }, [notices, q, cat, region, status, showPast, area, price, today]);
  // 맞춤 검색: 불충족 제외 + 매칭 점수순 (맞춤 패널 개수는 제외 전 목록 기준)
  const filtered = useMemo(() => {
    if (!(onlyMatch && touched)) return baseFiltered;
    return baseFiltered.filter((n) => verdicts.get(n.id) !== 'no').sort((a, b) => matchScore(b, profile) - matchScore(a, profile));
  }, [baseFiltered, onlyMatch, touched, verdicts, profile]);

  // 목록: 지도 영역 연동 (D2)
  const listed = useMemo(() => (syncMap && bounds ? filtered.filter((n) => inBounds(n, bounds)) : filtered), [filtered, syncMap, bounds]);
  // F9: 같은 단지 공고는 1건으로 묶는다 (대표: 접수중 → 접수예정 → 일정확인 → 계약 대기 → 지난 공고)
  // 마감 임박(3일 이내) 공고는 묶음의 대표로 세우고 맨 위에 올린다. 나머지는 원래 순서('내 조건 매칭순'이면 매칭 점수순)
  const groups = useMemo(() => {
    const g = groupByComplex(listed, (n) => closingRank(n, today, STATUS_RANK[receiptStatus(n, today)]));
    // 내 조건 매칭순일 때는 사용자 맞춤 점수(관심 지역·자격 충족) 순서를 유지한다
    return onlyMatch && touched ? g : closingFirst(g, (x) => x.lead, today);
  }, [listed, today, onlyMatch, touched]);
  useEffect(() => setLimit(PAGE), [groups.length]);
  // 일정 탭 캘린더: 접수 상태와 무관하게 유형·지역·검색 조건만 적용 (지난 달 막대도 보이도록 보관 공고 포함)
  const calNotices = useMemo(() => {
    const qq = q.trim();
    return allNotices.filter((n) => (!cat || n.category === cat) && (!region || n.region === region) && (!qq || `${n.name} ${n.address ?? ''} ${n.region ?? ''}`.includes(qq)));
  }, [allNotices, cat, region, q]);

  // 보기 필터만 초기화 (저장된 내 조건·관심 공고는 건드리지 않음)
  const activeCount = [q.trim() !== '', cat !== '', region !== '', status !== '', area !== '', price !== '', showPast, onlyMatch, onlyLikely].filter(Boolean).length;
  const resetFilters = () => {
    setQ('');
    setCat('');
    setRegion('');
    setStatus('');
    setArea('');
    setPrice('');
    setShowPast(false);
    setOnlyMatch(false);
    setOnlyLikely(false);
  };

  const selected = allNotices.find((n) => n.id === selectedId);
  const related = useMemo(() => (selected ? findRelated(selected, allNotices) : []), [selected, allNotices]);
  const nearby = useMemo(() => (selected ? nearbyScores(selected, allNotices) : null), [selected, allNotices]);
  // 관심 저장한 단지의 추가모집·무순위 공고 표시용
  const savedKeys = useMemo(() => new Set(allNotices.filter((n) => saved.includes(n.id)).map((n) => complexKey(n.name))), [allNotices, saved]);
  const pastIds = useMemo(() => new Set(notices.filter((n) => ['closed', 'waiting'].includes(receiptStatus(n, today))).map((n) => n.id)), [notices, today]);
  // 같은 공고(마커·카드)를 다시 누르면 닫힘. 데스크톱에서 패널이 닫혀 있었다면 다시 닫아 지도를 넓힌다
  // 탭을 바꾸면 오른쪽 패널을 맨 위부터 보여준다 (맞춤 검색 결과 요약이 먼저 보이도록)
  const sideRef = useRef<HTMLElement>(null);
  useEffect(() => {
    sideRef.current?.scrollTo({ top: 0 });
  }, [tab, onlyMatch]);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const closeDetail = () => {
    setSelectedId(undefined);
    if (detailOpenedSide.current) {
      setSideOpen(false);
      detailOpenedSide.current = false;
    }
  };
  const select = (id: string) => {
    if (selectedRef.current === id) return closeDetail();
    if (desktop && !sideOpen) {
      detailOpenedSide.current = true;
      setSideOpen(true);
    }
    setSelectedId(id);
  };
  // 탭 (F3): 모바일은 하단 탭(지도·공고·관심·일정·내 조건), PC는 오른쪽 패널 위 탭 + 패널 접기 버튼
  const pickTab = (k: Tab) => {
    if (!desktop) {
      setTab(k);
      setSelectedId(undefined);
      return;
    }
    detailOpenedSide.current = false;
    // 탭이 패널 위에 있으므로 같은 탭을 다시 눌러도 패널을 닫지 않는다 (닫기는 › 버튼)
    if (k === 'map') {
      setSideOpen(false);
      setSelectedId(undefined);
      return;
    }
    setTab(k);
    setSelectedId(undefined);
    setSideOpen(true);
  };
  const toggleSave = (id: string) => setSaved((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const closeSide = () => {
    detailOpenedSide.current = false;
    setSideOpen(false);
    setSelectedId(undefined);
  };
  const TABS = ([['map', '🗺️', '지도'], ['list', '📋', '공고'], ['saved', '⭐', `관심${saved.length ? ` ${saved.length}` : ''}`], ['agenda', '📅', '일정'], ['me', '👤', '내 조건']] as const)
    .filter(([k]) => !desktop || k !== 'map'); // PC는 지도가 항상 보이므로 '지도' 탭 대신 패널 접기 버튼
  const tabOn = (k: Tab) => (desktop ? sideOpen && tab === k : tab === k);
  const tabButtons = TABS.map(([k, ic, label]) => (
    <button key={k} className={tabOn(k) ? 'on' : ''} aria-pressed={tabOn(k)} onClick={() => pickTab(k)}>
      <span>{ic}</span>{label}
    </button>
  ));

  const extraFilterCount = [area !== '', price !== '', showPast, onlyLikely].filter(Boolean).length;
  const THEME_OPTS: readonly [ThemeMode, string][] = [['light', '화이트'], ['dark', '블랙'], ['system', '시스템']];

  return (
    <div className={`app${UI.editorial ? ' ed' : ''}${UI.fintech ? ' fin' : ''}`}>
      <header className="top">
        <div className="top-row">
          <a className="brand" href="/">
            <span className="logo-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5H4.5A1.5 1.5 0 0 1 3 20v-9.5Z" fill="currentColor" fillOpacity=".15" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                <path d="M9.5 21.5V14h5v7.5" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              </svg>
            </span>
            <div>
              <p className="eyebrow">전국 청약 공고 지도</p>
              <h1>청약맵 <span className="beta-tag">베타</span></h1>
            </div>
          </a>
          <nav className="top-nav" aria-label="주요 메뉴">
            <a className="on" href="/n/">전체 공고</a>
            <a href="/calc/gajeom">가점 계산기</a>
            <a href="/calc/deposit">예치금·소득 진단</a>
            <a href="/guide/">청약 가이드</a>
            <a href="/about">소개</a>
          </nav>
          <div className="top-actions">
            <div className="theme-switch" role="group" aria-label="화면 테마 선택">
              {THEME_OPTS.map(([mode, label]) => (
                <button key={mode} type="button" className={theme === mode ? 'on' : ''} aria-pressed={theme === mode} onClick={() => setTheme(mode)}>
                  {label}
                </button>
              ))}
            </div>
            <AccountButton acc={acc} />
          </div>
        </div>
        {data?.sample && <div className="banner">샘플 데이터 표시 중 (실제 공고 아님)</div>}
      </header>

      <div className="toolbar">
        <div className="filter-left">
          <SearchBox q={q} setQ={setQ} notices={notices} archive={showPast ? null : archive} today={today}
            onPick={(id) => { if (!notices.some((n) => n.id === id)) setShowPast(true); select(id); }} onShowPast={() => setShowPast(true)} />
          <div className={`filters${moreFilters ? ' expanded' : ''}`}>
            <select value={cat} onChange={(e) => setCat(e.target.value as Category | '')} aria-label="공급 유형">
              <option value="">전체 유형</option>
              {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
            <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="지역">
              <option value="">전국</option>
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
            <select value={status} onChange={(e) => { const v = e.target.value as StatusFilter; setStatus(v); if (v === 'closed' || v === 'waiting') setShowPast(true); }} aria-label="접수 상태">
              <option value="">접수 상태</option>
              <option value="upcoming">접수예정</option>
              <option value="open">접수중</option>
              <option value="waiting">발표·계약 대기</option>
              <option value="closed">종료된 공고</option>
            </select>
            {!desktop && (
              <>
                <label className={`toggle-chip${onlyMatch ? ' on' : ''}`}>
                  <input type="checkbox" checked={onlyMatch} onChange={(e) => { setOnlyMatch(e.target.checked); if (e.target.checked && !touched) pickTab('me'); }} />
                  <span>내 조건 매칭순</span>
                </label>
                <button type="button" className={`toggle-chip filter-more-btn${moreFilters || extraFilterCount > 0 ? ' on' : ''}`}
                  aria-expanded={moreFilters} onClick={() => setMoreFilters((v) => !v)}>
                  상세{extraFilterCount > 0 ? ` ${extraFilterCount}` : ''} {moreFilters ? '▴' : '▾'}
                </button>
              </>
            )}
            <div className="filters-extra">
              <select value={area} onChange={(e) => setArea(e.target.value)} aria-label="면적">
                {AREA_BUCKETS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
              </select>
              <select value={price} onChange={(e) => setPrice(e.target.value)} aria-label="가격">
                {PRICE_BUCKETS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
              </select>
              {!desktop && (
                <>
                  <label className={`toggle-chip${showPast ? ' on' : ''}`}>
                    <input type="checkbox" checked={showPast} onChange={(e) => { setShowPast(e.target.checked); if (!e.target.checked && (status === 'closed' || status === 'waiting')) setStatus(''); }} />
                    <span>지난 공고{showPast && archive === null ? '…' : ''}</span>
                  </label>
                  <label className={`toggle-chip${onlyLikely ? ' on' : ''}${!touched ? ' disabled' : ''}`}>
                    <input type="checkbox" checked={onlyLikely} disabled={!touched} onChange={(e) => setOnlyLikely(e.target.checked)} />
                    <span>가능성 높음만</span>
                  </label>
                </>
              )}
            </div>
            {!desktop && activeCount > 0 && (
              <button type="button" className="reset-chip active" onClick={resetFilters}>↻ 초기화 ({activeCount})</button>
            )}
          </div>
        </div>
        {desktop && (
          <div className="filter-right">
            <div className="filter-seg">
              <label className={`seg-chip${onlyMatch ? ' on' : ''}`}>
                <input type="checkbox" checked={onlyMatch} onChange={(e) => { setOnlyMatch(e.target.checked); if (e.target.checked && !touched) pickTab('me'); }} />
                <span>⇅ 내 조건 매칭순</span>
              </label>
              <label className={`seg-chip${showPast ? ' on' : ''}`} title="접수가 끝난 공고(발표·계약 대기 + 최근 1년 지난 공고) 포함">
                <input type="checkbox" checked={showPast} onChange={(e) => { setShowPast(e.target.checked); if (!e.target.checked && (status === 'closed' || status === 'waiting')) setStatus(''); }} />
                <span>지난 공고{showPast && archive === null ? '…' : ''}</span>
              </label>
              {touched && (
                <label className={`seg-chip${onlyLikely ? ' on' : ''}`} title="조건 충족(✓) 공고만 강조">
                  <input type="checkbox" checked={onlyLikely} onChange={(e) => setOnlyLikely(e.target.checked)} />
                  <span>✓ 가능성 높음만</span>
                </label>
              )}
            </div>
            <button type="button" className={`reset-chip${activeCount > 0 ? ' active' : ''}`} disabled={activeCount === 0} onClick={resetFilters} title="보기 필터 초기화">
              ↻ 필터 초기화{activeCount > 0 ? ` (${activeCount})` : ''}
            </button>
          </div>
        )}
      </div>

      <main className={`body tab-${tab} ${sideOpen ? 'side-open' : 'side-closed'}${UI.fadeBottom ? ' fade' : ''}`}>
        <section className="pane-map">
          {desktop && !sideOpen && (
            <button className="side-open-btn" onClick={() => pickTab(tab)} aria-label="목록 패널 열기">‹ 목록 열기</button>
          )}
          <KakaoMap notices={filtered} verdicts={verdicts} pastIds={pastIds} hasProfile={touched} onlyLikely={onlyLikely && touched} today={today} selectedId={selectedId} onSelect={select} onBoundsChange={setBounds} />
        </section>

        <div className="pane-card">
          {desktop && (
            <nav className="side-tabs" aria-label="패널 전환">
              {tabButtons}
              <button className="side-close" onClick={closeSide} aria-label="패널 접기 (지도 넓게)" title="패널 접기 (지도 넓게)">›</button>
            </nav>
          )}

          <section className="pane-side" ref={sideRef}>
            {tab === 'agenda' ? (
              <Agenda notices={calNotices} savedIds={saved} today={today} onSelect={select} />
            ) : tab === 'saved' ? (
              <SavedList notices={allNotices.filter((n) => saved.includes(n.id))} today={today} verdicts={verdicts}
                selectedId={selectedId} onSelect={select} onUnsave={toggleSave} onBrowse={() => pickTab('list')} />
            ) : tab === 'me' ? (
              <ProfileForm
                profile={profile}
                persisted={persisted}
                onChange={(p) => { setProfile(p); setTouched(true); }}
                onPersist={(on) => { setPersisted(on); if (on) saveProfile(profile); else clearProfile(); }}
                onReset={() => { setProfile(DEFAULT_PROFILE); setTouched(false); }}
                onDeleteAll={() => {
                  setProfile(DEFAULT_PROFILE);
                  setTouched(false);
                  setPersisted(false);
                  setSaved([]);
                  clearProfile();
                  clearLocalChecklists();
                  setOnlyLikely(false);
                }}
                onSearch={() => {
                  // 입력한 조건으로 맞춤 공고 검색: 진행·예정 공고 중 불충족 제외, 매칭 점수순
                  setTouched(true);
                  setOnlyMatch(true);
                  setStatus('');
                  setSyncMap(false);
                  pickTab('list');
                }}
              />
            ) : (
              <div className="list">
                <MatchPanel notices={baseFiltered} verdicts={verdicts} touched={touched} today={today}
                  onSelect={select} onEditProfile={() => pickTab('me')} />
                <div className="list-head">
                  <span className="list-title">
                    전체 공고 <strong>{groups.length.toLocaleString()}건</strong>
                    <span className="muted small">
                      {onlyMatch && touched ? ' · 맞춤 매칭순' : ' · 마감 임박순'}
                      {data && !data.sample && ` · ${fmtKST(data.generatedAt).slice(5)}`}
                    </span>
                  </span>
                  {bounds && (
                    <label className="check small">
                      <input type="checkbox" checked={syncMap} onChange={(e) => setSyncMap(e.target.checked)} />
                      지도 영역만
                    </label>
                  )}
                </div>
                {(area !== '' || price !== '') && (
                  <p className="muted small filter-note">※ 면적·분양가 정보가 없는 LH·청년안심주택은 필터 결과에서 제외됩니다.</p>
                )}
                {loadError && <p className="error">데이터를 불러오지 못했습니다: {loadError}</p>}
                {groups.slice(0, limit).map(({ lead: n, others }, i) => (
                  <div key={n.id} className="card-slot">
                    <NoticeCard n={n} today={today} verdict={verdicts.get(n.id)} saved={saved.includes(n.id)}
                      savedComplex={!saved.includes(n.id) && isReoffer(n) && savedKeys.has(complexKey(n.name))} more={others.length} idx={i + 1}
                      active={n.id === selectedId || others.some((o) => o.id === selectedId)} onClick={() => select(n.id)} />
                    {i === 2 && <AdSlot variant="infeed" />}
                  </div>
                ))}
                {groups.length > limit && (
                  <button className="btn more" onClick={() => setLimit((l) => l + PAGE)}>더 보기 ({(groups.length - limit).toLocaleString()}건 남음)</button>
                )}
                {!listed.length && data && (
                  <p className="muted empty">
                    조건에 맞는 공고가 없습니다.{syncMap && bounds && filtered.length > 0 && ' 지도를 축소하거나 "지도 영역만"을 꺼보세요.'}
                  </p>
                )}
                <footer className="site-foot muted small">출처: {data?.sources.join(', ')}</footer>
              </div>
            )}
          </section>

          {selected && (
            <NoticeDetail notice={selected} profile={profile} hasProfile={touched} today={today}
              saved={saved.includes(selected.id)} onToggleSave={() => toggleSave(selected.id)} onClose={closeDetail}
              onEditProfile={() => pickTab('me')} related={related} onSelectRelated={(id) => setSelectedId(id)} nearby={nearby} />
          )}
        </div>
      </main>

      {!desktop && <nav className="tabs" aria-label="화면 전환">{tabButtons}</nav>}

      <footer className="app-foot">
        <span>© 2026 Midas Box · 청약맵<span className="foot-long"> · 출처: 청약홈·LH·서울주거포털 (참고용 안내, 공고 원문 확인 필수)</span></span>
        <span>
          <a href="/contact">문의</a> · <a href={`${import.meta.env.BASE_URL}privacy`}>개인정보처리방침</a> · <a href={`${import.meta.env.BASE_URL}terms`}>이용약관</a>
        </span>
      </footer>
    </div>
  );
}

// 관심 공고 탭: 저장한 공고만 모아 보기
function SavedList({ notices, today, verdicts, selectedId, onSelect, onUnsave, onBrowse }: {
  notices: Notice[]; today: string; verdicts: Map<string, Verdict>; selectedId?: string;
  onSelect: (id: string) => void; onUnsave: (id: string) => void; onBrowse: () => void;
}) {
  const sorted = [...notices].sort((a, b) => (nextEvent(a, today)?.start ?? '9999').localeCompare(nextEvent(b, today)?.start ?? '9999'));
  return (
    <div className="list">
      <div className="panel">
        <div className="panel-head"><b>⭐ 관심 공고 {notices.length}건</b></div>
        <p className="small muted" style={{ margin: '0 0 8px' }}>공고 상세에서 "관심 공고 저장"을 누르면 여기에 모입니다. 이 기기 브라우저에 저장됩니다.</p>
        <button className="btn primary" disabled={!notices.length} onClick={() => downloadIcs(notices)}>📅 관심 공고 일정 캘린더로 받기</button>
      </div>
      {!notices.length && (
        <div className="empty">
          <p className="muted">아직 저장한 공고가 없습니다.</p>
          <button className="btn" onClick={onBrowse}>공고 둘러보기</button>
        </div>
      )}
      {sorted.map((n) => (
        <div key={n.id} className="saved-row">
          <NoticeCard n={n} today={today} verdict={verdicts.get(n.id)} saved active={n.id === selectedId} onClick={() => onSelect(n.id)} />
          <button className="icon-btn unsave" aria-label="관심 해제" title="관심 해제" onClick={() => onUnsave(n.id)}>✕</button>
        </div>
      ))}
    </div>
  );
}

// 맞춤 패널 (D3): 충족/확인/불충족 개수 + 마감 임박
function MatchPanel({ notices, verdicts, touched, today, onSelect, onEditProfile }: {
  notices: Notice[]; verdicts: Map<string, Verdict>; touched: boolean; today: string;
  onSelect: (id: string) => void; onEditProfile: () => void;
}) {
  if (!touched) {
    return (
      <div className="panel cta">
        <div className="cta-copy">
          <b>내 조건으로 지원 가능한 공고 찾기</b>
          <p className="small">가점·자산·소득 입력하고 맞춤 단지 확인</p>
        </div>
        <button className="btn primary" onClick={onEditProfile}>내 조건 입력 →</button>
      </div>
    );
  }
  const count = { likely: 0, check: 0, no: 0 };
  for (const n of notices) count[verdicts.get(n.id) ?? 'no']++;
  const soon = notices
    .filter((n) => verdicts.get(n.id) !== 'no')
    .map((n) => ({ n, left: closingIn(n, today) }))
    .filter((x): x is { n: Notice; left: number } => x.left !== undefined)
    .sort((a, b) => a.left - b.left);
  return (
    <div className="panel">
      <div className="panel-head"><b>내 맞춤 현황</b><span className="beta-tag">베타</span></div>
      <div className="counts">
        <div className="count likely"><b>{count.likely}</b><span>조건 충족</span></div>
        <div className="count check"><b>{count.check}</b><span>추가 확인</span></div>
        <div className="count no"><b>{count.no}</b><span>불충족</span></div>
      </div>
      {soon.length > 0 && (
        <div className="soon">
          <span className="small"><b>⏰ 접수 마감 임박</b> ({SOON_DAYS}일 이내) {soon.length}건</span>
          <ul>
            {soon.slice(0, 3).map(({ n, left }) => (
              <li key={n.id}>
                <button className="link" onClick={() => onSelect(n.id)}>
                  <em>{left === 0 ? '오늘 마감' : `D-${left}`}</em> {n.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// 카드용 간결 분양가 표기 (예: '5.4억~15.6억')
function cardPrice(n: Notice): string | null {
  const ps = (n.models ?? []).map((m) => m.priceMax).filter((p): p is number => typeof p === 'number' && p > 0);
  if (!ps.length) return null;
  const fmt = (man: number) => (man >= 10000 ? `${(man / 10000).toFixed(1).replace(/\.0$/, '')}억` : `${man.toLocaleString()}만`);
  const min = Math.min(...ps);
  const max = Math.max(...ps);
  return min === max ? fmt(max) : `${fmt(min)}~${fmt(max)}`;
}

// 카드용 간결 전용면적 표기 (예: '전용 59~84㎡')
function cardArea(n: Notice): string | null {
  const as = (n.models ?? []).map((m) => exclusiveArea(m)).filter((a): a is number => typeof a === 'number' && a > 0).map((a) => Math.floor(a));
  if (!as.length) return null;
  const min = Math.min(...as);
  const max = Math.max(...as);
  return min === max ? `전용 ${min}㎡` : `전용 ${min}~${max}㎡`;
}

// 카드용 간결 위치 (예: '서울 동작구', '경기 수원시 권선구')
function shortLoc(n: Notice): string {
  if (!n.address) return n.region ?? '전국';
  const parts = n.address.trim().split(/\s+/);
  const s = parts.slice(0, 2).join(' ')
    .replace(/^서울특별시/, '서울').replace(/^경기도/, '경기').replace(/^인천광역시/, '인천')
    .replace(/^부산광역시/, '부산').replace(/^대구광역시/, '대구').replace(/^광주광역시/, '광주')
    .replace(/^대전광역시/, '대전').replace(/^울산광역시/, '울산').replace(/^세종특별자치시/, '세종')
    .replace(/^충청북도/, '충북').replace(/^충청남도/, '충남').replace(/^전북특별자치도|^전라북도/, '전북')
    .replace(/^전라남도/, '전남').replace(/^경상북도/, '경북').replace(/^경상남도/, '경남')
    .replace(/^강원특별자치도|^강원도/, '강원').replace(/^제주특별자치도/, '제주');
  return s || (n.region ?? '전국');
}

// 지난 공고 카드 요약: 공고일 + 1순위 최고 경쟁률·최저 당첨가점
function pastSummary(n: Notice): string {
  const parts = [`${n.dates.announce ?? ''} 공고`];
  const rates = (n.competition ?? []).map((c) => c.local?.rate ?? c.other?.rate).filter((r): r is number => r !== undefined && r > 0);
  if (rates.length) parts.push(`최고 ${Math.max(...rates).toFixed(1)}:1`);
  const mins = (n.scores ?? []).map((x) => x.min).filter((x): x is number => x !== undefined);
  if (mins.length) parts.push(`최저 ${Math.min(...mins)}점`);
  return parts.join(' · ');
}

const V_LABEL = { likely: '조건 충족', check: '추가 확인', no: '조건 불충족' } as const;
const V_ICON = { likely: '✓', check: '△', no: '✗' } as const;
const STATUS_RANK: Record<ReceiptStatus, number> = { open: 0, upcoming: 1, unknown: 2, waiting: 3, closed: 4 };

function NoticeCard({ n, today, verdict, saved, savedComplex, more = 0, idx, active, onClick }: {
  n: Notice; today: string; verdict?: Verdict; saved: boolean; savedComplex?: boolean; more?: number; idx?: number; active: boolean; onClick: () => void;
}) {
  const next = nextEvent(n, today);
  const dd = next ? dday(next.start, today) : null;
  const st = receiptStatus(n, today);
  const left = closingIn(n, today);
  const priceText = cardPrice(n);
  const areaText = cardArea(n);
  const shortCat: Record<Category, string> = { APT: 'APT', OFFICETEL: '오피스텔', REMNDR: '무순위', PBL_PVT_RENT: '민간임대', OPT: '임의공급', LH: 'LH', YOUTH: '청년안심' };
  const typeText = n.subType && n.subType.length <= 6 ? `${shortCat[n.category]} ${n.subType}` : shortCat[n.category];
  const rightTop = [priceText, n.totalUnits ? `${n.totalUnits.toLocaleString()}세대` : null].filter(Boolean).join(' · ');
  const ddayText = next ? (dd !== null && dd <= 0 ? 'D-Day' : `D-${dd}`) : null;
  const rightSub = next
    ? [areaText, ddayText ?? next.start.slice(5).replace('-', '.')].filter(Boolean).join(' · ')
    : st === 'closed'
      ? pastSummary(n)
      : areaText;

  return (
    <button className={`card ${active ? 'active' : ''} ${st === 'closed' || st === 'waiting' ? 'past' : ''}`} onClick={onClick}>
      <div className="card-top">
        {left !== undefined
          ? <span className="tag hot closing">{left === 0 ? '오늘 마감' : `마감 D-${left}`}</span>
          : <span className={`tag st-${st}`}>{RECEIPT_LABEL[st]}</span>}
        {verdict && <span className={`pill ${verdict}`}>{V_ICON[verdict]} {V_LABEL[verdict]}</span>}
        {savedComplex && <span className="tag hot">추가모집</span>}
        {n.removedAt && <span className="tag danger">취소 의심</span>}
        {!n.removedAt && recentlyChanged(n, today) && <span className="tag warn">일정 변경</span>}
        {!n.removedAt && !recentlyChanged(n, today) && n.corrected && <span className="tag warn">정정</span>}
        {more > 0 && <span className="tag more" title="같은 단지의 다른 공고는 상세 맨 아래에서 볼 수 있습니다">+{more}건</span>}
        {saved && <span className="star">★</span>}
      </div>
      <div className="card-main">
        <div className="card-left">
          <b className="card-title">{n.name}</b>
          <span className="muted small card-loc">{typeText} · {shortLoc(n)}</span>
        </div>
        {(rightTop || rightSub) && (
          <div className="card-right">
            {rightTop && <strong className="card-price">{rightTop}</strong>}
            {rightSub && <span className="muted small card-meta">{rightSub}</span>}
          </div>
        )}
      </div>
      {idx !== undefined && <span className="card-idx" aria-hidden="true">{String(idx).padStart(2, '0')}</span>}
    </button>
  );
}
