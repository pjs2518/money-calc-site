/*!
 * 생활금융 계산기 — app.js
 * 화면(탭·입력·결과)을 담당합니다. 계산은 calc.js의 순수 함수가 합니다.
 * 외부 라이브러리 없음, 입력값 저장·전송 없음.
 */
(function () {
  'use strict';

  var MC = window.MoneyCalc;
  if (!MC) return;

  /* ---------------------------------------------------------------
   * 포맷 유틸
   * ------------------------------------------------------------- */
  var wonFormatter = new Intl.NumberFormat('ko-KR');

  function won(value) {
    return wonFormatter.format(Math.round(value));
  }

  /** 1,234,567원 → "123만 4,567원" 처럼 큰 금액을 읽기 쉽게 */
  function wonShort(value) {
    var n = Math.round(value);
    var sign = n < 0 ? '-' : '';
    n = Math.abs(n);
    if (n >= 100000000) {
      var eok = Math.floor(n / 100000000);
      var manRest = Math.floor((n % 100000000) / 10000);
      return sign + eok + '억' + (manRest > 0 ? ' ' + wonFormatter.format(manRest) + '만' : '') + '원';
    }
    if (n >= 10000) {
      var man = Math.floor(n / 10000);
      var rest = n % 10000;
      return sign + wonFormatter.format(man) + '만' + (rest > 0 ? ' ' + wonFormatter.format(rest) : '') + '원';
    }
    return sign + wonFormatter.format(n) + '원';
  }

  function pct(value, digits) {
    var d = typeof digits === 'number' ? digits : 2;
    return Number(value.toFixed(d)).toString() + '%';
  }

  function monthLabel(months) {
    if (months === null || months === undefined) return '—';
    var y = Math.floor(months / 12);
    var m = months % 12;
    if (y === 0) return months + '개월';
    if (m === 0) return months + '개월 (' + y + '년)';
    return months + '개월 (' + y + '년 ' + m + '개월)';
  }

  function el(tag, className, html) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (html !== undefined) node.innerHTML = html;
    return node;
  }

  /* ---------------------------------------------------------------
   * 탭
   * ------------------------------------------------------------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  var panels = tabs.map(function (tab) {
    return document.getElementById(tab.getAttribute('data-panel'));
  });

  function activateTab(id, options) {
    var opts = options || {};
    tabs.forEach(function (tab, index) {
      var selected = tab.getAttribute('data-panel') === id;
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      tab.setAttribute('tabindex', selected ? '0' : '-1');
      if (panels[index]) panels[index].hidden = !selected;
    });
    var target = tabs.filter(function (t) {
      return t.getAttribute('data-panel') === id;
    })[0];
    if (opts.focus && target) target.focus();
    // 좁은 화면에서 가로 스크롤 탭바에 선택한 탭이 보이도록 위치를 맞춘다
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    if (opts.scroll) {
      var panel = document.getElementById(id);
      if (panel && typeof panel.scrollIntoView === 'function') {
        panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    if (opts.updateHash !== false) {
      try {
        history.replaceState(null, '', '#' + id);
      } catch (err) {
        /* 파일로 열었을 때 등 해시 변경이 막히면 무시 */
      }
    }
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () {
      activateTab(tab.getAttribute('data-panel'), { scroll: false });
    });
    tab.addEventListener('keydown', function (event) {
      var next = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      activateTab(tabs[next].getAttribute('data-panel'), { focus: true });
    });
  });

  var PANEL_IDS = ['calc-loan', 'calc-eitc', 'calc-acq', 'calc-salary', 'calc-dsr', 'calc-rent', 'calc-sev'];

  function syncFromHash() {
    var hash = (location.hash || '').replace('#', '');
    if (PANEL_IDS.indexOf(hash) !== -1) {
      activateTab(hash, { updateHash: false });
      var panel = document.getElementById(hash);
      if (panel && typeof panel.scrollIntoView === 'function') {
        panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }
  window.addEventListener('hashchange', syncFromHash);
  syncFromHash();

  /* ---------------------------------------------------------------
   * 단위 전환 (만원 ↔ 원)
   * ------------------------------------------------------------- */
  Array.prototype.slice.call(document.querySelectorAll('.unit-toggle')).forEach(function (toggle) {
    var inputId = toggle.getAttribute('data-target');
    var input = document.getElementById(inputId);
    var label = document.querySelector('[data-unit-label="' + inputId + '"]');
    if (!input) return;

    toggle.addEventListener('click', function (event) {
      var button = event.target.closest('.unit-toggle__btn');
      if (!button) return;
      var nextUnit = button.getAttribute('data-unit');
      var currentUnit = toggle.getAttribute('data-unit') || 'man';
      if (nextUnit === currentUnit) return;

      var current = MC.toNumber(input.value);
      if (isFinite(current)) {
        var converted = nextUnit === 'won' ? current * 10000 : current / 10000;
        input.value = formatNumberInput(nextUnit === 'won' ? Math.round(converted) : converted);
      }
      toggle.setAttribute('data-unit', nextUnit);
      Array.prototype.slice.call(toggle.querySelectorAll('.unit-toggle__btn')).forEach(function (btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-unit') === nextUnit);
      });
      if (label) label.textContent = nextUnit === 'won' ? '원' : '만원';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  /* ---------------------------------------------------------------
   * 숫자 입력 포맷(천 단위 쉼표)
   * ------------------------------------------------------------- */
  function formatNumberInput(raw) {
    if (raw === '' || raw === null || raw === undefined) return '';
    var text = String(raw);
    var negative = text.trim().charAt(0) === '-';
    var digitsAndDot = text.replace(/[^0-9.]/g, '');
    if (digitsAndDot === '') return negative ? '-' : '';
    var parts = digitsAndDot.split('.');
    var whole = parts[0].replace(/^0+(?=\d)/, '');
    var formatted = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (parts.length > 1) {
      formatted += '.' + parts.slice(1).join('').slice(0, 4);
    }
    return (negative ? '-' : '') + formatted;
  }

  Array.prototype.slice.call(document.querySelectorAll('.input[type="text"]')).forEach(function (input) {
    input.addEventListener('input', function () {
      var caretAtEnd = input.selectionStart === input.value.length;
      var formatted = formatNumberInput(input.value);
      if (formatted !== input.value) {
        input.value = formatted;
        if (caretAtEnd && input.setSelectionRange) {
          input.setSelectionRange(formatted.length, formatted.length);
        }
      }
    });
  });

  /* ---------------------------------------------------------------
   * 입력값 읽기 (만원/원 단위 반영)
   * ------------------------------------------------------------- */
  function getAmount(inputId) {
    var input = document.getElementById(inputId);
    if (!input) return NaN;
    var raw = MC.toNumber(input.value);
    if (!isFinite(raw)) return NaN;
    var toggle = document.querySelector('.unit-toggle[data-target="' + inputId + '"]');
    var unit = toggle ? toggle.getAttribute('data-unit') || 'man' : 'man';
    return unit === 'won' ? raw : raw * 10000;
  }

  /* ---------------------------------------------------------------
   * 필드 오류 표시
   * ------------------------------------------------------------- */
  var FIELD_KEYWORDS = {
    'loan-form': [
      { field: 'principal', keywords: ['잔액'] },
      { field: 'currentRate', keywords: ['기존 금리'] },
      { field: 'newRate', keywords: ['신규 금리'] },
      { field: 'months', keywords: ['남은 기간'] },
      { field: 'penaltyRate', keywords: ['중도상환수수료'] }
    ],
    'eitc-form': [
      { field: 'type', keywords: ['가구 유형'] },
      { field: 'income', keywords: ['총소득'] },
      { field: 'assets', keywords: ['재산'] }
    ],
    'acq-form': [
      { field: 'price', keywords: ['취득가액'] },
      { field: 'houses', keywords: ['주택 수'] }
    ],
    'salary-form': [
      { field: 'annual', keywords: ['연봉'] },
      { field: 'nontaxable', keywords: ['비과세'] },
      { field: 'children', keywords: ['자녀'] },
      { field: 'dependents', keywords: ['부양가족'] }
    ],
    'dsr-form': [
      { field: 'income', keywords: ['연소득'] },
      { field: 'existing', keywords: ['기존 대출'] },
      { field: 'rate', keywords: ['신규 대출 금리'] },
      { field: 'years', keywords: ['대출 기간'] },
      { field: 'limit', keywords: ['DSR 한도'] },
      { field: 'stress', keywords: ['스트레스 금리'] }
    ],
    'rent-form': [
      { field: 'jeonse', keywords: ['전세 보증금'] },
      { field: 'cash', keywords: ['보유 현금'] },
      { field: 'jeonseRate', keywords: ['전세대출 금리'] },
      { field: 'monthlyDeposit', keywords: ['월세 보증금'] },
      { field: 'monthlyRent', keywords: ['월세를', '월세는'] },
      { field: 'opportunity', keywords: ['기대수익률'] }
    ],
    'sev-form': [
      { field: 'hireDate', keywords: ['입사일'] },
      { field: 'resignDate', keywords: ['퇴사일', '재직기간'] },
      { field: 'pay', keywords: ['급여'] },
      { field: 'bonus', keywords: ['상여금'] },
      { field: 'leave', keywords: ['연차수당'] }
    ]
  };

  function clearFieldErrors(form) {
    Array.prototype.slice.call(form.querySelectorAll('.field')).forEach(function (field) {
      field.classList.remove('is-invalid');
      var msg = field.querySelector('.field__message');
      if (msg) msg.textContent = '';
    });
  }

  function showFormErrors(form, errors) {
    var map = FIELD_KEYWORDS[form.id] || [];
    var unassigned = [];
    errors.forEach(function (message) {
      var matched = false;
      map.forEach(function (entry) {
        if (matched) return;
        var hit = entry.keywords.some(function (kw) {
          return message.indexOf(kw) !== -1;
        });
        if (!hit) return;
        var field = form.querySelector('.field[data-field="' + entry.field + '"]');
        var msg = field ? field.querySelector('.field__message') : null;
        if (!field || !msg) return;
        field.classList.add('is-invalid');
        msg.textContent = msg.textContent ? msg.textContent + ' ' + message : message;
        matched = true;
      });
      if (!matched) unassigned.push(message);
    });
    if (unassigned.length) {
      var first = form.querySelector('.field');
      var firstMsg = first ? first.querySelector('.field__message') : null;
      if (first && firstMsg) {
        first.classList.add('is-invalid');
        firstMsg.textContent = unassigned.join(' ');
      }
    }
  }

  function renderError(container, errors) {
    container.innerHTML =
      '<div class="verdict verdict--bad">' +
      '<p class="verdict__title">입력을 확인해 주세요</p>' +
      '<p class="verdict__desc">' +
      errors.join(' ') +
      '</p></div>';
  }

  /* ---------------------------------------------------------------
   * 결과 렌더 헬퍼
   * ------------------------------------------------------------- */
  function breakdownRow(label, value, isTotal) {
    return (
      '<div class="breakdown__row' +
      (isTotal ? ' breakdown__row--total' : '') +
      '"><dt>' +
      label +
      '</dt><dd>' +
      value +
      '</dd></div>'
    );
  }

  function copyButton(id, payload) {
    return (
      '<div class="result-actions">' +
      '<button type="button" class="btn btn--ghost btn--sm" data-copy="' +
      id +
      '">결과 복사</button>' +
      '<button type="button" class="btn btn--ghost btn--sm" data-print="1">인쇄하기</button>' +
      '</div>'
    );
  }

  var copyRegistry = {};

  document.addEventListener('click', function (event) {
    var copyBtn = event.target.closest('[data-copy]');
    if (copyBtn) {
      var key = copyBtn.getAttribute('data-copy');
      var text = copyRegistry[key] || '';
      var done = function () {
        var original = copyBtn.textContent;
        copyBtn.textContent = '복사됨';
        setTimeout(function () {
          copyBtn.textContent = original;
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () {
          window.prompt('아래 내용을 복사하세요.', text);
        });
      } else {
        window.prompt('아래 내용을 복사하세요.', text);
      }
      return;
    }
    var printBtn = event.target.closest('[data-print]');
    if (printBtn) {
      window.print();
    }
  });

  /* ---------------------------------------------------------------
   * 계산기 1 · 대환
   * ------------------------------------------------------------- */
  var loanForm = document.getElementById('loan-form');
  var loanResult = document.getElementById('loan-result');
  var loanDefaults = null;

  function readLoanInput() {
    return {
      principal: getAmount('loan-principal'),
      currentRate: MC.toNumber(document.getElementById('loan-current-rate').value),
      newRate: MC.toNumber(document.getElementById('loan-new-rate').value),
      months: MC.toNumber(document.getElementById('loan-months').value),
      penaltyRate: MC.toNumber(document.getElementById('loan-penalty-rate').value),
      elapsedMonths: MC.toNumber(document.getElementById('loan-elapsed').value)
    };
  }

  function renderLoan(data) {
    var verdictClass = 'verdict--' + data.verdict.level;
    var icon = data.verdict.level === 'good' ? '✔' : data.verdict.level === 'bad' ? '!' : '·';

    var html = '';
    html += '<div class="verdict ' + verdictClass + '">';
    html += '<p class="verdict__title"><span aria-hidden="true">' + icon + '</span>' + data.verdict.title + '</p>';
    html += '<p class="verdict__desc">' + data.verdict.detail + '</p>';
    html += '</div>';

    html += '<div class="result-body">';
    html += '<div class="result-hero">';
    html += '<p class="result-hero__label">월 상환액 차이</p>';
    html +=
      '<p class="result-hero__value">' +
      won(data.monthlySaving) +
      '<span>원</span></p>';
    html +=
      '<p class="result-hero__sub">기존 ' +
      won(data.paymentOld) +
      '원 → 신규 ' +
      won(data.paymentNew) +
      '원 · 남은 ' +
      data.months +
      '개월 기준</p>';
    html += '</div>';

    html += '<div class="result-grid">';
    html +=
      '<div class="mini mini--accent"><span class="mini__label">남은 기간 이자 절감</span><span class="mini__value">' +
      wonShort(data.interestSaved) +
      '</span></div>';
    html +=
      '<div class="mini ' +
      (data.netBenefit > 0 ? 'mini--accent' : 'mini--warn') +
      '"><span class="mini__label">수수료 차감 후 순이익</span><span class="mini__value">' +
      wonShort(data.netBenefit) +
      '</span></div>';
    html +=
      '<div class="mini"><span class="mini__label">손익분기 (수수료 회수)</span><span class="mini__value">' +
      (data.breakEvenMonths === null ? '회수 불가' : monthLabel(data.breakEvenMonths)) +
      '</span></div>';
    html +=
      '<div class="mini mini--warn"><span class="mini__label">중도상환수수료</span><span class="mini__value">' +
      wonShort(data.penalty) +
      '</span></div>';
    html += '</div>';

    html += '<dl class="breakdown">';
    html += breakdownRow('총 이자 (기존 금리)', won(data.interestOld) + '원');
    html += breakdownRow('총 이자 (신규 금리)', won(data.interestNew) + '원');
    html += breakdownRow('총 상환액 (기존 / 신규)', won(data.interestOld + data.principal) + '원 / ' + won(data.interestNew + data.principal) + '원');
    html += breakdownRow('적용 중도상환수수료율', pct(data.effectivePenaltyRate, 3));
    html += breakdownRow('남은 기간 월 절감 합계', won(data.monthlySavingTotal) + '원', true);
    html += '</dl>';

    html += copyButton('loan');
    html +=
      '<p class="result-note">원리금균등상환, 신규 대출 기간 = 남은 기간으로 계산했습니다. ' +
      '인지세·근저당 설정비 같은 부대비용(약 100만원)은 반영하지 않았습니다. 실제 금리와 수수료는 은행 약정서가 기준입니다.</p>';
    html += '</div>';

    loanResult.innerHTML = html;

    copyRegistry.loan =
      '[대환 손익 계산]\n' +
      '잔액 ' +
      won(data.principal) +
      '원 · ' +
      data.months +
      '개월 · 수수료율 ' +
      pct(data.effectivePenaltyRate, 3) +
      '\n' +
      '월 상환액 ' +
      won(data.paymentOld) +
      '원 → ' +
      won(data.paymentNew) +
      '원 (차이 ' +
      won(data.monthlySaving) +
      '원)\n' +
      '이자 절감 ' +
      won(data.interestSaved) +
      '원 · 중도상환수수료 ' +
      won(data.penalty) +
      '원 · 순이익 ' +
      won(data.netBenefit) +
      '원\n' +
      '손익분기 ' +
      (data.breakEvenMonths === null ? '회수 불가' : monthLabel(data.breakEvenMonths)) +
      '\n판정: ' +
      data.verdict.title;
  }

  function calcLoan() {
    if (!loanForm) return;
    clearFieldErrors(loanForm);
    var input = readLoanInput();
    var result = MC.refinance(input);
    if (!result.ok) {
      renderError(loanResult, result.errors);
      showFormErrors(loanForm, result.errors);
      return;
    }
    renderLoan(result);
  }

  /* ---------------------------------------------------------------
   * 계산기 2 · 근로장려금
   * ------------------------------------------------------------- */
  var eitcForm = document.getElementById('eitc-form');
  var eitcResult = document.getElementById('eitc-result');

  function readEitcInput() {
    var typeInput = eitcForm.querySelector('input[name="type"]:checked');
    return {
      type: typeInput ? typeInput.value : '',
      income: getAmount('eitc-income'),
      assets: getAmount('eitc-assets'),
      lateFiling: document.getElementById('eitc-late').checked
    };
  }

  function renderEitc(data) {
    var eligible = data.eligible && data.finalAmount > 0;
    var html = '';

    html += '<div class="verdict ' + (eligible ? 'verdict--good' : 'verdict--bad') + '">';
    html +=
      '<p class="verdict__title"><span aria-hidden="true">' +
      (eligible ? '✔' : '!') +
      '</span>' +
      (eligible ? '지급 대상에 해당할 가능성이 있습니다' : '지급 대상이 아닙니다') +
      '</p>';
    html += '<p class="verdict__desc">' +
      (eligible
        ? data.typeLabel +
          ' · ' +
          data.sectionLabel +
          '. 아래 금액은 국세청 심사 전 추정치입니다.'
        : data.reasons.join(' ')) +
      '</p>';
    html += '</div>';

    html += '<div class="result-body">';
    html += '<div class="result-hero">';
    html += '<p class="result-hero__label">예상 지급액 (연간)</p>';
    html += '<p class="result-hero__value">' + won(data.finalAmount) + '<span>원</span></p>';
    html +=
      '<p class="result-hero__sub">산정액 ' +
      won(data.rawAfterFloor) +
      '원' +
      (data.assetCut > 0 ? ' − 재산 감액 ' + won(data.assetCut) + '원' : '') +
      (data.lateCut > 0 ? ' − 기한 후 신청 5% ' + won(data.lateCut) + '원' : '') +
      '</p>';
    html += '</div>';

    // 구간 시각화
    html += '<div>';
    html += '<div class="stepbar" aria-hidden="true">';
    html += '<span class="stepbar__seg' + (data.section === 'phase-in' ? ' is-on' : '') + '"></span>';
    html += '<span class="stepbar__seg' + (data.section === 'flat' ? ' is-on' : '') + '"></span>';
    html += '<span class="stepbar__seg' + (data.section === 'phase-out' ? ' is-on' : '') + '"></span>';
    html += '</div>';
    html += '<div class="stepbar-legend"><span>점증</span><span>최대 지급</span><span>점감</span></div>';
    html += '</div>';

    html += '<div class="result-grid" style="margin-top:16px">';
    html +=
      '<div class="mini"><span class="mini__label">총소득 (신청 자격 기준)</span><span class="mini__value">' +
      wonShort(data.income) +
      '</span></div>';
    html +=
      '<div class="mini"><span class="mini__label">소득 기준금액</span><span class="mini__value">' +
      wonShort(data.incomeLimit) +
      ' 미만</span></div>';
    html +=
      '<div class="mini"><span class="mini__label">가구 재산</span><span class="mini__value">' +
      wonShort(data.assets) +
      '</span></div>';
    html +=
      '<div class="mini"><span class="mini__label">이 가구의 최대 지급액</span><span class="mini__value">' +
      won(data.maxAmount) +
      '원</span></div>';
    html += '</div>';

    html += '<dl class="breakdown">';
    html += breakdownRow('가구 유형', data.typeLabel);
    html += breakdownRow('소득 구간', data.sectionLabel);
    html += breakdownRow('산정표 기준 금액', won(data.raw) + '원');
    if (data.floorApplied === 'min-100000') html += breakdownRow('최소 지급 보정', '100,000원');
    if (data.floorApplied === 'min-30000') html += breakdownRow('최소 지급 보정', '30,000원');
    if (data.floorApplied === 'none-under-15000') html += breakdownRow('산정액 1만 5,000원 미만', '지급 없음');
    html += breakdownRow('재산 1억 7,000만원 이상 50% 감액', data.assetReduced ? '적용' : '해당 없음');
    html += breakdownRow('기한 후 신청 5% 감액', data.lateFiling ? '적용' : '해당 없음');
    html += breakdownRow('예상 지급액', won(data.finalAmount) + '원', true);
    html += '</dl>';

    html += copyButton('eitc');
    html +=
      '<p class="result-note"><strong>실제 지급액은 국세청 홈택스 심사로 정해집니다.</strong> ' +
      '이 계산기는 조세특례제한법 제100조의5의 연속식으로 계산한 추정치이며, 시행령 별표의 구간별 산정표와는 수천 원 차이가 날 수 있습니다. ' +
      '금융재산 심사, 체납 충당, 가구원 확인 결과에 따라 달라집니다.</p>';
    html += '</div>';

    eitcResult.innerHTML = html;

    copyRegistry.eitc =
      '[근로장려금 예상액]\n' +
      data.typeLabel +
      ' · 총소득 ' +
      won(data.income) +
      '원 · 재산 ' +
      won(data.assets) +
      '원\n' +
      '예상 지급액 ' +
      won(data.finalAmount) +
      '원 (' +
      data.sectionLabel +
      ')\n' +
      (eligible ? '지급 대상 가능성 있음' : '지급 대상 아님') +
      '\n※ 국세청 심사 결과에 따라 달라집니다.';
  }

  function calcEitc() {
    if (!eitcForm) return;
    clearFieldErrors(eitcForm);
    var result = MC.eitc(readEitcInput());
    if (!result.ok) {
      renderError(eitcResult, result.errors);
      return;
    }
    renderEitc(result);
  }

  /* ---------------------------------------------------------------
   * 계산기 3 · 취득세
   * ------------------------------------------------------------- */
  var acqForm = document.getElementById('acq-form');
  var acqResult = document.getElementById('acq-result');
  var acqTempWrap = document.getElementById('acq-temp-wrap');

  function syncTempVisibility() {
    var houses = MC.toNumber(document.getElementById('acq-houses').value);
    var regulated = acqForm.querySelector('input[name="regulated"]:checked');
    var isRegulated = regulated && regulated.value === 'yes';
    var show = houses >= 2 && isRegulated;
    if (acqTempWrap) acqTempWrap.hidden = !show;
    if (!show) document.getElementById('acq-temp').checked = false;
  }

  function readAcqInput() {
    var regulated = acqForm.querySelector('input[name="regulated"]:checked');
    var area = acqForm.querySelector('input[name="area"]:checked');
    return {
      price: getAmount('acq-price'),
      houses: MC.toNumber(document.getElementById('acq-houses').value),
      regulated: !!regulated && regulated.value === 'yes',
      areaOver85: !!area && area.value === 'large',
      temporarySecond: document.getElementById('acq-temp').checked
    };
  }

  function renderAcq(data) {
    var html = '';
    var verdictLevel = data.heavy ? 'bad' : 'good';

    html += '<div class="verdict verdict--' + verdictLevel + '">';
    html +=
      '<p class="verdict__title"><span aria-hidden="true">' +
      (data.heavy ? '!' : '✔') +
      '</span>' +
      (data.heavy ? data.heavyLabel + ' 적용: 취득세 ' + pct(data.rate * 100, 0) : '표준세율 ' + pct(data.rate * 100, 2) + ' 적용') +
      '</p>';
    html +=
      '<p class="verdict__desc">' +
      (data.heavy
        ? '다주택 중과 대상입니다. 일시적 2주택, 저가 주택 등 중과 제외 요건에 해당하는지 반드시 확인하세요.'
        : '취득 후 ' +
          data.houses +
          '주택 · ' +
          (data.regulated ? '조정대상지역' : '그 외 지역') +
          ' 기준입니다.') +
      '</p>';
    html += '</div>';

    html += '<div class="result-body">';
    html += '<div class="result-hero">';
    html += '<p class="result-hero__label">총 납부 세액</p>';
    html += '<p class="result-hero__value">' + won(data.total) + '<span>원</span></p>';
    html +=
      '<p class="result-hero__sub">취득가액 ' +
      wonShort(data.price) +
      ' 기준 · 실효 부담률 ' +
      pct(data.effectiveRate, 2) +
      '</p>';
    html += '</div>';

    html += '<div class="result-grid">';
    html +=
      '<div class="mini mini--accent"><span class="mini__label">취득세</span><span class="mini__value">' +
      won(data.acquisition) +
      '원</span></div>';
    html +=
      '<div class="mini"><span class="mini__label">지방교육세</span><span class="mini__value">' +
      won(data.education) +
      '원</span></div>';
    html +=
      '<div class="mini ' +
      (data.rural > 0 ? '' : 'mini--accent') +
      '"><span class="mini__label">농어촌특별세</span><span class="mini__value">' +
      (data.rural > 0 ? won(data.rural) + '원' : '비과세') +
      '</span></div>';
    html +=
      '<div class="mini"><span class="mini__label">합계 세율</span><span class="mini__value">' +
      pct(data.effectiveRate, 2) +
      '</span></div>';
    html += '</div>';

    html += '<dl class="breakdown">';
    html += breakdownRow('취득세율', pct(data.rate * 100, data.rate >= 0.08 ? 0 : 2));
    html += breakdownRow('지방교육세율', pct(data.educationRate * 100, 3));
    html += breakdownRow('농어촌특별세율', data.rural > 0 ? pct(data.ruralRate * 100, 1) : '비과세 (85㎡ 이하)');
    html += breakdownRow('과세표준', won(data.price) + '원');
    html += breakdownRow('총 납부액', won(data.total) + '원', true);
    html += '</dl>';

    html += copyButton('acq');
    html +=
      '<p class="result-note">세목별 10원 미만은 절사했습니다. 생애최초 감면(6억원 이하, 200만원 한도), 증여·상속, 법인 취득, 지분 취득은 반영하지 않았습니다. ' +
      '신고는 잔금일부터 60일 이내에 위택스 또는 관할 시·군·구청에서 하세요.</p>';
    html += '</div>';

    acqResult.innerHTML = html;

    copyRegistry.acq =
      '[취득세 계산]\n' +
      '취득가액 ' +
      won(data.price) +
      '원 · 취득 후 ' +
      data.houses +
      '주택 · ' +
      (data.regulated ? '조정대상지역' : '그 외 지역') +
      ' · ' +
      (data.areaOver85 ? '85㎡ 초과' : '85㎡ 이하') +
      '\n취득세 ' +
      won(data.acquisition) +
      '원 · 지방교육세 ' +
      won(data.education) +
      '원 · 농특세 ' +
      won(data.rural) +
      '원\n총 ' +
      won(data.total) +
      '원 (' +
      pct(data.effectiveRate, 2) +
      ')';
  }

  function calcAcq() {
    if (!acqForm) return;
    clearFieldErrors(acqForm);
    var result = MC.acquisitionTax(readAcqInput());
    if (!result.ok) {
      renderError(acqResult, result.errors);
      return;
    }
    renderAcq(result);
  }

  /* ---------------------------------------------------------------
   * 계산기 4 · 월급 실수령액
   * ------------------------------------------------------------- */
  var salaryForm = document.getElementById('salary-form');
  var salaryResult = document.getElementById('salary-result');

  function readSalaryInput() {
    return {
      annualSalary: getAmount('salary-annual'),
      monthlyNontaxable: getAmount('salary-nontaxable'),
      dependents: MC.toNumber(document.getElementById('salary-dependents').value),
      children: MC.toNumber(document.getElementById('salary-children').value)
    };
  }

  function renderSalary(data) {
    var html = '';
    html += '<div class="verdict verdict--good">';
    html += '<p class="verdict__title"><span aria-hidden="true">✔</span>' + data.verdict.title + '</p>';
    html += '<p class="verdict__desc">' + data.verdict.detail + '</p>';
    html += '</div>';

    html += '<div class="result-body">';
    html += '<div class="result-hero">';
    html += '<p class="result-hero__label">월 실수령액 (예상)</p>';
    html += '<p class="result-hero__value">' + won(data.monthlyNet) + '<span>원</span></p>';
    html +=
      '<p class="result-hero__sub">월 급여(세전) ' +
      won(data.monthlyGross) +
      '원 · 월 공제 ' +
      won(data.monthlyTotalDeductions) +
      '원 · 연 실수령 약 ' +
      wonShort(data.annualNet) +
      '</p>';
    html += '</div>';

    html += '<div class="result-grid">';
    html += '<div class="mini"><span class="mini__label">월 급여 (세전)</span><span class="mini__value">' + won(data.monthlyGross) + '원</span></div>';
    html += '<div class="mini mini--warn"><span class="mini__label">월 공제 합계</span><span class="mini__value">' + won(data.monthlyTotalDeductions) + '원</span></div>';
    html += '<div class="mini mini--accent"><span class="mini__label">연 실수령액 (추정)</span><span class="mini__value">' + wonShort(data.annualNet) + '</span></div>';
    html += '<div class="mini"><span class="mini__label">실효 공제율 (연간)</span><span class="mini__value">' + pct(data.effectiveDeductionRate, 1) + '</span></div>';
    html += '</div>';

    html += '<p class="result-subtitle">월 공제 내역</p>';
    html += '<dl class="breakdown">';
    html += breakdownRow('국민연금 (4.5%)', won(data.pension) + '원');
    html += breakdownRow('건강보험 (3.545%)', won(data.health) + '원');
    html += breakdownRow('장기요양보험 (건강보험의 12.95%)', won(data.longTermCare) + '원');
    html += breakdownRow('고용보험 (0.9%)', won(data.employment) + '원');
    html += breakdownRow('근로소득세', won(data.monthlyIncomeTax) + '원');
    html += breakdownRow('지방소득세 (소득세의 10%)', won(data.monthlyLocalIncomeTax) + '원');
    html += breakdownRow('월 공제 합계', won(data.monthlyTotalDeductions) + '원', true);
    html += '</dl>';

    html += '<p class="result-subtitle">연간 기준</p>';
    html += '<dl class="breakdown">';
    html += breakdownRow('연봉 (세전)', won(data.annualSalary) + '원');
    html += breakdownRow('과세 대상 연 급여 (비과세 제외)', won(data.grossAnnual) + '원');
    html += breakdownRow('근로소득공제', won(data.earnedIncomeDeduction) + '원');
    html += breakdownRow('인적공제 (' + data.dependents + '명 × 150만원)', won(data.personalDeduction) + '원');
    html += breakdownRow('과세표준', won(data.taxableIncome) + '원');
    html += breakdownRow('산출세액', won(data.computedTax) + '원');
    html += breakdownRow('근로소득세액공제', won(data.earnedIncomeTaxCredit) + '원');
    html += breakdownRow('자녀세액공제 (' + data.children + '명)', won(data.childTaxCredit) + '원');
    html += breakdownRow('연간 근로소득세 (결정세액)', won(data.annualIncomeTax) + '원');
    html += breakdownRow('연간 지방소득세', won(data.annualLocalIncomeTax) + '원');
    html += breakdownRow('연간 4대보험료', won(data.annualInsurance) + '원');
    html += breakdownRow('연 실수령액 (추정)', won(data.annualNet) + '원', true);
    html += '</dl>';

    html += copyButton('salary');
    html +=
      '<p class="result-note">비과세 월 ' +
      won(data.monthlyNontaxable) +
      '원을 뺀 과세 급여 기준입니다. 국민연금 기준소득월액은 ' +
      won(data.pensionBase) +
      '원' +
      (data.pensionCapped ? ' (상한 659만원 적용)' : '') +
      '. <strong>근로소득공제·인적공제·기본세율·근로소득세액공제·자녀세액공제만 반영</strong>했으며, 연금보험료 공제·신용카드·의료비·월세 등 다른 소득·세액공제와 상여·수당, 연말정산 정산분은 제외했습니다. 실제 금액은 회사 급여명세서와 국세청 연말정산 결과를 따릅니다.</p>';
    html += '</div>';

    salaryResult.innerHTML = html;

    copyRegistry.salary =
      '[월급 실수령액 계산]\n' +
      '연봉 ' + won(data.annualSalary) + '원 · 월 비과세 ' + won(data.monthlyNontaxable) + '원 · 부양가족 ' + data.dependents + '명(자녀 ' + data.children + '명)\n' +
      '월 급여 ' + won(data.monthlyGross) + '원 · 공제 ' + won(data.monthlyTotalDeductions) + '원\n' +
      '국민연금 ' + won(data.pension) + '원 · 건강보험 ' + won(data.health) + '원 · 장기요양 ' + won(data.longTermCare) + '원 · 고용보험 ' + won(data.employment) + '원\n' +
      '근로소득세 ' + won(data.monthlyIncomeTax) + '원 · 지방소득세 ' + won(data.monthlyLocalIncomeTax) + '원\n' +
      '월 실수령액 약 ' + won(data.monthlyNet) + '원 · 연 실수령액 약 ' + won(data.annualNet) + '원';
  }

  function calcSalary() {
    if (!salaryForm) return;
    clearFieldErrors(salaryForm);
    var result = MC.salary(readSalaryInput());
    if (!result.ok) {
      renderError(salaryResult, result.errors);
      showFormErrors(salaryForm, result.errors);
      return;
    }
    renderSalary(result);
  }

  /* ---------------------------------------------------------------
   * 계산기 5 · DSR 대출 한도
   * ------------------------------------------------------------- */
  var dsrForm = document.getElementById('dsr-form');
  var dsrResult = document.getElementById('dsr-result');

  function readDsrInput() {
    var limitInput = dsrForm.querySelector('input[name="dsrLimit"]:checked');
    return {
      annualIncome: getAmount('dsr-income'),
      existingAnnualRepayment: getAmount('dsr-existing'),
      newRate: MC.toNumber(document.getElementById('dsr-rate').value),
      years: MC.toNumber(document.getElementById('dsr-years').value),
      dsrLimit: limitInput ? MC.toNumber(limitInput.value) : NaN,
      stressRate: MC.toNumber(document.getElementById('dsr-stress').value)
    };
  }

  function renderDsr(data) {
    var level = data.verdict.level;
    var icon = level === 'good' ? '✔' : level === 'bad' ? '!' : '·';
    var html = '';
    html += '<div class="verdict verdict--' + level + '">';
    html += '<p class="verdict__title"><span aria-hidden="true">' + icon + '</span>' + data.verdict.title + '</p>';
    html += '<p class="verdict__desc">' + data.verdict.detail + '</p>';
    html += '</div>';

    html += '<div class="result-body">';
    html += '<div class="result-hero">';
    html += '<p class="result-hero__label">예상 최대 대출 한도 (DSR 기준)</p>';
    html += '<p class="result-hero__value">' + won(data.maxPrincipal) + '<span>원</span></p>';
    html +=
      '<p class="result-hero__sub">DSR ' + data.dsrLimit + '% · 스트레스 금리 +' + data.stressRate + '%p(한도 산정 금리 ' + pct(data.appliedRate, 2) + ') · ' + data.years + '년(' + data.months + '개월) 원리금균등</p>';
    html += '</div>';

    html += '<div class="result-grid">';
    html += '<div class="mini mini--accent"><span class="mini__label">신규 대출 연 상환 여력</span><span class="mini__value">' + won(data.availableAnnual) + '원</span></div>';
    html += '<div class="mini"><span class="mini__label">월 상환 여력</span><span class="mini__value">' + won(data.availableMonthly) + '원</span></div>';
    html += '<div class="mini"><span class="mini__label">실제 금리 기준 월 상환액</span><span class="mini__value">' + won(data.actualMonthlyPayment) + '원</span></div>';
    html += '<div class="mini mini--warn"><span class="mini__label">스트레스 적용 금리</span><span class="mini__value">' + pct(data.appliedRate, 2) + '</span></div>';
    html += '</div>';

    html += '<dl class="breakdown">';
    html += breakdownRow('연소득 (세전)', won(data.annualIncome) + '원');
    html += breakdownRow('기존 대출 연 원리금 상환액', won(data.existingAnnualRepayment) + '원 (DSR ' + pct(data.existingDsrRatio, 1) + ')');
    html += breakdownRow('DSR 한도 (' + data.dsrLimit + '%)', won(data.totalAllowedAnnual) + '원');
    html += breakdownRow('신규 대출 가능 연 원리금', won(data.availableAnnual) + '원');
    html += breakdownRow('신규 대출 금리', pct(data.newRate, 2));
    html += breakdownRow('스트레스 금리 가산', '+' + data.stressRate + '%p');
    html += breakdownRow('한도 산정 금리 (신규 + 스트레스)', pct(data.appliedRate, 2));
    html += breakdownRow('대출 기간', data.years + '년 (' + data.months + '개월)');
    html += breakdownRow('예상 최대 원금 (스트레스 금리 적용)', won(data.maxPrincipal) + '원', true);
    html += breakdownRow('실제 금리 기준 월 상환액', won(data.actualMonthlyPayment) + '원');
    html += breakdownRow('실제 금리 기준 연 원리금', won(data.actualAnnualPayment) + '원');
    html += breakdownRow('스트레스 미적용 시 예상 한도', won(data.withoutStressPrincipal) + '원');
    html += '</dl>';

    html += copyButton('dsr');
    html +=
      '<p class="result-note"><strong>스트레스 금리는 대출 한도를 계산할 때만 적용</strong>되고 실제 이자는 신규 대출 금리로 냅니다. DSR은 총대출액이 1억원을 초과하는 차주에게 적용되며 은행 40%·비은행 50%입니다. ' +
      '2026년 하반기 스트레스 금리는 수도권·규제지역 변동형 주담대 +3.0%p, 지방 변동형 주담대 +0.75%p, 신용대출 +1.5%p가 기준입니다(금리 유형·고정기간에 따라 차등). ' +
      '실제 한도는 <strong>LTV·담보가치·신용점수·기존 주택 수·정책대출 여부와 금융기관 심사</strong>에 따라 더 낮아질 수 있습니다.</p>';
    html += '</div>';

    dsrResult.innerHTML = html;

    copyRegistry.dsr =
      '[DSR 대출 한도 계산]\n' +
      '연소득 ' + won(data.annualIncome) + '원 · 기존 연 원리금 ' + won(data.existingAnnualRepayment) + '원\n' +
      'DSR ' + data.dsrLimit + '% · 신규 금리 ' + pct(data.newRate, 2) + ' · 스트레스 +' + data.stressRate + '%p (적용 ' + pct(data.appliedRate, 2) + ') · ' + data.years + '년\n' +
      '신규 대출 가능 연 원리금 ' + won(data.availableAnnual) + '원 (월 ' + won(data.availableMonthly) + '원)\n' +
      '예상 최대 한도 약 ' + won(data.maxPrincipal) + '원\n' +
      '실제 금리 기준 월 상환액 ' + won(data.actualMonthlyPayment) + '원\n※ 실제 한도는 LTV·금융기관 심사에 따라 달라집니다.';
  }

  function calcDsr() {
    if (!dsrForm) return;
    clearFieldErrors(dsrForm);
    var result = MC.dsr(readDsrInput());
    if (!result.ok) {
      renderError(dsrResult, result.errors);
      showFormErrors(dsrForm, result.errors);
      return;
    }
    renderDsr(result);
  }

  /* ---------------------------------------------------------------
   * 계산기 6 · 전세 vs 월세 유불리
   * ------------------------------------------------------------- */
  var rentForm = document.getElementById('rent-form');
  var rentResult = document.getElementById('rent-result');

  function readRentInput() {
    return {
      jeonseDeposit: getAmount('rent-jeonse'),
      cash: getAmount('rent-cash'),
      jeonseLoanRate: MC.toNumber(document.getElementById('rent-jeonse-rate').value),
      monthlyDeposit: getAmount('rent-deposit'),
      monthlyRent: getAmount('rent-monthly'),
      opportunityRate: MC.toNumber(document.getElementById('rent-return').value)
    };
  }

  function renderRent(data) {
    var level = data.verdict.level;
    var icon = level === 'good' ? '✔' : level === 'bad' ? '!' : '·';
    var diffAbs = Math.abs(data.monthlyDifference);
    var annualAbs = Math.abs(data.annualDifference);
    var jeonseCheaper = data.monthlyDifference > 0;
    var wolseCheaper = data.monthlyDifference < 0;
    var conversionText = data.conversionRate === null ? '계산 불가' : pct(data.conversionRate, 2);

    var html = '';
    html += '<div class="verdict verdict--' + level + '">';
    html += '<p class="verdict__title"><span aria-hidden="true">' + icon + '</span>' + data.verdict.title + '</p>';
    html += '<p class="verdict__desc">' + data.verdict.detail + '</p>';
    html += '</div>';

    html += '<div class="result-body">';
    html += '<div class="result-hero">';
    html += '<p class="result-hero__label">월 주거비 차이 (월세 − 전세)</p>';
    html += '<p class="result-hero__value">' + won(diffAbs) + '<span>원</span></p>';
    html +=
      '<p class="result-hero__sub">전세 ' + won(data.jeonseMonthlyCost) + '원 vs 월세 ' + won(data.wolseMonthlyCost) + '원 · 연간 차이 ' + won(annualAbs) + '원</p>';
    html += '</div>';

    html += '<div class="result-grid">';
    html += '<div class="mini ' + (jeonseCheaper ? 'mini--accent' : '') + '"><span class="mini__label">전세 월 주거비</span><span class="mini__value">' + won(data.jeonseMonthlyCost) + '원</span></div>';
    html += '<div class="mini ' + (wolseCheaper ? 'mini--accent' : '') + '"><span class="mini__label">월세 월 주거비</span><span class="mini__value">' + won(data.wolseMonthlyCost) + '원</span></div>';
    html += '<div class="mini ' + (data.conversionRateOverCap ? 'mini--warn' : '') + '"><span class="mini__label">전월세 전환율</span><span class="mini__value">' + conversionText + '</span></div>';
    html += '<div class="mini"><span class="mini__label">연간 비용 차이</span><span class="mini__value">' + won(annualAbs) + '원</span></div>';
    html += '</div>';

    html += '<p class="result-subtitle">전세 (보증금 ' + won(data.jeonseDeposit) + '원)</p>';
    html += '<dl class="breakdown">';
    html += breakdownRow('내 현금 투입', won(data.jeonseOwnCash) + '원');
    html += breakdownRow('전세대출 금액', won(data.jeonseLoan) + '원');
    html += breakdownRow('전세대출 이자 (월, ' + pct(data.jeonseLoanRate, 2) + ')', won(data.jeonseLoanInterest) + '원');
    html += breakdownRow('내 현금 기회비용 (월, ' + pct(data.opportunityRate, 2) + ')', won(data.jeonseOpportunity) + '원');
    html += breakdownRow('전세 월 주거비', won(data.jeonseMonthlyCost) + '원', true);
    html += '</dl>';

    html += '<p class="result-subtitle">월세 (보증금 ' + won(data.monthlyDeposit) + '원)</p>';
    html += '<dl class="breakdown">';
    html += breakdownRow('내 현금 투입', won(data.wolseOwnCash) + '원');
    html += breakdownRow('보증금 대출 금액', won(data.wolseLoan) + '원');
    html += breakdownRow('보증금 대출 이자 (월)', won(data.wolseLoanInterest) + '원');
    html += breakdownRow('내 현금 기회비용 (월)', won(data.wolseOpportunity) + '원');
    html += breakdownRow('월세', won(data.monthlyRent) + '원');
    html += breakdownRow('월세 월 주거비', won(data.wolseMonthlyCost) + '원', true);
    html += '</dl>';

    html += '<p class="result-subtitle">차이 요약</p>';
    html += '<dl class="breakdown">';
    html += breakdownRow('월 비용 차이 (월세 − 전세)', won(data.monthlyDifference) + '원');
    html += breakdownRow('연 비용 차이', won(data.annualDifference) + '원');
    if (data.conversionRate !== null) {
      html += breakdownRow(
        '전월세 전환율',
        pct(data.conversionRate, 2) +
          (data.conversionRateOverCap
            ? ' (법정 상한 ' + data.legalCap + '% 초과)'
            : ' (법정 상한 ' + data.legalCap + '% 이하)')
      );
    } else {
      html += breakdownRow('전월세 전환율', '계산 불가 (월세 보증금 ≥ 전세 보증금)');
    }
    html += breakdownRow('판정', data.verdict.title, true);
    html += '</dl>';

    html += copyButton('rent');
    var note =
      '<p class="result-note">전세는 보증금을 만기에 돌려받는 것을 전제로 <strong>대출 이자와 내 현금의 기회비용만</strong> 월 비용으로 계산했습니다(원금 상환·보증보험료·중개수수료·이사비 제외). 월세 보증금 대출은 전세대출 금리를 적용했습니다. ';
    if (data.conversionRate === null) {
      note += '월세 보증금이 전세 보증금 이상이어서 전환율을 계산할 수 없습니다. ';
    } else if (data.conversionRateOverCap) {
      note +=
        '이 조건의 전월세 전환율 ' + pct(data.conversionRate, 2) + '는 2026년 12월 법정 상한(기준금리 3.25% + 2%p = ' + data.legalCap + '%)을 넘습니다. ';
    } else {
      note += '전월세 전환율은 2026년 12월 법정 상한(' + data.legalCap + '%) 이하입니다. ';
    }
    note +=
      '전월세 전환율 = 월세 × 12 ÷ (전세 보증금 − 월세 보증금) × 100. 실제 비용은 전세대출 금리·보증금 변동·집값과 계약 조건에 따라 달라집니다.</p>';
    html += note;
    html += '</div>';

    rentResult.innerHTML = html;

    copyRegistry.rent =
      '[전세 vs 월세 비교]\n' +
      '전세 보증금 ' + won(data.jeonseDeposit) + '원 (대출 ' + won(data.jeonseLoan) + '원) vs 월세 보증금 ' + won(data.monthlyDeposit) + '원 · 월세 ' + won(data.monthlyRent) + '원\n' +
      '전세 월 주거비 ' + won(data.jeonseMonthlyCost) + '원 · 월세 월 주거비 ' + won(data.wolseMonthlyCost) + '원\n' +
      '월 차이 ' + won(data.monthlyDifference) + '원 · 연 차이 ' + won(data.annualDifference) + '원\n' +
      (data.conversionRate !== null ? '전월세 전환율 ' + pct(data.conversionRate, 2) + '\n' : '') +
      '판정: ' + data.verdict.title;
  }

  function calcRent() {
    if (!rentForm) return;
    clearFieldErrors(rentForm);
    var result = MC.rentCompare(readRentInput());
    if (!result.ok) {
      renderError(rentResult, result.errors);
      showFormErrors(rentForm, result.errors);
      return;
    }
    renderRent(result);
  }

  /* ---------------------------------------------------------------
   * 계산기 7 · 퇴직금
   * ------------------------------------------------------------- */
  var sevForm = document.getElementById('sev-form');
  var sevResult = document.getElementById('sev-result');
  var sevPayHint = document.getElementById('sev-pay-hint');

  function readSevInput() {
    var modeInput = sevForm ? sevForm.querySelector('input[name="payMode"]:checked') : null;
    return {
      hireDate: document.getElementById('sev-hire').value,
      resignDate: document.getElementById('sev-resign').value,
      payMode: modeInput ? modeInput.value : 'monthly',
      payAmount: getAmount('sev-pay'),
      annualBonus: getAmount('sev-bonus'),
      annualLeaveAllowance: getAmount('sev-leave')
    };
  }

  /** 날짜를 '2026. 12. 31.' 로 */
  function dotDate(value) {
    var parts = String(value || '').split('-');
    if (parts.length !== 3) return value || '—';
    return parts[0] + '. ' + Number(parts[1]) + '. ' + Number(parts[2]) + '.';
  }

  function serviceYearsText(years) {
    return years.toFixed(1) + '년';
  }

  function renderSev(data) {
    var level = data.verdict.level;
    var icon = level === 'good' ? '✔' : level === 'bad' ? '!' : '·';
    var html = '';

    html += '<div class="verdict verdict--' + level + '">';
    html += '<p class="verdict__title"><span aria-hidden="true">' + icon + '</span>' + data.verdict.title + '</p>';
    html += '<p class="verdict__desc">' + data.verdict.detail + '</p>';
    html += '</div>';

    html += '<div class="result-body">';
    html += '<div class="result-hero">';
    html += '<p class="result-hero__label">' + (data.eligible ? '예상 실수령 퇴직금' : '법정 퇴직금') + '</p>';
    html += '<p class="result-hero__value">' + won(data.netSeverance) + '<span>원</span></p>';
    html +=
      '<p class="result-hero__sub">' +
      (data.eligible
        ? '세전 ' + won(data.severancePay) + '원 − 퇴직소득세·지방소득세 ' + won(data.totalTax) + '원'
        : '재직 ' + data.workDays + '일(약 ' + serviceYearsText(data.workYears) + ') · 계속근로 1년 미만') +
      '</p>';
    html += '</div>';

    html += '<div class="result-grid">';
    html +=
      '<div class="mini mini--accent"><span class="mini__label">법정 퇴직금 (세전)</span><span class="mini__value">' +
      wonShort(data.severancePay) +
      '</span></div>';
    html +=
      '<div class="mini"><span class="mini__label">1일 평균임금</span><span class="mini__value">' +
      won(Math.round(data.averageDailyWage)) +
      '원</span></div>';
    html +=
      '<div class="mini"><span class="mini__label">재직일수</span><span class="mini__value">' +
      won(data.workDays) +
      '일 · ' +
      serviceYearsText(data.workYears) +
      '</span></div>';
    html +=
      '<div class="mini ' +
      (data.totalTax > 0 ? 'mini--warn' : '') +
      '"><span class="mini__label">퇴직소득세·지방소득세</span><span class="mini__value">' +
      wonShort(data.totalTax) +
      '</span></div>';
    html += '</div>';

    html += '<p class="result-subtitle">평균임금 산정 (퇴직 전 3개월)</p>';
    html += '<dl class="breakdown">';
    html += breakdownRow('최근 3개월 급여 (' + (data.payMode === 'monthly' ? '월급여 ' + won(data.monthlyPay) + '원 × 3' : '3개월 합계') + ')', won(data.threeMonthPay) + '원');
    html += breakdownRow('연간 상여금 반영 (연 3/12)', won(data.bonusShare) + '원');
    html += breakdownRow('연간 미사용 연차수당 반영 (연 3/12)', won(data.leaveShare) + '원');
    html += breakdownRow('3개월 임금 총액', won(data.averageWageTotal) + '원');
    html += breakdownRow('최근 3개월 총 일수', data.payDays + '일');
    html += breakdownRow('1일 평균임금', won(Math.round(data.averageDailyWage)) + '원', true);
    html += '</dl>';

    html += '<p class="result-subtitle">법정 퇴직금</p>';
    html += '<dl class="breakdown">';
    html += breakdownRow('입사일 ~ 퇴사일', dotDate(data.hireDate) + ' ~ ' + dotDate(data.resignDate));
    html += breakdownRow('총 재직일수', won(data.workDays) + '일 (약 ' + serviceYearsText(data.workYears) + ')');
    html += breakdownRow('1년 이상 여부 (365일 기준)', data.eligible ? '충족' : '미달 — 법정 퇴직금 없음');
    html += breakdownRow('법정 퇴직금 = 평균임금 × 30일 × (재직일수 ÷ 365)', won(data.severancePay) + '원', true);
    html += '</dl>';

    if (data.eligible) {
      html += '<p class="result-subtitle">퇴직소득세 계산 (분리과세)</p>';
      html += '<dl class="breakdown">';
      html += breakdownRow('근속연수 (재직일수 ÷ 365)', Number(data.taxYears.toFixed(2)) + '년');
      html += breakdownRow('근속연수공제', won(data.serviceDeduction) + '원');
      html += breakdownRow('환산급여 = (퇴직금 − 근속연수공제) × 12 ÷ 근속연수', won(data.convertedWage) + '원');
      html += breakdownRow('환산급여공제', won(data.convertedDeduction) + '원');
      html += breakdownRow('과세표준', won(data.taxBase) + '원');
      html += breakdownRow('퇴직소득세 (기본세율 × 근속연수 ÷ 12)', won(data.incomeTax) + '원');
      html += breakdownRow('지방소득세 (퇴직소득세의 10%)', won(data.localIncomeTax) + '원');
      html += breakdownRow('세금 합계', won(data.totalTax) + '원');
      html += breakdownRow('예상 실수령 퇴직금', won(data.netSeverance) + '원', true);
      html += '</dl>';
    }

    html += copyButton('sev');
    var note =
      '<p class="result-note">' +
      (data.eligible
        ? '<strong>퇴직금을 IRP(개인형 퇴직연금)로 이체하면 퇴직소득세 ' +
          won(data.totalTax) +
          '원을 바로 내지 않고 연금 수령 때까지 미룰 수 있습니다.</strong> 55세 이후 연금으로 받으면 퇴직소득세의 30%(10년 초과 수령 시 40%)를 줄여 줍니다. '
        : '<strong>계속근로기간 1년 미만은 법정 퇴직금 지급 대상이 아닙니다.</strong> 취업규칙·근로계약의 사내 퇴직금 약정과 퇴직연금(DC) 부담금은 별도로 확인하세요. ') +
      '3개월 임금은 퇴직 전 실제 지급액을 기준으로 상여금·연차수당은 연 3/12로 환산했습니다. 평균임금이 통상임금보다 적으면 통상임금을 기준으로 해야 하므로(근로기준법 제2조 제2항), 실제 금액은 급여명세서와 회사 산정 내역으로 확인하세요.</p>';
    html += note;
    html += '</div>';

    sevResult.innerHTML = html;

    copyRegistry.sev =
      '[퇴직금 계산]\n' +
      dotDate(data.hireDate) + ' ~ ' + dotDate(data.resignDate) + ' (재직 ' +
      won(data.workDays) + '일, 약 ' + serviceYearsText(data.workYears) + ')\n' +
      '1일 평균임금 ' + won(Math.round(data.averageDailyWage)) + '원 (3개월 임금 총액 ' + won(data.averageWageTotal) + '원 ÷ ' + data.payDays + '일)\n' +
      '법정 퇴직금 ' + won(data.severancePay) + '원\n' +
      (data.eligible
        ? '퇴직소득세 ' + won(data.incomeTax) + '원 · 지방소득세 ' + won(data.localIncomeTax) + '원\n예상 실수령 ' + won(data.netSeverance) + '원\n'
        : '1년 미만 근속 — 법정 퇴직금 없음\n') +
      '※ 상여금·연차수당은 연 3/12 반영, 실제 금액은 회사 산정 내역 확인 필요.';
  }

  function calcSev() {
    if (!sevForm) return;
    clearFieldErrors(sevForm);
    var input = readSevInput();
    if (sevPayHint) {
      sevPayHint.textContent =
        input.payMode === 'monthly'
          ? '월급여 350만원이면 350을 입력하세요. ‘3개월 합계’를 고르면 1,050처럼 3개월치를 넣습니다.'
          : '퇴직 전 3개월 동안 받은 급여를 합쳐 넣으세요. 월급여 350만원이면 1,050입니다.';
    }
    var result = MC.severance(input);
    if (!result.ok) {
      renderError(sevResult, result.errors);
      showFormErrors(sevForm, result.errors);
      return;
    }
    renderSev(result);
  }

  /* ---------------------------------------------------------------
   * 폼 연결 + 실시간 계산
   * ------------------------------------------------------------- */
  function debounce(fn, delay) {
    var timer = null;
    return function () {
      clearTimeout(timer);
      timer = setTimeout(fn, delay);
    };
  }

  function bindForm(form, calc) {
    if (!form) return;
    var debounced = debounce(calc, 180);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      calc();
    });
    form.addEventListener('input', debounced);
    form.addEventListener('change', calc);

    var resetBtn = form.querySelector('[data-reset]');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        form.reset();
        // 단위 토글도 만원으로 되돌린다
        Array.prototype.slice.call(form.querySelectorAll('.unit-toggle')).forEach(function (toggle) {
          toggle.setAttribute('data-unit', 'man');
          Array.prototype.slice.call(toggle.querySelectorAll('.unit-toggle__btn')).forEach(function (btn) {
            btn.classList.toggle('is-active', btn.getAttribute('data-unit') === 'man');
          });
          var label = document.querySelector('[data-unit-label="' + toggle.getAttribute('data-target') + '"]');
          if (label) label.textContent = '만원';
        });
        clearFieldErrors(form);
        if (form.id === 'acq-form') syncTempVisibility();
        calc();
      });
    }
  }

  bindForm(loanForm, calcLoan);
  bindForm(eitcForm, calcEitc);
  bindForm(acqForm, calcAcq);
  bindForm(salaryForm, calcSalary);
  bindForm(dsrForm, calcDsr);
  bindForm(rentForm, calcRent);
  bindForm(sevForm, calcSev);

  if (acqForm) {
    acqForm.addEventListener('change', syncTempVisibility);
    syncTempVisibility();
  }

  /* 첫 화면에서 예시값으로 바로 결과를 보여 준다 */
  if (loanForm) calcLoan();
  if (eitcForm) calcEitc();
  if (acqForm) calcAcq();
  if (salaryForm) calcSalary();
  if (dsrForm) calcDsr();
  if (rentForm) calcRent();
  if (sevForm) calcSev();
})();
