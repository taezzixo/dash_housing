#!/usr/bin/env node
// SEO: 빌드 후 공고별 정적 페이지(dist/n/<id>.html), 목록(dist/n/index.html), 지역/유형 허브,
// 독립 계산기(/calc/*), 청약 가이드(/guide/*), sitemap.xml, robots.txt 생성
// 검색엔진이 자바스크립트 없이도 풍부한 콘텐츠를 색인할 수 있게 하며, 얇은 공고(Thin Content)는 noindex 처리한다.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import {
  esc,
  adSlotBlock,
  renderLayout,
  GUIDES,
  renderGuideIndex,
  renderGuidePage,
  renderGajeomCalcPage,
  renderDepositCalcPage,
} from './lib/seo-content.mjs';

const DIST = 'dist';
const SITE = (process.env.SITE_URL ?? 'https://home.midas-box.com').replace(/\/$/, '');
const AD_CLIENT = process.env.VITE_ADSENSE_CLIENT ?? '';
const AD_SLOT = process.env.VITE_ADSENSE_SLOT ?? '';
const AD_SLOT_2 = process.env.VITE_ADSENSE_SLOT_2 || AD_SLOT;

const CAT = {
  APT: 'APT 분양',
  OFFICETEL: '오피스텔·도시형',
  REMNDR: '무순위·잔여세대',
  PBL_PVT_RENT: '공공지원 민간임대',
  OPT: '임의공급',
  LH: 'LH 분양·임대',
  YOUTH: '청년안심주택',
};

const DATE_LABEL = [
  ['announce', '모집공고'],
  ['specialStart', '특별공급 접수', 'specialEnd'],
  ['rank1Start', '1순위 접수', 'rank1End'],
  ['rank2Start', '2순위 접수', 'rank2End'],
  ['receiptStart', '청약 접수', 'receiptEnd'],
  ['winner', '당첨자 발표'],
  ['contractStart', '계약', 'contractEnd'],
];

const REGION_SLUGS = {
  서울: 'seoul',
  경기: 'gyeonggi',
  인천: 'incheon',
  부산: 'busan',
  대구: 'daegu',
  대전: 'daejeon',
  광주: 'gwangju',
  울산: 'ulsan',
  세종: 'sejong',
  강원: 'gangwon',
  충북: 'chungbuk',
  충남: 'chungnam',
  전북: 'jeonbuk',
  전남: 'jeonnam',
  경북: 'gyeongbuk',
  경남: 'gyeongnam',
  제주: 'jeju',
};

const TYPE_HUBS = [
  { slug: 'apt', cats: ['APT'], name: '전국 아파트(APT) 분양 청약 일정·분양가', short: 'APT 분양', desc: '전국 민영·국민 아파트 분양 일정, 주택형별 분양가, 1순위 경쟁률과 당첨가점을 확인하세요.' },
  { slug: 'remndr', cats: ['REMNDR', 'OPT'], name: '전국 무순위·줍줍·임의공급 청약 일정 모음', short: '무순위·줍줍', desc: '청약통장 없이 도전할 수 있는 무순위 사후접수, 계약취소 재공급, 임의공급 공고와 분양가를 매일 갱신합니다.' },
  { slug: 'officetel', cats: ['OFFICETEL', 'PBL_PVT_RENT'], name: '전국 오피스텔·도시형·민간임대 청약 일정', short: '오피스텔·민간임대', desc: '전국 오피스텔, 도시형생활주택, 공공지원 민간임대 청약 일정과 공급 세대수를 확인하세요.' },
  { slug: 'lh', cats: ['LH'], name: 'LH 공공분양·행복주택·국민임대·매입임대 공고 모음', short: 'LH 분양·임대', desc: '한국토지주택공사(LH) 주택 분양·임대 공고 일정과 2026년 자산·소득 기준을 한눈에 확인하세요.' },
  { slug: 'youth', cats: ['YOUTH'], name: '서울 청년안심주택 모집공고 일정 모음', short: '청년안심주택', desc: '서울주거포털 청년안심주택 공공임대·민간임대 모집공고 일정과 위치, 입주 자격을 확인하세요.' },
];

const PYEONG = 3.3058;
const fileId = (id) => id.replace(/[^A-Za-z0-9_-]/g, '_');

export function applyOverrides(notices, ov) {
  if (!ov) return notices;
  const hide = new Set(ov.hide ?? []);
  const out = notices
    .filter((n) => !hide.has(n.id))
    .map((n) => (ov.patch?.[n.id] ? { ...n, ...ov.patch[n.id] } : n));
  const ids = new Set(out.map((n) => n.id));
  for (const m of ov.manual ?? []) {
    if (m?.id && m.name && !ids.has(m.id) && !hide.has(m.id)) {
      out.push({ ...m, dates: m.dates ?? {}, category: m.category ?? 'LH', manual: true });
    }
  }
  return out;
}

/** 주택형·경쟁률·당첨가점 중 하나 이상 있어야 검색 색인 대상(Thin Content 방지) */
export function isIndexableNotice(n) {
  return Boolean(n.models?.length || n.competition?.length || n.scores?.length);
}

/** 공고별 실제 마지막 갱신일 추정 (sitemap lastmod 오염 방지) */
export function noticeLastMod(n, fallbackDate) {
  const lastChange = n.changes?.length ? n.changes[n.changes.length - 1]?.at : null;
  const candidates = [lastChange, n.dates?.winner, n.dates?.receiptEnd, n.dates?.announce, n.firstSeen].filter(
    (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
  );
  if (!candidates.length) return fallbackDate;
  candidates.sort();
  const latest = candidates[candidates.length - 1];
  return latest > fallbackDate ? fallbackDate : latest;
}

function schedule(n) {
  const d = n.dates ?? {};
  return DATE_LABEL.filter(([k]) => d[k]).map(([k, label, end]) => [
    label,
    d[k] + (end && d[end] && d[end] !== d[k] ? ` ~ ${d[end]}` : ''),
  ]);
}

function won(man) {
  if (!man || !Number.isFinite(man)) return '-';
  const eok = Math.floor(man / 10000);
  const rest = Math.round(man % 10000);
  if (!eok) return `${rest.toLocaleString()}만원`;
  return rest ? `${eok}억 ${rest.toLocaleString()}만원` : `${eok}억원`;
}

function unitTypeLabel(m) {
  if (m.label) return m.label;
  const match = String(m.type ?? '').match(/^0*(\d{2,3})\.\d+\s*([A-Za-z]*)/);
  return match ? `${match[1]}${match[2].toUpperCase()}` : m.type;
}

function exclusiveAreaOf(m) {
  if (m.exclusiveArea) return m.exclusiveArea;
  const match = String(m.type ?? '').match(/^0*(\d{2,3}\.\d+)/);
  if (match) return parseFloat(match[1]);
  return m.area;
}

function priceRangeOf(n) {
  const prices = (n.models ?? []).map((m) => m.priceMax).filter((p) => typeof p === 'number' && p > 0);
  if (!prices.length) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return { min, max, text: min === max ? won(max) : `${won(min)} ~ ${won(max)}` };
}

function depositGuideFor(region) {
  if (region === '서울' || region === '부산') return '85㎡ 이하 300만원 · 102㎡ 이하 600만원 · 135㎡ 이하 1,000만원';
  if (['인천', '대구', '광주', '대전', '울산'].includes(region)) return '85㎡ 이하 250만원 · 102㎡ 이하 400만원 · 135㎡ 이하 700만원';
  return '85㎡ 이하 200만원 · 102㎡ 이하 300만원 · 135㎡ 이하 400만원';
}

function districtOf(n) {
  return n.address?.trim().split(/\s+/)[1];
}

function calcNearbyScores(n, allNotices) {
  if (!allNotices?.length || !n.region) return null;
  const withScores = allNotices.filter(
    (o) => o.id !== n.id && o.region === n.region && o.scores?.some((s) => s.min !== undefined || s.avg !== undefined)
  );
  if (!withScores.length) return null;
  const dist = districtOf(n);
  const sameDist = dist ? withScores.filter((o) => districtOf(o) === dist) : [];
  const pick = sameDist.length ? sameDist : withScores;
  const mins = [];
  const maxs = [];
  const avgs = [];
  for (const o of pick) {
    for (const s of o.scores ?? []) {
      if (s.min !== undefined) mins.push(s.min);
      if (s.max !== undefined) maxs.push(s.max);
      if (s.avg !== undefined) avgs.push(s.avg);
    }
  }
  if (!mins.length && !avgs.length) return null;
  return {
    scope: sameDist.length ? `${n.region} ${dist}` : `${n.region} 전체`,
    count: pick.length,
    min: mins.length ? Math.min(...mins) : null,
    avg: avgs.length ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 10) / 10 : null,
    max: maxs.length ? Math.max(...maxs) : null,
  };
}

function fmtCompRate(x) {
  if (!x) return '-';
  if (x.rate === undefined) return `${x.req}건`;
  return x.rate < 0 ? `미달 (${x.req}건)` : `${Number(x.rate).toFixed(2)} : 1 (${x.req}건)`;
}

export function noticePage(n, { site, generatedAt, allNotices = [], activeIds = null, adClient = AD_CLIENT, adSlot = AD_SLOT, adSlot2 = AD_SLOT_2 }) {
  const slugId = fileId(n.id);
  const canonical = site ? `${site}/n/${slugId}` : '';
  const where = n.address ?? n.region ?? '';
  const sch = schedule(n);
  const first = sch.find(([l]) => l !== '모집공고');
  const models = (n.models ?? []).slice(0, 24);
  const priceRange = priceRangeOf(n);
  const indexable = isIndexableNotice(n);
  const nearby = calcNearbyScores(n, allNotices);
  const regionSlug = n.region ? REGION_SLUGS[n.region] : undefined;
  const isActive = activeIds ? activeIds.has(n.id) : true;

  // 주택형·분양가·경쟁률 보유 여부에 따라 검색 친화적 타이틀 구성 (모델 없는 기본 공고는 기존 포맷 유지)
  const title =
    priceRange && n.scores?.length
      ? `${n.name} 분양가·경쟁률·당첨가점·청약 일정 | 청약맵`
      : priceRange
        ? `${n.name} 분양가·평형·청약 일정·자격 | 청약맵`
        : `${n.name} 청약 일정·자격 | 청약맵`;

  const desc = [
    `${n.name}(${where || '전국'})`,
    `${CAT[n.category] ?? ''}${n.subType ? ` ${n.subType}` : ''}`,
    priceRange ? `분양가 ${priceRange.text}` : '',
    first ? `${first[0]} ${first[1]}` : '',
    '청약 일정, 주택형, 당첨가점, 내 조건 자격 판정을 확인하세요.',
  ]
    .filter(Boolean)
    .join(' · ')
    .replace(/\s+/g, ' ')
    .trim();

  // 자연어 핵심 요약 문단
  const summaryParts = [];
  summaryParts.push(
    `<strong>${esc(n.name)}</strong>은(는) ${esc(where || '대한민국')}에 공급되는 ${esc(CAT[n.category] ?? '청약')}${n.subType ? `(${esc(n.subType)})` : ''} 공고입니다.`
  );
  if (n.totalUnits) summaryParts.push(`총 공급 규모는 <strong>${n.totalUnits.toLocaleString()}세대</strong>입니다.`);
  if (priceRange) summaryParts.push(`주택형별 최고 분양가는 <strong>${esc(priceRange.text)}</strong> 범위로 책정되었습니다.`);
  if (first) summaryParts.push(`주요 청약 일정은 <strong>${esc(first[0])} ${esc(first[1])}</strong>이며${n.dates?.winner ? `, 당첨자 발표일은 <strong>${esc(n.dates.winner)}</strong>입니다.` : '입니다.'}`);
  if (n.flags?.priceCap) summaryParts.push('분양가상한제 적용 단지입니다.');
  if (n.flags?.speculative || n.flags?.adjusted) summaryParts.push('규제지역 요건(세대주·가입기간 24개월 등)을 반드시 확인하세요.');
  if (nearby && nearby.avg !== null) {
    summaryParts.push(`최근 1년간 ${esc(nearby.scope)} ${nearby.count}개 단지의 청약홈 당첨가점은 평균 <strong>${nearby.avg}점</strong>(최저 ${nearby.min ?? '-'}점 ~ 최고 ${nearby.max ?? '-'}점) 수준입니다.`);
  }

  // 같은 지역 다른 풍부한 공고 링크 (내부 링크 강화)
  const sameRegionLinks = allNotices
    .filter((o) => o.id !== n.id && o.region && o.region === n.region && isIndexableNotice(o))
    .slice(0, 6);

  // FAQ 항목 + JSON-LD
  const faqs = [];
  if (first) {
    faqs.push([
      `${n.name} 청약 접수 일정은 언제인가요?`,
      `${n.name}의 ${first[0]} 일정은 ${first[1]}입니다.${n.dates?.winner ? ` 당첨자 발표일은 ${n.dates.winner}입니다.` : ''} 정정 공고로 변동될 수 있으니 접수 전 공식 공고문을 확인하세요.`,
    ]);
  }
  if (priceRange) {
    faqs.push([
      `${n.name} 분양가는 얼마인가요?`,
      `청약홈 공개 데이터 기준 주택형별 최고 분양가는 ${priceRange.text}입니다. 층·향·발코니 확장 및 유상옵션에 따라 실제 총액은 달라질 수 있습니다.`,
    ]);
  }
  if (n.category === 'APT' && n.region) {
    faqs.push([
      `${n.name} 1순위 청약 예치금은 얼마가 필요한가요?`,
      `청약 예치금은 아파트 소재지가 아니라 신청자 주민등록상 거주지 기준으로 적용됩니다. 참고로 ${n.region} 거주자 기준은 ${depositGuideFor(n.region)}입니다.`,
    ]);
  }

  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: n.name,
      description: desc,
      dateModified: noticeLastMod(n, generatedAt.slice(0, 10)),
      ...(canonical ? { url: canonical } : {}),
      about: {
        '@type': 'Place',
        name: n.name,
        address: where,
        ...(n.lat ? { geo: { '@type': 'GeoCoordinates', latitude: n.lat, longitude: n.lng } } : {}),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '청약맵 홈', item: `${site}/` },
        regionSlug
          ? { '@type': 'ListItem', position: 2, name: `${n.region} 청약`, item: `${site}/region/${regionSlug}` }
          : { '@type': 'ListItem', position: 2, name: '전체 공고', item: `${site}/n/` },
        { '@type': 'ListItem', position: 3, name: n.name, ...(canonical ? { item: canonical } : {}) },
      ],
    },
  ];
  if (faqs.length) {
    ld.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map(([q, a]) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    });
  }

  const maxComp = (n.competition ?? [])
    .map((c) => c.local?.rate ?? c.other?.rate)
    .filter((r) => typeof r === 'number' && r > 0);

  const bodyHtml = `
    <p class="crumb"><a href="/">청약맵 홈</a> › ${regionSlug ? `<a href="/region/${regionSlug}">${esc(n.region)} 청약</a>` : '<a href="/n/">전체 공고</a>'} › ${esc(n.name)}</p>
    <div class="badges">
      <span class="badge">${esc(CAT[n.category] ?? '')}</span>
      ${n.subType ? `<span class="badge">${esc(n.subType)}</span>` : ''}
      <span class="badge ${isActive ? 'ok' : ''}">${isActive ? '진행·예정' : '종료·보관'}</span>
      ${n.flags?.priceCap ? '<span class="badge ok">분양가상한제</span>' : ''}
      ${n.flags?.speculative ? '<span class="badge hot">투기과열지구</span>' : ''}
      ${n.flags?.adjusted ? '<span class="badge hot">조정대상지역</span>' : ''}
    </div>
    <h1>${esc(n.name)}</h1>
    <p class="lead">${esc(where)}${n.totalUnits ? ` · 총 ${n.totalUnits.toLocaleString()}세대` : ''}${n.moveIn ? ` · 입주예정 ${esc(n.moveIn.slice(0, 4))}.${esc(n.moveIn.slice(4, 6))}` : ''}</p>

    <div class="card-grid">
      <div class="stat"><small>공급 유형 · 지역</small><b>${esc(CAT[n.category] ?? '-')} · ${esc(n.region ?? '전국')}</b></div>
      <div class="stat"><small>분양가 범위 (최고가 기준)</small><b>${priceRange ? esc(priceRange.text) : '공고문 확인'}</b></div>
      <div class="stat"><small>주요 일정</small><b>${first ? `${esc(first[0])} ${esc(first[1])}` : esc(n.dates?.announce ?? '공고문 확인')}</b></div>
      <div class="stat"><small>${maxComp.length ? '1순위 최고 경쟁률' : '공급 세대수'}</small><b>${maxComp.length ? `${Math.max(...maxComp).toFixed(1)} : 1` : n.totalUnits ? `${n.totalUnits.toLocaleString()}세대` : '공고문 확인'}</b></div>
    </div>

    <div class="summary-box">
      <p style="margin:0">${summaryParts.join(' ')}</p>
    </div>

    <div class="cta-box">
      <div>
        <strong>내 조건으로 지원 가능 여부 30초 판정</strong>
        <p>지도 위치 확인, 특별공급·1순위 판정, 내 가점 vs 인근 당첨가점 비교, 서류 체크리스트와 캘린더 알림(.ics)을 제공합니다.</p>
      </div>
      <div>
        <a class="btn primary" href="/?id=${encodeURIComponent(n.id)}">지도에서 보기 · 내 조건 판정 →</a>
        <a class="btn" href="/calc/gajeom">내 가점 계산</a>
      </div>
    </div>

    ${adSlotBlock(adClient, adSlot)}

    ${sch.length ? `<h2>청약 일정</h2><div class="table-wrap"><table><tbody>${sch.map(([l, v]) => `<tr><th>${esc(l)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>` : ''}

    ${
      models.length
        ? `<h2>주택형 · 전용면적 · 분양가</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>평형(타입)</th><th>전용면적</th><th>공급면적(약 평)</th><th>일반</th><th>특별</th><th>최고 분양가</th><th>평당가(참고)</th></tr></thead>
          <tbody>${models
            .map((m) => {
              const ex = exclusiveAreaOf(m);
              const sup = ex !== undefined && m.area !== undefined && m.area > ex + 0.01 ? m.area : undefined;
              const py = sup ? Math.round(sup / PYEONG) : ex ? Math.round(ex / PYEONG) : null;
              const ppp = m.priceMax && sup ? `${Math.round(m.priceMax / (sup / PYEONG)).toLocaleString()}만원` : '-';
              return `<tr>
                <td><strong>${esc(unitTypeLabel(m))}</strong> <span class="muted">(${esc(m.type)})</span></td>
                <td>${ex !== undefined ? `${ex.toFixed(1)}㎡` : '-'}</td>
                <td>${sup !== undefined ? `${sup.toFixed(1)}㎡ (약 ${py}평)` : py ? `약 ${py}평` : '-'}</td>
                <td>${m.general ?? '-'}</td>
                <td>${m.special ?? '-'}</td>
                <td><strong>${m.priceMax ? esc(won(m.priceMax)) : '-'}</strong></td>
                <td>${ppp}</td>
              </tr>`;
            })
            .join('')}</tbody>
        </table></div>`
        : ''
    }

    ${models.length ? adSlotBlock(adClient, adSlot2) : ''}

    ${
      n.competition?.length
        ? `<h2>1순위 청약 경쟁률</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>주택형</th><th>공급 세대</th><th>해당지역</th><th>기타지역</th></tr></thead>
          <tbody>${n.competition.map((c) => `<tr><td>${esc(c.type)}</td><td>${c.supply ?? '-'}</td><td>${esc(fmtCompRate(c.local))}</td><td>${esc(fmtCompRate(c.other))}</td></tr>`).join('')}</tbody>
        </table></div>`
        : ''
    }

    ${
      n.scores?.length
        ? `<h2>당첨 가점 (청약홈 발표)</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>주택형</th><th>거주지역</th><th>최저 가점</th><th>평균 가점</th><th>최고 가점</th></tr></thead>
          <tbody>${n.scores.map((s) => `<tr><td>${esc(s.type)}</td><td>${esc(s.reside ?? '-')}</td><td>${s.min ?? '-'}점</td><td><strong>${s.avg ?? '-'}점</strong></td><td>${s.max ?? '-'}점</td></tr>`).join('')}</tbody>
        </table></div>`
        : ''
    }

    ${
      nearby
        ? `<h2>인근 최근 1년 당첨가점 비교 (${esc(nearby.scope)})</h2>
        <div class="card-grid">
          <div class="stat"><small>비교 대상 단지</small><b>${nearby.count}개 단지</b></div>
          <div class="stat"><small>최저 당첨가점</small><b>${nearby.min ?? '-'}점</b></div>
          <div class="stat"><small>평균 당첨가점</small><b>${nearby.avg ?? '-'}점</b></div>
          <div class="stat"><small>최고 당첨가점</small><b>${nearby.max ?? '-'}점</b></div>
        </div>
        <p class="muted"><a href="/calc/gajeom">청약 가점 계산기</a>에서 내 84점 만점 가점을 계산해 인근 당첨가점과 바로 비교해 보세요.</p>`
        : ''
    }

    <h2>단지 기본 정보</h2>
    <div class="table-wrap"><table><tbody>
      ${n.address ? `<tr><th>공급 위치</th><td>${esc(n.address)}</td></tr>` : ''}
      ${n.developer ? `<tr><th>사업주체(시행)</th><td>${esc(n.developer)}</td></tr>` : ''}
      ${n.builder ? `<tr><th>시공사</th><td>${esc(n.builder)}</td></tr>` : ''}
      ${n.moveIn ? `<tr><th>입주 예정</th><td>${esc(n.moveIn.slice(0, 4))}년 ${esc(n.moveIn.slice(4, 6))}월</td></tr>` : ''}
      ${n.phone ? `<tr><th>분양 문의</th><td>${esc(n.phone)}</td></tr>` : ''}
      ${n.homepage ? `<tr><th>분양 홈페이지</th><td><a href="${esc(n.homepage)}" rel="nofollow noopener noreferrer" target="_blank">${esc(n.homepage.replace(/^https?:\/\//, '').slice(0, 50))}</a></td></tr>` : ''}
      ${n.url ? `<tr><th>공고 원문</th><td><a href="${esc(n.url)}" rel="nofollow noopener noreferrer" target="_blank">공식 공고문 보기 ↗</a></td></tr>` : ''}
    </tbody></table></div>

    ${
      faqs.length
        ? `<h2>자주 묻는 질문 (FAQ)</h2>
        ${faqs.map(([q, a]) => `<details class="faq" open><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}`
        : ''
    }

    ${
      sameRegionLinks.length
        ? `<h2>${esc(n.region)} 지역 다른 청약 공고</h2>
        <ul class="link-list">
          ${sameRegionLinks
            .map((o) => {
              const pr = priceRangeOf(o);
              return `<li><a href="/n/${fileId(o.id)}">${esc(o.name)}</a><span class="muted">${esc(CAT[o.category] ?? '')}${pr ? ` · ${esc(pr.text)}` : ''} · ${esc(o.dates?.announce ?? '')}</span></li>`;
            })
            .join('\n')}
        </ul>`
        : ''
    }

    <p class="muted" style="margin-top:24px">자동 수집한 공공데이터 기반 참고 정보이며 정정·취소될 수 있습니다. 청약 접수 전 반드시 공고 원문과 청약홈·LH에서 최종 내용을 확인하세요. 데이터 기준일: ${esc(generatedAt.slice(0, 10))}</p>
  `;

  return renderLayout({
    title,
    description: desc,
    canonical,
    activeNav: 'notices',
    robots: indexable ? 'index,follow' : 'noindex,follow',
    jsonLd: ld,
    adClient,
    bodyHtml,
  });
}

function renderRegionHub({ region, slug, active, archived, allRegions, generatedAt, site, adClient, adSlot }) {
  const canonical = site ? `${site}/region/${slug}` : '';
  const all = [...active, ...archived];
  const scoreVals = all.flatMap((n) => (n.scores ?? []).map((s) => s.avg ?? s.min)).filter((x) => typeof x === 'number');
  const avgScore = scoreVals.length ? (scoreVals.reduce((a, b) => a + b, 0) / scoreVals.length).toFixed(1) : null;
  const activeRich = active.filter(isIndexableNotice);
  const archiveRich = archived.filter(isIndexableNotice).slice(0, 40);

  const bodyHtml = `
    <p class="crumb"><a href="/">청약맵 홈</a> › <a href="/n/">전체 공고</a> › ${esc(region)} 청약</p>
    <h1>${esc(region)} 아파트·임대 청약 일정 및 분양가 (${generatedAt.slice(0, 4)})</h1>
    <p class="lead">${esc(region)} 지역의 진행 중·예정 청약 공고 <strong>${active.length}건</strong>과 최근 1년 분양·경쟁률·당첨가점 아카이브 <strong>${archived.length}건</strong>을 매일 자동 갱신합니다.</p>

    <div class="card-grid">
      <div class="stat"><small>진행·예정 공고</small><b>${active.length}건</b></div>
      <div class="stat"><small>최근 1년 아카이브</small><b>${archived.length}건</b></div>
      <div class="stat"><small>최근 1년 평균 당첨가점</small><b>${avgScore ? `${avgScore}점` : '집계 중'}</b></div>
      <div class="stat"><small>85㎡ 이하 1순위 예치금</small><b>${esc(depositGuideFor(region).split('·')[0].trim())}</b></div>
    </div>

    <div class="cta-box">
      <div>
        <strong>${esc(region)} 청약 지도에서 위치·자격 한눈에 보기</strong>
        <p>내 나이·통장·소득을 입력하면 ${esc(region)} 공고별 지원 가능 여부와 예상 가점을 바로 계산합니다.</p>
      </div>
      <div>
        <a class="btn primary" href="/">청약 지도 열기</a>
        <a class="btn" href="/calc/gajeom">가점 계산기</a>
      </div>
    </div>

    ${adSlotBlock(adClient, adSlot)}

    <h2>진행 중 · 접수 예정 공고 (${active.length}건)</h2>
    ${
      active.length
        ? `<ul class="link-list">${active
            .map((n) => {
              const pr = priceRangeOf(n);
              return `<li><div><a href="/n/${fileId(n.id)}">${esc(n.name)}</a><div class="muted">${esc(CAT[n.category] ?? '')}${n.subType ? ` · ${esc(n.subType)}` : ''}${pr ? ` · 분양가 ${esc(pr.text)}` : ''}</div></div><span class="muted">${esc(n.dates?.receiptStart ?? n.dates?.rank1Start ?? n.dates?.announce ?? '')}</span></li>`;
            })
            .join('\n')}</ul>`
        : `<p class="muted">현재 접수 진행·예정인 ${esc(region)} 공고가 없습니다. 아래 최근 1년 분양 이력과 경쟁률을 참고하세요.</p>`
    }

    <h2>${esc(region)} 최근 1년 주요 분양·경쟁률·당첨가점 (${archiveRich.length}건)</h2>
    ${
      archiveRich.length
        ? `<ul class="link-list">${archiveRich
            .map((n) => {
              const pr = priceRangeOf(n);
              const rates = (n.competition ?? []).map((c) => c.local?.rate ?? c.other?.rate).filter((r) => typeof r === 'number' && r > 0);
              const mins = (n.scores ?? []).map((s) => s.min).filter((s) => typeof s === 'number');
              return `<li><div><a href="/n/${fileId(n.id)}">${esc(n.name)}</a><div class="muted">${esc(CAT[n.category] ?? '')}${pr ? ` · ${esc(pr.text)}` : ''}${rates.length ? ` · 최고 ${Math.max(...rates).toFixed(1)}:1` : ''}${mins.length ? ` · 최저가점 ${Math.min(...mins)}점` : ''}</div></div><span class="muted">${esc(n.dates?.announce ?? '')}</span></li>`;
            })
            .join('\n')}</ul>`
        : `<p class="muted">최근 1년 상세 분양 이력이 없습니다.</p>`
    }

    <h2>${esc(region)} 민영주택 1순위 청약 예치금 기준</h2>
    <p>${esc(region)}에 주민등록을 둔 신청자의 면적별 예치금 기준은 <strong>${esc(depositGuideFor(region))}</strong>입니다. 자세한 계산은 <a href="/calc/deposit">청약 예치금·소득 자가진단기</a>와 <a href="/guide/first-rank">청약 1순위 조건 가이드</a>를 확인하세요.</p>

    ${adSlotBlock(adClient, adSlot)}

    <h2>다른 지역 청약 일정 보기</h2>
    <div class="chips">
      ${allRegions.map(([r, s]) => `<a class="chip" href="/region/${s}">${esc(r)}</a>`).join('')}
    </div>
    <p class="muted">데이터 갱신일: ${esc(generatedAt.slice(0, 10))} · 출처: 한국부동산원 청약홈, LH, 서울주거포털${activeRich.length ? '' : ''}</p>
  `;

  return renderLayout({
    title: `${region} 청약 일정·분양가·경쟁률 (${generatedAt.slice(0, 4)}) | 청약맵`,
    description: `${region} 진행 중 청약 ${active.length}건, 최근 1년 분양가·경쟁률·당첨가점 ${archived.length}건과 1순위 예치금 기준을 매일 업데이트합니다.`,
    canonical,
    activeNav: 'notices',
    adClient,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${region} 청약 일정 및 분양가`,
      ...(canonical ? { url: canonical } : {}),
    },
    bodyHtml,
  });
}

function renderTypeHub({ hub, active, archived, generatedAt, site, adClient, adSlot }) {
  const canonical = site ? `${site}/type/${hub.slug}` : '';
  const archiveList = archived.filter((n) => (hub.slug === 'lh' || hub.slug === 'youth' ? true : isIndexableNotice(n))).slice(0, 40);
  const bodyHtml = `
    <p class="crumb"><a href="/">청약맵 홈</a> › <a href="/n/">전체 공고</a> › ${esc(hub.short)}</p>
    <h1>${esc(hub.name)}</h1>
    <p class="lead">${esc(hub.desc)} 현재 진행·예정 <strong>${active.length}건</strong>, 최근 1년 아카이브 <strong>${archived.length}건</strong>이 등록되어 있습니다.</p>

    <div class="chips">
      ${TYPE_HUBS.map((h) => `<a class="chip" href="/type/${h.slug}">${esc(h.short)}</a>`).join('')}
    </div>

    ${adSlotBlock(adClient, adSlot)}

    <h2>진행 중 · 접수 예정 (${active.length}건)</h2>
    ${
      active.length
        ? `<ul class="link-list">${active
            .map((n) => {
              const pr = priceRangeOf(n);
              return `<li><div><a href="/n/${fileId(n.id)}">${esc(n.name)}</a><div class="muted">${esc(n.region ?? '전국')}${n.subType ? ` · ${esc(n.subType)}` : ''}${pr ? ` · ${esc(pr.text)}` : ''}</div></div><span class="muted">${esc(n.dates?.receiptStart ?? n.dates?.rank1Start ?? n.dates?.announce ?? '')}</span></li>`;
            })
            .join('\n')}</ul>`
        : '<p class="muted">현재 진행·예정 공고가 없습니다.</p>'
    }

    <h2>최근 1년 지난 공고 (${archiveList.length}건)</h2>
    <ul class="link-list">
      ${archiveList
        .map((n) => {
          const pr = priceRangeOf(n);
          return `<li><div><a href="/n/${fileId(n.id)}">${esc(n.name)}</a><div class="muted">${esc(n.region ?? '전국')}${pr ? ` · ${esc(pr.text)}` : ''}</div></div><span class="muted">${esc(n.dates?.announce ?? '')}</span></li>`;
        })
        .join('\n')}
    </ul>

    <div class="cta-box">
      <div>
        <strong>관련 가이드 &amp; 계산기</strong>
        <p>지원 자격과 자금 계획을 미리 확인하고 청약에 도전하세요.</p>
      </div>
      <div>
        <a class="btn primary" href="/">지도에서 보기</a>
        <a class="btn" href="/guide/">청약 가이드</a>
        <a class="btn" href="/calc/gajeom">가점 계산기</a>
      </div>
    </div>
  `;
  return renderLayout({
    title: `${hub.name} | 청약맵`,
    description: hub.desc,
    canonical,
    activeNav: 'notices',
    adClient,
    jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: hub.name, ...(canonical ? { url: canonical } : {}) },
    bodyHtml,
  });
}

async function main() {
  if (!existsSync(`${DIST}/data/notices.json`)) return console.log('prerender: dist/data/notices.json 없음 → 건너뜀');
  const file = JSON.parse(await readFile(`${DIST}/data/notices.json`, 'utf8'));
  const ov = existsSync(`${DIST}/data/overrides.json`) ? JSON.parse(await readFile(`${DIST}/data/overrides.json`, 'utf8')) : null;
  const arch = existsSync(`${DIST}/data/archive.json`) ? JSON.parse(await readFile(`${DIST}/data/archive.json`, 'utf8')).notices ?? [] : [];

  const activeNotices = applyOverrides(file.notices, ov);
  const activeIds = new Set(activeNotices.map((n) => n.id));
  const archiveNotices = applyOverrides(arch.filter((n) => !activeIds.has(n.id)), ov);
  const allNotices = [...activeNotices, ...archiveNotices];
  const todayStr = file.generatedAt.slice(0, 10);

  await Promise.all([
    mkdir(`${DIST}/n`, { recursive: true }),
    mkdir(`${DIST}/region`, { recursive: true }),
    mkdir(`${DIST}/type`, { recursive: true }),
    mkdir(`${DIST}/calc`, { recursive: true }),
    mkdir(`${DIST}/guide`, { recursive: true }),
  ]);

  const opts = { site: SITE, generatedAt: file.generatedAt, allNotices, activeIds, adClient: AD_CLIENT, adSlot: AD_SLOT };

  // 1. 개별 공고 상세 페이지 (/n/<id>.html)
  const indexableNotices = [];
  for (const n of allNotices) {
    await writeFile(`${DIST}/n/${fileId(n.id)}.html`, noticePage(n, opts));
    if (isIndexableNotice(n)) indexableNotices.push(n);
  }

  // 2. 지역별 허브 (/region/<slug>.html)
  const regionEntries = Object.entries(REGION_SLUGS).filter(([r]) => allNotices.some((n) => n.region === r));
  const regionUrls = [];
  const scoreStats = [];
  for (const [region, slug] of regionEntries) {
    const active = activeNotices.filter((n) => n.region === region);
    const archived = archiveNotices.filter((n) => n.region === region);
    await writeFile(
      `${DIST}/region/${slug}.html`,
      renderRegionHub({ region, slug, active, archived, allRegions: regionEntries, generatedAt: file.generatedAt, site: SITE, adClient: AD_CLIENT, adSlot: AD_SLOT })
    );
    regionUrls.push(`${SITE}/region/${slug}`);

    const scored = [...active, ...archived].filter((n) => n.scores?.length);
    const mins = scored.flatMap((n) => n.scores.map((s) => s.min)).filter((x) => typeof x === 'number');
    const avgs = scored.flatMap((n) => n.scores.map((s) => s.avg)).filter((x) => typeof x === 'number');
    const maxs = scored.flatMap((n) => n.scores.map((s) => s.max)).filter((x) => typeof x === 'number');
    if (scored.length && avgs.length) {
      scoreStats.push({
        region,
        slug,
        count: scored.length,
        min: mins.length ? Math.min(...mins) : '-',
        avg: (avgs.reduce((a, b) => a + b, 0) / avgs.length).toFixed(1),
        max: maxs.length ? Math.max(...maxs) : '-',
      });
    }
  }

  // 3. 유형별 허브 (/type/<slug>.html)
  const typeUrls = [];
  for (const hub of TYPE_HUBS) {
    const active = activeNotices.filter((n) => hub.cats.includes(n.category));
    const archived = archiveNotices.filter((n) => hub.cats.includes(n.category));
    await writeFile(
      `${DIST}/type/${hub.slug}.html`,
      renderTypeHub({ hub, active, archived, generatedAt: file.generatedAt, site: SITE, adClient: AD_CLIENT, adSlot: AD_SLOT })
    );
    typeUrls.push(`${SITE}/type/${hub.slug}`);
  }

  // 4. 전체 공고 목록 (/n/index.html)
  const byCatActive = {};
  for (const n of activeNotices) (byCatActive[n.category] ??= []).push(n);
  const indexHtml = renderLayout({
    title: '전국 청약 공고 목록 · 분양가·일정·경쟁률 | 청약맵',
    description: `청약홈·LH·서울 청년안심주택의 진행 중 공고 ${activeNotices.length}건과 최근 1년 아카이브 ${archiveNotices.length}건 목록입니다.`,
    canonical: SITE ? `${SITE}/n/` : '',
    activeNav: 'notices',
    adClient: AD_CLIENT,
    bodyHtml: `
      <p class="crumb"><a href="/">청약맵 홈</a> › 전체 공고 목록</p>
      <h1>전국 청약 공고 목록</h1>
      <p class="lead">매일 06:17 자동 갱신(${esc(todayStr)}) · 진행·예정 <strong>${activeNotices.length}건</strong> · 최근 1년 아카이브 <strong>${archiveNotices.length}건</strong></p>

      <h2>지역별 청약 바로가기</h2>
      <div class="chips">${regionEntries.map(([r, s]) => `<a class="chip" href="/region/${s}">${esc(r)}</a>`).join('')}</div>

      <h2>유형별 청약 바로가기</h2>
      <div class="chips">${TYPE_HUBS.map((h) => `<a class="chip" href="/type/${h.slug}">${esc(h.short)}</a>`).join('')}</div>

      ${adSlotBlock(AD_CLIENT, AD_SLOT)}

      ${Object.entries(byCatActive)
        .map(
          ([c, list]) =>
            `<h2>진행 중 ${esc(CAT[c] ?? c)} (${list.length}건)</h2><ul class="link-list">${list
              .map((n) => {
                const pr = priceRangeOf(n);
                return `<li><div><a href="/n/${fileId(n.id)}">${esc(n.name)}</a><div class="muted">${esc(n.region ?? '전국')}${pr ? ` · ${esc(pr.text)}` : ''}</div></div><span class="muted">${esc(n.dates?.announce ?? '')}</span></li>`;
              })
              .join('')}</ul>`
        )
        .join('\n')}

      <h2>최근 1년 상세 분양·경쟁률 아카이브 (상위 60건)</h2>
      <ul class="link-list">
        ${archiveNotices
          .filter(isIndexableNotice)
          .slice(0, 60)
          .map((n) => {
            const pr = priceRangeOf(n);
            return `<li><div><a href="/n/${fileId(n.id)}">${esc(n.name)}</a><div class="muted">${esc(n.region ?? '전국')} · ${esc(CAT[n.category] ?? '')}${pr ? ` · ${esc(pr.text)}` : ''}</div></div><span class="muted">${esc(n.dates?.announce ?? '')}</span></li>`;
          })
          .join('\n')}
      </ul>
    `,
  });
  await writeFile(`${DIST}/n/index.html`, indexHtml);

  // 5. 독립 계산기 (/calc/gajeom.html, /calc/deposit.html)
  await writeFile(`${DIST}/calc/gajeom.html`, renderGajeomCalcPage({ site: SITE, adClient: AD_CLIENT, adSlot: AD_SLOT, scoreStats }));
  await writeFile(`${DIST}/calc/deposit.html`, renderDepositCalcPage({ site: SITE, adClient: AD_CLIENT, adSlot: AD_SLOT }));

  // 6. 청약 가이드 허브 및 8편 아티클 (/guide/*)
  await writeFile(`${DIST}/guide/index.html`, renderGuideIndex({ site: SITE, adClient: AD_CLIENT, adSlot: AD_SLOT }));
  const guideUrls = [`${SITE}/guide/`];
  for (const g of GUIDES) {
    await writeFile(`${DIST}/guide/${g.slug}.html`, renderGuidePage(g, { site: SITE, adClient: AD_CLIENT, adSlot: AD_SLOT }));
    guideUrls.push(`${SITE}/guide/${g.slug}`);
  }

  // 7. ads.txt (VITE_ADSENSE_CLIENT 설정 시 자동 생성)
  if (AD_CLIENT && /^ca-pub-\d+$/.test(AD_CLIENT)) {
    const pub = AD_CLIENT.replace(/^ca-/, '');
    await writeFile(`${DIST}/ads.txt`, `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`);
  }

  // 8. sitemap.xml (고품질 색인 대상 URL만 포함 + 실제 갱신일 lastmod)
  if (SITE) {
    const entries = [
      { loc: `${SITE}/`, lastmod: todayStr },
      { loc: `${SITE}/n/`, lastmod: todayStr },
      { loc: `${SITE}/calc/gajeom`, lastmod: todayStr },
      { loc: `${SITE}/calc/deposit`, lastmod: todayStr },
      ...guideUrls.map((loc) => ({ loc, lastmod: '2026-12-30' })),
      ...regionUrls.map((loc) => ({ loc, lastmod: todayStr })),
      ...typeUrls.map((loc) => ({ loc, lastmod: todayStr })),
      { loc: `${SITE}/about`, lastmod: '2026-12-30' },
      { loc: `${SITE}/contact`, lastmod: '2026-12-30' },
      { loc: `${SITE}/privacy`, lastmod: '2026-12-30' },
      { loc: `${SITE}/terms`, lastmod: '2026-12-30' },
      ...indexableNotices.map((n) => ({ loc: `${SITE}/n/${fileId(n.id)}`, lastmod: noticeLastMod(n, todayStr) })),
    ];
    await writeFile(
      `${DIST}/sitemap.xml`,
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
        .map((e) => `<url><loc>${esc(e.loc)}</loc><lastmod>${esc(e.lastmod)}</lastmod></url>`)
        .join('\n')}\n</urlset>\n`
    );
  }

  await writeFile(
    `${DIST}/robots.txt`,
    `User-agent: *\nAllow: /\nDisallow: /admin.html\n${SITE ? `Sitemap: ${SITE}/sitemap.xml\n` : ''}`
  );

  console.log(
    `prerender: 전체 공고 ${allNotices.length}개 중 색인 대상 ${indexableNotices.length}개(Thin ${allNotices.length - indexableNotices.length}개 noindex), 지역 허브 ${regionUrls.length}개, 유형 허브 ${typeUrls.length}개, 계산기 2개, 가이드 ${GUIDES.length}편, sitemap.xml, robots.txt`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
