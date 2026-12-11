import { useEffect, useState } from 'react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import '../styles/dashboard.css';

const periods = [7, 30, 90] as const;
type Period = typeof periods[number];
type Metrics = { visitors: number; views: number };
type Day = { date: string; visitors: number | null };
type Site = {
  host: string;
  name: string;
  kind: string;
  since: string | null;
  current: Metrics | null;
  previous: Metrics | null;
  daily: Day[];
};
type Report = {
  sites: Site[];
  dates: { start: string; end: string; previousStart: string; previousEnd: string };
  checkedAt: string;
  limited: boolean;
};
type LoadState = { report: Report } | { error: string } | null;

const number = new Intl.NumberFormat('ko-KR');
const percent = new Intl.NumberFormat('ko-KR', {
  style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero',
});
const checkedTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul',
});

function VisitorTrend({ daily }: { daily: Day[] }) {
  const max = Math.max(1, ...daily.map(({ visitors }) => visitors ?? 0));

  return (
    <div className="visitor-trend">
      <div className="visitor-trend__bars" aria-hidden="true">
        {daily.map(({ date, visitors }) => (
          <div className="visitor-trend__slot" key={date} title={`${date} · ${visitors === null ? '집계 없음' : number.format(visitors) + '명'}`}>
            {visitors !== null && <meter min={0} max={max} value={visitors} />}
          </div>
        ))}
      </div>
      <div className="visitor-trend__axis" aria-hidden="true">
        <span>{daily[0].date.slice(5)}</span>
        <span>{daily[daily.length - 1].date.slice(5)}</span>
      </div>
      <details className="visitor-trend__details">
        <summary>일별 숫자 보기</summary>
        <dl>
          {daily.map(({ date, visitors }) => (
            <div key={date}><dt>{date}</dt><dd>{visitors === null ? '집계 없음' : number.format(visitors) + '명'}</dd></div>
          ))}
        </dl>
      </details>
    </div>
  );
}

function VisitorCard({ site, period, end }: { site: Site; period: Period; end: string }) {
  const { current, previous, since } = site;
  let comparison = '비교 기간 데이터 없음';
  if (current && previous) {
    if (previous.visitors > 0) {
      comparison = `직전 ${period}일 대비 ${percent.format((current.visitors - previous.visitors) / previous.visitors)}`;
    } else {
      comparison = current.visitors > 0
        ? `직전 ${period}일 대비 +${number.format(current.visitors)}명`
        : `직전 ${period}일과 동일`;
    }
  }

  return (
    <article className="visitor-card">
      <div className="visitor-card__head">
        <div>
          <h2>{site.name}</h2>
          <a href={`https://${site.host}/`}>{site.host}</a>
        </div>
        <span>{site.kind}</span>
      </div>
      {current ? (
        <dl className="visitor-card__metrics">
          <div><dt>순 방문자</dt><dd>{number.format(current.visitors)}<small>명</small></dd></div>
          <div><dt>페이지 조회</dt><dd>{number.format(current.views)}<small>회</small></dd></div>
        </dl>
      ) : (
        <p className="visitor-card__empty">
          {since === null ? '집계 연결 대기 중' : since > end ? '선택 기간에 집계 기록 없음' : '보고서에 표시할 수 있는 데이터 없음'}
        </p>
      )}
      {current && <p className="visitor-card__comparison">{comparison}</p>}
      {since && <p className="visitor-card__since">집계 시작 {since}</p>}
      {site.daily.some(({ visitors }) => visitors !== null) && <VisitorTrend daily={site.daily} />}
    </article>
  );
}

export default function Dashboard() {
  useDocumentTitle('방문자 대시보드');
  const [period, setPeriod] = useState<Period>(7);
  const [state, setState] = useState<LoadState>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/dashboard/api?days=${period}`, { signal: controller.signal, redirect: 'manual' })
      .then(async (response) => {
        if (response.type === 'opaqueredirect' || response.status === 401 || response.status === 403) {
          return { error: '운영자 로그인이 필요합니다. 페이지를 새로 열어 주세요.' };
        }
        if (!response.headers.get('Content-Type')?.includes('application/json')) {
          return { error: '통계 API에 연결할 수 없습니다.' };
        }
        const body = await response.json();
        if (!response.ok) {
          return { error: body.error === 'analytics-not-configured'
            ? 'GA4가 아직 연결되지 않았습니다.'
            : '방문자 현황을 불러오지 못했습니다.' };
        }
        return { report: body as Report };
      })
      .then((result) => { if (!controller.signal.aborted) setState(result); })
      .catch(() => {
        if (!controller.signal.aborted) setState({ error: '방문자 현황을 불러오지 못했습니다.' });
      });
    return () => controller.abort();
  }, [period, attempt]);

  return (
    <section className="container visitor-dashboard" aria-labelledby="visitor-title">
      <div className="visitor-dashboard__head">
        <div>
          <h1 id="visitor-title">방문자 대시보드</h1>
          <p>홈페이지와 운영 서비스별 방문 현황</p>
        </div>
        <div className="visitor-dashboard__periods" role="group" aria-label="조회 기간">
          {periods.map((days) => (
            <button className="chip" key={days} type="button" aria-pressed={period === days} onClick={() => {
              if (period !== days) {
                setState(null);
                setPeriod(days);
              }
            }}>최근 {days}일</button>
          ))}
        </div>
      </div>
      {!state && <p className="visitor-dashboard__status" role="status">방문자 현황을 불러오는 중…</p>}
      {state && 'error' in state && (
        <div className="visitor-dashboard__status">
          <p role="alert">{state.error}</p>
          <button className="btn" type="button" onClick={() => {
            setState(null);
            setAttempt((value) => value + 1);
          }}>다시 시도</button>
        </div>
      )}
      {state && 'report' in state && (
        <>
          <div className="visitor-dashboard__meta" role="status">
            <span>{state.report.dates.start} ~ {state.report.dates.end} · 한국 시간</span>
            <span>마지막 조회 {checkedTime.format(new Date(state.report.checkedAt))}</span>
          </div>
          {state.report.limited && <p className="visitor-dashboard__notice">GA4 집계 제한으로 일부 수치가 표시되지 않거나 표본을 바탕으로 계산됐습니다.</p>}
          <div className="visitor-dashboard__grid">
            {state.report.sites.map((site) => (
              <VisitorCard key={site.host} site={site} period={period} end={state.report.dates.end} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
