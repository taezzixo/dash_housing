// 정적 SEO 페이지 공통 레이아웃, 애드센스 슬롯, 독립 계산기(/calc/*), 오리지널 청약 가이드(/guide/*) 생성 모듈
// 외부 런타임 의존성 없이 순수 HTML/CSS/바닐라 JS 정적 페이지를 생성한다.

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function adHeadScript(adClient) {
  if (!adClient) return '';
  return `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(adClient)}" crossorigin="anonymous"></script>`;
}

export function adSlotBlock(adClient, adSlot, label = 'AD · Google 애드센스') {
  if (!adClient || !adSlot) return '';
  return `<aside class="ad-wrap" aria-label="광고"><span class="ad-label">${esc(label)}</span><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(adClient)}" data-ad-slot="${esc(adSlot)}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle = window.adsbygoogle || []).push({});</script></aside>`;
}

const BRAND_SVG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5H4.5A1.5 1.5 0 0 1 3 20v-9.5Z" fill="currentColor" fill-opacity=".15" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.5 21.5V14h5v7.5" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;

const THEME_INIT_SCRIPT = `<script>(function(){try{var m=localStorage.getItem('dash_housing.theme.v1')||'system';var d=m==='dark'||(m==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.dataset.themeMode=m;}catch(e){document.documentElement.dataset.theme='light';}})();</script>`;
const THEME_BIND_SCRIPT = `<script>(function(){var k='dash_housing.theme.v1';var btns=document.querySelectorAll('.theme-switch button');function apply(m){var d=m==='dark'||(m==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.dataset.themeMode=m;try{localStorage.setItem(k,m);}catch(e){}btns.forEach(function(b){var on=b.getAttribute('data-theme-opt')===m;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});}var cur='system';try{cur=localStorage.getItem(k)||'system';}catch(e){}apply(cur);btns.forEach(function(b){b.addEventListener('click',function(){apply(b.getAttribute('data-theme-opt'));});});if(window.matchMedia){var mq=window.matchMedia('(prefers-color-scheme: dark)');mq.addEventListener&&mq.addEventListener('change',function(){if((localStorage.getItem(k)||'system')==='system')apply('system');});}})();</script>`;
const THEME_SWITCH_HTML = `<div class="theme-switch" role="group" aria-label="화면 테마 선택"><button type="button" data-theme-opt="light">화이트</button><button type="button" data-theme-opt="dark">블랙</button><button type="button" data-theme-opt="system">시스템</button></div>`;

export function renderLayout({
  title,
  description,
  canonical,
  activeNav = '',
  robots = 'index,follow',
  jsonLd = [],
  adClient = '',
  bodyHtml,
}) {
  const navItems = [
    ['map', '/', '지도'],
    ['notices', '/n/', '전체 공고'],
    ['calc', '/calc/gajeom', '가점 계산기'],
    ['deposit', '/calc/deposit', '예치금·소득 진단'],
    ['guide', '/guide/', '청약 가이드'],
    ['about', '/about', '소개'],
  ];
  const ldBlocks = (Array.isArray(jsonLd) ? jsonLd : [jsonLd])
    .filter(Boolean)
    .map((obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`)
    .join('\n');

  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="${esc(robots)}">
  <meta name="theme-color" content="#3B66F5">
  ${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
  <meta property="og:site_name" content="청약맵 (Midas Box)">
  <meta property="og:type" content="website">
  ${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🏠</text></svg>">
  <link rel="stylesheet" href="/policy.css">
  ${THEME_INIT_SCRIPT}
  ${adHeadScript(adClient)}
  ${ldBlocks}
</head>
<body>
  <header class="site-header">
    <div class="inner">
      <a class="brand" href="/">${BRAND_SVG}청약맵 <small>베타</small></a>
      <nav class="nav" aria-label="주요 메뉴">
        ${navItems.map(([k, href, label]) => `<a${activeNav === k ? ' class="on"' : ''} href="${href}">${label}</a>`).join('')}
      </nav>
      ${THEME_SWITCH_HTML}
    </div>
  </header>
  <main>
    ${bodyHtml}
  </main>
  <footer class="site-footer">
    <div class="inner">
      <span>© 2026 Midas Box · 청약맵 (공공데이터 기반 참고용 안내)</span>
      <span><a href="/contact">문의</a> · <a href="/privacy">개인정보처리방침</a> · <a href="/terms">이용약관</a></span>
    </div>
  </footer>
  ${THEME_BIND_SCRIPT}
</body>
</html>`;
}

export const GUIDES = [
  {
    slug: 'first-rank',
    category: '기본 자격',
    title: '2026~2027 아파트 청약 1순위 조건 완벽 정리 (수도권·지방·예치금)',
    shortTitle: '아파트 청약 1순위 조건 완벽 정리',
    description: '민영주택·국민주택 1순위 청약통장 가입기간, 납입횟수, 지역·면적별 예치금 기준과 투기과열지구 세대주 요건을 한눈에 정리했습니다.',
    updated: '2026-12-30',
    keywords: '청약 1순위 조건, 청약 예치금, 민영주택, 국민주택, 세대주 요건',
    body: `
      <p>아파트 청약을 처음 준비할 때 가장 먼저 확인해야 하는 기준이 <strong>일반공급 1순위 요건</strong>입니다. 아파트는 크게 민간 건설사가 공급하는 <strong>민영주택</strong>과 LH·지방공사 등 공공이 공급하는 <strong>국민주택(공공분양)</strong>으로 나뉘며, 1순위 판단 방식이 다릅니다.</p>

      <h2>1. 청약통장 가입기간 기준 (지역별)</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>지역 구분</th><th>민영주택 1순위</th><th>국민주택 1순위</th></tr></thead>
          <tbody>
            <tr><td>투기과열지구 · 청약과열지역</td><td>가입 24개월 이상 + 예치금 충족</td><td>가입 24개월 이상 + 월 납입 24회 이상</td></tr>
            <tr><td>수도권 (서울·경기·인천, 비규제)</td><td>가입 12개월 이상 + 예치금 충족</td><td>가입 12개월 이상 + 월 납입 12회 이상</td></tr>
            <tr><td>수도권 외 지방 (비규제)</td><td>가입 6개월 이상 + 예치금 충족</td><td>가입 6개월 이상 + 월 납입 6회 이상</td></tr>
          </tbody>
        </table>
      </div>
      <p>※ 국민주택은 2024년 말부터 월 납입 인정 한도가 10만 원에서 25만 원으로 상향되어, 저축총액 경쟁 시 월 25만 원 납입 여부가 당락에 큰 영향을 미칩니다.</p>

      <h2>2. 민영주택 지역·전용면적별 청약 예치금 기준</h2>
      <p>예치금 기준은 청약하는 아파트 소재지가 아니라 <strong>청약 신청자 본인의 주민등록상 거주지</strong>를 기준으로 적용합니다. 입주자모집공고일 당일까지 예치금이 통장에 들어 있어야 합니다.</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th>신청자 거주지</th><th>85㎡ 이하</th><th>102㎡ 이하</th><th>135㎡ 이하</th><th>모든 면적</th></tr></thead>
          <tbody>
            <tr><td>서울특별시 · 부산광역시</td><td>300만원</td><td>600만원</td><td>1,000만원</td><td>1,500만원</td></tr>
            <tr><td>기타 광역시 (인천·대구·광주·대전·울산)</td><td>250만원</td><td>400만원</td><td>700만원</td><td>1,000만원</td></tr>
            <tr><td>기타 시·군 (경기도·도 단위)</td><td>200만원</td><td>300만원</td><td>400만원</td><td>500만원</td></tr>
          </tbody>
        </table>
      </div>

      <h2>3. 규제지역(투기과열지구·조정대상지역) 추가 요건</h2>
      <ul>
        <li><strong>세대주 요건:</strong> 규제지역은 세대주만 1순위 청약이 가능합니다. 비규제지역은 세대원도 1순위 청약이 가능합니다.</li>
        <li><strong>과거 5년 이내 당첨 제한:</strong> 세대원 중 과거 5년 이내 다른 주택에 당첨된 이력이 있으면 규제지역 1순위에서 제외됩니다.</li>
        <li><strong>2주택 이상 소유 제한:</strong> 규제지역에서는 2주택 이상 소유 세대는 1순위로 신청할 수 없으며, 1주택자도 추첨제 물량만 노릴 수 있습니다.</li>
        <li><strong>해당지역 우선공급 거주기간:</strong> 서울·수도권 대규모 택지나 투기과열지구는 통상 해당 지역 1~2년 이상 계속 거주자에게 우선공급합니다.</li>
      </ul>

      <h2>4. 민영주택 가점제 vs 추첨제 비율 체크</h2>
      <p>비규제지역 전용 85㎡ 이하는 가점제 40% + 추첨제 60%, 전용 85㎡ 초과는 추첨제 100%가 기본입니다. 반면 투기과열지구는 전용 60㎡ 이하 가점제 40%·추첨제 60%, 60~85㎡ 가점제 70%·추첨제 30%, 85㎡ 초과 가점제 80%·추첨제 20%로 가점 비중이 높습니다.</p>
    `,
    faqs: [
      ['예치금은 청약 당일에 입금해도 되나요?', '반드시 입주자모집공고일 당일까지 예치 기준 금액을 충족해야 합니다. 공고일 이후 입금하면 1순위 예치금 미달로 부적격 처리됩니다.'],
      ['경기도 거주자가 서울 아파트 84㎡에 청약할 때 예치금은 얼마인가요?', '예치금은 신청자 거주지 기준이므로 경기도(기타 시·군) 기준인 200만 원만 충족하면 됩니다.'],
    ],
  },
  {
    slug: 'gajeom-strategy',
    category: '가점 전략',
    title: '청약 가점제 84점 계산법과 배우자 통장 합산·부양가족 주의사항',
    shortTitle: '청약 가점제 84점 계산법과 주의사항',
    description: '무주택기간(32점), 부양가족수(35점), 청약통장 가입기간(17점) 산정 공식과 배우자 통장 최대 3점 합산 규칙, 실수하기 쉬운 부적격 사례를 정리했습니다.',
    updated: '2026-12-30',
    keywords: '청약 가점 계산법, 84점 만점, 배우자 통장 합산, 부양가족 기준, 무주택기간',
    body: `
      <p>민영주택 일반공급 가점제는 <strong>무주택기간(32점) + 부양가족수(35점) + 청약통장 가입기간(17점) = 총 84점 만점</strong>으로 당첨자를 가릅니다. 단 1점 오기재로도 부적격 당첨 처리되어 최대 1년간 청약이 제한될 수 있으므로 정확한 산정 기준을 숙지해야 합니다.</p>

      <h2>1. 항목별 배점 구조 요약</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>항목</th><th>최대 점수</th><th>계산 방식</th><th>핵심 기준일</th></tr></thead>
          <tbody>
            <tr><td>무주택기간</td><td>32점</td><td>1년 미만 2점, 이후 1년마다 +2점 (15년 이상 32점)</td><td>만 30세 도달일과 혼인신고일 중 빠른 날 (유주택자는 0점)</td></tr>
            <tr><td>부양가족수</td><td>35점</td><td>0명 5점, 1명마다 +5점 (6명 이상 35점)</td><td>입주자모집공고일 기준 주민등록표 등재 세대원</td></tr>
            <tr><td>청약통장 가입기간</td><td>17점</td><td>6개월 미만 1점, 6개월~1년 2점, 이후 매년 +1점 (15년 이상 17점)</td><td>통장 최초 가입일 + 배우자 통장 50% 합산(최대 3점)</td></tr>
          </tbody>
        </table>
      </div>

      <h2>2. 배우자 청약통장 가입기간 합산 (최대 3점)</h2>
      <p>2024년 3월 25일 이후 모집공고부터는 민영주택 가점제에서 <strong>배우자의 청약통장 가입기간의 50%(최대 3점)</strong>를 본인 점수에 합산할 수 있습니다.</p>
      <ul>
        <li>배우자 가입기간 1년 미만: +1점 / 1년 이상~2년 미만: +2점 / 2년 이상: +3점</li>
        <li>단, 본인과 배우자 합산 점수는 통장 항목 상한인 <strong>17점을 초과할 수 없습니다</strong>.</li>
        <li>부부 동시 청약(같은 단지 동일 발표일)도 가능해졌으므로, 부부 각각의 통장을 유지하는 것이 유리합니다.</li>
      </ul>

      <h2>3. 부적격이 가장 많이 발생하는 3가지 실수</h2>
      <ol>
        <li><strong>만 30세 이전 미혼 기간을 무주택기간에 포함:</strong> 미혼자는 만 30세가 된 날부터 무주택기간을 셉니다. 28세 미혼자가 10년간 무주택이었더라도 무주택기간 점수는 0점입니다.</li>
        <li><strong>직계존속(부모님) 부양가족 오인정:</strong> 부모님은 공고일 기준 <strong>3년 이상 계속 같은 주민등록등본</strong>에 등재되어 있어야 하며, 부모님이 유주택(만 60세 이상 유주택 예외는 무주택 판정에는 적용되나 부양가족 가점에서는 유주택 직계존속 제외 사례 유의)인지 반드시 공고문 세부 기준을 확인해야 합니다.</li>
        <li><strong>성년 자녀·배우자 분리세대 착오:</strong> 배우자는 주민등록이 분리되어 있어도 부양가족 1명으로 인정되지만, 만 30세 이상 미혼 자녀는 1년 이상 계속 같은 등본에 등재되어야 인정됩니다.</li>
      </ol>
    `,
    faqs: [
      ['미성년자 때 만든 청약통장은 몇 년까지 인정되나요?', '미성년자 기간은 최대 5년(60개월)까지 인정됩니다. 19세 성인이 되기 전 7년간 납입했더라도 미성년 인정 상한인 5년만 가점에 반영됩니다.'],
      ['배우자가 집을 팔아 무주택이 된 경우 무주택기간은 언제부터인가요?', '본인과 배우자 모두 무주택이 된 날(최근 주택 처분일)과 만 30세·혼인신고일 중 늦은 날부터 계산합니다.'],
    ],
  },
  {
    slug: 'special-supply',
    category: '특별공급',
    title: '특별공급 6종(신혼·생애최초·신생아·다자녀·노부모·청년) 소득·자산 기준표',
    shortTitle: '특별공급 6종 소득·자산 기준표 총정리',
    description: '2026년 적용 도시근로자 월평균소득 100% 기준표와 민영·공공 특별공급 6가지 유형별 소득·자산·혼인·자녀 조건을 비교 정리했습니다.',
    updated: '2026-12-30',
    keywords: '특별공급 소득기준, 신혼부부 특공, 생애최초 특공, 신생아 특별공급, 도시근로자 월평균소득',
    body: `
      <p>가점이 낮은 20~30대 무주택 실수요자에게 가장 현실적인 당첨 경로는 <strong>특별공급(특공)</strong>입니다. 민영주택과 공공분양(국민주택)은 적용되는 소득 비율과 자산 기준이 다르므로 본인에게 유리한 트랙을 골라야 합니다.</p>

      <h2>1. 2026년 적용 도시근로자 월평균소득 100% 기준 (세전)</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>가구원 수</th><th>100%</th><th>130%</th><th>140%</th><th>160%</th><th>200% (맞벌이)</th></tr></thead>
          <tbody>
            <tr><td>3인 이하</td><td>약 816.8만원</td><td>약 1,061.8만원</td><td>약 1,143.5만원</td><td>약 1,306.9만원</td><td>약 1,633.6만원</td></tr>
            <tr><td>4인</td><td>약 880.2만원</td><td>약 1,144.3만원</td><td>약 1,232.3만원</td><td>약 1,408.3만원</td><td>약 1,760.4만원</td></tr>
            <tr><td>5인</td><td>약 932.7만원</td><td>약 1,212.5만원</td><td>약 1,305.8만원</td><td>약 1,492.3만원</td><td>약 1,865.4만원</td></tr>
          </tbody>
        </table>
      </div>
      <p class="muted">※ 출처: LH청약플러스·통계청 2025년 도시근로자 가구원수별 월평균소득(2026년 공고 적용). 1·2인 가구는 공공임대 등 일부 유형에서 별도 가산(+20%p/+10%p) 또는 1·2인 전용 기준이 적용되므로 공고문을 확인하세요.</p>

      <h2>2. 특별공급 6종 핵심 요건 비교</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>유형</th><th>대상 조건</th><th>민영 소득 기준</th><th>공공 소득 기준</th><th>자산·비고</th></tr></thead>
          <tbody>
            <tr><td><strong>신혼부부</strong></td><td>혼인 7년 이내 무주택</td><td>외벌이 140% / 맞벌이 160% (초과 시 부동산 3.31억 이하 추첨)</td><td>외벌이 130% / 맞벌이 200%</td><td>공공은 총자산·자동차 기준 적용</td></tr>
            <tr><td><strong>생애최초</strong></td><td>세대 전원 생애 최초 무주택, 소득세 5년 납부</td><td>160% (초과 시 부동산 3.31억 이하 추첨, 1인 가구 60㎡ 이하 가능)</td><td>130% (추첨 별도 기준)</td><td>과거 주택 소유 이력 1건이라도 불가</td></tr>
            <tr><td><strong>신생아</strong></td><td>공고일 기준 2세 미만 자녀(임신·입양 포함)</td><td>우선·일반·추첨 트랙 적용</td><td>외벌이 150% / 맞벌이 200%</td><td>혼인 여부 무관(미혼 출산 포함)</td></tr>
            <tr><td><strong>다자녀</strong></td><td>미성년 자녀 2명 이상 무주택</td><td>소득 기준 없음</td><td>120% 이하</td><td>2024년부터 3자녀→2자녀 완화</td></tr>
            <tr><td><strong>노부모 부양</strong></td><td>만 65세 이상 직계존속 3년 이상 부양 세대주</td><td>소득 기준 없음 (가점제)</td><td>120% 이하</td><td>피부양 직계존속도 무주택 요건 확인</td></tr>
            <tr><td><strong>청년 (공공)</strong></td><td>만 19~39세 미혼 무주택자</td><td>해당 없음 (생애최초 1인가구 활용)</td><td>본인 소득 140% 이하</td><td>공공분양(뉴:홈 등) 전용 트랙</td></tr>
          </tbody>
        </table>
      </div>

      <h2>3. 소득 초과 맞벌이 부부의 전략</h2>
      <p>소득 기준을 넘기더라도 <strong>민영주택 신혼부부·생애최초 특별공급 추첨 물량(전체 특공의 약 30%)</strong>은 보유 부동산 가액(건물+토지 공시가격)이 <strong>3억 3,100만 원 이하</strong>라면 소득 제한 없이 신청할 수 있습니다. 고소득 맞벌이 무주택자라면 반드시 추첨 트랙을 함께 검토하세요.</p>
    `,
    faqs: [
      ['특별공급과 일반공급 1순위를 같은 단지에 중복 청약할 수 있나요?', '네, 가능합니다. 특별공급에 당첨되면 일반공급 청약은 자동 무효 처리되고, 특별공급에서 낙첨되면 일반공급 추첨·가점 기회를 한 번 더 얻을 수 있습니다.'],
      ['신혼부부 특별공급은 출산 시 기존 당첨 이력이 있어도 다시 신청할 수 있나요?', '신생아 출산 가구 특례(2024년 이후 출산)가 적용되는 경우 1회에 한해 특별공급 추가 신청이 허용됩니다. 세부 요건은 모집공고문을 확인하세요.'],
    ],
  },
  {
    slug: 'remndr-jupjup',
    category: '무순위·줍줍',
    title: '무순위 청약(줍줍)·임의공급·계약취소 재공급 차이점과 주의사항',
    shortTitle: '무순위(줍줍)·임의공급·재공급 완벽 비교',
    description: '청약통장 없이 도전하는 무순위 사후접수, 불법행위 계약취소 재공급, 사업주체 임의공급의 자격 차이와 자금 마련 주의사항을 정리했습니다.',
    updated: '2026-12-30',
    keywords: '무순위 청약, 줍줍, 계약취소 재공급, 임의공급, 청약통장 없음',
    body: `
      <p>흔히 <strong>"줍줍"</strong>이라고 부르는 잔여세대 청약은 실제로 3가지 법적 유형으로 나뉘며, <strong>거주지 제한·무주택 요건·재당첨 제한</strong>이 제각각 다릅니다. 청약 전 어떤 유형인지 먼저 구분해야 낭패를 피할 수 있습니다.</p>

      <h2>1. 줍줍 3가지 유형 핵심 비교</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>구분</th><th>발생 사유</th><th>거주지 요건</th><th>무주택 요건</th><th>청약통장</th></tr></thead>
          <tbody>
            <tr><td><strong>무순위 사후접수</strong></td><td>최초 분양 미계약·미분양</td><td>공고별 상이 (전국 또는 해당지역)</td><td>무주택자 중심 (공고 확인 필수)</td><td>불필요</td></tr>
            <tr><td><strong>계약취소주택 재공급</strong></td><td>부정청약·불법전매 회수 물량</td><td><strong>해당 시·군 거주자 한정</strong></td><td><strong>해당 지역 무주택 세대원</strong> (특공은 해당 특공 자격 필요)</td><td>불필요</td></tr>
            <tr><td><strong>임의공급</strong></td><td>무순위 이후에도 남은 잔여물량</td><td>대부분 전국 만 19세 이상</td><td>대부분 유주택자도 가능</td><td>불필요</td></tr>
          </tbody>
        </table>
      </div>

      <h2>2. 무순위·재공급 청약 전 반드시 확인할 4가지</h2>
      <ol>
        <li><strong>분양가와 주변 실거래가 비교:</strong> 과거 분양가 그대로 나오는 계약취소 재공급은 안전마진이 큰 경우도 많지만, 최근 고분양가 미분양 단지(임의공급)는 주변 시세보다 비쌀 수 있습니다.</li>
        <li><strong>짧은 잔금 납부 일정:</strong> 이미 준공되었거나 입주가 임박한 단지는 계약 후 1~3개월 안에 잔금 80~90%를 치러야 합니다. 중도금 대출이 없고 바로 주택담보대출(또는 전세보증금)으로 해결해야 하므로 자금 여력을 먼저 계산해야 합니다.</li>
        <li><strong>전매제한·실거주 의무·재당첨 제한:</strong> 분양가상한제 적용 단지의 계약취소 재공급은 실거주 의무나 전매제한이 남아 있을 수 있습니다.</li>
        <li><strong>옵션 선택 불가(기시공 품목 승계):</strong> 발코니 확장이나 시스템에어컨 등 기존 계약자가 선택한 유상옵션을 그대로 승계해야 하는 경우가 많아 총 필요 금액이 분양가보다 수천만 원 높아질 수 있습니다.</li>
      </ol>
    `,
    faqs: [
      ['무순위 청약에 당첨됐다가 포기하면 불이익이 있나요?', '비규제지역 단순 무순위·임의공급은 재당첨 제한이 없는 경우가 많지만, 분양가상한제·규제지역·계약취소 재공급은 당첨 포기 시에도 재당첨 제한(최대 10년)이 적용될 수 있으므로 반드시 공고문을 확인해야 합니다.'],
    ],
  },
  {
    slug: 'lh-public-housing',
    category: 'LH·공공주택',
    title: 'LH 공공분양·행복주택·국민임대·통합공공임대 자산(3.45억·차량 4,542만원) 기준 가이드',
    shortTitle: 'LH 공공분양·임대 유형과 2026 자산 기준',
    description: 'LH 청약의 핵심인 총자산 3.45억 원·자동차 4,542만 원(2026년 기준) 산정 방식과 행복주택·국민임대·매입임대·공공분양 차이를 정리했습니다.',
    updated: '2026-12-30',
    keywords: 'LH 청약, 행복주택 자산기준, 국민임대 소득기준, 자동차 가액 4542만원, 통합공공임대',
    body: `
      <p>한국토지주택공사(LH)는 매달 전국 각지에서 수십 건의 공공분양·임대 공고를 냅니다. 시세 대비 저렴한 보증금·임대료나 분양가로 공급되는 대신, <strong>소득과 총자산·자동차 가액 기준</strong>을 엄격히 심사합니다.</p>

      <h2>1. 2026년 적용 LH 공공임대 자산·자동차 기준</h2>
      <div class="card-grid">
        <div class="stat"><small>총자산 보유기준 (순자산)</small><b>3억 4,500만원 이하</b></div>
        <div class="stat"><small>개별 자동차 가액 기준</small><b>4,542만원 이하</b></div>
      </div>
      <ul>
        <li><strong>총자산(순자산) 계산법:</strong> 부동산(건물+토지) + 자동차 + 금융자산(예금·주식·보험해약환급금 등) + 기타자산(임차보증금 포함)에서 <strong>금융기관 대출 등 부채를 차감한 금액</strong>입니다.</li>
        <li><strong>자동차 가액 기준:</strong> 보험개발원 차량기준가액 기준 4,542만 원 이하이며, 전기차·하이브리드 등 저공해차는 정부·지자체 보조금을 제외한 금액으로 판단합니다. (청년 계층·매입임대 등은 별도 기준 적용 가능)</li>
      </ul>

      <h2>2. LH 주요 주택 유형 한눈에 비교</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>유형</th><th>주요 대상</th><th>소득 기준(일반)</th><th>임대기간 / 특징</th></tr></thead>
          <tbody>
            <tr><td><strong>행복주택</strong></td><td>대학생·청년·신혼부부·고령자</td><td>도시근로자 월평균소득 100% 이하 (1인 120%, 2인 110%)</td><td>6~10년(자녀 유무 따라 상이), 시세 60~80%</td></tr>
            <tr><td><strong>국민임대</strong></td><td>무주택 저소득층</td><td>도시근로자 월평균소득 70% 이하 (1인 90%, 2인 80%)</td><td>최장 30년 거주 가능, 시세 60~80%</td></tr>
            <tr><td><strong>통합공공임대</strong></td><td>영구·국민·행복 통합 유형</td><td>기준 중위소득 150% 이하</td><td>최장 30년, 소득 구간별 임대료 차등</td></tr>
            <tr><td><strong>매입임대</strong></td><td>청년·신혼·다자녀·일반</td><td>유형별 수급자~도시근로자 100~120%</td><td>LH가 도심 기존 주택 매입 후 저렴하게 임대</td></tr>
            <tr><td><strong>공공분양 (뉴:홈)</strong></td><td>무주택 실수요자</td><td>유형별 100~150% (맞벌이 200%)</td><td>일반형·나눔형·선택형 분양</td></tr>
          </tbody>
        </table>
      </div>
    `,
    faqs: [
      ['전세보증금 대출을 받아 살고 있으면 총자산에서 부채가 차감되나요?', '네. 임차보증금은 기타자산으로 합산되고, 금융기관 전세자금대출 잔액은 부채로 차감되므로 순수 자기자본만 자산에 반영됩니다.'],
    ],
  },
  {
    slug: 'youth-housing',
    category: '청년 주거',
    title: '서울 청년안심주택 입주 자격·소득 기준·청약 절차 완벽 정리',
    shortTitle: '서울 청년안심주택 자격·절차 가이드',
    description: '만 19~39세 무주택 청년과 신혼부부를 위한 서울 청년안심주택 공공임대·민간임대 차이, 자동차 미소유 요건, 청약 순위 전략을 정리했습니다.',
    updated: '2026-12-30',
    keywords: '서울 청년안심주택, 역세권 청년주택, 청년안심주택 자격, 서울주거포털',
    body: `
      <p><strong>서울 청년안심주택</strong>은 서울 역세권·간선도로변에 공급되는 청년·신혼부부 특화 임대주택입니다. 일반 민간 오피스텔보다 임대료가 낮고 보증금 지원 제도가 있어 서울 직장인·대학생 수요가 매우 높습니다.</p>

      <h2>1. 공공임대 vs 민간임대(특별·일반공급) 차이</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>구분</th><th>접수처</th><th>임대료 수준</th><th>자격 난이도</th></tr></thead>
          <tbody>
            <tr><td><strong>공공임대</strong></td><td>SH서울주택도시공사</td><td>주변 시세의 30~50% 수준</td><td>소득·자산 기준 엄격, 경쟁률 매우 높음</td></tr>
            <tr><td><strong>민간임대 특별공급</strong></td><td>단지별 자체 청약 홈페이지</td><td>주변 시세의 약 75% 수준</td><td>소득 100~120% 이하, 자산 기준 적용</td></tr>
            <tr><td><strong>민간임대 일반공급</strong></td><td>단지별 자체 청약 홈페이지</td><td>주변 시세의 약 85% 수준</td><td>소득·자산 기준 완화 (만 19~39세 무주택)</td></tr>
          </tbody>
        </table>
      </div>

      <h2>2. 신청 전 필수 체크 포인트 3가지</h2>
      <ul>
        <li><strong>만 19~39세 무주택자 + 자동차 미소유 원칙:</strong> 청년안심주택은 원칙적으로 차량을 소유·운행하지 않는 조건(생업용·장애인·임산부·영유아 동반 등 예외)이 붙으므로 주차·차량 보유 여부를 반드시 확인해야 합니다.</li>
        <li><strong>민간임대는 단지별 접수처가 다름:</strong> SH 통합 접수가 아니라 각 민간임대 사업자 홈페이지에서 접수하는 경우가 많으므로 청약맵 공고 상세의 <em>공고 원문 링크</em>로 접수 시간과 서류를 바로 확인하세요.</li>
        <li><strong>보증보험 가입 및 보증금 비율 확인:</strong> 임대사업자의 주택도시보증공사(HUG) 보증보험 가입 여부와 보증금 무이자 지원(서울시 임차보증금 지원) 가능 여부를 체크하는 것이 안전합니다.</li>
      </ul>
    `,
    faqs: [
      ['서울에 주민등록이 없어도 청년안심주택에 신청할 수 있나요?', '신청 자체는 가능하지만, 동일 순위 경쟁 시 서울 거주자 또는 서울 소재 직장·학교 재직(재학)자에게 우선순위가 부여되는 공고가 많습니다.'],
    ],
  },
  {
    slug: 'funding-loan-guide',
    category: '자금·대출',
    title: '청약 당첨 후 자금조달 계획: 계약금·중도금 대출·잔금 LTV·DSR 기초 가이드',
    shortTitle: '청약 당첨 후 계약금·중도금·잔금 대출 가이드',
    description: '분양가 6억~10억 아파트 청약 당첨 시 단계별 필요 현금(계약금 10%·중도금 60%·잔금 30%), 중도금 집단대출, 잔금 주택담보대출(LTV·DSR)과 취득세 계산 흐름을 정리했습니다.',
    updated: '2026-12-30',
    keywords: '청약 자금조달, 계약금 중도금 잔금, 중도금 대출, 잔금 대출 LTV DSR, 분양 취득세',
    body: `
      <p>청약은 <strong>"당첨"이 끝이 아니라 "자금조달"이 진짜 시작</strong>입니다. 계약 포기 시 청약통장 효력 상실과 재당첨 제한 불이익이 크기 때문에, 청약 버튼을 누르기 전에 <strong>계약금·중도금·잔금 + 취득세·옵션비</strong> 흐름을 반드시 시뮬레이션해야 합니다.</p>

      <h2>1. 분양 대금 납부 구조 (표준 10% · 60% · 30%)</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>단계</th><th>비율</th><th>납부 시점</th><th>주요 조달 수단</th></tr></thead>
          <tbody>
            <tr><td><strong>계약금</strong></td><td>분양가의 10% (일부 20%)</td><td>당첨자 발표 후 약 2~3주 이내</td><td><strong>자기자본(현금) 필수</strong> (보통 계약 시 1차 1천만원~5% + 1개월 내 잔여)</td></tr>
            <tr><td><strong>중도금</strong></td><td>분양가의 60% (6회 분납)</td><td>입주 전까지 약 2~3년간 분할</td><td>시행사 알선 <strong>중도금 집단대출</strong> (이자후불제 또는 무이자 확인)</td></tr>
            <tr><td><strong>잔금</strong></td><td>분양가의 30% + 유상옵션 + 중도금 이자</td><td>준공·입주 지정 기간</td><td><strong>주택담보대출(잔금대출)</strong> 또는 전세보증금(실거주 의무 없는 경우)</td></tr>
          </tbody>
        </table>
      </div>

      <h2>2. 분양가 외에 놓치기 쉬운 추가 비용 4가지</h2>
      <ul>
        <li><strong>발코니 확장비 + 유상옵션:</strong> 시스템에어컨·중문·주방 옵션을 합치면 전용 84㎡ 기준 보통 2,500만~5,000만 원이 별도로 듭니다.</li>
        <li><strong>취득세:</strong> 6억 이하 1.1%, 6억~9억 구간 1.1~3.3%(누진), 9억 초과 3.3% (전용 85㎡ 초과는 농어촌특별세 0.2% 추가). 생애최초 주택구입자는 요건 충족 시 최대 200만 원 감면 혜택이 있습니다.</li>
        <li><strong>중도금 대출 이자:</strong> 이자후불제 단지라면 입주 시점에 2~3년 치 중도금 이자(분양가 7억 기준 약 2,000만~3,000만 원대)를 한꺼번에 정산합니다.</li>
        <li><strong>등기비용·이사비·입주청소:</strong> 법무사 보수, 국민주택채권 할인비용 등을 합쳐 최소 수백만 원의 여유 현금이 필요합니다.</li>
      </ul>

      <h2>3. 잔금 대출 LTV·DSR 핵심 점검</h2>
      <p>중도금 대출은 입주 시점에 개인 주택담보대출(잔금대출)로 전환됩니다. 이때 <strong>① 규제지역 여부와 생애최초 여부에 따른 LTV(최대 50~80%)</strong>와 <strong>② 본인 연소득 대비 원리금 상환 비율(DSR 40%·스트레스 DSR)</strong>이 동시 적용됩니다. 신생아 특례대출·디딤돌대출·보금자리론 등 정책모기지 대상(소득·분양가 요건 충족)이라면 일반 시중은행 주담대보다 한도와 금리 면에서 훨씬 유리합니다.</p>
    `,
    faqs: [
      ['분양가 6억 아파트에 당첨되면 최소 현금이 얼마나 필요한가요?', '계약금 10%(6,000만원) + 발코니 확장·옵션·취득세·이자 예비비(약 3,000~4,000만원)를 고려하면 계약~입주까지 최소 1억~1.5억 원 이상의 가용 현금(또는 잔금 시 전세/정책대출 여력)을 확보하는 것이 안전합니다.'],
    ],
  },
  {
    slug: 'documents-checklist',
    category: '당첨·서류',
    title: '청약 당첨 후 서류 제출 체크리스트와 부적격 당첨 피하는 7가지 핵심 확인',
    shortTitle: '당첨 후 서류 체크리스트 & 부적격 방지법',
    description: '당첨자 발표 직후 3~7일 안에 준비해야 하는 필수 서류(주민등록등초본·가족관계증명서·소득증빙) 발급처와 부적격 당첨 방지 핵심 체크포인트를 정리했습니다.',
    updated: '2026-12-30',
    keywords: '청약 당첨 서류, 부적격 당첨, 주민등록초본 과거주소, 정부24, 청약 서류 체크리스트',
    body: `
      <p>청약에 당첨되면 보통 발표일로부터 <strong>3~7일 이내</strong>에 모델하우스(견본주택)를 방문해 자격 검증 서류를 제출해야 합니다. 서류 발급 기준일이나 표기 항목 하나만 빠져도 재발급해야 하므로 미리 체크리스트를 숙지하는 것이 좋습니다.</p>

      <h2>1. 모든 당첨자 공통 필수 서류 (정부24·대법원 전자가족관계)</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>서류명</th><th>발급처</th><th>필수 포함 옵션 (주의)</th></tr></thead>
          <tbody>
            <tr><td>주민등록표등본</td><td>정부24 / 주민센터</td><td>세대구성원 성명·관계·전입일·변동사유·주민번호 뒷자리 전부 표기</td></tr>
            <tr><td>주민등록표초본</td><td>정부24 / 주민센터</td><td><strong>과거 주소 변동 이력 전체</strong> + 병역사항 포함 (해당지역 거주기간 검증용)</td></tr>
            <tr><td>가족관계증명서 (상세)</td><td>대법원 전자가족관계등록시스템</td><td>반드시 <strong>상세증명서</strong>, 주민번호 뒷자리 포함 발급</td></tr>
            <tr><td>혼인관계증명서 (상세)</td><td>대법원 전자가족관계등록시스템</td><td>미혼·신혼·생애최초 모두 요구되는 경우 많음 (혼인 이력 확인)</td></tr>
            <tr><td>청약통장 가입확인서</td><td>가입 은행 / 청약홈</td><td>가입일·납입횟수·예치금액 확인용</td></tr>
          </tbody>
        </table>
      </div>

      <h2>2. 부적격 당첨을 피하는 7가지 최종 점검</h2>
      <ol>
        <li><strong>모든 서류는 입주자모집공고일 이후 발급본</strong>으로 준비했는가?</li>
        <li><strong>세대원 전원(분리세대 배우자 포함)의 무주택 여부</strong>를 청약홈 주택소유확인 시스템으로 검증했는가? (오래된 시골 상속주택·분양권·소형 저가주택 예외 해당 여부 확인)</li>
        <li><strong>가점제 무주택기간</strong>을 만 30세 또는 혼인신고일 중 빠른 날부터 정확히 셌는가?</li>
        <li><strong>부양가족 수</strong>에 본인(신청자)을 중복 포함하지 않았는가?</li>
        <li><strong>특별공급 소득</strong>은 세후 실수령액이 아니라 <strong>건강보험 보수월액(세전 기준)</strong>으로 계산했는가?</li>
        <li><strong>예치금</strong>이 입주자모집공고일 당일 기준으로 충족되어 있었는가?</li>
        <li><strong>과거 당첨 이력(재당첨 제한·특별공급 1회 한정)</strong>을 청약홈 마이페이지에서 조회했는가?</li>
      </ol>
    `,
    faqs: [
      ['청약맵에서 내 유형별 서류 체크리스트를 바로 만들 수 있나요?', '네. 청약맵에서 관심 공고를 클릭하고 내 조건을 입력하면 지원 가능한 유형에 맞춘 서류 체크리스트가 자동 생성되며 브라우저에 체크 상태가 저장됩니다.'],
    ],
  },
];

export function renderGuideIndex({ site, adClient, adSlot }) {
  const canonical = site ? `${site}/guide/` : '';
  const bodyHtml = `
    <p class="crumb"><a href="/">청약맵 홈</a> › 청약 가이드</p>
    <h1>2026~2027 청약 완벽 가이드</h1>
    <p class="lead">청약 1순위 조건, 84점 가점 계산, 특별공급 6종 소득·자산 기준, 무순위 줍줍, LH 공공임대, 당첨 후 자금·대출과 서류 준비까지 핵심만 정리했습니다.</p>
    <div class="cta-box">
      <div>
        <strong>내 조건에 바로 적용해 보세요</strong>
        <p>가이드를 읽은 뒤 가점 계산기나 청약 지도에서 지원 가능한 단지를 바로 확인할 수 있습니다.</p>
      </div>
      <div>
        <a class="btn primary" href="/calc/gajeom">청약 가점 계산기</a>
        <a class="btn" href="/calc/deposit">예치금·소득 진단</a>
      </div>
    </div>
    ${adSlotBlock(adClient, adSlot)}
    <h2>주제별 청약 가이드 (${GUIDES.length}편)</h2>
    <ul class="link-list">
      ${GUIDES.map(
        (g) => `<li>
          <div>
            <span class="badge">${esc(g.category)}</span>
            <div style="margin-top:4px"><a href="/guide/${esc(g.slug)}">${esc(g.title)}</a></div>
            <div class="muted" style="margin-top:2px">${esc(g.description)}</div>
          </div>
          <a class="btn" href="/guide/${esc(g.slug)}">읽기 →</a>
        </li>`
      ).join('\n')}
    </ul>
  `;
  return renderLayout({
    title: '2026~2027 청약 가이드 모음 · 1순위·가점·특공·줍줍·대출 | 청약맵',
    description: '아파트 청약 1순위 조건, 84점 가점 계산법, 특별공급 소득·자산 기준, 무순위 줍줍, LH 공공임대, 자금조달 대출 가이드를 한곳에서 확인하세요.',
    canonical,
    activeNav: 'guide',
    adClient,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: '청약맵 청약 가이드',
      description: '대한민국 주택 청약 필수 가이드 모음',
      ...(canonical ? { url: canonical } : {}),
    },
    bodyHtml,
  });
}

export function renderGuidePage(guide, { site, adClient, adSlot }) {
  const canonical = site ? `${site}/guide/${guide.slug}` : '';
  const others = GUIDES.filter((g) => g.slug !== guide.slug);
  const faqLd = guide.faqs?.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: guide.faqs.map(([q, a]) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      }
    : null;
  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title,
    description: guide.description,
    dateModified: guide.updated,
    datePublished: guide.updated,
    author: { '@type': 'Organization', name: 'Midas Box 청약맵' },
    publisher: { '@type': 'Organization', name: 'Midas Box 청약맵' },
    ...(canonical ? { mainEntityOfPage: canonical } : {}),
  };
  const bodyHtml = `
    <p class="crumb"><a href="/">청약맵 홈</a> › <a href="/guide/">청약 가이드</a> › ${esc(guide.category)}</p>
    <div class="badges"><span class="badge">${esc(guide.category)}</span><span class="badge">기준 갱신 ${esc(guide.updated)}</span></div>
    <h1>${esc(guide.title)}</h1>
    <p class="lead">${esc(guide.description)}</p>
    ${adSlotBlock(adClient, adSlot)}
    <article>${guide.body}</article>
    ${
      guide.faqs?.length
        ? `<h2>자주 묻는 질문 (FAQ)</h2>
        ${guide.faqs.map(([q, a]) => `<details class="faq" open><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}`
        : ''
    }
    ${adSlotBlock(adClient, adSlot)}
    <div class="cta-box">
      <div>
        <strong>지금 진행 중인 청약에 내 조건 적용하기</strong>
        <p>청약맵 지도에서 전국 공고를 확인하고 30초 만에 지원 가능 여부를 판정해 보세요.</p>
      </div>
      <div>
        <a class="btn primary" href="/">청약 지도 열기</a>
        <a class="btn" href="/calc/gajeom">가점 계산기</a>
        <a class="btn" href="/calc/deposit">예치금·소득 진단</a>
      </div>
    </div>
    <h2>함께 읽으면 좋은 청약 가이드</h2>
    <ul class="link-list">
      ${others
        .slice(0, 5)
        .map((g) => `<li><a href="/guide/${esc(g.slug)}">${esc(g.shortTitle)}</a><span class="muted">${esc(g.category)}</span></li>`)
        .join('\n')}
    </ul>
  `;
  return renderLayout({
    title: `${guide.title} | 청약맵`,
    description: guide.description,
    canonical,
    activeNav: 'guide',
    adClient,
    jsonLd: [articleLd, faqLd].filter(Boolean),
    bodyHtml,
  });
}

export function renderGajeomCalcPage({ site, adClient, adSlot, scoreStats }) {
  const canonical = site ? `${site}/calc/gajeom` : '';
  const statsRows = (scoreStats ?? [])
    .map(
      (s) =>
        `<tr><td><a href="/region/${esc(s.slug)}">${esc(s.region)}</a></td><td>${s.count}개 단지</td><td>${s.min}점</td><td><strong>${s.avg}점</strong></td><td>${s.max}점</td></tr>`
    )
    .join('');

  const bodyHtml = `
    <p class="crumb"><a href="/">청약맵 홈</a> › 청약 가점 계산기</p>
    <div class="badges"><span class="badge ok">2026~2027 기준</span><span class="badge">배우자 통장 합산 최대 3점 반영</span></div>
    <h1>청약 가점 계산기 (84점 만점)</h1>
    <p class="lead">무주택기간(32점)·부양가족수(35점)·청약통장 가입기간(17점)을 입력하면 84점 만점 청약 가점을 즉시 계산하고, 최근 1년간 지역별 실제 당첨가점과 비교해 드립니다.</p>

    <div class="calc-grid" id="gajeom-form">
      <label>주택 소유 여부
        <select id="g-homeless">
          <option value="1">무주택 세대구성원</option>
          <option value="0">현재 유주택 (무주택기간 0점)</option>
        </select>
      </label>
      <label>무주택기간 (만 30세 또는 혼인일 기준)
        <select id="g-hyears">
          <option value="-1">만 30세 미만 미혼 (0점)</option>
          <option value="0">1년 미만 (2점)</option>
          <option value="1">1년 이상 ~ 2년 미만 (4점)</option>
          <option value="2">2년 이상 ~ 3년 미만 (6점)</option>
          <option value="3">3년 이상 ~ 4년 미만 (8점)</option>
          <option value="4">4년 이상 ~ 5년 미만 (10점)</option>
          <option value="5" selected>5년 이상 ~ 6년 미만 (12점)</option>
          <option value="6">6년 이상 ~ 7년 미만 (14점)</option>
          <option value="7">7년 이상 ~ 8년 미만 (16점)</option>
          <option value="8">8년 이상 ~ 9년 미만 (18점)</option>
          <option value="9">9년 이상 ~ 10년 미만 (20점)</option>
          <option value="10">10년 이상 ~ 11년 미만 (22점)</option>
          <option value="11">11년 이상 ~ 12년 미만 (24점)</option>
          <option value="12">12년 이상 ~ 13년 미만 (26점)</option>
          <option value="13">13년 이상 ~ 14년 미만 (28점)</option>
          <option value="14">14년 이상 ~ 15년 미만 (30점)</option>
          <option value="15">15년 이상 (32점 만점)</option>
        </select>
      </label>
      <label>부양가족 수 (본인 제외: 배우자·자녀·3년이상 부양 부모)
        <select id="g-dep">
          <option value="0">0명 (5점)</option>
          <option value="1" selected>1명 (10점)</option>
          <option value="2">2명 (15점)</option>
          <option value="3">3명 (20점)</option>
          <option value="4">4명 (25점)</option>
          <option value="5">5명 (30점)</option>
          <option value="6">6명 이상 (35점 만점)</option>
        </select>
      </label>
      <label>본인 청약통장 가입기간 (개월)
        <input id="g-acc" type="number" min="0" max="600" value="60" inputmode="numeric">
      </label>
      <label>배우자 청약통장 가입기간 (개월, 선택 · 최대 3점 합산)
        <input id="g-spouse" type="number" min="0" max="600" value="0" inputmode="numeric" placeholder="미혼이거나 없으면 0">
      </label>
    </div>

    <div class="result-panel" aria-live="polite">
      <div class="muted">내 예상 청약 가점</div>
      <div class="result-score"><span id="r-total">29</span> <small style="font-size:16px;font-weight:600;color:var(--muted)">/ 84점</small></div>
      <div class="card-grid" style="margin-bottom:8px">
        <div class="stat"><small>무주택기간 (최대 32)</small><b id="r-h">12점</b></div>
        <div class="stat"><small>부양가족수 (최대 35)</small><b id="r-d">10점</b></div>
        <div class="stat"><small>청약통장 + 배우자 (최대 17)</small><b id="r-a">7점</b></div>
      </div>
      <p id="r-comment" class="muted" style="margin:6px 0 0"></p>
    </div>

    <div class="cta-box">
      <div>
        <strong>내 조건으로 지금 청약 가능한 단지 찾기</strong>
        <p>청약맵 지도에서 전국 아파트·무순위·LH 공고별 자격과 인근 당첨가점을 바로 비교하세요.</p>
      </div>
      <div>
        <a class="btn primary" href="/">청약 지도에서 비교하기</a>
        <a class="btn" href="/calc/deposit">예치금·소득 진단</a>
      </div>
    </div>

    ${adSlotBlock(adClient, adSlot)}

    ${
      statsRows
        ? `<h2>최근 1년 지역별 실제 당첨가점 참고표 (청약홈 기준)</h2>
        <p class="muted">청약맵이 최근 1년간 수집한 청약홈 당첨가점 발표 데이터 집계입니다.</p>
        <div class="table-wrap">
          <table>
            <thead><tr><th>지역</th><th>집계 단지</th><th>최저 가점</th><th>평균 가점</th><th>최고 가점</th></tr></thead>
            <tbody>${statsRows}</tbody>
          </table>
        </div>`
        : ''
    }

    <h2>민영주택 청약 가점 배점표 (주택공급에 관한 규칙 별표 1)</h2>
    <div class="table-wrap">
      <table>
        <thead><tr><th>항목</th><th>최저</th><th>구간별 상승</th><th>만점 기준</th></tr></thead>
        <tbody>
          <tr><td>무주택기간</td><td>0점 (유주택·만30세 미만 미혼) / 2점 (1년 미만)</td><td>1년당 +2점</td><td>15년 이상 32점</td></tr>
          <tr><td>부양가족수</td><td>5점 (0명)</td><td>1명당 +5점</td><td>6명 이상 35점</td></tr>
          <tr><td>청약통장 가입기간</td><td>1점 (6개월 미만) / 2점 (6개월~1년 미만)</td><td>1년당 +1점 (+배우자 최대 3점)</td><td>15년 이상 17점</td></tr>
        </tbody>
      </table>
    </div>

    <h2>자주 묻는 질문 (FAQ)</h2>
    <details class="faq" open>
      <summary>배우자 청약통장 가산점은 어떻게 계산되나요?</summary>
      <p>2024년 3월 25일 시행 규칙에 따라 배우자 청약통장 가입기간의 50%를 최대 3점(1년 미만 1점, 1년 이상~2년 미만 2점, 2년 이상 3점)까지 본인 점수에 합산할 수 있으며, 합산 총점은 17점을 넘을 수 없습니다.</p>
    </details>
    <details class="faq" open>
      <summary>가점이 낮으면 아파트 청약 당첨이 불가능한가요?</summary>
      <p>아닙니다. 비규제지역 전용 85㎡ 이하의 60%, 85㎡ 초과의 100%는 추첨제로 공급되며, 신혼부부·생애최초·신생아 특별공급이나 무순위·줍줍 공고는 가점과 무관하게 당첨 기회가 있습니다.</p>
    </details>
    <details class="faq">
      <summary>본인도 부양가족 수에 포함하나요?</summary>
      <p>아니요. 청약 신청자 본인은 부양가족 수에서 제외합니다. 배우자·직계존속(3년 이상 동일 등본)·직계비속(미혼 자녀)만 부양가족으로 셉니다.</p>
    </details>

    ${adSlotBlock(adClient, adSlot)}

    <p class="muted" style="margin-top:20px">더 자세한 전략은 <a href="/guide/gajeom-strategy">청약 가점제 84점 계산법과 부적격 방지 가이드</a>를 참고하세요. 본 계산기는 참고용이며 최종 가점은 청약홈 공식 계산기로 확인하시기 바랍니다.</p>

    <script>
      (function(){
        var elH = document.getElementById('g-homeless');
        var elY = document.getElementById('g-hyears');
        var elD = document.getElementById('g-dep');
        var elA = document.getElementById('g-acc');
        var elS = document.getElementById('g-spouse');
        function accPts(m){ if(m < 6) return 1; if(m < 12) return 2; return Math.min(17, 2 + Math.floor(m / 12)); }
        function spPts(m){ if(!m || m <= 0) return 0; if(m < 12) return 1; if(m < 24) return 2; return 3; }
        function update(){
          var homeless = elH.value === '1';
          var y = parseInt(elY.value, 10);
          var hp = !homeless || y < 0 ? 0 : Math.min(32, 2 + y * 2);
          var d = parseInt(elD.value, 10) || 0;
          var dp = Math.min(35, 5 + d * 5);
          var am = Math.max(0, parseInt(elA.value, 10) || 0);
          var sm = Math.max(0, parseInt(elS.value, 10) || 0);
          var sb = spPts(sm);
          var ap = Math.min(17, accPts(am) + sb);
          var total = Math.min(84, hp + dp + ap);
          document.getElementById('r-total').textContent = String(total);
          document.getElementById('r-h').textContent = hp + '점';
          document.getElementById('r-d').textContent = dp + '점';
          document.getElementById('r-a').textContent = ap + '점' + (sb > 0 ? ' (배우자 +' + sb + ')' : '');
          var msg = total >= 65
            ? '수도권 인기 단지 가점제에서도 경쟁력이 높은 점수대입니다.'
            : total >= 50
              ? '수도권 외곽·지방 인기 단지 가점제 및 비규제지역 추첨제를 함께 노려볼 만한 점수대입니다.'
              : '가점제 경쟁이 치열할 수 있어 비규제지역 추첨제·특별공급(신혼/생애최초/신생아)·무순위 공고를 병행하는 전략을 권장합니다.';
          document.getElementById('r-comment').textContent = msg;
        }
        [elH, elY, elD, elA, elS].forEach(function(el){ el.addEventListener('input', update); el.addEventListener('change', update); });
        update();
      })();
    </script>
  `;

  return renderLayout({
    title: '2026~2027 청약 가점 계산기 (84점 만점 · 배우자 통장 합산) | 청약맵',
    description: '무주택기간·부양가족·청약통장 가입기간과 배우자 통장 합산(최대 3점)을 반영한 2026~2027 청약 가점 계산기. 최근 1년 지역별 실제 당첨가점과 바로 비교하세요.',
    canonical,
    activeNav: 'calc',
    adClient,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: '청약맵 청약 가점 계산기',
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'All',
        ...(canonical ? { url: canonical } : {}),
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: '배우자 청약통장 가산점은 어떻게 계산되나요?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: '배우자 청약통장 가입기간의 50%를 최대 3점(1년 미만 1점, 1~2년 2점, 2년 이상 3점)까지 합산할 수 있으며 통장 점수 상한은 17점입니다.',
            },
          },
          {
            '@type': 'Question',
            name: '본인도 부양가족 수에 포함하나요?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: '청약 신청자 본인은 부양가족 수에 포함하지 않으며, 배우자·직계존속(3년 이상 동일 등본)·미혼 직계비속만 산정합니다.',
            },
          },
        ],
      },
    ],
    bodyHtml,
  });
}

export function renderDepositCalcPage({ site, adClient, adSlot }) {
  const canonical = site ? `${site}/calc/deposit` : '';
  const bodyHtml = `
    <p class="crumb"><a href="/">청약맵 홈</a> › 청약 예치금 · 특공 소득 자가진단</p>
    <div class="badges"><span class="badge ok">2026 적용 기준</span><span class="badge">민영 예치금 · 도시근로자 월평균소득</span></div>
    <h1>청약 예치금 &amp; 특별공급 소득 자가진단기</h1>
    <p class="lead">거주 지역과 희망 전용면적별 민영주택 1순위 청약 예치금과, 2026년 적용 도시근로자 월평균소득 대비 내 가구 소득 비율(%) 및 특별공급 가능 여부를 즉시 확인하세요.</p>

    <h2>1. 민영주택 청약 예치금 계산</h2>
    <div class="calc-grid">
      <label>신청자 주민등록상 거주지
        <select id="d-region">
          <option value="seoulBusan">서울특별시 · 부산광역시</option>
          <option value="metro">기타 광역시 (인천·대구·광주·대전·울산)</option>
          <option value="other">기타 시·군 (경기·강원·충청·전라·경상·제주·세종)</option>
        </select>
      </label>
      <label>희망 전용면적
        <select id="d-area">
          <option value="0">85㎡ 이하 (국민평형 이하)</option>
          <option value="1">102㎡ 이하</option>
          <option value="2">135㎡ 이하</option>
          <option value="3">모든 면적 (135㎡ 초과 포함)</option>
        </select>
      </label>
    </div>
    <div class="result-panel" aria-live="polite">
      <div class="muted">필요 청약 예치금 (모집공고일 당일까지 충족 필수)</div>
      <div class="result-score" id="d-out">300만원</div>
      <p class="muted" id="d-note" style="margin:6px 0 0">예치금은 청약 단지 위치가 아니라 신청자 거주지 기준으로 적용됩니다.</p>
    </div>

    <h2>2. 특별공급 소득 비율(%) 자가진단</h2>
    <div class="calc-grid">
      <label>가구원 수 (태아 포함)
        <select id="i-size">
          <option value="816.8">3인 이하 (100% = 816.8만원)</option>
          <option value="880.2">4인 가구 (100% = 880.2만원)</option>
          <option value="932.7">5인 이상 (100% = 932.7만원)</option>
        </select>
      </label>
      <label>세대 월평균 세전 소득 (만원)
        <input id="i-inc" type="number" min="0" max="5000" value="850" inputmode="numeric">
      </label>
      <label>맞벌이 여부
        <select id="i-dual">
          <option value="0">외벌이 (또는 1인 가구)</option>
          <option value="1">맞벌이 부부</option>
        </select>
      </label>
    </div>
    <div class="result-panel" aria-live="polite">
      <div class="muted">2026년 적용 도시근로자 월평균소득 대비 비율</div>
      <div class="result-score"><span id="i-pct">104%</span></div>
      <ul id="i-list" style="margin:10px 0 0;padding-left:18px;font-size:14px"></ul>
    </div>

    ${adSlotBlock(adClient, adSlot)}

    <div class="cta-box">
      <div>
        <strong>실제 공고별로 전체 자격 판정 받기</strong>
        <p>나이·혼인·통장·자산을 한 번만 입력하면 전국 진행 중 공고 140여 건을 자동 판정해 드립니다.</p>
      </div>
      <div>
        <a class="btn primary" href="/">청약 지도에서 매칭하기</a>
        <a class="btn" href="/calc/gajeom">청약 가점 계산기</a>
        <a class="btn" href="/guide/special-supply">특공 기준 가이드</a>
      </div>
    </div>

    <script>
      (function(){
        var depTable = { seoulBusan: [300, 600, 1000, 1500], metro: [250, 400, 700, 1000], other: [200, 300, 400, 500] };
        var elR = document.getElementById('d-region');
        var elA = document.getElementById('d-area');
        function updDep(){
          var v = depTable[elR.value][parseInt(elA.value, 10)];
          document.getElementById('d-out').textContent = v.toLocaleString() + '만원';
        }
        elR.addEventListener('change', updDep);
        elA.addEventListener('change', updDep);
        updDep();

        var elS = document.getElementById('i-size');
        var elI = document.getElementById('i-inc');
        var elD = document.getElementById('i-dual');
        function updInc(){
          var base = parseFloat(elS.value);
          var inc = Math.max(0, parseFloat(elI.value) || 0);
          var dual = elD.value === '1';
          var pct = Math.round((inc / base) * 100);
          document.getElementById('i-pct').textContent = pct + '%';
          var checks = [
            ['민영 신혼부부 특공', dual ? 160 : 140, '초과 시 부동산 3.31억 이하 추첨 가능'],
            ['민영 생애최초 특공', 160, '초과 시 부동산 3.31억 이하 추첨 가능'],
            ['공공 신혼부부 특공', dual ? 200 : 130, '총자산 3.45억·차량 4,542만원 기준 확인'],
            ['공공 신생아 특공', dual ? 200 : 150, '2세 미만 자녀(임신 포함)'],
            ['공공 생애최초·다자녀·노부모', 120, '생애최초는 130%까지'],
          ];
          document.getElementById('i-list').innerHTML = checks.map(function(c){
            var ok = pct <= c[1];
            return '<li><strong>' + c[0] + '</strong> (기준 ' + c[1] + '% 이하): ' + (ok ? '<span style="color:var(--ok);font-weight:700">소득 충족</span>' : '<span style="color:var(--accent);font-weight:700">기준 초과</span>') + ' <span class="muted">— ' + c[2] + '</span></li>';
          }).join('');
        }
        [elS, elI, elD].forEach(function(el){ el.addEventListener('input', updInc); el.addEventListener('change', updInc); });
        updInc();
      })();
    </script>
  `;
  return renderLayout({
    title: '2026~2027 청약 예치금 계산기 · 특별공급 소득 자가진단 | 청약맵',
    description: '거주지·면적별 민영주택 1순위 청약 예치금과 2026년 도시근로자 월평균소득 대비 특별공급(신혼·생애최초·신생아) 소득 충족 여부를 즉시 확인하세요.',
    canonical,
    activeNav: 'deposit',
    adClient,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: '청약맵 예치금·특별공급 소득 자가진단기',
      applicationCategory: 'FinanceApplication',
      operatingSystem: 'All',
      ...(canonical ? { url: canonical } : {}),
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
    },
    bodyHtml,
  });
}
