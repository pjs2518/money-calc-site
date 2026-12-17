# 생활금융 계산기 — 배포·운영 안내

월급·대출·주거·세금·지원금·퇴직금 계산기 7종을 담은 **정적 사이트**입니다. 빌드 과정이 없고, 폴더를 그대로 올리면 동작합니다.
HTML·CSS·바닐라 JS만 사용했으며 외부 라이브러리·서버가 필요 없습니다.

---

## 1. 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 메인 페이지. 계산기 7개(탭), 계산 원리 설명, FAQ, 근거 법령, 문의처 |
| `style.css` | 전체 디자인(모바일 우선, 반응형, 인쇄용 스타일 포함) |
| `calc.js` | 계산 엔진(순수 함수). 브라우저와 Node 테스트에서 동일하게 사용 |
| `app.js` | 화면 조작(탭·단위 전환·입력·결과 렌더·복사·인쇄) |
| `privacy.html` | 개인정보처리방침(AdSense 심사 필수 항목) |
| `terms.html` | 이용약관 + 면책조항 |
| `404.html` | 없는 주소 안내 페이지 |
| `robots.txt`, `sitemap.xml` | 검색엔진용(도메인 반영 완료) |
| `google7cdda2f7d0d1f18d.html` | Google Search Console 소유확인 파일 — 지우거나 고치지 마세요 |
| `ads.txt` | AdSense 게시자 확인 파일 — 지우거나 고치지 마세요 |
| `test/test.js` | 계산 엔진 테스트 74개 (Node) |
| `test/dom.test.js` | 화면 통합 테스트 39개 (jsdom, 선택 설치) |

배포 시 `test/` 폴더는 올리지 않아도 됩니다(사이트 동작과 무관).
패키지 `projects/money-calc-site.zip` 은 `test/` 를 제외한 사이트 파일 12개만 담습니다.

---

## 2. 배포 방법 (택 1)

### Cloudflare Pages (무료, 추천)
1. Cloudflare 대시보드 → **Workers & Pages → Create → Pages → Upload assets**
2. 이 폴더(`money-calc-site`) 안의 파일을 통째로 드래그해 업로드
3. `index.html`이 루트에 있으므로 빌드 설정 없이 바로 배포됩니다.
4. 발급되는 `프로젝트명.pages.dev` 주소로 접속 확인 → 나중에 도메인 연결

### Netlify Drop
1. <https://app.netlify.com/drop> 에 폴더를 드래그
2. 즉시 배포되고 주소가 발급됩니다.

### Vercel
1. New Project → 정적 사이트로 배포 (Framework Preset: **Other**, Build Command 없음, Output Directory: `.`)

---

## 3. 배포 설정 현황 (이미 적용됨 — 건드리지 말 것)

- 도메인: `https://jolly-pony-f14e83.netlify.app` — `index.html`의 canonical·og:url·JSON-LD, `privacy.html`·`terms.html`의 canonical, `robots.txt`, `sitemap.xml`에 반영되어 있습니다.
- Google Search Console 확인 파일: `google7cdda2f7d0d1f18d.html` (루트에 그대로 유지)
- 네이버 서치어드바이저 확인 메타: `index.html` head의 `<meta name="naver-site-verification" content="cbc6c34b6f6baf26df91bee6347110bd03c777d5" />`
- Google AdSense 스크립트: `index.html` head의 `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4941877405738375" crossorigin="anonymous"></script>`
- `ads.txt`: `google.com, pub-4941877405738375, DIRECT, f08c47fec0942fa0`

### 남은 교체 값
- **문의 이메일** `contact@example.com` (index/privacy/terms 3곳)을 운영자 주소로 교체하세요. AdSense 심사에서는 연락 가능한 문의처가 있는지 확인합니다.

---

## 4. AdSense 활성화 순서

광고 자리 9곳이 미리 잡혀 있습니다(`data-ad-slot`: `top`, `loan-bottom`, `eitc-bottom`, `acq-bottom`, `salary-bottom`, `dsr-bottom`, `rent-bottom`, `sev-bottom`, `footer`).
기본 상태에서는 `display:none` 으로 숨겨져 있어 빈 칸이 보이지 않습니다.

1. AdSense에서 사이트를 추가하고 **승인**을 받습니다.
2. 광고 단위를 만들고 광고 슬롯 코드를 준비합니다.
3. 각 `.ad-slot` 안의 안내 문구를 실제 `<ins class="adsbygoogle" ...>` 광고 코드로 교체합니다.
4. `<html lang="ko">` → `<html lang="ko" class="ads-enabled">` 로 바꿉니다. (이 클래스가 광고 영역을 보이게 합니다)

> 정책상 **광고 코드를 넣은 뒤에는 광고 영역을 숨기면 안 됩니다.** 3번(코드 삽입)과 4번(클래스 추가)을 함께 하세요.
> 승인 전에는 지금 상태(숨김)로 두는 것이 안전합니다. AdSense 스크립트(`ca-pub-4941877405738375`)와 `ads.txt`는 이미 `<head>`와 루트에 들어 있습니다.

---

## 5. 계산 기준과 갱신 시점

| 계산기 | 기준 | 갱신 시점 |
| --- | --- | --- |
| 근로장려금 | 2026년 귀속(2027년 신청) — 최대 165/285/330만원, 소득 2,200/3,200/4,400만원 | 2027년 귀속분부터 최대 180/310/360만원, 소득 2,600/3,700/5,200만원으로 인상(2026.12 국회 의결). **시행령 산정표가 확정되면 `calc.js`의 `EITC_RULES`를 새 경계값으로 수정** |
| 취득세 | 2026.7.1 시행 지방세법 — 1~3% / 8% / 12%, 지방교육세 0.1%·0.4%, 농특세 0.2%·0.6%·1.0% | 세율·중과 규정 개정 시 `calc.js`의 `standardRate`, `acquisitionTax` 수정 |
| 대환 | 원리금균등상환, 중도상환수수료 3년 슬라이딩(금소법 §20①4나) | 수수료 제도 변경 시 안내 문구 수정 |
| 월급 실수령액 | 2026년 근로자 부담 — 국민연금 4.5%(기준소득월액 41만~659만원), 건강보험 3.545%, 장기요양 12.95%, 고용보험 0.9%; 근로소득공제·인적공제(150만원/명)·기본세율 6~45%·근로소득세액공제·자녀세액공제·지방소득세 10% | 요율·세법 변경 시 `calc.js`의 `SALARY_RULES`와 `earnedIncomeDeduction`·`basicIncomeTax`·`earnedIncomeTaxCredit`·`childTaxCredit` 수정 |
| DSR 대출 한도 | 2026년 하반기 — 은행 40%·비은행 50%, 스트레스 금리 선택값 1.5/0.75/3.0/0%p | 스트레스 DSR 공시(매년 6월·12월) 변경 시 `index.html`의 `dsr-stress` 옵션과 안내 문구 수정 |
| 전세 vs 월세 | 법정 전월세전환율 상한 5.25% (기준금리 3.25% + 2%p, 2026.12) | 기준금리 변동 시 `calc.js`의 `RENT_LEGAL_CAP`과 안내 문구 수정 |
| 퇴직금 | 근로자퇴직급여 보장법 §8(1일 평균임금 × 30일 × 재직일수/365), 근로기준법 §2(평균임금), 소득세법 §48(근속연수공제·환산급여공제)·§55②(기본세율), 지방소득세 10% | 세법·요율 개정 시 `calc.js`의 `severance`·`serviceYearDeduction`·`conversionWageDeduction` 수정. 근속연수는 2024.1.1 이후 퇴직분 기준 재직일수 ÷ 365(1년 미만은 1년) |

조정대상지역 목록은 2026.12 기준 서울 25개 구 + 경기 15곳입니다. 지정·해제가 있으면 `index.html`의 안내 문구를 갱신하세요.

---

## 6. 테스트

```bash
# 계산 엔진 (외부 패키지 불필요)
node test/test.js

# 브라우저 동작 통합 테스트 (jsdom 필요)
npm install jsdom@22
node test/dom.test.js
```

계산 74개 케이스를 검증합니다: 원리금균등 공식, 대환 손익분기·수수료 슬라이딩, 근로장려금 3구간·감액·최소지급 규칙,
취득세 표준세율·중과·지방교육세·농특세, 월급 실수령액(4대보험·근로소득공제·기본세율·근로소득세액공제·자녀세액공제·상·하한),
DSR 한도(역산 공식·스트레스 금리·기존 대출 차감·40%/50%), 전세 vs 월세(기회비용·전환율·법정 상한),
퇴직금(재직일수·3개월 일수·평균임금·근속연수공제·환산급여공제·퇴직소득세·1년 미만 판정·날짜 파싱).

DOM 테스트는 39개 항목을 검증합니다: 초기 계산 결과 7종, 7개 탭 전환·키보드 이동, 입력→재계산, 잘못된 입력의 필드 오류 표시,
만원↔원 단위 전환, 급여 입력 방식(월급여/3개월 합계) 전환, 일시적 2주택 체크박스 노출 규칙, 초기화, JSON-LD 유효성·FAQ, h1 개수, label 연결, 광고 슬롯 9개 기본 숨김.
DOM 테스트는 외부 스크립트(AdSense)를 네트워크 없이 건너뛰도록 `ResourceLoader`를 제한해 실행합니다.
배포 후 실제 기기(특히 iOS Safari·안드로이드 Chrome)에서 한 번 열어 확인하는 것을 권합니다.

---

## 7. 운영 체크리스트

- [x] 도메인 반영(canonical·og:url·sitemap·robots) — `https://jolly-pony-f14e83.netlify.app`
- [x] Google Search Console 확인 파일·네이버 서치어드바이저 메타·AdSense 스크립트·`ads.txt` 적용
- [ ] 문의 이메일 교체
- [ ] Google Search Console·네이버 서치어드바이저에 sitemap 제출
- [ ] AdSense 승인 → 광고 코드 삽입(위 4장)
- [ ] 법령·제도 변경 시 계산식과 ‘기준일’ 갱신
- [ ] 계산 결과 이상 제보가 들어오면 `test/test.js`에 케이스 추가 후 수정

---

## 8. 설계 메모

- **입력값 미저장**: 쿠키·로컬스토리지에 계산 입력을 남기지 않아 개인정보처리방침이 단순해집니다.
- **계산과 화면 분리**: `calc.js`는 DOM을 모르는 순수 함수라 Node로 바로 테스트할 수 있습니다.
- **접근성**: 탭은 `role="tab"` + 방향키 이동, 결과 영역은 `aria-live`, 모든 입력에 label 연결.
- **인쇄**: 결과 화면은 인쇄 시 헤더·탭·버튼이 빠지고 카드만 남습니다.
