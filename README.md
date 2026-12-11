# tmakelab-home

tmakelab.com 메인 페이지: 사이드 프로젝트 허브 + 개발자 포트폴리오 (React + Vite + TypeScript, 정적 사이트)

## 실행
```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # dist/ 생성 (+ sitemap.xml 자동 생성)
npm run preview
```

## 프로젝트 추가 방법
1. `src/data/projects.ts`에 객체 1개 추가 (slug, name, summary, url, status, tags, startedAt)
2. (선택) 스크린샷을 `public/images/projects/<slug>.webp` (1280px 이하)로 넣고 `thumbnail` 지정. 없으면 자동 그래픽 사용
3. git push → Cloudflare Pages 자동 배포

KPI 타일, 필터 태그, 푸터 서브도메인 목록, sitemap은 모두 projects.ts에서 자동 계산됩니다.
소개 문구, 스킬은 `src/data/profile.ts`에서 수정합니다.

## 구조
```
public/   _headers(보안 헤더/CSP) · robots.txt · favicon.svg · theme-init.js
src/
  data/        projects.ts · profile.ts
  styles/      tokens.css(디자인 토큰, 다크 기본/라이트) · global.css
  components/  Header · ThemeToggle · Hero · KpiTiles · ProjectFilter · ProjectCard · ProjectThumb · Skills · Contact · Footer
  pages/       Home · ProjectDetail(/projects/:slug) · NotFound
  hooks/       useTheme · useDocumentTitle
```

## Cloudflare Pages 배포
1. GitHub 저장소 생성 후 push
2. Cloudflare → Workers & Pages → Pages → Git 연결. Build `npm run build`, Output `dist` (Node 버전은 `.nvmrc`)
   - 404.html이 없으므로 Pages가 모르는 경로를 index.html로 응답(SPA) → `/projects/:slug` 새로고침 정상
3. Custom domains에 `tmakelab.com`, `www.tmakelab.com` 추가
4. Redirect Rule: `www.tmakelab.com/*` → `https://tmakelab.com/${1}` (301)
5. Web Analytics 활성화 (CSP에 cloudflareinsights 허용되어 있음)

## 방문자 대시보드 운영

대시보드는 기존 Cloudflare Pages 프로젝트의 `/dashboard`에 배포된다. 홈페이지, 대나무 숲, 한 정거장 던전, 우동나가 같은 GA4 웹 데이터 스트림을 사용한다. 측정 ID와 수집 시작일은 메인 Pages 프로젝트에서 관리한다.

1. GA4 속성과 웹 데이터 스트림을 만들거나 동일한 기준의 기존 스트림을 확인한다. 속성의 보고 시간대는 `Asia/Seoul`로 설정한다. 이 스트림의 향상된 측정은 끈다. 페이지 조회는 공통 스크립트가 전송하며 URL의 쿼리·해시, 입력·게임 데이터는 보내지 않는다.
2. Google Cloud에서 Google Analytics Data API를 사용 설정한다. 보고 전용 서비스 계정을 만든 뒤 GA4 속성에 조회자(Viewer)로 추가한다. 서비스 계정 키는 Cloudflare의 암호화된 시크릿에 직접 등록한다.
3. Cloudflare Zero Trust Access에서 `tmakelab.com/dashboard`와 하위 경로를 같은 Self-hosted 애플리케이션으로 보호한다. 운영자 이메일만 허용하고 로그인 후 `/dashboard/api`까지 같은 애플리케이션의 JWT가 전달되는지 확인한다. 운영 환경과 별도로 Preview를 이용한다면 Preview에도 Access 정책을 설정한 후 해당 환경에 맞는 값을 넣는다.
4. 기존 Pages 프로젝트의 Variables and Secrets에 아래 값을 설정하고 다시 배포한다.

| 설정 | 값 |
| --- | --- |
| `ACCESS_ISSUER` | Access 팀 주소, 예: `https://팀이름.cloudflareaccess.com` |
| `ACCESS_AUD` | 대시보드 Access 애플리케이션의 Application Audience |
| `GA4_PROPERTY_ID` | 숫자로 된 GA4 속성 ID |
| `GA4_MEASUREMENT_ID` | 웹 데이터 스트림의 `G-…` 측정 ID |
| `GA4_CLIENT_EMAIL` | GA4 조회자 서비스 계정의 이메일 |
| `GA4_PRIVATE_KEY` | 서비스 계정의 PKCS#8 PEM 개인 키, 암호화된 시크릿으로 등록 |
| `GA4_COLLECTION_STARTS` | 배포 후 수집을 활성화할 호스트와 한국 시간 기준 시작일을 연결한 JSON 객체 |

`GA4_COLLECTION_STARTS` 형식 예시: `{"tmakelab.com":"YYYY-MM-DD","bamboo.tmakelab.com":"YYYY-MM-DD"}`. 각 사이트의 공통 스크립트 배포 시점과 실제 활성화 날짜에 맞춰 업데이트한다. 아직 연결하지 않은 사이트는 이 객체에서 제외하면 대시보드에서 연결 대기 상태로 표시된다.

배포 후에는 각 운영 URL을 직접 열어 GA4 실시간 보고서에서 해당 호스트의 `page_view`를 확인한다. 일반 보고서 반영 후에는 대시보드와 GA4의 같은 기간·호스트의 값을 비교한다. 인증되지 않은 브라우저에서는 대시보드와 API가 로그인 화면으로 이동해야 한다. 기존 Cloudflare Web Analytics 기록은 Cloudflare에서 별도로 조회할 수 있으며, GA4 수집 시작 전 날짜에 GA4 값이 소급 입력되지는 않는다.
