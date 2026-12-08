(() => {
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = { get(k){ try { return localStorage.getItem('gongmun.' + k) || ''; } catch (e) { return ''; } }, set(k, v){ try { localStorage.setItem('gongmun.' + k, v); } catch (e) {} } };
const DAYS = '일월화수목금토';
const fmtDate = v => { if (!v) return ''; const [y, m, d] = v.split('-').map(Number); return `${y}. ${m}. ${d}.(${DAYS[new Date(y, m - 1, d).getDay()]})`; };
const SV = p => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const I = {
  계획안: SV('<path d="M8 3h8M6 5h12v16H6z"/><path d="M9 10h6M9 14h6M9 18h3"/>'),
  공문: SV('<path d="M4 6h16v12H4z"/><path d="M4 7l8 6 8-6"/>'),
  가정통신문: SV('<path d="M4 11l8-6 8 6v9H4z"/><path d="M10 20v-5h4v5"/>'),
  회의록: SV('<path d="M5 5h14v10H9l-4 4z"/><path d="M9 9h6M9 12h4"/>'),
  '결과 보고서': SV('<path d="M6 3h12v18H6z"/><path d="M9 15v2M12 12v5M15 9v8"/>'),
  '안내문·공고': SV('<path d="M4 10v4l11 5V5z"/><path d="M15 9a3 3 0 0 1 0 6M7 14l1 5h3"/>'),
  '협조 요청·회신': SV('<path d="M4 6h16v12H4z"/><path d="M8 12h8M13 9l3 3-3 3"/>'),
  '연수 계획': SV('<path d="M4 5h16v11H4z"/><path d="M9 20h6M12 16v4M8 9h8M8 12h5"/>'),
  '연수 자료': SV('<path d="M4 5c3-1 5-1 8 1 3-2 5-2 8-1v14c-3-1-5-1-8 1-3-2-5-2-8-1z"/><path d="M12 6v14"/>'),
  '출장 복명서': SV('<path d="M5 8h14v11H5z"/><path d="M9 8V5h6v3M5 13h14"/>'),
  보도자료: SV('<path d="M4 5h13v14H4z"/><path d="M17 8h3v9a2 2 0 0 1-2 2"/><path d="M7 9h7M7 12h7M7 15h4"/>'),
  doc: SV('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>'),
  folder: SV('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  check: SV('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  base: SV('<path d="M4 4h16v16H4z"/><path d="M4 9h16M9 9v11"/>'),
  up: SV('<path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 20h14"/>'),
  ar: '<svg class="ar" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
};

// ---- 고른 값 ----
const S = { pages: '', rich: 'full', tables: 'some', pics: 'yes', base: '', musts: [], atts: [], attAuto: true, attPick: [], org: store.get('org'), person: '' };
const val = n => (S[n] || '').trim();
let kind = '', dirName = '', files = [], hwpAll = [], noFolder = false;

const KINDS = ['계획안', '공문', '가정통신문', '결과 보고서', '회의록', '안내문·공고'];
const MORE = [
  ['협조 요청·회신', '다른 기관에 자료·참석을 부탁하거나 받은 공문에 답할 때'],
  ['연수 계획', '연수 목적·일정·강사·대상과 예산'],
  ['연수 자료', '연수 때 나눠 줄 자료집(주제별 설명·활동지)'],
  ['출장 복명서', '출장 다녀와서 한 일과 적용할 점 보고'],
  ['보도자료', '기자·누리집에 낼 행사·성과 알림 글'],
];
const KDESC = { 계획안: '행사·사업 운영 계획', 공문: '기안·보고·알림 공문', 가정통신문: '보호자 안내·동의', '결과 보고서': '끝난 일의 결과·성과', 회의록: '회의·협의 기록', '안내문·공고': '모집·행사 안내, 공고' };
let moreOpen = false;
const OUT = {
  계획안: [['p_goal', '목적', 'text', '무엇을 위해 하나요'], ['when', '일시'], ['place', '장소', 'text', '어디서 하나요'], ['who', '대상', 'text', '누구를 대상으로 하나요'], ['brief', '주요 내용', 'area', '무엇을 하나요 (한 줄에 하나씩)'], ['budget', '예산', 'text', '품목 단가×수량, 없으면 없음']],
  공문: [['g_basis', '관련', 'text', '관련 공문 번호·날짜'], ['g_body', '목적·요지', 'text', '무엇을 알리거나 요청하나요'], ['when', '일시'], ['place', '장소', 'text', '어디서 하나요'], ['who', '대상', 'text', '누구에게, 누구를 대상으로']],
  가정통신문: [['h_body', '안내 내용', 'text', '무엇을 안내하나요'], ['when', '일시'], ['place', '장소', 'text', '어디서 하나요'], ['who', '대상', 'text', '누가 읽나요'], ['h_todo', '할 일·회신', 'text', '받는 분이 할 일과 기한']],
  회의록: [['m_items', '안건', 'text', '무엇을 논의했나요'], ['when', '일시'], ['place', '장소', 'text', '어디서 했나요'], ['who', '참석자', 'text', '누가 참석했나요'], ['memo', '회의 메모', 'area', '받아 적은 그대로 붙여 넣어도 돼요']],
  '결과 보고서': [['r_goal', '무엇의 결과인가요', 'text', '어떤 행사·사업을 했나요'], ['when', '기간'], ['who', '참여 대상·인원', 'text', '누가 몇 명 참여했나요'], ['r_body', '한 일', 'area', '진행한 내용 (한 줄에 하나씩)'], ['r_out', '성과·결과', 'area', '숫자·반응·만족도 등'], ['r_next', '개선할 점', 'text', '다음에 바꿀 것']],
  '안내문·공고': [['h_body', '무엇을 알리나요', 'text', '모집·행사·변경 안내'], ['when', '기간·일시'], ['place', '장소', 'text', '어디서 하나요'], ['who', '대상', 'text', '누가 읽나요, 누가 신청하나요'], ['h_how', '신청·문의 방법', 'text', '어떻게 신청하고 어디로 묻나요']],
  '협조 요청·회신': [['g_basis', '관련', 'text', '관련 공문 번호·날짜'], ['g_body', '부탁(답)할 내용', 'text', '무엇을 부탁하거나 답하나요'], ['when', '기한'], ['who', '받는 곳', 'text', '어느 기관·부서에'], ['g_how', '제출 방법', 'text', '공문·메일·시스템 등']],
  '연수 계획': [['p_goal', '목적', 'text', '무엇을 위한 연수인가요'], ['when', '일시'], ['place', '장소', 'text', '어디서 하나요'], ['who', '대상·인원', 'text', '누가 몇 명 듣나요'], ['brief', '주제·강사', 'area', '차시별 주제와 강사 (한 줄에 하나씩)'], ['budget', '예산', 'text', '강사료·자료 제작비 등']],
  '연수 자료': [['t_topic', '주제', 'text', '무엇을 다루나요'], ['when', '연수 일시'], ['who', '대상', 'text', '누가 읽나요'], ['t_parts', '다룰 내용', 'area', '꼭지별로 한 줄씩'], ['t_act', '활동·실습', 'text', '활동지·체크리스트가 필요하면']],
  '출장 복명서': [['t_goal', '출장 목적', 'text', '무엇 때문에 다녀왔나요'], ['when', '출장 기간'], ['place', '출장지', 'text', '어디에 다녀왔나요'], ['who', '출장자', 'text', '누가 다녀왔나요 (직위만 써도 돼요)'], ['r_body', '주요 내용', 'area', '보고 들은 것 (한 줄에 하나씩)'], ['r_next', '적용할 점·건의', 'text', '우리에게 적용할 것']],
  보도자료: [['pr_head', '핵심 한 줄', 'text', '기사 제목이 될 한 문장'], ['when', '일시'], ['place', '장소', 'text', '어디서 했나요'], ['who', '참여', 'text', '누가 몇 명 참여했나요'], ['pr_body', '주요 내용', 'area', '무엇을 했고 무엇이 좋았나요'], ['pr_quote', '관계자 한마디', 'text', '예: 교장 「…」 (없으면 비워요)']],
};
const EX = {
  title: {
    계획안: ['2027학년도 과학의 날 행사 운영 계획(안)', '신규 직원 역량 강화 연수 계획(안)', '학급 회의 활성화 계획(안)', '지역 연계 진로 체험 주간 운영 계획(안)', '청사 에너지 절약 추진 계획(안)', '독서 골든벨 운영 계획(안)', '하반기 민원 응대 교육 계획(안)', '봉사 동아리 연합 행사 계획(안)'],
    공문: ['제5회 대의원회 개최 계획 보고', '안전교육 실시 결과 보고', '연수 참가자 추천 협조 요청', '시설 사용 승인 요청', '설문 조사 협조 요청', '업무 담당자 변경 알림', '행사 후원 명칭 사용 승인 요청', '하반기 예산 집행 계획 제출'],
    가정통신문: ['겨울방학 생활 안내', '현장체험학습 참가 동의서', '방과후 프로그램 수강 신청 안내', '보호자 상담 주간 안내', '독감 예방 접종 안내', '수련회 사전 설문', '급식비 지원 신청 안내', '센터 프로그램 참가 안내'],
    '결과 보고서': ['2026 과학의 날 행사 결과 보고', '학생자치 모델학교 운영 결과 보고', '신규 직원 연수 결과 보고', '안전 점검 결과 보고', '학부모 만족도 조사 결과 보고'],
    '안내문·공고': ['2027 방과후 강사 모집 공고', '도서관 휴관 안내', '체육관 개방 안내', '봉사 동아리 회원 모집', '시설 공사에 따른 출입 변경 안내'],
    '협조 요청·회신': ['연수 참가자 추천 협조 요청', '실태 조사 자료 제출 협조 요청', '강사 파견 협조 요청', '시설 사용 협조 요청에 대한 회신', '설문 참여 협조 요청'],
    '연수 계획': ['2027 교직원 AI 활용 연수 계획(안)', '신규 교사 적응 연수 계획(안)', '학교폭력 예방 연수 계획(안)', '개인정보 보호 연수 계획(안)', '응급처치 실습 연수 계획(안)'],
    '연수 자료': ['생성형 AI 수업 활용 연수 자료', '학교폭력 사안 처리 길잡이', '공문서 바르게 쓰기 연수 자료', '개인정보 보호 실무 자료', '심폐소생술 실습 자료'],
    '출장 복명서': ['2026 학생자치 우수 사례 협의회 출장 복명', '교육청 업무 담당자 연수 출장 복명', '선진 학교 견학 출장 복명', '과학 교육 박람회 참관 복명'],
    보도자료: ['○○중, 과학의 날 물로켓 대회 열어', '○○센터, 주민과 함께 탄소중립 캠페인', '○○고 학생자치회, 지역 봉사 300시간 달성', '○○도서관, 겨울방학 독서 캠프 운영'],
    회의록: ['제2회 대의원회의 회의록', '부서 업무 협의록', '운영위원회 회의록', '행사 준비 협의회', '예산 심의 회의', '교과 협의회 협의록', '주간 업무 회의', '사업 평가 회의'],
  },
  p_goal: ['참여 문화 확산', '직원 업무 역량 강화', '안전 의식 높이기', '진로 탐색 기회 제공', '지역사회와 소통', '에너지 절약 실천', '독서 습관 기르기', '민원 만족도 향상', '협업 문화 만들기'],
  g_body: ['개최 계획 보고', '실시 결과 보고', '참가자 추천 협조 요청', '시설 사용 승인 요청', '자료 제출 요청', '담당자 변경 알림', '설문 협조 요청', '예산 집행 계획 제출'],
  h_body: ['방학 생활 안내', '참가 동의 받기', '수강 신청 안내', '상담 주간 안내', '예방 접종 안내', '사전 설문', '지원 신청 안내', '행사 초대'],
  m_items: ['행사 운영 방안', '건의 사항 검토', '일정 조정', '역할 배정', '예산 집행 계획', '다음 회의 일정', '사업 평가', '규정 개정'],
  must: ['예산 50만 원을 넘지 않게', '작년 문서 틀 그대로', '받은 공문 표현 그대로', '개인 이름은 넣지 않기', '일정은 3월 안에', '관련 공문 번호 꼭 쓰기', '결재: 담당-팀장-부서장-기관장', '쉬운 말로', '표는 한 개만', '존댓말로 부드럽게', '마감일 굵게'],
  att: ['참가 신청서', '참석자 명단', '세부 일정표', '예산 내역서', '보호자 동의서', '안전 수칙', '설문지', '약도', '결과 보고서 양식', '개인정보 수집·이용 동의서'],
};
const ORG_PH = '○○중학교 학생안전부 · ○○구청 ○○과 · ○○센터';
const PAGES = [['', '내용에 맞게'], ['1', '1쪽'], ['2', '2쪽'], ['3', '3쪽'], ['4~5', '4~5쪽'], ['6~8', '6~8쪽']];
const TABLES = [['rich', '다양하게', '알맞은 곳마다'], ['some', '필요한 곳만', '일정·예산 정도'], ['text', '글 위주', '표는 최소로']];
const TABLES_TXT = { rich: '다양하게(일정표·역할표·예산표·흐름도 등 알맞은 곳마다 표로)', some: '필요한 곳만(일정·예산처럼 표가 나은 곳만 표로)', text: '글 위주(표는 꼭 필요할 때만)' };
const AMT = [['0', '없음'], ['1', '조금'], ['2', '알맞게'], ['3', '많이']];
const VIS = [['v_tbl', '표', '일정·예산·역할 표', '2'], ['v_flow', '흐름도', '절차를 화살표로', '2'], ['v_diag', '모식도', '구조·관계를 상자로', '2'], ['v_pic', '그림·사진', '약도·삽화', '2']];
const TXT = [['t_more', '부연 설명', '항목마다 풀어 쓰는 정도', '2'], ['t_basis', '근거·출처', '관련 지침·법령·공문·통계', '2'], ['t_case', '사례·예시', '운영 예·선행 사례', '2']];
const TXT_TXT = { t_more: ['항목만 짧게(개조식)', '꼭 필요한 곳만 한 줄씩 풀어서', '항목마다 알맞게 풀어서', '항목마다 자세히 풀어서'],
  t_basis: ['근거는 넣지 않음', '가장 중요한 근거 하나만', '알맞은 곳에 근거(관련 지침·공문)', '근거를 넉넉히(지침·법령·통계)'],
  t_case: ['사례 없음', '사례 하나', '알맞은 곳에 사례', '사례를 넉넉히'] };
const PG = [['', '내용에 맞게'], ['1', '1쪽'], ['2', '2쪽'], ['3', '3쪽'], ['4~5', '4~5'], ['6~8', '6~8']];
const VIS_TXT = { v_tbl: ['표는 쓰지 않음', '표는 꼭 필요한 곳 한두 개만', '일정·예산처럼 표가 나은 곳은 표로', '일정·역할·예산·비교 등 알맞은 곳마다 표로'],
  v_flow: ['흐름도 없음', '흐름도 하나(가장 중요한 절차)', '절차가 있는 곳마다 흐름도', '흐름도를 넉넉히'],
  v_diag: ['모식도 없음', '모식도 하나', '구조·관계가 있는 곳마다 모식도', '모식도를 넉넉히'],
  v_pic: ['그림·사진 없음', '그림 하나(약도·삽화)', '알맞은 곳마다 그림', '그림을 넉넉히'] };
const visTxt = () => VIS.map(([k]) => VIS_TXT[k][+(S[k] ?? VIS.find(v => v[0] === k)[3])]).join(', ');
const txtTxt = () => TXT.map(([k]) => TXT_TXT[k][+(S[k] ?? TXT.find(v => v[0] === k)[3])]).join(', ');
const PICS = [['yes', '넣어 줘', '약도·모식도·흐름도'], ['no', '넣지 않음', '글과 표만']];
const RICH_TXT = { full: '풍부하게(결재 서류에 맞게 보강, 보강한 문단은 노란 제안으로 표시)', mid: '보통(꼭 필요한 항목만 조금 보강)', core: '내가 준 것만(보강하지 않음)' };

// ---- 흐름 ----
// ---- 붙임 고르기: 종류마다 Claude가 실제 서식으로 만든다 ----
const ATT_CAT = [
  ['신청·동의', [
    ['apply', '참가 신청서', '학년·반·이름, 참가 항목 □ 고르기, 신청인 서명', 'form', ['계획안', '가정통신문', '공문']],
    ['consent', '보호자 동의서(회신서)', '안내 요약, 동의 □ 비동의 □, 보호자 서명, 자르는 선', 'consent', ['가정통신문']],
    ['privacy', '개인정보 수집·이용 동의서', '수집 항목·목적·보유 기간·거부 권리, 서명', 'privacy', ['공문', '계획안']],
  ]],
  ['명단·표', [
    ['roster', '참가자 명단', '연번·소속·이름·비고', 'table', ['계획안', '공문']],
    ['sign', '참석 서명부', '연번·소속·이름·서명', 'table', ['회의록']],
    ['sched', '세부 일정표', '시간·내용·장소·담당', 'sched', ['계획안', '가정통신문']],
    ['role', '역할 분담표', '업무·담당·협조·기한', 'table', ['계획안']],
    ['budget', '예산 산출표', '항목·산출 근거(단가×수량)·금액·비고, 합계', 'budget', ['계획안', '공문']],
  ]],
  ['계획·보고 양식', [
    ['planform', '운영 계획서 양식', 'Ⅰ 현황 · Ⅱ 세부 계획 · Ⅲ 예산 · Ⅳ 평가', 'doc', ['공문']],
    ['report', '결과 보고서 양식', '개요·운영 내용·성과·사진 칸·개선할 점', 'doc', ['공문', '회의록']],
    ['survey', '설문지', '□ 고르기 문항, 만족도 5단계, 서술형 칸', 'survey', ['가정통신문', '계획안']],
    ['check', '점검표', '점검 항목·예/아니오·비고', 'check', ['계획안']],
  ]],
  ['안내', [
    ['safety', '안전 수칙·유의 사항', '행사 전·중·후 지킬 것', 'list', ['계획안', '가정통신문']],
    ['map', '약도·안내도', '장소 위치와 이동 동선 그림', 'map', ['가정통신문', '계획안']],
    ['agenda', '회의 안건지', '안건·제안 이유·논의할 점', 'list', ['회의록']],
    ['cert', '확인서·참가 확인증', '받는 사람·내용·발급일·직인 자리', 'cert', []],
  ]],
];
const ATT_REC = { 계획안: ['apply', 'sched', 'budget', 'roster', 'safety', 'role'], 공문: ['apply', 'privacy', 'planform', 'roster', 'report'], 가정통신문: ['consent', 'survey', 'sched', 'safety', 'map'], 회의록: ['sign', 'agenda', 'report'], '결과 보고서': ['report', 'roster', 'budget', 'survey'], '안내문·공고': ['apply', 'privacy', 'map', 'sched'], '협조 요청·회신': ['apply', 'roster', 'privacy'], '연수 계획': ['sched', 'roster', 'sign', 'budget', 'survey'], '연수 자료': ['check', 'survey', 'cert'], '출장 복명서': ['report', 'budget'], 보도자료: ['map', 'cert'] };
const ATT = Object.fromEntries(ATT_CAT.flatMap(([, l]) => l.map(a => [a[0], a])));
const TH = {
  form: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><rect x="8" y="20" width="40" height="22" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/><path d="M8 27.3h40M8 34.6h40M20 20v22M32 20v22" stroke="currentColor" stroke-width="1" opacity=".4"/><rect x="10" y="48" width="4" height="4" fill="none" stroke="currentColor"/><rect x="24" y="48" width="4" height="4" fill="none" stroke="currentColor"/><rect x="30" y="60" width="18" height="1.4" fill="currentColor" opacity=".5"/>',
  consent: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><path d="M8 18h40M8 23h34M8 28h38" stroke="currentColor" stroke-width="1.2" opacity=".3"/><path d="M4 38h48" stroke="currentColor" stroke-dasharray="2 2" opacity=".6"/><rect x="10" y="46" width="4" height="4" fill="none" stroke="currentColor"/><rect x="28" y="46" width="4" height="4" fill="none" stroke="currentColor"/><rect x="28" y="58" width="20" height="1.4" fill="currentColor" opacity=".5"/>',
  privacy: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><rect x="8" y="18" width="40" height="30" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/><path d="M8 25.5h40M8 33h40M8 40.5h40M19 18v30" stroke="currentColor" stroke-width="1" opacity=".4"/><rect x="10" y="54" width="4" height="4" fill="none" stroke="currentColor"/><rect x="30" y="62" width="18" height="1.4" fill="currentColor" opacity=".5"/>',
  table: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><rect x="8" y="18" width="40" height="46" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/><rect x="8" y="18" width="40" height="6" fill="currentColor" opacity=".18"/><path d="M8 30h40M8 36h40M8 42h40M8 48h40M8 54h40M8 60h40M15 18v46M30 18v46" stroke="currentColor" stroke-width=".9" opacity=".35"/>',
  sched: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><rect x="8" y="18" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/><rect x="8" y="18" width="40" height="6" fill="currentColor" opacity=".18"/><path d="M8 32h40M8 40h40M8 48h40M19 18v40" stroke="currentColor" stroke-width=".9" opacity=".35"/><rect x="21" y="26" width="16" height="4" rx="1" fill="currentColor" opacity=".35"/><rect x="21" y="42" width="22" height="4" rx="1" fill="currentColor" opacity=".35"/>',
  budget: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><rect x="8" y="18" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/><rect x="8" y="18" width="40" height="6" fill="currentColor" opacity=".18"/><path d="M8 30h40M8 36h40M8 42h40M8 48h40M22 18v40M38 18v40" stroke="currentColor" stroke-width=".9" opacity=".35"/><rect x="8" y="52" width="40" height="6" fill="currentColor" opacity=".25"/><text x="44" y="57" font-size="5" text-anchor="end" fill="currentColor">₩</text>',
  doc: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><text x="8" y="23" font-size="6" fill="currentColor" opacity=".7">Ⅰ</text><path d="M14 21h30M14 26h24" stroke="currentColor" stroke-width="1.2" opacity=".3"/><text x="8" y="36" font-size="6" fill="currentColor" opacity=".7">Ⅱ</text><path d="M14 34h30M14 39h28" stroke="currentColor" stroke-width="1.2" opacity=".3"/><text x="8" y="49" font-size="6" fill="currentColor" opacity=".7">Ⅲ</text><rect x="14" y="45" width="34" height="10" fill="none" stroke="currentColor" opacity=".4"/>',
  survey: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><path d="M8 20h30" stroke="currentColor" stroke-width="1.2" opacity=".4"/><g fill="none" stroke="currentColor" opacity=".6"><circle cx="11" cy="27" r="2"/><circle cx="21" cy="27" r="2"/><circle cx="31" cy="27" r="2"/><circle cx="41" cy="27" r="2"/></g><path d="M8 36h34" stroke="currentColor" stroke-width="1.2" opacity=".4"/><g fill="none" stroke="currentColor" opacity=".6"><rect x="9" y="41" width="4" height="4"/><rect x="9" y="48" width="4" height="4"/></g><rect x="8" y="57" width="40" height="8" fill="none" stroke="currentColor" opacity=".4"/>',
  check: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><g stroke="currentColor" opacity=".45"><path d="M8 20h40M8 28h40M8 36h40M8 44h40M8 52h40"/></g><g fill="none" stroke="currentColor" stroke-width="1.4"><path d="M37 23l2 2 4-4"/><path d="M37 31l2 2 4-4"/><path d="M37 47l2 2 4-4"/></g><rect x="37" y="37" width="5" height="5" fill="none" stroke="currentColor" opacity=".6"/>',
  list: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><g fill="currentColor" opacity=".55"><circle cx="10" cy="22" r="1.5"/><circle cx="10" cy="31" r="1.5"/><circle cx="10" cy="40" r="1.5"/><circle cx="10" cy="49" r="1.5"/></g><path d="M14 22h32M14 31h28M14 40h33M14 49h24" stroke="currentColor" stroke-width="1.2" opacity=".35"/><rect x="8" y="56" width="40" height="8" rx="1" fill="currentColor" opacity=".12"/>',
  map: '<rect x="8" y="10" width="40" height="3" rx="1.5" fill="currentColor" opacity=".55"/><rect x="8" y="18" width="40" height="42" fill="currentColor" opacity=".06" stroke="currentColor" stroke-opacity=".45"/><path d="M8 40h40M28 18v42" stroke="currentColor" stroke-width="3" opacity=".22"/><rect x="12" y="22" width="11" height="13" fill="currentColor" opacity=".25"/><rect x="33" y="45" width="11" height="11" fill="currentColor" opacity=".25"/><path d="M18 35c0 8 10 6 10 14" fill="none" stroke="currentColor" stroke-dasharray="2 1.5" stroke-width="1.2"/><circle cx="38" cy="50" r="2.4" fill="currentColor"/>',
  cert: '<rect x="11" y="13" width="34" height="50" fill="none" stroke="currentColor" stroke-width="1" opacity=".5"/><rect x="18" y="19" width="20" height="3.5" rx="1.5" fill="currentColor" opacity=".55"/><path d="M15 31h26M15 36h26M15 41h20" stroke="currentColor" stroke-width="1.2" opacity=".3"/><circle cx="37" cy="54" r="4" fill="none" stroke="currentColor" opacity=".6"/>',
};
const thumb = t => `<svg viewBox="0 0 56 72" width="44" height="57" aria-hidden="true"><rect x=".5" y=".5" width="55" height="71" rx="3" fill="var(--app)" stroke="var(--line2)"/>${TH[t] || ''}</svg>`;
const attNames = () => S.attPick.filter(id => ATT[id]).map(id => ATT[id][1]);
const FLOW = ['intro', 'kind', 'source', 'info', 'outline', 'extra', 'att', 'style', 'review', 'done'];
const QN = FLOW.indexOf('review');   // 질문 화면 수 = 8
let cur = 'intro', back = false, returnTo = '', busy = false;
function leave(fn) {
  const sc = $('.scr'); if (!sc || matchMedia('(prefers-reduced-motion:reduce)').matches) return fn();
  sc.classList.add('out'); setTimeout(fn, 170);
}
function go(id, opts = {}) {
  back = !!opts.back; cur = id; track('step_view', { step: id, step_no: FLOW.indexOf(id), doc_kind: kind || '' });
  if (!opts.noHist) history.pushState({ id }, '', '#' + id);
  render();
}
function next() {
  if (returnTo && cur !== returnTo) { const r = returnTo; returnTo = ''; return leave(() => go(r)); }
  const i = FLOW.indexOf(cur); if (i < FLOW.length - 1) leave(() => go(FLOW[i + 1]));
}
function prev() { history.back(); }
addEventListener('popstate', e => { closeDlg(); back = true; returnTo = ''; cur = FLOW.includes(e.state?.id) ? e.state.id : 'intro'; render(); });
$('#prev').onclick = prev;

// 어떤 단추를 눌렀는지(이름표만) — id나 고정 목록 값이 있는 단추만, 기록 목록(지난 작업)·입력 칸은 빼고
const SAFE = /^[A-Za-z0-9가-힣_().·:\- ]{1,40}$/;
document.addEventListener('click', e => {
  const b = e.target.closest('button, a, [role="button"]'); if (!b || b.closest('[data-h]')) return;
  const d = b.dataset, nm = b.id || (d.ap ? 'att:' + d.ap : d.k && d.v ? d.k + ':' + d.v : d.v ? 'pick:' + d.v : d.k && !d.t ? 'chip:' + d.k : '');
  if (nm && SAFE.test(nm)) track('ui_click', { el: nm, step: cur });
}, true);
// 누르는 순간 물듦
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.press'); if (!el) return;
  const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
  const s = document.createElement('span'); s.className = 'rip';
  s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  el.appendChild(s); setTimeout(() => s.remove(), 600);
});
// 누르면 반짝: 빛줄기가 스치고, 빛이 번지고, 작은 반짝이가 튄다
function sparkle(el, x, y) {
  if (RM0) return;
  el.classList.remove('shine', 'glow'); void el.offsetWidth; el.classList.add('shine', 'glow');
  setTimeout(() => el.classList.remove('shine', 'glow'), 650);
  for (let k = 0; k < 6; k++) {   // 눌림 반응 20% 줄임(12-04): 반짝이 8→6개, 튀는 거리 26→21
    const a = (k / 6) * Math.PI * 2 + Math.random() * .5, r = 21 + Math.random() * 21, sp = document.createElement('span');
    sp.className = 'spark' + (k % 3 === 0 ? ' star' : '');
    sp.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r}px`;
    document.body.appendChild(sp); setTimeout(() => sp.remove(), 650);
  }
}
addEventListener('scroll', () => document.querySelector('.top').classList.toggle('stuck', scrollY > 4), { passive: true });
const RM0 = matchMedia('(prefers-reduced-motion:reduce)').matches;
document.addEventListener('click', e => {
  const el = e.target.closest('.btn.primary:not(.soft), .opt, .chip, .exc, .folder, .ac:not(.on)'); if (!el) return;
  const r = el.getBoundingClientRect();
  sparkle(el, e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
}, true);
// 선택지: 물들고 → 뿅
function choose(btn, fn) {
  if (busy) return; busy = true;
  btn.parentElement.querySelectorAll('.opt').forEach(x => x.classList.remove('on', 'fill'));
  btn.classList.add('fill');
  setTimeout(() => { busy = false; fn(); }, 260);
}
function setGo(text, soft, fn) { const g = $('#go'); g.hidden = false; g.textContent = text; g.className = 'btn primary press' + (soft ? ' soft' : ''); g.onclick = fn; }

const marq = (target, list, rev) => { const c = list.map(x => `<button type="button" class="exc">${esc(x)}</button>`).join(''); return `<div class="marq${rev ? ' r' : ''}" data-for="${target}"><div class="tr">${c}${c.replace(/class="exc"/g, 'class="exc" aria-hidden="true" tabindex="-1"')}</div></div>`; };
// Safari 연락처 자동 채우기를 막으려고 이름에 search를 넣는다
const inp = (id, v, ph, extra = '') => `<input class="field" id="${id}" name="search_${id}" value="${esc(v || '')}" placeholder="${esc(ph)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="next" ${extra}>`;

// ---- 그리기 ----
function render() {
  const i = FLOW.indexOf(cur), main = $('#main');
  const top = document.querySelector('.top'); top.classList.toggle('bare', cur === 'intro' || cur === 'done'); $('#infoB').hidden = cur !== 'intro';
  $('#barI').style.width = `${Math.round(Math.min(i, QN) / QN * 100)}%`;
  $('#step').textContent = i >= 1 && i <= QN ? `${i}/${QN}` : '';
  $('#cta').hidden = false; $('#prev').hidden = cur === 'intro'; $('#go').hidden = false;
  let h = '';

  if (cur === 'intro') {
    const all = [...KINDS, ...MORE.map(m => m[0])];
    const kchip = k => `<button type="button" class="exc kc" data-k="${esc(k)}"><span class="ki">${I[k]}</span>${esc(k)}</button>`;
    const tchip = ([k, t]) => `<button type="button" class="exc tc" data-k="${esc(k)}" data-t="${esc(t)}"><em>${esc(k)}</em>${esc(t)}</button>`;
    const titles = all.flatMap(k => (EX.title[k] || []).slice(0, 2).map(t => [k, t]));
    const row = (html, rev) => `<div class="marq kindm${rev ? ' r' : ''}" data-for="kind"><div class="tr">${html}${html.replace(/class="exc/g, 'aria-hidden="true" tabindex="-1" class="exc')}</div></div>`;
    h = `<div class="intro"><h1>참고자료만 있으면<br>몇 분 만에 초안이 나와요</h1></div>
      <div class="kflow">${row(all.map(kchip).join(''))}${row(titles.map(tchip).join(''), 1)}</div>
      <ol class="steps3">
        <li><span class="n">1</span><div><b>질문 8개에 답해요</b><small>1~2분 · 모르면 비워도 돼요</small></div></li>
        <li><span class="n">2</span><div><b>AI 채팅에 붙여 넣어요</b><small>Claude·ChatGPT·제미나이, 무료도 돼요</small></div></li>
        <li><span class="n">3</span><div><b>한글 파일을 바로 받아요</b><small>답에 나온 파일을 누르면 내려받아요</small></div></li>
      </ol>
      ${histBlock()}
      <div class="maker abs">서울특별시교육청 교사 박승연</div>`;
    setGo('시작하기 · 1~2분', false, () => { newRun(); next(); });
  }
  else if (cur === 'kind') {
    h = `<h1>무엇을 만들까요?</h1><div class="find"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="9" r="6"/><path d="M14 14l4 4"/></svg><input id="findQ" placeholder="찾기 · 예: 동의서, 회의, 연수, 보도" autocomplete="off" enterkeyhint="search"></div><div class="grid">` +
      KINDS.map(k => `<button type="button" class="opt press${kind === k ? ' on' : ''}" data-v="${k}"><span class="ic">${I[k]}</span><span class="tx"><b>${k}</b><small class="kd">${KDESC[k]}</small></span></button>`).join('') + '</div>' +
      `<button class="linkbtn more${moreOpen || MORE.some(m => m[0] === kind) ? ' open' : ''}" id="moreK" type="button">다른 문서 ${MORE.length}가지 ${moreOpen || MORE.some(m => m[0] === kind) ? '접기' : '보기'}</button>` +
      `<div class="list morek"${moreOpen || MORE.some(m => m[0] === kind) ? '' : ' hidden'}>` + MORE.map(([k, d]) => `<button type="button" class="opt press${kind === k ? ' on' : ''}" data-v="${k}"><span class="ic">${I[k]}</span><span class="tx"><b>${k}</b><small>${d}</small></span></button>`).join('') + '</div>';
    $('#go').hidden = true;
  }
  else if (cur === 'source') {
    const n = files.filter(f => !f.endsWith('/')).length;
    const hw = hwpAll.slice(0, 40);
    h = `<h1>참고자료와 양식</h1><p class="hint">폴더를 연결하면 그 안의 한글 파일을 양식으로 고를 수 있어요</p><div class="gap" style="height:18px"></div>
      <div class="folder press${dirName ? ' done' : ''}" id="drop" role="button" tabindex="0">
        <span class="ic">${dirName ? I.check : I.folder}</span>
        <div style="min-width:0"><b>${dirName ? esc(dirName) : '참고자료 폴더 연결'}</b><span>${dirName ? `파일 ${n}개 · 한글 문서 ${hwpAll.length}개 · 눌러서 바꾸기` : '눌러서 고르거나 끌어다 놓으세요'}</span></div>
      </div>
      <div class="namebox" id="nameBox" hidden><p class="ql" style="margin-top:14px">폴더 이름을 적어 주세요</p>${inp('nameIn', '', '예: 1130_과학의날')}</div>
      ${dirName ? `<p class="sect">양식으로 쓸 파일</p><div class="list">` +
        hw.map(f => `<button type="button" class="opt press${S.base === 'file:' + f ? ' on' : ''}" data-v="file:${esc(f)}"><span class="ic">${I.doc}</span><span class="tx"><b>${esc(f.split('/').pop())}</b><small>${f.includes('/') ? esc(f.split('/').slice(0, -1).join(' / ')) : '폴더 바로 안'}</small></span></button>`).join('') +
        `<button type="button" class="opt press${S.base === 'template' ? ' on' : ''}" data-v="template"><span class="ic">${I.base}</span><span class="tx"><b>기본 ${kind} 양식</b><small>${hw.length ? '폴더 파일 대신 기본 양식으로' : '폴더에 한글 문서가 없어요'}</small></span></button>
        </div><button class="linkbtn" id="pickFile" type="button">${I.up.replace('width="20" height="20"', 'width="15" height="15" style="vertical-align:-2px;margin-right:4px"')}목록에 없는 파일 고르기</button>`
      : ''}
      <p class="foot" style="margin-top:18px">개인정보가 담긴 자료는 빼 주세요. 나중에 Claude가 읽은 내용은 AI 서비스로 전송돼요.</p>`;
    if (dirName && S.base) setGo('다음', false, next);
    else if (dirName) setGo('양식을 골라 주세요', true, () => {});
    else setGo('다음', false, askNoFolder);
  }
  else if (cur === 'info') {
    h = `<h1>제목과 기관</h1><p class="hint">비우면 문서에 ○○ 빈칸으로 남아요</p>
      <div class="q" data-unit><p class="ql"><span class="mk"></span>제목<em class="st">비우면 ○○</em></p>${inp('f_t', S.title, '문서 제목')}${marq('f_t', EX.title[kind])}</div>
      <div class="q" data-unit><p class="ql"><span class="mk"></span>기관·부서 <small>다음에도 기억해요</small><em class="st">비우면 ○○</em></p>${inp('f_o', S.org, ORG_PH)}</div>
      <div class="q" data-unit><p class="ql"><span class="mk"></span>담당자 <small>필요하면</small><em class="st">비우면 빼요</em></p>${inp('f_p', S.person, '이름 또는 직위')}</div>`;
  }
  else if (cur === 'outline') {
    h = `<h1>개요</h1><p class="hint">아는 것만 적어요. 비운 칸은 문서에 ○○ 빈칸으로 남고, 초안을 보며 채우면 돼요</p><div class="gap" style="height:14px"></div>
      <div class="ol">` + OUT[kind].map(([n, l, t, ph], j) => `<div class="olr" data-unit><span class="num mk"><i>${j + 1}</i></span><div class="olb"><p class="ql">${l}<em class="st">비우면 ○○</em></p>` + (n === 'when'
        ? `<span class="dw"><input class="field" type="date" id="d1" value="${esc(S.d1 || '')}"><span class="ph">날짜 고르기</span></span><div class="dt"><span class="dw"><input class="field" type="time" id="t1" value="${esc(S.t1 || '')}" aria-label="시작 시간"><span class="ph">시작 시각</span></span><span class="til">~</span><span class="dw"><input class="field" type="time" id="t2" value="${esc(S.t2 || '')}" aria-label="끝 시간"><span class="ph">끝 시각</span></span></div>
           <div id="d2w" ${S.d2 ? '' : 'hidden'}><p class="ql" style="margin-top:10px">끝 날짜</p><span class="dw"><input class="field" type="date" id="d2" value="${esc(S.d2 || '')}"><span class="ph">끝 날짜 고르기</span></span></div>
           <div class="dnote" id="dnote"></div>${S.d2 ? '' : '<button class="linkbtn" id="d2open" type="button">+ 끝 날짜</button>'}`
        : t === 'area' ? `<textarea class="field" data-n="${n}" name="search_${n}" rows="2" placeholder="${esc(ph)}">${esc(S[n] || '')}</textarea>`
        : `<input class="field" data-n="${n}" name="search_${n}" value="${esc(S[n] || '')}" placeholder="${esc(ph)}" autocomplete="off" enterkeyhint="next">`)
        + (EX[n] ? marq(n, EX[n], j % 2) : '') + '</div></div>').join('') + '</div>';
  }
  else if (cur === 'extra') {
    const ms = S.musts.length ? S.musts : [''], as = S.atts.length ? S.atts : [''];
    const row = (k, v, j, ph) => `<div class="mr" data-unit><span class="mk sm"></span><input class="field" data-${k}="${j}" name="search_${k}${j}" value="${esc(v)}" placeholder="${ph}" autocomplete="off" enterkeyhint="next"><button type="button" class="del" data-del${k}="${j}" aria-label="지우기">×</button></div>`;
    h = `<h1>꼭 지킬 것</h1><p class="hint">Claude가 끝까지 지켜요. 없으면 넘어가세요</p>
      <div class="q"><p class="ql">꼭 지킬 것 <small>Claude가 끝까지 지켜요</small></p><div class="multi">${ms.map((m, j) => row('m', m, j, j ? '하나 더' : '예: 예산 50만 원을 넘지 않게')).join('')}</div>
        <button class="linkbtn" id="addM" type="button">+ 추가</button>${marq('must', EX.must)}</div>
`;
  }
  else if (cur === 'att') {
    const as = S.atts.length ? S.atts : [''];
    const row = (k, v, j, ph) => `<div class="mr" data-unit><span class="mk sm"></span><input class="field" data-${k}="${j}" name="search_${k}${j}" value="${esc(v)}" placeholder="${ph}" autocomplete="off" enterkeyhint="next"><button type="button" class="del" data-del${k}="${j}" aria-label="지우기">×</button></div>`;
    const card = a => `<button type="button" class="ac press${S.attPick.includes(a[0]) ? ' on' : ''}" data-ap="${a[0]}"><span class="th">${thumb(a[3])}</span><span class="at"><b>${a[1]}</b><small>${a[2]}</small></span><span class="ck">${I.check}</span></button>`;
    const rec = (ATT_REC[kind] || []).map(id => ATT[id]);
    h = `<h1>붙임</h1><p class="hint">고른 것은 Claude가 본문 뒤에 <b>실제 서식</b>으로 만들어 붙여요. 여러 개 골라도 돼요</p><div class="find"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="9" r="6"/><path d="M14 14l4 4"/></svg><input id="findQ" placeholder="찾기 · 예: 서명, 명단, 예산, 설문" autocomplete="off" enterkeyhint="search"></div>
      <div>
      ${rec.length ? `<p class="sect">${kind}에 자주 붙는 것</p><div class="ag">${rec.map(card).join('')}</div>` : ''}
      ${ATT_CAT.map(([g, l]) => { const rest = l.filter(a => !rec.includes(a)); return rest.length ? `<p class="sect">${g}</p><div class="ag">${rest.map(card).join('')}</div>` : ''; }).join('')}
      </div>
      <div class="q"><p class="ql">목록에 없는 붙임 <small>직접 적기</small></p><div class="multi">${as.map((a, j) => row('a', a, j, j ? '하나 더' : '예: 버스 배차표')).join('')}</div>
        <button class="linkbtn" id="addA" type="button">+ 추가</button></div>
      <div class="chips" style="margin-top:14px"><button type="button" class="chip press${S.attAuto ? ' on' : ''}" id="attAuto">그 밖에 필요한 붙임은 알아서 만들어 줘</button></div>`;
  }
  else if (cur === 'style') {
    const seg = (k, list, two) => `<div class="seg${two ? ' two' : ''}">` + list.map(([v, l, s]) => `<button type="button" class="opt press${val(k) === v ? ' on' : ''}" data-k="${k}" data-v="${v}"><b>${l}</b><small>${s}</small></button>`).join('') + '</div>';
    const amt = (k, d) => `<div class="amt">${AMT.map(([v, l]) => `<button type="button" class="${(S[k] ?? d) === v ? 'on' : ''}" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const row = ([k, l, d, df]) => `<div class="vr"><div class="vl"><b>${l}</b><small>${d}</small></div>${amt(k, df)}</div>`;
    const pg = `<div class="amt pg">${PG.map(([v, l]) => `<button type="button" class="${val('pages') === v ? 'on' : ''}" data-k="pages" data-v="${v}">${l}</button>`).join('')}</div>`;
    h = `<h1>어떻게 만들까요?</h1><p class="hint">처음엔 모두 「알맞게」예요. 바꾸고 싶은 것만 골라 주세요</p>
      <p class="vh">들어갈 것</p><div class="vis">${VIS.map(row).join('')}</div>
      <p class="vh">글</p><div class="vis">${TXT.map(row).join('')}</div>
      <p class="vnote">근거·사례는 지어내지 않아요. 모르는 것은 ○○로 비우고 초안에서 물어봐요</p>
      <p class="vh">분량</p><div class="vis"><div class="vr stack"><div class="vl"><b>쪽수</b><small>본문만 세요(붙임 쪽은 빼고)</small></div>${pg}</div></div>`;
    if (false) h += `
      <div class="q"><p class="ql">쪽수</p><div class="chips">` + PAGES.map(([v, l]) => `<button type="button" class="chip press${val('pages') === v ? ' on' : ''}" data-k="pages" data-v="${v}">${l}</button>`).join('') + '</div></div>';
    setGo('다음', false, next);
  }
  else if (cur === 'review') h = review();
  else if (cur === 'done') h = done();

  main.innerHTML = `<section class="scr${back ? ' rev' : ''}">${h}</section>`;
  back = false;
  wire();
  scrollTo({ top: 0 });
}

const focusFirst = el => { if (el && matchMedia('(hover:hover)').matches) setTimeout(() => el.isConnected && el.focus(), 40); };
const enterNext = (el, fn) => el.addEventListener('keydown', e => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter' && (el.tagName !== 'TEXTAREA' || e.metaKey || e.ctrlKey)) { e.preventDefault(); fn(); }
});
let unitRefresh = null;
const anyGo = () => unitRefresh && unitRefresh();

// ---- 적은 칸 / 안 적은 칸 ----
const unitFilled = u => [...u.querySelectorAll('input.field,textarea.field')].some(x => x.value.trim());
const unitSnap = u => [...u.querySelectorAll('input.field,textarea.field')].map(x => x.value).join('\u0001');
function celebrate(u) {
  if (!u || !u.isConnected || !unitFilled(u)) return;
  const mk = u.querySelector('.mk');
  if (mk) { mk.classList.remove('pop'); void mk.offsetWidth; mk.classList.add('pop'); }
  u.classList.remove('sweep'); void u.offsetWidth; u.classList.add('sweep'); setTimeout(() => u.classList.remove('sweep'), 700);
  if (mk && !RM0) { const r = mk.getBoundingClientRect(); sparkle(mk, r.left + r.width / 2, r.top + r.height / 2); }
}
function wireUnits(main) {
  const units = [...main.querySelectorAll('[data-unit]')];
  if (!units.length) { unitRefresh = null; return; }
  const opt = cur === 'extra' || cur === 'att', i = FLOW.indexOf(cur);
  unitRefresh = () => {
    let k = cur === 'att' ? S.attPick.length : 0;
    units.forEach(u => { const f = unitFilled(u); u.classList.toggle('filled', f); if (f) k++; });
    main.querySelectorAll('.dw').forEach(w => w.classList.toggle('blank', !w.querySelector('input').value));
    const n = units.length, frac = opt ? (k ? 1 : 0) : k / n;
    $('#barI').style.width = `${((i - 1 + .25 + .75 * frac) / QN * 100).toFixed(1)}%`;
    const g = $('#go');
    if (!k) setGo('비워 두고 다음', true, next);
    else if (opt) setGo(`${k}개 적음 · 다음`, false, next);
    else if (k < n) { setGo(`${n}칸 중 ${k}칸 적음 · 다음`, false, next); g.classList.add('part'); }
    else setGo('다음', false, next);
    g.style.setProperty('--p', (opt ? 1 : k / n).toFixed(3));
  };
  units.forEach(u => {
    let before = null;
    u.addEventListener('focusin', e => { if (!u.contains(e.relatedTarget)) before = unitSnap(u); });
    u.addEventListener('focusout', e => {
      if (u.contains(e.relatedTarget)) return;
      if (before !== null && unitSnap(u) !== before) celebrate(u);
      before = null;
    });
  });
  unitRefresh();
}

function wire() {
  const main = $('#main');
  const fq = $('#findQ'); if (fq) fq.oninput = () => { const q = fq.value.replace(/\s/g, '');
    const items = [...main.querySelectorAll(cur === 'kind' ? '.opt[data-v]' : '[data-ap]')];
    items.forEach(b => { b.hidden = !!q && !b.textContent.replace(/\s/g, '').includes(q); });
    if (cur === 'kind') { const ml = main.querySelector('.morek'), mk = $('#moreK'); if (q) { ml.hidden = false; mk.hidden = true; } else { mk.hidden = false; ml.hidden = !moreOpen; } }
    main.querySelectorAll('.sect').forEach(h => { const g = h.nextElementSibling; if (g) h.hidden = g.hidden = !!q && ![...g.children].some(c => !c.hidden); });
    let nf = main.querySelector('.nofind'); const none = q && !items.some(b => !b.hidden);
    if (none && !nf) { nf = document.createElement('p'); nf.className = 'nofind'; fq.parentNode.after(nf); } if (nf) { nf.hidden = !none; nf.textContent = `「${fq.value}」에 맞는 것이 없어요${cur === 'att' ? ' · 아래 「목록에 없는 붙임」에 직접 적어 주세요' : ''}`; } };
  if (cur === 'kind') { const mk = $('#moreK'); if (mk) mk.onclick = () => { moreOpen = !moreOpen; const l = main.querySelector('.morek'); l.hidden = !moreOpen; mk.textContent = `다른 문서 ${MORE.length}가지 ${moreOpen ? '접기' : '보기'}`; }; }
  if (cur === 'kind') main.querySelectorAll('.opt').forEach(b => b.onclick = () => choose(b, () => {
    if (kind !== b.dataset.v) { kind = b.dataset.v; if (S.base === 'template') S.base = ''; }
    next();
  }));
  if (cur === 'source') {
    const drop = $('#drop');
    drop.onclick = pick; drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', async e => {
      const item = [...e.dataTransfer.items][0];
      if (item && item.getAsFileSystemHandle) { const h = await item.getAsFileSystemHandle(); if (h && h.kind === 'directory') return readDir(h); }
      pick();
    });
    main.querySelectorAll('.list .opt').forEach(b => b.onclick = () => choose(b, () => { S.base = b.dataset.v; noFolder = false; next(); }));
    const nf = $('#noFolder'); if (nf) nf.onclick = askNoFolder;
    const no = $('#nameOpen'); if (no) no.onclick = showNameBox;
    const pf = $('#pickFile'); if (pf) pf.onclick = () => { $('#formFile').value = ''; $('#formFile').click(); };
  }
  if (cur === 'info') {
    const t = $('#f_t'), o = $('#f_o'), q = $('#f_p');
    const upd = () => { S.title = t.value; S.org = o.value; S.person = q.value; store.set('org', o.value.trim()); anyGo(val('title') || val('org') || val('person')); };
    t.oninput = o.oninput = q.oninput = upd; upd();
    enterNext(t, () => o.focus()); enterNext(o, () => q.focus()); enterNext(q, () => $('#go').click());
    focusFirst(S.title ? o : t);
  }
  if (cur === 'outline') {
    const d1 = $('#d1'), d2 = $('#d2'), t1 = $('#t1'), t2 = $('#t2'), ins = [...main.querySelectorAll('[data-n]')];
    const upd = () => {
      S.d1 = d1.value; S.d2 = d2.value; S.t1 = t1.value; S.t2 = t2.value; ins.forEach(x => S[x.dataset.n] = x.value);
      [d1, d2, t1, t2].forEach(x => x.classList.toggle('blank', !x.value));
      $('#dnote').textContent = when() ? '공문 표기 ' + when() : '';
      anyGo(when() || ins.some(x => x.value.trim()));
    };
    [d1, d2, t1, t2].forEach(x => x.oninput = x.onchange = upd); ins.forEach(x => x.oninput = upd); upd();
    const o = $('#d2open'); if (o) o.onclick = () => { $('#d2w').hidden = false; o.remove(); d2.focus(); };
    ins.forEach((x, j) => enterNext(x, () => (ins[j + 1] || $('#go')).focus()));
    focusFirst(ins[0]);
  }
  if (cur === 'att') main.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => {
    const id = b.dataset.ap, on = !S.attPick.includes(id);
    S.attPick = on ? [...S.attPick, id] : S.attPick.filter(x => x !== id);
    b.classList.toggle('on', on); anyGo();
  });
  if (cur === 'extra' || cur === 'att') {
    const sync = () => {
      if (main.querySelector('[data-m]')) S.musts = [...main.querySelectorAll('[data-m]')].map(x => x.value);
      if (main.querySelector('[data-a]')) S.atts = [...main.querySelectorAll('[data-a]')].map(x => x.value);
      anyGo(S.musts.some(m => m.trim()) || S.atts.some(a => a.trim()));
    };
    const add = (k, v = '') => { sync(); (k === 'm' ? S.musts : S.atts).push(v); render(); setTimeout(() => [...$('#main').querySelectorAll(`[data-${k}]`)].pop()?.focus(), 40); };
    main.querySelectorAll('[data-m],[data-a]').forEach(x => { x.oninput = sync; enterNext(x, () => x.value.trim() ? add(x.dataset.m !== undefined ? 'm' : 'a') : $('#go').click()); });
    main.querySelectorAll('[data-delm]').forEach(b => b.onclick = () => { sync(); S.musts.splice(+b.dataset.delm, 1); render(); });
    main.querySelectorAll('[data-dela]').forEach(b => b.onclick = () => { sync(); S.atts.splice(+b.dataset.dela, 1); render(); });
    if ($('#addM')) $('#addM').onclick = () => add('m');
    if ($('#addA')) $('#addA').onclick = () => add('a');
    if ($('#attAuto')) $('#attAuto').onclick = e => { S.attAuto = !S.attAuto; e.currentTarget.classList.toggle('on', S.attAuto); };
    sync();
  }
  if (cur === 'style') main.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    S[b.dataset.k] = b.dataset.v;
    main.querySelectorAll(`[data-k="${b.dataset.k}"]`).forEach(x => x.classList.toggle('on', x === b));
  });
  // 흐르는 예시: 누르면 채움
  main.querySelectorAll('.exc').forEach(c => c.onclick = () => {
    const tg = c.closest('.marq').dataset.for, v = c.textContent;
    if (tg === 'kind') {
      const k = c.dataset.k, t = c.dataset.t;
      const lc = k.charCodeAt(k.length - 1) - 0xAC00, ro = lc >= 0 && lc < 11172 && lc % 28 && lc % 28 !== 8 ? '으로' : '로';
      openDlg(`<h2>${esc(k)}${ro} 시작할까요?</h2>${t ? `<p class="hint" style="margin:6px 0 14px">제목은 「${esc(t)}」로 넣어 둘게요. 나중에 바꿀 수 있어요.</p>` : '<p class="hint" style="margin:6px 0 14px">질문 8개에 답하면 요청문이 만들어져요.</p>'}
        <div style="display:flex;gap:8px"><button class="btn ghost press" type="button" id="kNo" style="flex:1;height:44px">다른 것 고르기</button><button class="btn primary press" type="button" id="kYes" style="flex:1;height:44px">이걸로 시작</button></div>`);
      $('#kNo').onclick = closeDlg;
      $('#kYes').onclick = () => { closeDlg(); newRun(); if (kind !== k) { kind = k; if (S.base === 'template') S.base = ''; } if (t) S.title = t; leave(() => go('source')); };
      return;
    }
    if (tg === 'must' || tg === 'att') {
      const k = tg === 'must' ? 'm' : 'a', ins = [...main.querySelectorAll(`[data-${k}]`)], empty = ins.find(x => !x.value.trim());
      if (empty) { empty.value = v; empty.dispatchEvent(new Event('input')); celebrate(empty.closest('[data-unit]')); } else { (k === 'm' ? S.musts : S.atts).push(v); render(); }
      return;
    }
    const el = document.getElementById(tg) || main.querySelector(`[data-n="${tg}"]`);
    if (el) { el.value = v; el.dispatchEvent(new Event('input')); el.focus(); celebrate(el.closest('[data-unit]')); }
  });
  if (cur === 'intro') { wireHist(); }
  if (cur === 'review') wireReview();
  if (cur === 'done') wireDone();
  wireUnits(main);
  flowMarq(main);
}

// 흐르는 예시: 저절로 흐르고, 손가락으로 밀거나 스크롤·끌어서 돌릴 수 있다. 손을 떼고 2초 뒤 다시 흐른다
const RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
function flowMarq(root) {
  root.querySelectorAll('.marq').forEach(m => {
    const dir = m.classList.contains('r') ? -1 : 1, speed = 0.45;
    let hold = 0, pos = 0, last = 0, dragX = null, startL = 0, moved = false;
    const half = () => m.scrollWidth / 2;
    if (dir < 0) m.scrollLeft = pos = half();
    const pause = (ms = 2000) => { hold = performance.now() + ms; };
    const wrap = () => { const h = half(); if (m.scrollLeft >= h) m.scrollLeft -= h; else if (m.scrollLeft <= 0) m.scrollLeft += h; pos = m.scrollLeft; };
    m.addEventListener('scroll', () => { if (Math.abs(m.scrollLeft - pos) > 2) { pause(); wrap(); } }, { passive: true });
    m.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pause(1e9); });
    m.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') pause(600); });
    // 마우스로 끌어서 돌리기(터치는 브라우저가 스크롤로 처리)
    m.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return pause(); dragX = e.clientX; startL = m.scrollLeft; moved = false; m.classList.add('drag'); });
    addEventListener('pointermove', e => { if (dragX === null) return; const dx = e.clientX - dragX; if (Math.abs(dx) > 4) moved = true; m.scrollLeft = startL - dx; wrap(); });
    addEventListener('pointerup', () => { if (dragX === null) return; dragX = null; m.classList.remove('drag'); });
    m.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    if (RM) return;
    const tick = t => {
      if (!m.isConnected) return;
      if (t > hold && dragX === null) {
        const h = half(); pos += speed * dir * Math.min(3, (t - (last || t)) / 16.7);
        if (pos >= h) pos -= h; if (pos < 1) pos += h;
        m.scrollLeft = pos;   // 소수 위치는 pos에만 두고 되읽지 않는다(반올림으로 멈추지 않게)
      }
      last = t; requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// ---- 폴더 ----
async function pick() {
  if (window.showDirectoryPicker) { try { return await readDir(await showDirectoryPicker()); } catch (err) { if (err.name === 'AbortError') return; } }
  $('#dirInput').value = ''; $('#dirInput').click();
}
async function readDir(h) {
  dirName = h.name; files = []; hwpAll = []; S.base = ''; noFolder = false;
  for await (const [name, c] of h.entries()) { if (!name.startsWith('.')) files.push(c.kind === 'file' ? name : name + '/'); }
  const walk = async (d, pre, depth) => { for await (const [name, c] of d.entries()) { if (name.startsWith('.')) continue;
    if (c.kind === 'file' && /\.hwpx?$/i.test(name)) hwpAll.push(pre + name); else if (c.kind === 'directory' && depth < 3) await walk(c, pre + name + '/', depth + 1); } };
  await walk(h, '', 0);
  render();
}
$('#dirInput').onchange = e => {
  const all = [...e.target.files];
  const name = (all[0]?.webkitRelativePath || '').split('/')[0];
  if (!name) return showNameBox();
  dirName = name; S.base = ''; noFolder = false;
  hwpAll = all.filter(f => /\.hwpx?$/i.test(f.name) && !f.name.startsWith('.')).map(f => f.webkitRelativePath.split('/').slice(1).join('/'));
  files = [...new Set(all.filter(f => !f.name.startsWith('.')).map(f => { const p = f.webkitRelativePath.split('/'); return p.length > 2 ? p[1] + '/' : p[1]; }))];
  render();
};
$('#formFile').onchange = e => { const f = e.target.files[0]; if (!f) return; S.base = 'file:' + f.name; if (cur === 'source') next(); };
function showNameBox() {
  $('#nameBox').hidden = false; const i = $('#nameIn'); i.focus(); $('#nameOpen')?.remove();
  setGo('이 이름으로 연결', false, () => { const v = i.value.trim(); if (!v) return i.focus(); dirName = v; files = []; hwpAll = []; render(); });
  enterNext(i, () => $('#go').click());
}
function askNoFolder() {
  openDlg((aiOK()
    ? `<h2>폴더 없이 넘어갈까요?</h2><p>기본 ${esc(kind)} 양식으로 <b>아무 AI 채팅(무료 포함)</b>에서 만들어요. 참고자료 폴더를 읽혀 만들려면 폴더를 연결해 주세요(Claude 데스크톱 앱 필요).</p>`
    : `<div class="warn">!</div><h2>폴더 없이 넘어갈까요?</h2><p>참고자료가 없으면 원하는 내용이 <b>정확하게 반영되지 않을 수 있어요.</b> 기본 양식으로 작성되고, 작업 폴더는 <b>바탕화면에 새로 만들어요.</b></p>`) + `
    <div class="row"><button class="btn ghost press" type="button" id="dNo">폴더 연결</button><button class="btn primary press" type="button" id="dOk">그대로 넘어가기</button></div>`);
  $('#dNo').onclick = () => { closeDlg(); pick(); };
  $('#dOk').onclick = () => { closeDlg(); noFolder = true; dirName = ''; files = []; hwpAll = []; S.base = 'template'; next(); };
}
function openDlg(h) { $('#dlg').innerHTML = h; $('#dim').classList.add('on'); $('#dlg').classList.add('on'); }
function closeDlg() { $('#dim').classList.remove('on'); $('#dlg').classList.remove('on'); }
$('#dim').onclick = closeDlg;
addEventListener('keydown', e => { if (e.key === 'Escape') closeDlg(); });

// ---- 모아 보기 ----
function when() {
  const d1 = val('d1'), d2 = val('d2'), t1 = val('t1'), t2 = val('t2');
  if (!d1) return t1 ? `${t1}${t2 ? '~' + t2 : ''}` : '';
  let s = fmtDate(d1);
  if (d2 && d2 !== d1) { let e = fmtDate(d2); if (d1.slice(0, 4) === d2.slice(0, 4)) e = e.replace(/^\d{4}\. /, ''); s += '~' + e; }
  if (t1) s += ` ${t1}` + (t2 ? `~${t2}` : '');
  return s;
}
const baseShort = () => { const b = val('base') || 'template'; return b.startsWith('file:') ? b.slice(5).split('/').pop() : `기본 ${kind} 양식`; };
function baseTxt() {
  const b = val('base') || 'template';
  if (b.startsWith('file:')) return `폴더의 「${b.slice(5)}」 양식 모양으로(이 파일의 사본에 작업)`;
  return '기본 양식';
}
const musts = () => S.musts.map(m => m.trim()).filter(Boolean);
const atts = () => S.atts.map(m => m.trim()).filter(Boolean);
const attTxt = () => [...attNames(), ...atts(), ...(S.attAuto ? ['그 밖에 필요한 붙임은 알아서'] : [])].join('\n');
function factsX() {
  const f = [['kind', '만들 문서', kind], ['info', '제목', val('title')], ['info', '기관·부서', val('org')], ['info', '담당자', val('person')]];
  OUT[kind].forEach(([n, l]) => f.push(['outline', l, n === 'when' ? when() : val(n)]));
  f.push(['pages', '쪽수', val('pages') ? val('pages') + '쪽' : '내용에 맞게'], ['style', '표·일정표·흐름도', TABLES_TXT[val('tables') || 'some']], ['style', '그림', val('pics') === 'no' ? '넣지 않음' : '알맞은 곳에 약도·모식도·흐름도 같은 그림을 만들어 넣어 줘(마음에 안 들면 바꿔 달라고 할게)'], ['rich', '내용의 양', RICH_TXT[val('rich') || 'full']], ['source', '양식', baseTxt()]);
  return f;
}
function review() {
  const rows = [['kind', '문서', kind], ['source', '참고자료', dirName || '없음(기본 양식)'], ['source', '양식', baseShort()], ['info', '제목', val('title')], ['info', '기관·부서', val('org')]];
  if (val('person')) rows.push(['info', '담당자', val('person')]);
  OUT[kind].forEach(([n, l]) => rows.push(['outline', l, n === 'when' ? when() : val(n)]));
  rows.push(['extra', '꼭 지킬 것', musts().join('\n'), 1], ['att', '붙임', attTxt() || '없음', 1]);
  rows.push(...VIS.concat(TXT).map(([k, l, , df]) => ['style', l, AMT[+(S[k] ?? df)][1], 1]), ['style', '쪽수', val('pages') ? val('pages') + '쪽' : '내용에 맞게', 1]);
  setGo(aiFirst() ? '프롬프트 만들기' : '요청문 만들기', false, next);
  return `<h1>이대로 만들까요?</h1><p class="hint">줄을 누르면 고칠 수 있어요</p>
    <div class="note">비운 칸은 문서에 <b>○○ 빈칸</b>으로 남아요. 초안을 보며 채우면 돼요.</div>
    <ul class="rv">` + rows.map(([id, k, v, opt]) => `<li data-ed="${id}"><span class="k">${esc(k)}</span><span class="v${v ? '' : ' blank'}">${v ? esc(v).replace(/(\S+\([^()\s]{0,12}\)\S*)/g, '<span style="white-space:nowrap">$1</span>') : opt ? '없음' : '빈칸(○○)'}</span>${I.ar}</li>`).join('') + '</ul>';
}
function wireReview() { $('#main').querySelectorAll('[data-ed]').forEach(li => li.onclick = () => { returnTo = 'review'; leave(() => go(li.dataset.ed)); }); }

// ---- 완료 ----
// 0.2.0+: 교사 핵심 6종(계획안·공문·가정통신문·결과 보고서·회의록·보도자료)은 아무 AI 채팅(무료 포함)에서 바로 생성.
// 계획안은 파이썬 코드 실행 원샷 + make/ 보조, 나머지 5종은 짧은 마크다운 프롬프트 → make/?kind=... 브라우저 변환.
const AI_KINDS = ['계획안', '공문', '가정통신문', '결과 보고서', '회의록', '보도자료'];
const aiOK = () => AI_KINDS.includes(kind);
const aiFirst = () => aiOK() && !dirName && !(val('base') || '').startsWith('file:');
const makeKindParam = () => encodeURIComponent(kind === '결과 보고서' ? '결과보고서' : (kind || '계획안'));
const AI_SCHEMAS = {
  공문: `제목: ○○○○ 개최 안내\n부서: ○○중학교 ○○부\n# 관련\n- 관련 공문·계획(○○중학교-○○○○, 2027. ○. ○.)\n# 개요\n- 일　　시: 2027. ○. ○.(○) ○○:○○~○○:○○\n- 장　　소: …\n- 대　　상: …\n- 주요 내용: …\n# 행정 사항\n- …\n붙임: … 1부`,
  가정통신문: `제목: 20○○학년도 ○○○○ 안내\n부서: ○○중학교장\n# 안내 말씀\n- 학부모님 안녕하십니까. …\n# 행사 개요\n- 일　　시: 2027. ○. ○.(○) ○○:○○~○○:○○\n- 장　　소: …\n- 대　　상: …\n# 유의 사항\n- …`,
  '결과 보고서': `제목: 20○○학년도 ○○○○ 운영 결과 보고\n부서: ○○중학교 ○○부\n# 운영 개요\n- 일　　시: …\n- 장　　소: …\n- 참여 인원: …\n# 운영 실적\n| 구분 | 내용 | 참여 인원 | 비고 |\n|---|---|---|---|\n| … | … | … | … |\n# 성과 및 환류\n- …\n붙임: … 1부`,
  회의록: `제목: 20○○학년도 제○회 ○○ 협의록\n부서: ○○중학교 ○○부\n# 회의 개요\n- 일　　시: 2027. ○. ○.(○) ○○:○○~○○:○○\n- 장　　소: …\n- 참 석 자: ○○○ 외 ○명\n- 안　　건: …\n# 협의 내용\n| 순번 | 안건 | 협의 결과 | 비고 |\n|---|---|---|---|\n| 1 | … | … | … |\n# 결정 사항\n- …`,
  보도자료: `제목: ○○중학교, ○○○○ 성황리 개최\n부서: ○○중학교 ○○부\n# 주요 내용\n- …\n# 현장 반응\n- …`
};
function aiMdPrompt() {
  const a = aiAnswers(), sch = AI_SCHEMAS[kind] || AI_SCHEMAS['공문'];
  return `[학교 ${kind} 작성 · 5E_공문서 0.2.0]\n아래 [설문 답]으로 학교 ${kind} 초안을 [꼴] 형식의 **코드 블록(markdown) 하나**로만 써 줘.\n- 설문에 없는 날짜·시각·장소·금액·인원·이름은 절대 지어내지 말고 ○○로 남긴다.\n- 날짜는 2027. 4. 21.(수), 시각은 14:00, 금액은 금300,000원(금삼십만원)처럼 「행정업무운영 편람」 표기를 지킨다.\n- 붙임은 「붙임: … 1부」 형식으로 한 줄에 하나씩 쓴다(끝. 은 변환기에서 자동 처리).\n- 답 맨 마지막에 ○○로 남긴 「채울 곳」만 짧게 정리해 줘.\n\n[설문 답]\n- 문서 종류: ${kind}\n- 문서 제목: ${a.제목}\n- 학교·부서: ${a.부서}\n- 일시: ${a.일시}\n- 장소: ${a.장소}\n- 대상: ${a.대상}\n- 내용: ${a.내용}\n- 예산: ${a.예산}\n- 붙임: ${a.붙임}\n- 기타: ${a.기타}\n\n[꼴]\n\`\`\`markdown\n${sch}\n\`\`\``;
}
let AI_TPL = '';
const loadTpl = () => AI_TPL ? Promise.resolve(AI_TPL) : fetch('prompt.txt', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => (AI_TPL = t));
loadTpl().catch(() => {});
function aiAnswers() {
  const none = '없음(○○로 남김)', or = v => (v && String(v).trim()) || none;
  const org = [val('org'), val('person') ? '담당 ' + val('person') : ''].filter(Boolean).join(' · ');
  const att = [...attNames(), ...atts()], etc = [];
  if (val('p_goal')) etc.push('목적: ' + val('p_goal'));
  musts().forEach(m => etc.push('꼭 지킬 것: ' + m));
  if (val('pages')) etc.push(`본문 ${val('pages')}쪽 안팎`);
  return { 제목: or(val('title')), 부서: or(org), 일시: or(when()), 장소: or(val('place')), 대상: or(val('who')),
    내용: or(val('brief').split('\n').map(x => x.trim()).filter(Boolean).join(' / ')), 예산: or(val('budget')),
    붙임: att.length ? att.join(', ') + (S.attAuto ? ' (그 밖에 필요하면 알아서)' : '') : (S.attAuto ? '필요하면 알아서' : '없음'),
    기타: etc.length ? etc.join(' / ') : '없음' };
}
const aiPrompt = () => {
  if (kind !== '계획안') return aiMdPrompt();
  const a = aiAnswers();
  return AI_TPL.replace(/\{\{([^{}\s]+)\}\}/g, (m, k) => a[k] != null ? String(a[k]).replace(/\s*\n\s*/g, ' / ') : m);
};
const clip = async t => { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } };
const selectBox = el => { el.hidden = false; const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
function done() {
  $('#prev').hidden = false;
  const pk = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘V' : 'Ctrl+V';
  const steps = sm => `<ol class="dn-steps${sm ? ' sm' : ''}">
      <li id="st1"><span class="n">1</span><span>${sm ? 'Claude Code용 요청문 복사' : '요청문 복사'}<span class="st">✓</span></span></li>
      <li><span class="n">2</span><span>Claude 앱 <b>Code</b> 탭에 붙여 넣기 <kbd>${pk}</kbd></span></li>
      <li><span class="n">3</span><span>허용 창이 뜨면 <b>항상 허용</b></span></li>
    </ol>`;
  if (aiFirst()) {
    saveRun();
    setGo('프롬프트 복사', false, copyAI);
    const isPlan = kind === '계획안';
    const makeUrl = `make/?kind=${makeKindParam()}`;
    return `<h1 class="dn-h" style="margin-bottom:0">이제 AI 채팅에<br>붙여 넣기만 하면 돼요</h1>
      <p class="hint dn-ai">${isPlan
        ? `어떤 AI든, 무료 계정이어도 돼요. 붙여 넣으면 <b>한글 파일이 바로 나와요</b>. (코드 실행이 안 되는 AI면 AI 답을 <a href="${makeUrl}" target="_blank" rel="noopener">변환 화면</a>에 붙여 넣으세요)`
        : `어떤 AI든, 무료 계정·모바일에서도 돼요. AI가 써 준 글을 <a href="${makeUrl}" target="_blank" rel="noopener"><b>한글 파일 변환 화면</b></a>에 붙여 넣으면 바로 <b>${esc(kind)} HWPX</b>를 받아요.`}</p>
      <div class="dn-row" style="margin:12px 0"><a class="sbtn press" href="${makeUrl}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center">한글 파일 변환 화면 열기 ↗</a><span>내 학교 양식(.hwpx) 올리기도 여기서</span></div>
      <div class="pbox" id="promptTxt" hidden></div>
      <div class="dn-old" id="oldWay" hidden>${steps(1)}<div class="dn-row"><button class="sbtn press" id="oldCopy" type="button">Claude Code용 복사</button><span>내 양식 파일·참고 폴더를 쓸 때</span></div></div>
      <div class="dn-more"><button class="linkbtn" id="showP" type="button">프롬프트 보기</button><span>·</span><button class="linkbtn" id="oldOpen" type="button">Claude Code로 만들기</button><span>·</span><button class="linkbtn" id="restart" type="button">처음으로</button></div>`;
  }
  saveRun();
  setGo('요청문 복사하기', false, copy);
  return `<h1 class="dn-h">이제 Claude에<br>붙여 넣기만 하면 돼요</h1>
    ${steps(0)}
    <p class="dn-after">1~2분 뒤 초안 화면이 저절로 열려요</p>
    ${aiOK() ? `<p class="dn-alt">고른 양식·폴더 없이 아무 AI 채팅으로 만들려면 <button class="linkbtn" id="aiCopy" type="button">AI 채팅용 프롬프트 복사</button></p>` : ''}
    <div id="prompt" hidden>${promptHTML()}</div>
    <div class="pbox" id="promptTxt" hidden>${esc(buildPrompt())}</div>
    <div class="dn-more"><button class="linkbtn" id="showP" type="button">요청서 보기</button><span>·</span><button class="linkbtn" id="restart" type="button">처음으로</button><button id="share" type="button" hidden></button></div>`;
}
function wireDone() {
  const sp = $('#showP');
  if (aiFirst()) {
    sp.onclick = async () => {
      const p = $('#promptTxt');
      if (p.hidden) { try { if (kind === '계획안') await loadTpl(); p.textContent = aiPrompt(); } catch (e) { p.textContent = '프롬프트를 불러오지 못했어요. 새로 고침해 주세요.'; } }
      p.hidden = !p.hidden; sp.textContent = p.hidden ? '프롬프트 보기' : '프롬프트 접기';
    };
    $('#oldOpen').onclick = () => { const o = $('#oldWay'); o.hidden = !o.hidden; };
    $('#oldCopy').onclick = async e => {
      const b = e.currentTarget; track('prompt_copy', { doc_kind: kind || '', path: 'code' });
      if (await clip(buildPrompt())) { b.textContent = '복사했어요 ✓'; const s1 = $('#st1'); if (s1) s1.classList.add('ok'); }
      else { const p = $('#promptTxt'); p.textContent = buildPrompt(); selectBox(p); b.textContent = '아래 글을 복사해 주세요'; }
      setTimeout(() => { if ($('#oldCopy')) $('#oldCopy').textContent = 'Claude Code용 복사'; }, 2000);
    };
  } else {
    sp.onclick = () => { const p = $('#prompt'); p.hidden = !p.hidden; sp.textContent = p.hidden ? '요청서 보기' : '요청서 접기'; };
    const ac = $('#aiCopy');
    if (ac) ac.onclick = async () => {
      let t = (kind !== '계획안' || AI_TPL) ? aiPrompt() : '';
      if (!t) { try { await loadTpl(); t = aiPrompt(); } catch (e) { ac.textContent = '프롬프트를 못 불러왔어요 · 새로 고침'; return; } }
      track('prompt_copy', { doc_kind: kind || '', path: 'ai_alt' });
      if (await clip(t)) ac.textContent = '복사했어요 ✓ AI 채팅에 붙여 넣으세요';
      else { const p = $('#promptTxt'); p.textContent = t; selectBox(p); ac.textContent = '아래 글을 복사해 주세요'; }
    };
  }
  $('#restart').onclick = () => { newRun(true); leave(() => go('intro')); };
  const fd = $('#reqFold'); if (fd) fd.onclick = () => { const b = $('#reqPrep'); b.hidden = !b.hidden; fd.textContent = b.hidden ? '준비 단계 펼치기' : '준비 단계 접기'; };
  const sh = $('#share');
  if (sh) sh.onclick = async () => {
    const url = 'https://paper.5e.ai.kr/'; track('share_link');
    if (navigator.share && matchMedia('(hover:none)').matches) { try { await navigator.share({ title: '5E_공문서', text: '참고자료만 있으면 몇 분 만에 공문서 초안이 나와요', url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch (e) {}
    sh.textContent = ok ? '링크를 복사했어요 ✓' : url;
    setTimeout(() => { if ($('#share')) $('#share').textContent = '링크 복사'; }, 1800);
  };
}
async function copyAI() {
  // 사파리는 누른 순간에 바로 복사해야 해서, 미리 불러 둔 틀이 있으면 기다리지 않고 바로 쓴다
  let t = (kind !== '계획안' || AI_TPL) ? aiPrompt() : '';
  if (!t) { try { await loadTpl(); t = aiPrompt(); } catch (e) { $('#go').textContent = '프롬프트를 못 불러왔어요 · 새로 고침해 주세요'; return; } }
  const ok = await clip(t);
  track('prompt_copy', { doc_kind: kind || '', att_count: (S.attPick || []).length, path: 'ai' });
  saveRun();
  if (ok) { const g = $('#go'); g.textContent = '복사했어요 ✓  AI 채팅에 붙여 넣으세요'; g.className = 'btn primary ok press'; setTimeout(() => { if (cur === 'done') setGo('프롬프트 복사', false, copyAI); }, 2200); }
  else { const p = $('#promptTxt'); p.textContent = t; selectBox(p); $('#go').textContent = '선택된 프롬프트를 복사해 주세요'; }
}
async function copy() {
  const t = buildPrompt(); let ok = false; track('prompt_copy', { doc_kind: kind || '', att_count: (S.attPick || []).length, path: 'code' });
  try { await navigator.clipboard.writeText(t); ok = true; } catch (e) {}
  if (ok) { const s1 = $('#st1'); if (s1) s1.classList.add('ok'); const g = $('#go'); g.textContent = '복사했어요 ✓  Claude에 붙여 넣으세요'; g.className = 'btn primary ok press'; setTimeout(() => { if (cur === 'done') setGo('요청문 복사하기', false, copy); }, 2200); }
  else { const p = $('#promptTxt'); p.hidden = false; const r = document.createRange(); r.selectNodeContents(p); const s = getSelection(); s.removeAllRanges(); s.addRange(r); $('#go').textContent = '선택된 요청문을 복사해 주세요'; }
}

// ---- 요청문 ----
const PLUGIN_VERSION = '0.1.4', RELEASED = false;
const ZIP_URL = RELEASED ? `https://github.com/seungyeon980808-pixel/school-gongmun-plugin/archive/refs/tags/v${PLUGIN_VERSION}.zip` : 'https://github.com/seungyeon980808-pixel/school-gongmun-plugin/archive/refs/heads/main.zip';
const ZIP_DIR = RELEASED ? `school-gongmun-v${PLUGIN_VERSION}` : 'school-gongmun-main';
const TODAY = (() => { const d = new Date(); return { iso: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, ko: fmtDate(`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`) }; })();
const safeName = t => (t || '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
function reqData() {
  const K = kind === '회의록' ? '회의록(협의록)' : kind;
  const josa = w => { const c = w.replace(/[^가-힣]/g, '').slice(-1); if (!c) return '을'; return (c.charCodeAt(0) - 0xac00) % 28 ? '을' : '를'; };
  const B = '○○ (비워 둠)';
  const info = [['제목', val('title')], ['기관·부서', val('org')]];
  if (val('person')) info.push(['담당자', val('person')]);
  info.push(['양식', baseTxt()]);
  const out = OUT[kind].map(([n, l], j) => [`${j + 1}. ${l}`, n === 'when' ? when() : val(n), l]);
  const how = [['표·도식', visTxt() + '(마음에 안 들면 바꿔 달라고 할게)'], ['글', txtTxt() + '. 근거·사례는 지어내지 말고, 확인되지 않은 것은 ○○로 비워 「확인할 것」으로 물어봐 줘'], ['쪽수', val('pages') ? val('pages') + '쪽' : '내용에 맞게'], ['내용의 양', RICH_TXT[val('rich') || 'full']]];
  const empty = [...info.filter(([, v]) => !v).map(([k]) => k), ...out.filter(([, v]) => !v).map(x => x[2])];
  const folder = [];
  if (dirName) {
    folder.push(`지금 열린 폴더(「${dirName}」)가 작업 폴더야. 열린 폴더 이름이 다르면 시작하기 전에 먼저 물어봐 줘.`);
    folder.push('폴더 안 자료(지난 문서, 받은 공문·붙임 서식, 메모)를 먼저 읽고, 읽은 파일과 거기서 가져올 내용을 짧게 알려 줘.');
    if (files.length) folder.push(`폴더에 있는 것: ${files.slice(0, 15).join(', ')}${files.length > 15 ? ` 외 ${files.length - 15}개` : ''}`);
  } else {
    const fn = `${TODAY.iso}_${safeName(val('title')) || kind}`;
    folder.push(`참고자료 폴더 없이 시작해. 바탕화면에 「5E_공문서」 폴더를 만들고, 그 안에 「${fn}」 폴더를 만들어 작업 폴더로 써 줘.`);
    folder.push(`바탕화면의 실제 위치는 PowerShell [Environment]::GetFolderPath('Desktop') 로 확인해 줘(OneDrive 안으로 옮겨져 있을 수 있어). 만든 폴더 경로를 맨 처음에 알려 줘.`);
    folder.push('양식은 기본 양식으로 만들어 줘.');
  }
  return {
    K, B, title: val('title'),
    ask: `school-gongmun 스킬(5E_공문서)로 ${K}${josa(K)} 만들어 줘. 먼저 초안(시안 화면)으로 다듬고, 내가 「확정」이라고 하면 그때 한글(HWPX) 파일로 만들어 줘. 대화·질문·보고는 처음부터 끝까지 모두 한국어로 해 줘.`,
    secs: [
      { h: '문서 정보', rows: info },
      { h: '개요', rows: out },
      { h: '꼭 지킬 것', note: '고정 사항으로 적어 두고 끝까지 어기지 마', list: musts(), none: '없음' },
      { h: '붙임', note: (attNames().length || atts().length || S.attAuto) ? '본문 뒤에 새 쪽으로 「[붙임 1] 이름」 제목을 달고 실제 서식(표·칸·서명란)으로 만들어 줘. 칸 머리는 만들고 이름·인원 같은 값은 ○○로 비워 둬. 본문 끝 붙임 줄과 개수를 맞춰 줘. 쪽수 제한은 본문에만 적용해.' : '', list: [...S.attPick.filter(id => ATT[id]).map(id => `${ATT[id][1]}: ${ATT[id][2]}`), ...atts(), ...(S.attAuto ? ['그 밖에 필요한 붙임(신청서·명단·동의서 등)은 알아서 정해 만들어 줘. 필요 없으면 빼도 돼.'] : [])], none: '없음' },
      { h: '만들 방식', rows: how },
      ...(empty.length ? [{ h: '비워 둔 칸', text: `${empty.join(', ')} → 시작할 때 묻지 말고, 문서에는 ○○ 빈칸으로 두고 시안의 「확인할 것」에 올려 줘(초안을 보며 내가 채울게). 근거 없는 날짜·장소·금액·이름은 지어내지 마.` }] : []),
      { h: '작업 폴더', list: folder },
      { h: '작업 순서', ol: [
        `최신으로: school-gongmun 스킬이 이미 깔려 있으면 먼저 최신 판으로 올려 줘 — claude plugin marketplace update school-gongmun → claude plugin update school-gongmun@school-gongmun. 다시 시작하지 말고, 새 판 폴더(%USERPROFILE%\\.claude\\plugins\\cache\\school-gongmun\\school-gongmun 아래 가장 높은 버전, 맥은 ~/.claude/plugins/cache/school-gongmun/school-gongmun)의 skills\\school-gongmun\\SKILL.md를 읽어 그 지침과 scripts로 이어서 해 줘. claude 명령이 없어 압축 파일로 깔았던 것이면 ${ZIP_URL} 을 다시 받아 같은 곳에 덮어써 줘. 스킬이 아직 없으면 아래 「준비」대로.`,
        '준비 점검: 맨 먼저 `paper.py ready <작업 폴더>`로 권한이 필요한 일을 한 번씩 미리 해 줘. 허용 창은 이때 몰아서 받을게(「항상 허용」).',
        '양식: 내가 고른 양식(없으면 기본 양식)의 사본으로 작업본을 만들어 줘. 원본 파일은 건드리지 마.',
        '질문: 채팅으로는 시작에 꼭 필요한 것만 묻고, 나머지 모르는 값은 시안 화면의 「확인할 것」 칸으로 넘겨 줘(추천 답 포함, 근거 없는 날짜·금액·이름은 추천하지 말고 ○○로).',
        '내용: 위 「내용의 양」대로 써 줘. 보강한 문단은 노란 「제안」으로 표시해 줘. 내가 적은 쪽수와 날짜·장소, 꼭 지킬 것은 고정 사항으로 적어 두고 지켜 줘.',
        '초안: 실제 한글 모습 그대로의 검토 화면(serve)을 띄워 줘. 내가 의견을 보내면 반영한 뒤 곧바로 serve를 다시 띄워 줘. 열려 있는 화면이 저절로 새 판으로 바뀌니 채팅으로 나를 부르지 않아도 돼.',
        '확정: 「확정」을 누르면 `paper.py finalize`로 쪽 다듬기와 저장을 한글 한 번에 하고(검토하는 동안에는 한글을 켜지 말고 rhwp 화면으로), 자동 검사(양식 흔적·편람 표기·요일·금액·파일 속성) 뒤 `paper.py finish`로 마무리해 줘(작업기록.html, 작업 중 파일은 휴지통으로, 폴더 열기).'] },
      { h: '준비 · school-gongmun 스킬이 아직 없을 때만', prep: true, list: [
        '먼저 이 요청서 전체를 작업 폴더에 `요청.md`로 저장해 줘.',
        '없는 것만 차례로 설치해 줘. 나는 「허용」만 누를 거야: Node.js LTS·Python 3 (winget install OpenJS.NodeJS.LTS / Python.Python.3.12) → py -m pip install pywin32 pymupdf (한글 쪽 그림·쪽수 확인용) → claude plugin marketplace add seungyeon980808-pixel/school-gongmun-plugin → claude plugin install school-gongmun@school-gongmun',
        '방금 설치한 Node.js·Python 명령을 못 찾으면 설치 경로(C:\\Program Files\\nodejs, %LOCALAPPDATA%\\Programs\\Python\\Python312)를 직접 써서 실행해 줘.',
        '설치가 끝나도 다시 시작하지 말고, 설치된 스킬 파일(%USERPROFILE%\\.claude\\plugins\\cache\\school-gongmun 아래 skills\\school-gongmun\\SKILL.md)을 직접 읽어 그 지침대로 바로 이어서 해 줘. 스크립트도 그 옆 scripts 폴더 것을 써.',
        `claude 명령이 없으면(데스크톱 앱만 설치된 경우) 플러그인 설치 대신 ${ZIP_URL} 을 %USERPROFILE%\\.claude\\${ZIP_DIR} 에 내려받아 풀고, 그 안의 plugins\\school-gongmun\\skills\\school-gongmun\\SKILL.md를 읽어 그대로 따라 줘.`,
        '설치가 끝나면 scripts\\doctor.py --full 로 점검하고, 안 되는 것이 있으면 결과의 해결 방법(fix)을 쉬운 말로 알려 줘. 보안 설정을 낮추지는 마.',
        '한글로 쪽 그림을 처음 만들 때 한글이 「접근 허용」 창을 띄우면 내가 허용을 누를게. 시안이 1분 넘게 안 뜨면 그 창이 떠 있는지 나한테 알려 줘.'] },
    ],
  };
}
const LINE = '━'.repeat(26);
function buildPrompt() {
  const R = reqData(), L = [];
  L.push(LINE, '  5E_공문서 · 초안 요청서', `  ${R.K}${R.title ? ` 「${R.title}」` : ''}`, `  ${TODAY.ko} · paper.5e.ai.kr`, LINE, '');
  L.push(R.ask, '');
  R.secs.forEach(c => {
    L.push(`■ ${c.h}`);
    if (c.rows) c.rows.forEach(([k, v]) => L.push(`- ${k.replace(/^\d+\. /, m => m)}: ${v ? (v.includes('\n') ? '\n' + v.split('\n').map(x => '    ' + x).join('\n') : v) : R.B}`));
    if (c.note) L.push(`(${c.note})`);
    if (c.list) { if (c.list.length) c.list.forEach(x => L.push('  - ' + x)); else L.push('  - ' + c.none); }
    if (c.ol) c.ol.forEach((x, j) => L.push(`  ${j + 1}. ${x}`));
    if (c.text) L.push('  ' + c.text);
    L.push('');
  });
  L.push(LINE);
  return L.join('\n').replace(/- (\d+\. )/g, '$1');
}
function promptHTML() {
  const R = reqData();
  const blank = '<span class="rb">○○ 비워 둠</span>';
  const body = R.secs.map(c => {
    let h = '';
    if (c.rows) h += '<dl>' + c.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v ? esc(v).replace(/\n/g, '<br>') : blank}</dd>`).join('') + '</dl>';
    if (c.note) h += `<p class="rn">${esc(c.note)}</p>`;
    if (c.list) h += c.list.length ? '<ul>' + c.list.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>' : `<p class="rx">${c.none}</p>`;
    if (c.ol) h += '<ol>' + c.ol.map(x => `<li>${esc(x)}</li>`).join('') + '</ol>';
    if (c.text) h += `<p class="rx">${esc(c.text)}</p>`;
    if (c.prep) return `<section class="rs prep"><button class="linkbtn mute" id="reqFold" type="button">준비 단계 펼치기</button><div id="reqPrep" hidden><h4>${esc(c.h)}</h4>${h}</div></section>`;
    return `<section class="rs"><h4>${esc(c.h)}</h4>${h}</section>`;
  }).join('');
  return `<div class="req"><div class="rh"><span>5E_공문서 · 초안 요청서</span><b>${esc(R.K)}</b><strong>${R.title ? esc(R.title) : '제목 ○○'}</strong><small>${TODAY.ko} · paper.5e.ai.kr</small></div>
    <p class="ra">${esc(R.ask)}</p>${body}</div>`;
}

// ---- 지난 작업 기록 (이 브라우저에만) ----
const HKEY = 'gongmun.history';
const hist = { all() { try { return JSON.parse(localStorage.getItem(HKEY) || '[]'); } catch (e) { return []; } }, save(a) { try { localStorage.setItem(HKEY, JSON.stringify(a.slice(0, 30))); } catch (e) {} } };
const S0 = JSON.stringify(S);
let runId = '', histAll = false;
function newRun(reset) {
  runId = '';
  if (reset) { const org = S.org; Object.keys(S).forEach(k => delete S[k]); Object.assign(S, JSON.parse(S0), { org: store.get('org') || org }); kind = ''; dirName = ''; files = []; hwpAll = []; noFolder = false; }
}
function saveRun() {
  if (!runId) runId = Date.now().toString(36);
  const a = hist.all().filter(r => r.id !== runId);
  a.unshift({ id: runId, at: Date.now(), kind, title: val('title'), dir: dirName, noFolder, S: JSON.parse(JSON.stringify(S)), prompt: aiFirst() && AI_TPL ? aiPrompt() : buildPrompt() });
  hist.save(a);
}
const fmtAt = t => { const d = new Date(t); return `${d.getMonth() + 1}. ${d.getDate()}. ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function histBlock() {
  const n = hist.all().length; if (!n) return '';
  return `<button class="histpill press" id="histOpen" type="button">지난 작업 <b>${n}</b>${I.ar}</button>`;
}
function openHistList() {
  const a = hist.all();
  if (!a.length) { closeDlg(); render(); return; }
  openDlg(`<h2>지난 작업</h2><p>이 브라우저에만 저장돼요</p><div class="list hl">` +
    a.map(r => `<button type="button" class="opt press hrow" data-h="${r.id}"><span class="ic">${I[r.kind] || I.doc}</span><span class="tx"><b>${esc(r.title || `제목 없는 ${r.kind}`)}</b><small>${r.kind} · ${fmtAt(r.at)}</small></span>${I.ar}</button>`).join('') +
    `</div><div class="row2"><span></span><button class="linkbtn" type="button" id="hClose">닫기</button></div>`);
  $('#hClose').onclick = closeDlg;
  $('#dlg').querySelectorAll('[data-h]').forEach(b => b.onclick = () => openRecord(hist.all().find(x => x.id === b.dataset.h)));
}
function openRecord(r) {
  if (!r) return;
  openDlg(`<h2>${esc(r.title || `제목 없는 ${r.kind}`)}</h2><p>${r.kind} · ${fmtAt(r.at)} · ${r.dir ? '폴더 「' + esc(r.dir) + '」' : '바탕화면 폴더'}</p>
    <div class="col"><button class="btn primary press" type="button" id="hCopy">요청문 다시 복사</button>
    <button class="btn ghost press" type="button" id="hEdit">이걸로 고쳐서 다시 만들기</button>
    <div class="row2"><button class="linkbtn mute" type="button" id="hDel">기록 지우기</button><button class="linkbtn" type="button" id="hBack">목록으로</button></div></div>`);
  $('#hBack').onclick = openHistList;
  $('#hDel').onclick = () => { hist.save(hist.all().filter(x => x.id !== r.id)); render(); openHistList(); };
  $('#hCopy').onclick = async () => { track('prompt_recopy'); let ok = false; try { await navigator.clipboard.writeText(r.prompt); ok = true; } catch (e) {} $('#hCopy').textContent = ok ? '복사했어요 ✓  Claude에 붙여 넣으세요' : '복사가 막혔어요. 고쳐서 다시 만들기로 열어 주세요'; if (ok) $('#hCopy').classList.add('ok'); };
  $('#hEdit').onclick = () => { closeDlg(); newRun(true); Object.assign(S, r.S); kind = r.kind; dirName = r.dir || ''; noFolder = !!r.noFolder; runId = r.id; leave(() => go('review')); };
}
function wireHist() { const o = $('#histOpen'); if (o) o.onclick = openHistList; }
// ⓘ 안내: 늘 보일 필요 없는 것
function openInfo() {
  openDlg(`<h2>5E_공문서 0.2.0 프리뷰</h2>
    <ul class="info">
      <li><b>계획안·공문·가정통신문·결과 보고서·회의록·보도자료 6종</b>은 <b>아무 AI 채팅(무료 포함)</b>에서 만들 수 있어요. 참고자료 폴더 연결·고급 시안 검토는 <b>Claude 데스크톱 앱</b>으로 만들어요.</li>
      <li>폴더의 <b>파일 이름만</b> 읽고, 그 이름도 이 페이지 밖으로 보내지 않아요. 방문 수와 익명 사용 통계(Google 애널리틱스: 어느 단계까지 갔는지·어떤 단추를 눌렀는지)만 봅니다. 적은 글·파일 이름은 보내지 않아요. 나중에 Claude가 읽은 내용은 AI 서비스로 전송되니 개인정보가 담긴 자료는 빼 주세요.</li>
      <li class="vline">방문 <span id="vToday">…</span></li>
    </ul>
    <div class="who"><b>만든 사람</b> 서울특별시교육청 교사 박승연<br><b>문의·협업</b> <a href="mailto:park49174332@gmail.com">park49174332@gmail.com</a></div>
    <div class="row2"><span></span><button class="linkbtn" type="button" id="iClose">닫기</button></div>`);
  $('#iClose').onclick = closeDlg;
  showVisits();
}
$('#infoB').onclick = () => { openDock(); showVisits(); };

// ---- 방문 수: 브라우저마다 하루 한 번 +1 (개인정보 없이 숫자만, Firestore site-stats/paper·paper-날짜) ----
const VKEY = 'AIzaSyAbHRNi10RttJNoLJCuxZQHucwp5Vttn90', VBASE = 'projects/edunote-96bd7/databases/(default)/documents/site-stats/';
const vDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let visits = null;
async function countVisit() {
  const day = vDay(); let seen = '';
  try { seen = localStorage.getItem('gongmun.visit') || ''; } catch (e) {}
  if (seen === day || /localhost|127\.0\.0\.1/.test(location.hostname)) return;   // 하루 한 번, 내 컴퓨터에서 볼 때는 세지 않음
  const inc = doc => ({ transform: { document: VBASE + doc, fieldTransforms: [{ fieldPath: 'n', increment: { integerValue: '1' } }] } });
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/edunote-96bd7/databases/(default)/documents:commit?key=${VKEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: [inc('paper'), inc('paper-' + day)] }) });
    if (r.ok) try { localStorage.setItem('gongmun.visit', day); } catch (e) {}
  } catch (e) {}
}
async function showVisits() {
  const el = $('#vToday'); if (!el) return;
  const get = async doc => { const r = await fetch(`https://firestore.googleapis.com/v1/${VBASE}${doc}?key=${VKEY}`); if (!r.ok) return 0; const j = await r.json(); return +((j.fields || {}).n || {}).integerValue || 0; };
  try {
    if (!visits) { const [total, today] = await Promise.all([get('paper'), get('paper-' + vDay())]); visits = { total, today }; }
    if (!visits.total) throw 0;
    el.innerHTML = `오늘 <b>${visits.today.toLocaleString()}</b> · 전체 <b>${visits.total.toLocaleString()}</b>`;
  } catch (e) { el.closest('li').hidden = true; }
}
// 0.2.0 프리뷰: 방문 수는 세지 않음
function openDock() { $('#dim').classList.add('on'); $('#dock').classList.add('on'); }
function closeDock() { $('#dock').classList.remove('on'); if (!$('#dlg').classList.contains('on')) $('#dim').classList.remove('on'); }
$('#dockX').onclick = closeDock;
$('#dim').addEventListener('click', closeDock);
addEventListener('keydown', e => { if (e.key === 'Escape') closeDock(); });

// 검사용
window.__mock = { S, set(k, v) { if (k === 'kind') kind = v; else if (k === 'dir') dirName = v; else if (k === 'files') files = v; else if (k === 'hwp') hwpAll = v; else S[k] = v; }, buildPrompt, promptHTML, go, hist, get cur() { return cur; } };

history.replaceState({ id: 'intro' }, '', '#intro');
render();
})();
