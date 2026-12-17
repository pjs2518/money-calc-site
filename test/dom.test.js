/**
 * 브라우저 DOM 통합 테스트 (jsdom, 선택 설치)
 * index.html 을 실제로 로드해 calc.js / app.js 를 실행하고 화면 결과를 검증합니다.
 * 실행: node test/dom.test.js
 */
'use strict';

const path = require('path');
const { JSDOM, VirtualConsole, ResourceLoader } = require('jsdom');

// 외부 스크립트(AdSense 등)는 네트워크 없이 건너뛰고 로컬 파일만 읽는다
class LocalOnlyResourceLoader extends ResourceLoader {
  fetch(url, options) {
    if (!url.startsWith('file:')) return null;
    return super.fetch(url, options);
  }
}

const indexPath = path.resolve(__dirname, '..', 'index.html');
let pass = 0;
let fail = 0;
const failures = [];
const consoleErrors = [];

function check(name, fn) {
  try {
    fn();
    pass += 1;
    console.log('  ✓ ' + name);
  } catch (err) {
    fail += 1;
    failures.push({ name, message: err.message });
    console.log('  ✗ ' + name + ' → ' + err.message);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message || 'assertion failed');
}

function text(dom, selector) {
  const node = dom.window.document.querySelector(selector);
  return node ? node.textContent.replace(/\s+/g, ' ').trim() : '';
}

async function main() {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (err) => {
    consoleErrors.push(err.message);
  });
  virtualConsole.on('error', (msg) => {
    consoleErrors.push(String(msg));
  });

  const dom = await JSDOM.fromFile(indexPath, {
    runScripts: 'dangerously',
    resources: new LocalOnlyResourceLoader(),
    pretendToBeVisual: true,
    virtualConsole
  });

  const { window } = dom;
  await new Promise((resolve) => {
    if (window.document.readyState === 'complete') return resolve();
    window.addEventListener('load', resolve);
  });
  await new Promise((r) => setTimeout(r, 300));

  const doc = window.document;

  console.log('\n[A] 초기 로딩');
  check('JS 오류 없이 로드된다', () => {
    assert(consoleErrors.length === 0, '오류: ' + consoleErrors.join(' | '));
  });
  check('calc.js 가 MoneyCalc 를 노출한다', () => {
    assert(window.MoneyCalc && typeof window.MoneyCalc.refinance === 'function', 'MoneyCalc 없음');
  });
  check('대환 결과가 초기 예시값으로 계산된다', () => {
    const t = text(dom, '#loan-result');
    assert(t.indexOf('165,626') !== -1, '월 절감액이 없음: ' + t.slice(0, 160));
    assert(t.indexOf('손익분기') !== -1, '손익분기 없음');
  });
  check('근로장려금 결과가 초기값(단독 1,200만원)으로 계산된다', () => {
    const t = text(dom, '#eitc-result');
    assert(t.indexOf('1,269,231') !== -1, '예상 지급액이 없음: ' + t.slice(0, 160));
  });
  check('취득세 결과가 초기값(8억·1주택·그 외 지역·85㎡ 이하)으로 계산된다', () => {
    const t = text(dom, '#acq-result');
    assert(t.indexOf('20,504,000') !== -1, '총액이 없음: ' + t.slice(0, 160));
  });
  check('월급 실수령액 결과가 초기값(연봉 5,000만원·비과세 20만원·본인 1명)으로 계산된다', () => {
    const t = text(dom, '#salary-result');
    assert(t.indexOf('3,502,617') !== -1, '월 실수령액이 없음: ' + t.slice(0, 160));
    assert(t.indexOf('178,470') !== -1 && t.indexOf('664,050') !== -1, '공제 내역이 없음');
  });
  check('DSR 한도 결과가 초기값(6,000만원·4.5%·30년·40%·1.5%p)으로 계산된다', () => {
    const t = text(dom, '#dsr-result');
    assert(t.indexOf('333,580,000') !== -1, '예상 한도가 없음: ' + t.slice(0, 160));
    assert(t.indexOf('1,690,201') !== -1, '월 상환액이 없음');
  });
  check('전세 vs 월세 결과가 초기값(전세 3억·월세 80만원)으로 계산된다', () => {
    const t = text(dom, '#rent-result');
    assert(t.indexOf('883,333') !== -1 && t.indexOf('925,000') !== -1, '월 주거비가 없음: ' + t.slice(0, 180));
    assert(t.indexOf('3.84%') !== -1, '전월세 전환율이 없음');
  });
  check('퇴직금 결과가 초기값(2020-01-01 입사·2026-12-31 퇴사·월급여 350만·상여 700만)으로 계산된다', () => {
    const t = text(dom, '#sev-result');
    assert(t.indexOf('27,972,901') !== -1, '법정 퇴직금이 없음: ' + t.slice(0, 200));
    assert(t.indexOf('27,595,421') !== -1, '실수령 퇴직금이 없음: ' + t.slice(0, 200));
    assert(t.indexOf('133,152') !== -1, '1일 평균임금이 없음');
    assert(t.indexOf('퇴직소득세') !== -1 && t.indexOf('지방소득세') !== -1, '세금 내역이 없음');
  });

  console.log('\n[B] 탭 전환');
  check('2번 탭을 누르면 근로장려금 패널만 보인다', () => {
    doc.getElementById('tab-eitc').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('tab-eitc').getAttribute('aria-selected') === 'true', 'aria-selected');
    assert(doc.getElementById('calc-eitc').hidden === false, '패널이 숨겨져 있음');
    assert(doc.getElementById('calc-loan').hidden === true, '다른 패널이 보임');
  });
  check('3번 탭으로 이동', () => {
    doc.getElementById('tab-acq').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('calc-acq').hidden === false, '취득세 패널이 숨겨져 있음');
  });
  check('4~6번 탭으로 이동하면 해당 패널만 보인다', () => {
    doc.getElementById('tab-salary').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('calc-salary').hidden === false, '실수령액 패널이 숨겨져 있음');
    assert(doc.getElementById('calc-acq').hidden === true, '다른 패널이 보임');
    doc.getElementById('tab-dsr').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('calc-dsr').hidden === false, 'DSR 패널이 숨겨져 있음');
    assert(doc.getElementById('calc-salary').hidden === true, '다른 패널이 보임');
    doc.getElementById('tab-rent').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('calc-rent').hidden === false, '전세·월세 패널이 숨겨져 있음');
    doc.getElementById('tab-sev').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('calc-sev').hidden === false, '퇴직금 패널이 숨겨져 있음');
    assert(doc.getElementById('calc-rent').hidden === true, '다른 패널이 보임');
    doc.getElementById('tab-acq').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  check('키보드 화살표로 탭 이동', () => {
    doc.getElementById('tab-acq').dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })
    );
    assert(doc.getElementById('tab-eitc').getAttribute('aria-selected') === 'true', '탭 이동 실패');
  });

  console.log('\n[C] 입력 → 재계산');
  check('대환: 금리를 바꾸면 결과가 다시 계산된다', () => {
    doc.getElementById('tab-loan').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const newRate = doc.getElementById('loan-new-rate');
    newRate.value = '3.0';
    newRate.dispatchEvent(new window.Event('input', { bubbles: true }));
    newRate.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#loan-result');
    assert(t.indexOf('165,626') === -1, '결과가 갱신되지 않음');
  });
  check('대환: 잘못된 금리는 오류 메시지로 안내한다', () => {
    const newRate = doc.getElementById('loan-new-rate');
    newRate.value = '55';
    newRate.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#loan-result');
    assert(t.indexOf('입력을 확인해 주세요') !== -1, '오류 메시지 없음: ' + t.slice(0, 120));
    assert(
      doc.querySelector('.field[data-field="newRate"]').classList.contains('is-invalid'),
      '필드 오류 표시 없음'
    );
    newRate.value = '3.5';
    newRate.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  check('금액 단위를 원으로 바꾸면 값이 환산되고 결과는 그대로다', () => {
    const input = doc.getElementById('loan-principal');
    const toggle = doc.querySelector('.unit-toggle[data-target="loan-principal"]');
    toggle.querySelector('[data-unit="won"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(input.value === '300,000,000', '환산값 오류: ' + input.value);
    const t = text(dom, '#loan-result');
    assert(t.indexOf('165,626') !== -1, '원 단위에서 결과가 달라졌음: ' + t.slice(0, 160));
    toggle.querySelector('[data-unit="man"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(input.value === '30,000', '만원 복귀 오류: ' + input.value);
  });
  check('근로장려금: 가구 유형을 바꾸면 구간·금액이 바뀐다', () => {
    doc.getElementById('tab-eitc').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const dual = doc.getElementById('eitc-type-dualWorker');
    dual.checked = true;
    dual.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#eitc-result');
    assert(t.indexOf('맞벌이가구') !== -1, '가구 유형 반영 안 됨');
    const single = doc.getElementById('eitc-type-single');
    single.checked = true;
    single.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  check('근로장력금: 재산 2.5억이면 대상 아님으로 표시', () => {
    const assets = doc.getElementById('eitc-assets');
    assets.value = '25000';
    assets.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#eitc-result');
    assert(t.indexOf('지급 대상이 아닙니다') !== -1, '판정 오류: ' + t.slice(0, 140));
    assets.value = '0';
    assets.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  check('취득세: 조정대상지역 2주택으로 바꾸면 8% 중과가 적용된다', () => {
    doc.getElementById('tab-acq').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const area = doc.getElementById('acq-area-large');
    area.checked = true;
    area.dispatchEvent(new window.Event('change', { bubbles: true }));
    const houses = doc.getElementById('acq-houses');
    houses.value = '2';
    houses.dispatchEvent(new window.Event('change', { bubbles: true }));
    const reg = doc.getElementById('acq-reg-yes');
    reg.checked = true;
    reg.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#acq-result');
    assert(t.indexOf('64,000,000') !== -1, '취득세 8% 미적용: ' + t.slice(0, 200));
    assert(t.indexOf('72,000,000') !== -1, '총액 미적용: ' + t.slice(0, 200));
  });
  check('취득세: 일시적 2주택 체크박스가 조건에 맞을 때만 보인다', () => {
    const wrap = doc.getElementById('acq-temp-wrap');
    assert(wrap.hidden === false, '조정 2주택인데 체크박스가 숨겨짐');
    const temp = doc.getElementById('acq-temp');
    temp.checked = true;
    temp.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#acq-result');
    assert(t.indexOf('18,640,000') !== -1, '일시적 2주택 표준세율 미적용: ' + t.slice(0, 200));
    temp.checked = false;
    temp.dispatchEvent(new window.Event('change', { bubbles: true }));
    const houses = doc.getElementById('acq-houses');
    houses.value = '1';
    houses.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert(wrap.hidden === true, '1주택인데 체크박스가 보임');
    const reg = doc.getElementById('acq-reg-no');
    reg.checked = true;
    reg.dispatchEvent(new window.Event('change', { bubbles: true }));
    const areaSmall = doc.getElementById('acq-area-small');
    areaSmall.checked = true;
    areaSmall.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  check('초기화 버튼이 값을 되돌린다', () => {
    const reset = doc.querySelector('[data-reset="acq-form"]');
    reset.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('acq-price').value === '80000', '가격 초기화 안 됨: ' + doc.getElementById('acq-price').value);
    assert(doc.getElementById('acq-houses').value === '1', '주택 수 초기화 안 됨');
    assert(doc.getElementById('acq-area-small').checked, '면적 초기화 안 됨');
  });

  console.log('\n[C2] 새 계산기 입력 → 재계산');
  check('월급 실수령액: 연봉을 바꾸면 결과가 다시 계산된다', () => {
    doc.getElementById('tab-salary').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const annual = doc.getElementById('salary-annual');
    annual.value = '6000';
    annual.dispatchEvent(new window.Event('input', { bubbles: true }));
    annual.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#salary-result');
    assert(t.indexOf('3,502,617') === -1, '결과가 갱신되지 않음');
    assert(t.indexOf('4,126,910') !== -1, '연봉 6,000만원 결과가 없음: ' + t.slice(0, 160));
    annual.value = '5000';
    annual.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  check('월급 실수령액: 자녀 수가 부양가족 수를 넘으면 필드 오류로 안내한다', () => {
    const children = doc.getElementById('salary-children');
    children.value = '1';
    children.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#salary-result');
    assert(t.indexOf('입력을 확인해 주세요') !== -1, '오류 메시지 없음: ' + t.slice(0, 120));
    assert(
      doc.querySelector('.field[data-field="children"]').classList.contains('is-invalid'),
      '자녀 필드 오류 표시 없음'
    );
    const reset = doc.querySelector('[data-reset="salary-form"]');
    reset.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('salary-annual').value === '5000', '연봉 초기화 안 됨');
    assert(doc.getElementById('salary-children').value === '0', '자녀 수 초기화 안 됨');
    assert(text(dom, '#salary-result').indexOf('3,502,617') !== -1, '초기값 복귀 안 됨');
  });
  check('DSR: 한도를 50%로 바꾸면 한도가 커진다', () => {
    doc.getElementById('tab-dsr').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const r50 = doc.getElementById('dsr-limit-50');
    r50.checked = true;
    r50.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#dsr-result');
    assert(t.indexOf('416,970,000') !== -1, '50% 한도가 반영되지 않음: ' + t.slice(0, 160));
    const reset = doc.querySelector('[data-reset="dsr-form"]');
    reset.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('dsr-limit-40').checked, 'DSR 한도 초기화 안 됨');
    assert(text(dom, '#dsr-result').indexOf('333,580,000') !== -1, 'DSR 초기값 복귀 안 됨');
  });
  check('DSR: 스트레스 금리를 0.75%p로 바꾸면 한도가 늘어난다', () => {
    const stress = doc.getElementById('dsr-stress');
    stress.value = '0.75';
    stress.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#dsr-result');
    assert(t.indexOf('362,180,000') !== -1, '스트레스 0.75%p 결과가 없음: ' + t.slice(0, 160));
    stress.value = '1.5';
    stress.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  check('전세 vs 월세: 월세를 60만원으로 바꾸면 월세 유리로 바뀐다', () => {
    doc.getElementById('tab-rent').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const monthly = doc.getElementById('rent-monthly');
    monthly.value = '60';
    monthly.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#rent-result');
    assert(t.indexOf('월세가 월 15만 8,333원 유리합니다') !== -1, '판정이 바뀌지 않음: ' + t.slice(0, 160));
    const reset = doc.querySelector('[data-reset="rent-form"]');
    reset.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('rent-monthly').value === '80', '월세 초기화 안 됨: ' + doc.getElementById('rent-monthly').value);
    assert(text(dom, '#rent-result').indexOf('전세가 월 4만 1,667원 유리합니다') !== -1, '초기값 복귀 안 됨');
  });
  check('전세 vs 월세: 금액 단위를 원으로 바꾸면 환산되고 결과는 그대로다', () => {
    const monthly = doc.getElementById('rent-monthly');
    const toggle = doc.querySelector('.unit-toggle[data-target="rent-monthly"]');
    toggle.querySelector('[data-unit="won"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(monthly.value === '800,000', '환산값 오류: ' + monthly.value);
    const t = text(dom, '#rent-result');
    assert(t.indexOf('883,333') !== -1, '원 단위에서 결과가 달라졌음');
    toggle.querySelector('[data-unit="man"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(monthly.value === '80', '만원 복귀 오류: ' + monthly.value);
  });

  console.log('\n[C3] 퇴직금 입력 → 재계산');
  check('퇴직금: 급여를 3개월 합계로 바꿔도 결과가 같다', () => {
    doc.getElementById('tab-sev').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const totalMode = doc.getElementById('sev-pay-total');
    totalMode.checked = true;
    totalMode.dispatchEvent(new window.Event('change', { bubbles: true }));
    const pay = doc.getElementById('sev-pay');
    pay.value = '1,050';
    pay.dispatchEvent(new window.Event('input', { bubbles: true }));
    pay.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#sev-result');
    assert(t.indexOf('27,972,901') !== -1, '3개월 합계 모드 결과가 다름: ' + t.slice(0, 200));
    assert(t.indexOf('10,500,000') !== -1, '3개월 급여 합계가 없음: ' + t.slice(0, 240));
  });
  check('퇴직금: 1년 미만 근속으로 바꾸면 미발생으로 표시된다', () => {
    const hire = doc.getElementById('sev-hire');
    hire.value = '2026-03-01';
    hire.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#sev-result');
    assert(t.indexOf('법정 퇴직금이 발생하지 않습니다') !== -1, '판정 오류: ' + t.slice(0, 200));
    assert(t.indexOf('0원') !== -1, '금액이 0원으로 표시되지 않음');
  });
  check('퇴직금: 퇴사일을 비우면 필드 오류로 안내한다', () => {
    const resign = doc.getElementById('sev-resign');
    resign.value = '';
    resign.dispatchEvent(new window.Event('change', { bubbles: true }));
    const t = text(dom, '#sev-result');
    assert(t.indexOf('입력을 확인해 주세요') !== -1, '오류 메시지 없음: ' + t.slice(0, 140));
    assert(
      doc.querySelector('.field[data-field="resignDate"]').classList.contains('is-invalid'),
      '퇴사일 필드 오류 표시 없음'
    );
  });
  check('퇴직금: 초기화 버튼이 날짜와 급여를 되돌린다', () => {
    const reset = doc.querySelector('[data-reset="sev-form"]');
    reset.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert(doc.getElementById('sev-hire').value === '2020-01-01', '입사일 초기화 안 됨: ' + doc.getElementById('sev-hire').value);
    assert(doc.getElementById('sev-resign').value === '2026-12-31', '퇴사일 초기화 안 됨');
    assert(doc.getElementById('sev-pay-monthly').checked, '급여 모드 초기화 안 됨');
    assert(doc.getElementById('sev-pay').value === '350', '급여 초기화 안 됨: ' + doc.getElementById('sev-pay').value);
    const t = text(dom, '#sev-result');
    assert(t.indexOf('27,972,901') !== -1, '초기값 복귀 안 됨: ' + t.slice(0, 200));
  });

  console.log('\n[D] 콘텐츠·SEO 점검');
  check('모든 탭 대상 패널이 존재한다', () => {
    const tabs = Array.prototype.slice.call(doc.querySelectorAll('[role="tab"]'));
    assert(tabs.length === 7, '탭 개수: ' + tabs.length);
    tabs.forEach((tab) => {
      assert(doc.getElementById(tab.getAttribute('aria-controls')), '패널 없음: ' + tab.getAttribute('aria-controls'));
    });
    ['calc-salary', 'calc-dsr', 'calc-rent', 'calc-sev'].forEach((id) => {
      assert(doc.getElementById(id), '새 패널 없음: ' + id);
    });
  });
  check('광고 슬롯이 9개 있고 기본은 숨김 상태', () => {
    const slots = doc.querySelectorAll('.ad-slot');
    assert(slots.length === 9, '광고 슬롯 개수: ' + slots.length);
    assert(!doc.documentElement.classList.contains('ads-enabled'), 'ads-enabled 클래스가 미리 붙어 있음');
  });
  check('구조화 데이터 FAQ에 새 계산기 질문이 들어 있다', () => {
    const script = doc.querySelector('script[type="application/ld+json"]');
    const data = JSON.parse(script.textContent);
    const faq = data['@graph'].filter((item) => item['@type'] === 'FAQPage')[0];
    const faqText = JSON.stringify(faq);
    assert(faqText.indexOf('월급 실수령액은 어떤 요율') !== -1, '실수령액 FAQ 없음');
    assert(faqText.indexOf('DSR 대출 한도는 어떻게') !== -1, 'DSR FAQ 없음');
    assert(faqText.indexOf('전세와 월세 중 어느 쪽') !== -1, '전세·월세 FAQ 없음');
    assert(faqText.indexOf('퇴직금은 어떻게 계산하고') !== -1, '퇴직금 FAQ 없음');
  });
  check('구조화 데이터(JSON-LD)가 유효한 JSON 이다', () => {
    const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
    assert(scripts.length >= 1, 'JSON-LD 없음');
    scripts.forEach((s) => JSON.parse(s.textContent));
  });
  check('페이지에 h1이 하나뿐이다', () => {
    assert(doc.querySelectorAll('h1').length === 1, 'h1 개수: ' + doc.querySelectorAll('h1').length);
  });
  check('모든 input에 id·name이 있고 label/aria와 연결된다', () => {
    Array.prototype.slice.call(doc.querySelectorAll('input')).forEach((input) => {
      if (input.type === 'hidden') return;
      assert(input.id, 'id 없는 input: ' + input.name);
      const labelled =
        doc.querySelector('label[for="' + input.id + '"]') ||
        input.closest('label') ||
        input.getAttribute('aria-labelledby') ||
        input.getAttribute('aria-label');
      assert(labelled, 'label 없는 input: ' + input.id);
    });
  });
  check('필수 스크립트·스타일 경로가 상대경로다', () => {
    const srcs = Array.prototype.slice.call(doc.querySelectorAll('script[src]')).map((s) => s.getAttribute('src'));
    assert(srcs.indexOf('calc.js') !== -1 && srcs.indexOf('app.js') !== -1, '스크립트 경로: ' + srcs.join(','));
    const css = doc.querySelector('link[rel="stylesheet"]');
    assert(css && css.getAttribute('href') === 'style.css', 'CSS 경로 오류');
  });

  console.log('\n[E] 콘솔 오류 재확인');
  check('테스트 중 JS 오류가 없다', () => {
    assert(consoleErrors.length === 0, '오류: ' + consoleErrors.join(' | '));
  });

  dom.window.close();

  console.log('\n──────────────────────────────');
  console.log('통과 ' + pass + ' / 실패 ' + fail + ' (전체 ' + (pass + fail) + ')');
  if (fail > 0) {
    failures.forEach((f) => console.log('  · ' + f.name + ': ' + f.message));
    process.exit(1);
  }
  console.log('모든 DOM 테스트 통과');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
