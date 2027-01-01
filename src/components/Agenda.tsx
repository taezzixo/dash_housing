import { useMemo, useRef, useState } from 'react';
import { CATEGORY_LABEL, type Notice } from '../types.ts';
import { dday, eventsOf } from '../lib/schedule.ts';
import { buildMonth, formatDayLabel, hiddenBarsForDay, shiftMonth, type CalDot, type CalWeek } from '../lib/calendar.ts';
import { formatPriceRange, receiptStatus, receiptWindow } from '../lib/filters.ts';
import { RECEIPT_LABEL } from '../lib/filters.ts';
import { STATUS_COLOR, STATUS_SHORT } from '../config/tokens.ts';
import { downloadIcs } from './NoticeDetail.tsx';

interface Props {
  notices: Notice[];
  savedIds: string[];
  today: string;
  onSelect: (id: string) => void;
}

const MAX_LANES = 3; // 한 주에 보여 줄 접수 막대 줄 수. 넘치면 날짜 칸에 +N
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

// 일정 탭 (F2·F8): 월 캘린더 · 날짜별 목록 · +N 클릭 시 해당 날짜 전용 탭
export function Agenda({ notices, savedIds, today, onSelect }: Props) {
  const [view, setView] = useState<'month' | 'list' | 'day'>('month');
  const [onlySaved, setOnlySaved] = useState(false);
  const [ym, setYm] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const [dayOpened, setDayOpened] = useState(false);
  const [dayScope, setDayScope] = useState<'hidden' | 'all'>('hidden');
  const rootRef = useRef<HTMLDivElement>(null);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const saved = useMemo(() => notices.filter((n) => savedSet.has(n.id)), [notices, savedSet]);
  const shown = onlySaved ? saved : notices;
  const { weeks, dots } = useMemo(() => buildMonth(ym, shown, savedSet, today), [ym, shown, savedSet, today]);
  const noticeById = useMemo(() => new Map(shown.map((n) => [n.id, n])), [shown]);

  const scrollTop = () => rootRef.current?.closest('.pane-side')?.scrollTo({ top: 0 });

  const openDayTab = (d: string, scope: 'hidden' | 'all') => {
    setDay(d);
    setDayScope(scope);
    setDayOpened(true);
    setView('day');
    scrollTop();
  };

  // 현재 선택된 날짜(day)의 달력 막대 목록 (숨겨진 +N건 / 전체)
  const dayData = useMemo(() => {
    const week = weeks.find((w) => w.days.includes(day));
    const hiddenIds = new Set(week ? hiddenBarsForDay(week, day, MAX_LANES).map((b) => b.noticeId) : []);
    const allFromWeek = week
      ? week.bars
          .filter((b) => b.start <= day && b.end >= day)
          .map((b) => noticeById.get(b.noticeId))
          .filter((n): n is Notice => Boolean(n))
      : shown.filter((n) => {
          const w = receiptWindow(n);
          return Boolean(w.start && w.start <= day && (w.end ?? w.start) >= day);
        });
    const hidden = allFromWeek.filter((n) => hiddenIds.has(n.id));
    return { all: allFromWeek, hidden, dots: dots.get(day) ?? [] };
  }, [weeks, day, noticeById, shown, dots]);

  const dayTabCount = dayScope === 'hidden' && dayData.hidden.length > 0 ? `+${dayData.hidden.length}` : `${dayData.all.length}`;

  return (
    <div className="agenda" ref={rootRef}>
      <div className="agenda-head">
        <div className="seg" role="tablist" aria-label="일정 보기 방식">
          <button role="tab" aria-selected={view === 'month'} className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>월 캘린더</button>
          <button role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>날짜별 목록</button>
          {dayOpened && (
            <button role="tab" aria-selected={view === 'day'} className={view === 'day' ? 'on' : ''} onClick={() => setView('day')}>
              {+day.slice(5, 7)}.{+day.slice(8)} ({dayTabCount})
            </button>
          )}
        </div>
        <label className="check small">
          <input type="checkbox" checked={onlySaved} onChange={(e) => setOnlySaved(e.target.checked)} />
          관심 공고만 ({saved.length})
        </label>
      </div>

      {view === 'month' ? (
        <MonthView
          ym={ym}
          setYm={setYm}
          day={day}
          setDay={setDay}
          weeks={weeks}
          dots={dots}
          dayAll={dayData.all}
          dayHiddenCount={dayData.hidden.length}
          dayDots={dayData.dots}
          savedSet={savedSet}
          today={today}
          onSelect={onSelect}
          onOpenDay={openDayTab}
        />
      ) : view === 'day' ? (
        <DayTabView
          day={day}
          today={today}
          scope={dayScope}
          setScope={setDayScope}
          all={dayData.all}
          hidden={dayData.hidden}
          dots={dayData.dots}
          savedSet={savedSet}
          onSelect={onSelect}
          onBack={() => setView('month')}
        />
      ) : (
        <ListView notices={shown} savedIds={savedIds} today={today} onSelect={onSelect} />
      )}

      <div className="ics-box">
        <button className="btn small-btn" disabled={!saved.length} onClick={() => downloadIcs(saved)}>📅 내 캘린더에도 추가 (관심 공고 {saved.length}건)</button>
        <p className="muted small">.ics 파일을 열면 폰 캘린더에 일정이 추가되고, 각 일정 전날 오전 9시에 알림이 옵니다. 아이폰 인앱 브라우저에서는 다운로드가 막힐 수 있습니다.</p>
      </div>
    </div>
  );
}

function MonthView({ ym, setYm, day, setDay, weeks, dots, dayAll, dayHiddenCount, dayDots, savedSet, today, onSelect, onOpenDay }: {
  ym: string;
  setYm: (v: string) => void;
  day: string;
  setDay: (v: string) => void;
  weeks: CalWeek[];
  dots: Map<string, CalDot[]>;
  dayAll: Notice[];
  dayHiddenCount: number;
  dayDots: CalDot[];
  savedSet: Set<string>;
  today: string;
  onSelect: (id: string) => void;
  onOpenDay: (d: string, scope: 'hidden' | 'all') => void;
}) {
  const [y, m] = ym.split('-').map(Number);

  return (
    <div className="cal">
      <div className="cal-nav">
        <button className="icon-btn" aria-label="이전 달" onClick={() => setYm(shiftMonth(ym, -1))}>‹</button>
        <b>{y}년 {m}월</b>
        <button className="icon-btn" aria-label="다음 달" onClick={() => setYm(shiftMonth(ym, 1))}>›</button>
        {ym !== today.slice(0, 7) && <button className="btn small-btn" onClick={() => { setYm(today.slice(0, 7)); setDay(today); }}>오늘</button>}
      </div>
      <div className="cal-legend small muted">
        {(['open', 'upcoming', 'waiting', 'closed'] as const).map((s) => <span key={s}><i style={{ background: STATUS_COLOR[s] }} />{STATUS_SHORT[s]}</span>)}
        <span><i className="dot win" />발표</span><span><i className="dot con" />계약 (관심 공고)</span>
      </div>
      <div className="cal-grid" role="grid" aria-label={`${y}년 ${m}월 청약 접수 일정`}>
        <div className="cal-week cal-dow" role="row">{WEEK.map((w, i) => <span key={w} role="columnheader" className={i === 0 ? 'sun' : i === 6 ? 'sat' : ''}>{w}</span>)}</div>
        {weeks.map((w) => {
          const hiddenCounts = w.days.map((d) => hiddenBarsForDay(w, d, MAX_LANES).length);
          const lanes = Math.min(w.lanes, MAX_LANES);
          return (
            <div key={w.days[0]} className="cal-week" role="row" style={{ gridTemplateRows: `22px repeat(${lanes}, 18px) minmax(18px, auto)` }}>
              {w.days.map((d, i) => (
                <button key={d} role="gridcell" aria-selected={d === day} style={{ gridColumn: i + 1, gridRow: `1 / span ${lanes + 2}` }}
                  className={`cal-day${d.slice(0, 7) !== ym ? ' out' : ''}${d === today ? ' today' : ''}${d === day ? ' sel' : ''}${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}`}
                  onClick={() => setDay(d)} aria-label={`${+d.slice(5, 7)}월 ${+d.slice(8)}일`}>
                  <span className="cal-num">{+d.slice(8)}</span>
                </button>
              ))}
              {w.bars.filter((b) => b.lane < MAX_LANES).map((b) => (
                <button key={b.noticeId + b.start} className={`cal-bar${b.contStart ? ' cs' : ''}${b.contEnd ? ' ce' : ''}${b.saved ? ' saved' : ''}`}
                  style={{ gridColumn: `${b.col + 1} / span ${b.span}`, gridRow: b.lane + 2, background: STATUS_COLOR[b.status] }}
                  title={`${b.name} · ${STATUS_SHORT[b.status]}`} onClick={() => onSelect(b.noticeId)}>
                  {b.saved && '★ '}{b.name}
                </button>
              ))}
              {w.days.map((d, i) => {
                const ds = dots.get(d);
                if (!hiddenCounts[i] && !ds) return null;
                return (
                  <span key={'x' + d} className="cal-extra" style={{ gridColumn: i + 1, gridRow: lanes + 2 }}>
                    {ds?.slice(0, 3).map((x) => <i key={x.noticeId + x.kind} className={`dot ${x.kind === '발표' ? 'win' : 'con'}`} title={`${x.kind} · ${x.name}`} />)}
                    {hiddenCounts[i] > 0 && (
                      <button
                        type="button"
                        className="more"
                        aria-label={`${+d.slice(5, 7)}월 ${+d.slice(8)}일 숨겨진 공고 ${hiddenCounts[i]}건 탭에서 보기`}
                        onClick={(e) => { e.stopPropagation(); onOpenDay(d, 'hidden'); }}
                      >
                        +{hiddenCounts[i]}
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="cal-day-list">
        <div className="cal-day-head">
          <b>{formatDayLabel(day)}{day === today ? ' (오늘)' : ''} · {dayAll.length}건</b>
          {dayAll.length > 0 && (
            <button type="button" className="link small" onClick={() => onOpenDay(day, dayHiddenCount > 0 ? 'hidden' : 'all')}>
              {dayHiddenCount > 0 ? `+${dayHiddenCount}건 탭에서 보기 →` : '탭에서 보기 →'}
            </button>
          )}
        </div>
        {!dayAll.length && !dayDots.length && <p className="muted small">이 날 접수 중인 공고가 없습니다.</p>}
        <ul>
          {dayDots.map((x) => (
            <li key={x.noticeId + x.kind}>
              <button className="link" onClick={() => onSelect(x.noticeId)}><i className={`dot ${x.kind === '발표' ? 'win' : 'con'}`} /> ★ [{x.kind === '발표' ? '당첨자 발표' : '계약'}] {x.name}</button>
            </li>
          ))}
          {dayAll.map((n) => {
            const w = receiptWindow(n);
            const left = w.end ? dday(w.end, day) : null;
            return (
              <li key={n.id}>
                <button className="link" onClick={() => onSelect(n.id)}>
                  {savedSet.has(n.id) && '★ '}{n.name}
                  {w.start && (
                    <small className="muted"> · 접수 {w.start.slice(5).replace('-', '.')}~{(w.end ?? w.start).slice(5).replace('-', '.')}{left === 0 ? ' · 이 날 마감' : ''}</small>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// +N 클릭 시 열리는 해당 날짜 전용 공고 목록 탭
function DayTabView({ day, today, scope, setScope, all, hidden, dots, savedSet, onSelect, onBack }: {
  day: string;
  today: string;
  scope: 'hidden' | 'all';
  setScope: (s: 'hidden' | 'all') => void;
  all: Notice[];
  hidden: Notice[];
  dots: CalDot[];
  savedSet: Set<string>;
  onSelect: (id: string) => void;
  onBack: () => void;
}) {
  const activeScope = scope === 'hidden' && hidden.length > 0 ? 'hidden' : 'all';
  const items = activeScope === 'hidden' ? hidden : all;

  return (
    <div className="day-tab">
      <div className="day-tab-head">
        <button type="button" className="btn small-btn" onClick={onBack}>← 캘린더</button>
        <div className="day-tab-title">
          <b>{formatDayLabel(day)}{day === today ? ' (오늘)' : ''}</b>
          <span className="small muted num">
            {activeScope === 'hidden' ? `달력 외 +${hidden.length}건 (전체 ${all.length}건)` : `접수 공고 총 ${all.length}건`}
          </span>
        </div>
      </div>

      {hidden.length > 0 && (
        <div className="day-filter-chips" role="group" aria-label="표시 공고 범위">
          <button type="button" className={`chip${activeScope === 'hidden' ? ' on' : ''}`} aria-pressed={activeScope === 'hidden'} onClick={() => setScope('hidden')}>
            달력 외 +{hidden.length}건
          </button>
          <button type="button" className={`chip${activeScope === 'all' ? ' on' : ''}`} aria-pressed={activeScope === 'all'} onClick={() => setScope('all')}>
            이 날 전체 {all.length}건
          </button>
        </div>
      )}

      {dots.length > 0 && (
        <ul className="day-dots">
          {dots.map((x) => (
            <li key={x.noticeId + x.kind}>
              <button type="button" className="link" onClick={() => onSelect(x.noticeId)}>
                <i className={`dot ${x.kind === '발표' ? 'win' : 'con'}`} /> ★ [{x.kind === '발표' ? '당첨자 발표' : '계약'}] {x.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {items.length > 0 ? (
        <div className="day-cards">
          {items.map((n) => {
            const st = receiptStatus(n, today);
            const w = receiptWindow(n);
            const closingThisDay = w.end ? dday(w.end, day) === 0 : false;
            const price = formatPriceRange(n);
            const period = w.start ? `${w.start.slice(5).replace('-', '.')}~${(w.end ?? w.start).slice(5).replace('-', '.')}` : null;
            return (
              <button key={n.id} type="button" className={`card day-card${st === 'closed' || st === 'waiting' ? ' past' : ''}`} onClick={() => onSelect(n.id)}>
                <div className="card-top">
                  <span className={`tag st-${st}`}>{RECEIPT_LABEL[st]}</span>
                  {closingThisDay && <span className="tag hot">이 날 마감</span>}
                  {savedSet.has(n.id) && <span className="star">★</span>}
                </div>
                <div className="card-main">
                  <div className="card-left">
                    <b className="card-title">{n.name}</b>
                    <span className="card-loc">{CATEGORY_LABEL[n.category]} · {n.region ?? '전국'}</span>
                  </div>
                  {(price || period) && (
                    <div className="card-right">
                      {price && <strong className="card-price">{price}</strong>}
                      {period && <span className="card-meta">접수 {period}</span>}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="muted empty">이 날 조건에 맞는 접수 공고가 없습니다.</p>
      )}
    </div>
  );
}

// 날짜별 목록 (다가오는 일정)
function ListView({ notices, savedIds, today, onSelect }: Props) {
  const events = notices
    .flatMap(eventsOf)
    .filter((e) => (e.end ?? e.start) >= today)
    .sort((a, b) => a.start.localeCompare(b.start));
  const byDate = new Map<string, typeof events>();
  for (const e of events) {
    const key = e.start < today ? today : e.start;
    byDate.set(key, [...(byDate.get(key) ?? []), e]);
  }
  return (
    <div className="agenda-list">
      {[...byDate.entries()].slice(0, 60).map(([date, list]) => {
        const dd = dday(date, today);
        return (
          <div key={date} className="agenda-day">
            <div className="agenda-date">
              <b>{date.slice(5).replace('-', '.')}</b>
              <span className="muted">{dd === 0 ? '오늘' : `D-${dd}`}</span>
            </div>
            <ul>
              {list.map((e) => (
                <li key={e.noticeId + e.kind}>
                  <button className="link" onClick={() => onSelect(e.noticeId)}>
                    {savedIds.includes(e.noticeId) && '★ '}
                    {e.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {!events.length && <p className="muted empty">다가오는 일정이 없습니다.</p>}
    </div>
  );
}
