import { useEffect, useMemo, useRef, useState } from 'react';
import type { Notice } from '../types.ts';
import { closingIn } from '../lib/filters.ts';
import { dday, nextEvent } from '../lib/schedule.ts';

// 헤더 알림 벨: 관심 공고 중 7일 이내 일정·마감 임박 공고를 모아 보여준다 (서버 없이 이 기기 데이터만 사용)
const SEEN_KEY = 'dash_housing.notify.seen.v1';
const WINDOW_DAYS = 7;

interface Item { n: Notice; badge: string; hot: boolean; sub: string; order: number }

const md = (d: string) => d.slice(5).replace('-', '.');

export function buildAlerts(saved: Notice[], today: string): Item[] {
  const out: Item[] = [];
  for (const n of saved) {
    const left = closingIn(n, today);
    const next = nextEvent(n, today);
    if (left !== undefined) {
      out.push({ n, hot: true, badge: left === 0 ? '오늘 마감' : `마감 D-${left}`, sub: '청약 접수 마감 임박', order: left - 0.5 });
      continue;
    }
    if (!next) continue;
    const dd = dday(next.start, today);
    if (dd > WINDOW_DAYS) continue;
    out.push(
      dd <= 0
        ? { n, hot: false, badge: '진행 중', sub: `${next.kind}${next.end ? ` ~${md(next.end)}` : ''}`, order: 0 }
        : { n, hot: false, badge: `D-${dd}`, sub: `${next.kind} ${md(next.start)}`, order: dd },
    );
  }
  return out.sort((a, b) => a.order - b.order);
}

export function NotifyBell({ saved, today, onSelect, onBrowse }: {
  saved: Notice[]; today: string; onSelect: (id: string) => void; onBrowse: () => void;
}) {
  const [open, setOpen] = useState(false);
  const items = useMemo(() => buildAlerts(saved, today), [saved, today]);
  const sig = items.map((x) => `${x.n.id}:${x.badge}`).join('|');
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(SEEN_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const unread = items.length > 0 && sig !== seen;
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    try {
      localStorage.setItem(SEEN_KEY, sig);
    } catch {
      /* ignore */
    }
    setSeen(sig);
    const onDown = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, sig]);

  return (
    <div className="notify" ref={root}>
      <button type="button" className="bell-btn" aria-label={`알림${unread ? ` ${items.length}건` : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 9a6 6 0 1 1 12 0c0 4.2 1.6 6.1 2.4 6.9.3.3.1.8-.3.8H3.9c-.4 0-.6-.5-.3-.8C4.4 15.1 6 13.2 6 9Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M10 20.2a2.2 2.2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        {unread && <span className="bell-badge">{items.length > 9 ? '9+' : items.length}</span>}
      </button>
      {open && (
        <div className="notify-pop" role="dialog" aria-label="관심 공고 알림">
          <div className="notify-head">
            <b>알림</b>
            <span className="small muted">관심 공고 · {WINDOW_DAYS}일 이내</span>
          </div>
          {items.length ? (
            <ul className="notify-list">
              {items.map((x) => (
                <li key={x.n.id}>
                  <button type="button" className="notify-item" onClick={() => { setOpen(false); onSelect(x.n.id); }}>
                    <span className={`badge ${x.hot ? 'closing' : 'open'}`}>{x.badge}</span>
                    <span className="notify-txt">
                      <b>{x.n.name}</b>
                      <span>{x.sub}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="notify-empty">
              <p>{saved.length ? `관심 공고 ${saved.length}건 중 ${WINDOW_DAYS}일 이내 일정이 없습니다.` : '관심 공고를 저장하면 접수 시작·마감 일정을 여기서 알려드려요.'}</p>
              {!saved.length && <button type="button" className="btn small-btn" onClick={() => { setOpen(false); onBrowse(); }}>공고 둘러보기</button>}
            </div>
          )}
          <div className="notify-foot">이 기기에 저장된 관심 공고 기준입니다.</div>
        </div>
      )}
    </div>
  );
}
