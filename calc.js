/*!
 * 생활금융 계산기 — 계산 엔진 (calc.js)
 * 순수 함수만 담당합니다. DOM에 접근하지 않아 브라우저와 Node.js 테스트에서
 * 동일한 코드를 그대로 실행할 수 있습니다.
 *
 * 기준: 2026년 12월 (2026년 귀속 근로장려금, 2026년 시행 지방세법)
 * 참고용 계산이며 법적 효력이 없습니다. 실제 세액·지급액은 국세청·금융기관·
 * 관할 지방자치단체의 결정을 따릅니다.
 */
(function (root) {
  'use strict';

  var MAN = 10000; // 1만원
  var EOK = 100000000; // 1억원

  /* ---------------------------------------------------------------
   * 공통 유틸
   * ------------------------------------------------------------- */

  function toNumber(value) {
    if (typeof value === 'number') return isFinite(value) ? value : NaN;
    if (value === null || value === undefined) return NaN;
    var cleaned = String(value).replace(/[,\s원₩]/g, '');
    if (cleaned === '') return NaN;
    return Number(cleaned);
  }

  /** 10원 미만 절사 (지방세법상 세목별 금액 처리 관행) */
  function floor10(value) {
    return Math.floor(value / 10) * 10;
  }

  /** 소수 넷째자리 반올림 (세율 계산용) */
  function round4(value) {
    return Math.round(value * 10000) / 10000;
  }

  /* ---------------------------------------------------------------
   * 1) 주담대 갈아타기(대환) 손익
   * ------------------------------------------------------------- */

  /**
   * 원리금균등상환 월 상환액
   * @param {number} principal 원금(원)
   * @param {number} annualRatePct 연이자율(%)
   * @param {number} months 상환 개월 수
   */
  function equalPayment(principal, annualRatePct, months) {
    if (!(principal > 0) || !(months > 0)) return 0;
    var i = annualRatePct / 1200; // 월 이자율
    if (i === 0) return principal / months;
    return (principal * i) / (1 - Math.pow(1 + i, -months));
  }

  /**
   * 대환 손익 계산
   * @param {object} input
   * @param {number} input.principal 잔액(원)
   * @param {number} input.currentRate 기존 금리(%)
   * @param {number} input.newRate 신규 금리(%)
   * @param {number} input.months 남은 기간(개월)
   * @param {number} input.penaltyRate 중도상환수수료율(%)
   * @param {number} [input.elapsedMonths] 대출 실행 후 경과 개월 (기본 0)
   * @param {number} [input.penaltyTermMonths] 수수료 부과 기간 (기본 36개월)
   */
  function refinance(input) {
    var principal = toNumber(input.principal);
    var currentRate = toNumber(input.currentRate);
    var newRate = toNumber(input.newRate);
    var months = Math.round(toNumber(input.months));
    var penaltyRate = toNumber(input.penaltyRate);
    var elapsedMonths = Math.round(toNumber(input.elapsedMonths));
    var penaltyTerm = Math.round(toNumber(input.penaltyTermMonths));

    if (!isFinite(elapsedMonths) || elapsedMonths < 0) elapsedMonths = 0;
    if (!isFinite(penaltyTerm) || penaltyTerm <= 0) penaltyTerm = 36;
    if (!isFinite(penaltyRate) || penaltyRate < 0) penaltyRate = 0;

    var errors = [];
    if (!(principal > 0)) errors.push('남은 대출 잔액을 0보다 크게 입력해 주세요.');
    if (principal > 100 * EOK) errors.push('잔액은 100억원 이하로 입력해 주세요.');
    if (!(currentRate >= 0) || currentRate > 30) errors.push('기존 금리는 0~30% 사이로 입력해 주세요.');
    if (!(newRate >= 0) || newRate > 30) errors.push('신규 금리는 0~30% 사이로 입력해 주세요.');
    if (!(months >= 1) || months > 600) errors.push('남은 기간은 1~600개월(50년) 사이로 입력해 주세요.');
    if (penaltyRate > 5) errors.push('중도상환수수료율은 5% 이하로 입력해 주세요.');

    if (errors.length) return { ok: false, errors: errors };

    // 중도상환수수료: 실행 후 경과 기간에 비례해 줄어드는 구조(통상 3년)
    var effectivePenaltyRate = 0;
    if (elapsedMonths < penaltyTerm) {
      effectivePenaltyRate = (penaltyRate * (penaltyTerm - elapsedMonths)) / penaltyTerm;
    }
    var penalty = Math.round((principal * effectivePenaltyRate) / 100);

    var paymentOld = equalPayment(principal, currentRate, months);
    var paymentNew = equalPayment(principal, newRate, months);
    var paymentOldR = Math.round(paymentOld);
    var paymentNewR = Math.round(paymentNew);

    var totalPaymentOld = paymentOldR * months;
    var totalPaymentNew = paymentNewR * months;
    var interestOld = totalPaymentOld - principal;
    var interestNew = totalPaymentNew - principal;
    var interestSaved = interestOld - interestNew;

    var monthlySaving = paymentOldR - paymentNewR;
    var breakEvenMonths = null;
    if (monthlySaving > 0) {
      breakEvenMonths = Math.ceil(penalty / monthlySaving);
    }
    var netBenefit = interestSaved - penalty;
    var paybackWithinTerm = breakEvenMonths !== null && breakEvenMonths <= months;

    var verdict;
    if (monthlySaving <= 0) {
      verdict = {
        level: 'bad',
        title: '대환해도 줄어드는 이자가 없습니다',
        detail:
          '신규 금리가 기존 금리보다 낮지 않아 월 상환액이 줄지 않습니다. 금리뿐 아니라 인지세·근저당 설정 비용 같은 부대비용까지 더하면 손해가 됩니다.'
      };
    } else if (!paybackWithinTerm) {
      verdict = {
        level: 'bad',
        title: '남은 기간 안에 수수료를 회수하지 못합니다',
        detail:
          '중도상환수수료를 회수하기 전에 대출이 끝납니다. 남은 기간을 늘리거나, 수수료 부과 기간이 지난 뒤로 대환 시점을 미루는 편이 유리합니다.'
      };
    } else if (netBenefit <= 0) {
      verdict = {
        level: 'neutral',
        title: '이득이 거의 없습니다',
        detail:
          '이자 절감액이 중도상환수수료와 비슷합니다. 금리 차이가 조금만 줄어도 손해로 돌아서므로, 실제 약정서의 수수료율을 다시 확인하세요.'
      };
    } else {
      verdict = {
        level: 'good',
        title: '대환이 유리합니다',
        detail:
          '약 ' + breakEvenMonths + '개월만 유지하면 중도상환수수료를 회수하고, 남은 기간 동안 순이익이 남습니다. 다만 실제 금리는 인지세·설정비 등 부대비용과 금리 변동을 함께 보고 결정하세요.'
      };
    }

    return {
      ok: true,
      principal: principal,
      months: months,
      effectivePenaltyRate: effectivePenaltyRate,
      penalty: penalty,
      paymentOld: paymentOldR,
      paymentNew: paymentNewR,
      monthlySaving: monthlySaving,
      interestOld: interestOld,
      interestNew: interestNew,
      interestSaved: interestSaved,
      monthlySavingTotal: monthlySaving * months,
      breakEvenMonths: breakEvenMonths,
      netBenefit: netBenefit,
      paybackWithinTerm: paybackWithinTerm,
      verdict: verdict
    };
  }

  /* ---------------------------------------------------------------
   * 2) 근로장려금(EITC) 자격·예상액
   * ------------------------------------------------------------- */

  /**
   * 2026년 귀속 기준 (2027년 5월 신청분)
   * 조세특례제한법 제100조의5 및 같은 법 시행령 [별표 11] 근로장려금 산정표의
   * 구간 경계를 그대로 옮기고, 산정표 사이 값은 법 조문의 연속식으로 계산합니다.
   */
  var EITC_RULES = {
    single: {
      label: '단독가구',
      phaseInEnd: 4 * 1000000, // 400만원
      flatEnd: 9 * 1000000, // 900만원
      incomeLimit: 22 * 1000000, // 2,200만원
      max: 1650000
    },
    singleWorker: {
      label: '홑벌이가구',
      phaseInEnd: 7 * 1000000, // 700만원
      flatEnd: 14 * 1000000, // 1,400만원
      incomeLimit: 32 * 1000000, // 3,200만원
      max: 2850000
    },
    dualWorker: {
      label: '맞벌이가구',
      phaseInEnd: 8 * 1000000, // 800만원
      flatEnd: 17 * 1000000, // 1,700만원
      incomeLimit: 44 * 1000000, // 4,400만원
      max: 3300000
    }
  };

  var EITC_ASSET_LIMIT = 240 * 1000000; // 2억 4,000만원
  var EITC_ASSET_REDUCTION = 170 * 1000000; // 1억 7,000만원

  function eitcRaw(type, income) {
    var rule = EITC_RULES[type];
    if (!rule || !(income >= 0)) return 0;
    if (income >= rule.incomeLimit) return 0;
    if (income < rule.phaseInEnd) {
      return (income * rule.max) / rule.phaseInEnd;
    }
    if (income <= rule.flatEnd) return rule.max;
    return rule.max - ((income - rule.flatEnd) * rule.max) / (rule.incomeLimit - rule.flatEnd);
  }

  /**
   * @param {object} input
   * @param {'single'|'singleWorker'|'dualWorker'} input.type 가구 유형
   * @param {number} input.income 연간 총소득(원)
   * @param {number} input.assets 가구 재산 합계(원)
   * @param {boolean} [input.lateFiling] 기한 후 신청 여부
   */
  function eitc(input) {
    var type = input.type;
    var rule = EITC_RULES[type];
    var income = toNumber(input.income);
    var assets = toNumber(input.assets);
    var lateFiling = !!input.lateFiling;

    if (!rule) return { ok: false, errors: ['가구 유형을 선택해 주세요.'] };

    var errors = [];
    if (!(income >= 0)) errors.push('연간 총소득을 0원 이상으로 입력해 주세요.');
    if (income > 10 * EOK) errors.push('연간 총소득은 10억원 이하로 입력해 주세요.');
    if (!(assets >= 0)) errors.push('가구 재산을 0원 이상으로 입력해 주세요.');
    if (assets > 100 * EOK) errors.push('가구 재산은 100억원 이하로 입력해 주세요.');
    if (errors.length) return { ok: false, errors: errors };

    var section = 'none';
    if (income < rule.phaseInEnd) section = 'phase-in';
    else if (income <= rule.flatEnd) section = 'flat';
    else if (income < rule.incomeLimit) section = 'phase-out';

    var reasons = [];
    var incomeOk = income > 0 && income < rule.incomeLimit;
    var assetOk = assets < EITC_ASSET_LIMIT;
    if (!(income > 0)) reasons.push('총소득이 0원이면 근로·사업·종교인소득이 있는 가구로 보지 않습니다.');
    if (income >= rule.incomeLimit) {
      reasons.push(
        rule.label + '의 총소득 기준금액 ' + formatEok(rule.incomeLimit) + '원 미만을 넘었습니다.'
      );
    }
    if (!assetOk) {
      reasons.push('가구원 재산 합계가 2억 4,000만원 이상이면 지급 대상이 아닙니다.');
    }
    var eligible = incomeOk && assetOk;

    var raw = eligible ? eitcRaw(type, income) : 0;
    var afterFloor = raw;
    var floorApplied = null;
    if (eligible && raw > 0) {
      if (raw < 15000) {
        afterFloor = 0;
        floorApplied = 'none-under-15000';
      } else if (section === 'phase-in' && raw < 100000) {
        afterFloor = 100000;
        floorApplied = 'min-100000';
      } else if (section === 'phase-out' && raw < 30000) {
        afterFloor = 30000;
        floorApplied = 'min-30000';
      }
    }

    var assetCut = 0;
    var assetReduced = eligible && assets >= EITC_ASSET_REDUCTION;
    if (assetReduced) {
      assetCut = Math.round(afterFloor * 0.5);
    }
    var afterAsset = afterFloor - assetCut;
    var lateCut = lateFiling ? Math.round(afterAsset * 0.05) : 0;
    var finalAmount = Math.max(0, afterAsset - lateCut);
    finalAmount = floor10(finalAmount);

    var sectionLabel = {
      'phase-in': '점증구간 (소득이 늘수록 지급액 증가)',
      flat: '평탄구간 (최대 금액 지급)',
      'phase-out': '점감구간 (소득이 늘수록 지급액 감소)',
      none: '해당 없음'
    }[section];

    return {
      ok: true,
      type: type,
      typeLabel: rule.label,
      eligible: eligible,
      reasons: reasons,
      section: section,
      sectionLabel: sectionLabel,
      income: income,
      assets: assets,
      incomeLimit: rule.incomeLimit,
      maxAmount: rule.max,
      raw: Math.round(raw),
      rawAfterFloor: Math.round(afterFloor),
      floorApplied: floorApplied,
      assetReduced: assetReduced,
      assetCut: assetCut,
      afterAsset: Math.round(afterAsset),
      lateFiling: lateFiling,
      lateCut: lateCut,
      finalAmount: finalAmount
    };
  }

  function formatEok(value) {
    // 22000000 -> "2,200만"
    return (value / MAN).toLocaleString('ko-KR') + '만';
  }

  /* ---------------------------------------------------------------
   * 3) 주택 취득세
   * ------------------------------------------------------------- */

  /**
   * 주택 유상거래 표준세율 (지방세법 제11조 제1항 제8호)
   * 6억 이하 1%, 6억 초과 9억 이하 (취득가액 × 2/3억원 − 3)%,
   * 9억 초과 3%. 6억~9억 구간은 소수점 넷째자리까지 반올림합니다.
   */
  function standardRate(price) {
    if (!(price > 0)) return 0;
    if (price <= 600000000) return 0.01;
    if (price <= 900000000) {
      // 법 조문의 세율(분수)을 소수점 넷째자리까지 반올림: 7억 → 0.0167 (1.67%)
      var rate = ((price / EOK) * (2 / 3) - 3) / 100;
      return round4(rate);
    }
    return 0.03;
  }

  /**
   * @param {object} input
   * @param {number} input.price 취득가액(원)
   * @param {number} input.houses 취득 후 세대 주택 수 (1~4, 4는 4채 이상)
   * @param {boolean} input.regulated 조정대상지역 여부
   * @param {boolean} input.areaOver85 전용면적 85㎡ 초과 여부
   * @param {boolean} [input.temporarySecond] 일시적 2주택 여부
   */
  function acquisitionTax(input) {
    var price = toNumber(input.price);
    var houses = Math.round(toNumber(input.houses));
    var regulated = !!input.regulated;
    var areaOver85 = !!input.areaOver85;
    var temporarySecond = !!input.temporarySecond;

    var errors = [];
    if (!(price > 0)) errors.push('취득가액을 0보다 크게 입력해 주세요.');
    if (price > 500 * EOK) errors.push('취득가액은 500억원 이하로 입력해 주세요.');
    if (!(houses >= 1 && houses <= 4)) errors.push('취득 후 주택 수를 선택해 주세요.');
    if (errors.length) return { ok: false, errors: errors };

    var baseRate = standardRate(price); // 표준세율(1~3%)
    var rate = baseRate;
    var heavy = false;
    var heavyLabel = '';

    if (houses === 2) {
      if (regulated && !temporarySecond) {
        rate = 0.08;
        heavy = true;
        heavyLabel = '조정대상지역 2주택 중과';
      }
    } else if (houses === 3) {
      if (regulated) {
        rate = 0.12;
        heavy = true;
        heavyLabel = '조정대상지역 3주택 중과';
      } else {
        rate = 0.08;
        heavy = true;
        heavyLabel = '조정대상지역 밖 3주택 중과';
      }
    } else if (houses >= 4) {
      rate = 0.12;
      heavy = true;
      heavyLabel = '조정대상지역 밖 4주택 이상(또는 조정대상지역 3주택 이상) 중과';
    }

    // 지방교육세: 표준세율이면 취득세율의 10분의 1, 중과면 0.4%
    var educationRate = heavy ? 0.004 : Number((baseRate / 10).toFixed(8));
    // 농어촌특별세: 국민주택규모(85㎡) 이하는 비과세
    var ruralRate = 0;
    if (areaOver85) {
      if (rate >= 0.12) ruralRate = 0.01;
      else if (rate >= 0.08) ruralRate = 0.006;
      else ruralRate = 0.002;
    }

    var acquisition = floor10(price * rate);
    var education = floor10(price * educationRate);
    var rural = floor10(price * ruralRate);
    var total = acquisition + education + rural;

    return {
      ok: true,
      price: price,
      houses: houses,
      regulated: regulated,
      areaOver85: areaOver85,
      temporarySecond: temporarySecond,
      baseRate: baseRate,
      rate: rate,
      heavy: heavy,
      heavyLabel: heavyLabel,
      educationRate: educationRate,
      ruralRate: ruralRate,
      acquisition: acquisition,
      education: education,
      rural: rural,
      total: total,
      effectiveRate: (total / price) * 100
    };
  }

  /* ---------------------------------------------------------------
   * 4) 월급 실수령액 (2026년 기준)
   * ------------------------------------------------------------- */

  /**
   * 2026년 근로자 부담 기준
   * - 국민연금 4.5% (기준소득월액 상한 659만원·하한 41만원, 2026.7~2027.6)
   * - 건강보험 3.545%
   * - 장기요양보험 = 건강보험료 × 12.95%
   * - 고용보험 0.9% (실업급여 근로자 부담분)
   * - 지방소득세 = 소득세 × 10%
   */
  var SALARY_RULES = {
    pensionRate: 0.045,
    pensionCap: 6590000,
    pensionFloor: 410000,
    healthRate: 0.03545,
    longTermCareRate: 0.1295,
    employmentRate: 0.009,
    localIncomeTaxRate: 0.1,
    personalDeduction: 1500000,
    earnedIncomeDeductionCap: 20000000
  };

  /** 원화 금액을 "3억 3,358만원"처럼 짧게 표시 */
  function formatKoreanAmount(value) {
    var n = Math.round(Math.abs(value));
    var sign = value < 0 ? '-' : '';
    if (n >= EOK) {
      var eok = Math.floor(n / EOK);
      var manRest = Math.floor((n % EOK) / MAN);
      return sign + eok.toLocaleString('ko-KR') + '억' + (manRest > 0 ? ' ' + manRest.toLocaleString('ko-KR') + '만' : '') + '원';
    }
    if (n >= MAN) {
      var man = Math.floor(n / MAN);
      var rest = n % MAN;
      return sign + man.toLocaleString('ko-KR') + '만' + (rest > 0 ? ' ' + rest.toLocaleString('ko-KR') : '') + '원';
    }
    return sign + n.toLocaleString('ko-KR') + '원';
  }

  /** 근로소득공제 (소득세법 제47조, 한도 2,000만원) */
  function earnedIncomeDeduction(gross) {
    if (!(gross > 0)) return 0;
    var deduction;
    if (gross <= 5000000) deduction = gross * 0.7;
    else if (gross <= 15000000) deduction = 3500000 + (gross - 5000000) * 0.4;
    else if (gross <= 45000000) deduction = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) deduction = 12000000 + (gross - 45000000) * 0.05;
    else deduction = 14750000 + (gross - 100000000) * 0.02;
    return Math.min(deduction, SALARY_RULES.earnedIncomeDeductionCap);
  }

  /** 종합소득 기본세율 (소득세법 제55조) */
  function basicIncomeTax(taxable) {
    if (!(taxable > 0)) return 0;
    if (taxable <= 14000000) return taxable * 0.06;
    if (taxable <= 50000000) return taxable * 0.15 - 1260000;
    if (taxable <= 88000000) return taxable * 0.24 - 5760000;
    if (taxable <= 150000000) return taxable * 0.35 - 15440000;
    if (taxable <= 300000000) return taxable * 0.38 - 19940000;
    if (taxable <= 500000000) return taxable * 0.4 - 25940000;
    if (taxable <= 1000000000) return taxable * 0.42 - 35940000;
    return taxable * 0.45 - 65940000;
  }

  /** 근로소득세액공제 (소득세법 제59조) */
  function earnedIncomeTaxCredit(computedTax, grossSalary) {
    var tax = Math.max(0, computedTax);
    var gross = Math.max(0, grossSalary);
    var raw = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.3;
    var cap;
    if (gross <= 33000000) cap = 740000;
    else if (gross <= 70000000) cap = Math.max(660000, 740000 - (gross - 33000000) * 0.008);
    else if (gross <= 120000000) cap = Math.max(500000, 660000 - (gross - 70000000) * 0.5);
    else cap = Math.max(200000, 500000 - (gross - 120000000) * 0.5);
    var credit = floor10(Math.min(raw, cap));
    return { credit: credit, raw: Math.round(raw), cap: Math.round(cap) };
  }

  /** 자녀세액공제 (소득세법 제59조의2 — 8~20세 자녀) */
  function childTaxCredit(children) {
    var n = Math.round(toNumber(children));
    if (!(n >= 1)) return 0;
    if (n === 1) return 250000;
    if (n === 2) return 550000;
    return 550000 + (n - 2) * 400000;
  }

  /**
   * 월급 실수령액
   * @param {object} input
   * @param {number} input.annualSalary 연봉(원)
   * @param {number} [input.monthlyNontaxable] 월 비과세액(원, 기본 0)
   * @param {number} [input.dependents] 부양가족 수(본인 포함, 기본 1)
   * @param {number} [input.children] 8~20세 자녀 수(기본 0)
   */
  function salary(input) {
    var annualSalary = toNumber(input.annualSalary);
    var monthlyNontaxable =
      input.monthlyNontaxable === undefined || input.monthlyNontaxable === null || input.monthlyNontaxable === ''
        ? 0
        : toNumber(input.monthlyNontaxable);
    var dependents = Math.round(toNumber(input.dependents === undefined ? 1 : input.dependents));
    var children = Math.round(toNumber(input.children === undefined ? 0 : input.children));

    var errors = [];
    if (!(annualSalary > 0)) errors.push('연봉을 0보다 크게 입력해 주세요.');
    if (annualSalary > 100 * EOK) errors.push('연봉은 100억원 이하로 입력해 주세요.');
    if (!(monthlyNontaxable >= 0)) errors.push('월 비과세액은 0원 이상으로 입력해 주세요.');
    if (annualSalary > 0 && monthlyNontaxable > annualSalary / 12) {
      errors.push('월 비과세액은 월 급여보다 클 수 없습니다.');
    }
    if (!(dependents >= 1 && dependents <= 20)) {
      errors.push('부양가족 수는 본인을 포함해 1~20명으로 입력해 주세요.');
    }
    if (!(children >= 0 && children <= 20)) {
      errors.push('8~20세 자녀 수는 0~20명으로 입력해 주세요.');
    }
    if (dependents >= 1 && children > dependents - 1) {
      errors.push('8~20세 자녀 수는 본인을 뺀 부양가족 수 이하여야 합니다.');
    }
    if (errors.length) return { ok: false, errors: errors };

    var monthlyGross = annualSalary / 12;
    var monthlyTaxable = Math.max(0, monthlyGross - monthlyNontaxable);

    // 국민연금: 기준소득월액(천원 미만 절사)을 상·하한 사이로 자른 뒤 4.5%
    var pensionBase = 0;
    if (monthlyTaxable > 0) {
      pensionBase = Math.floor(monthlyTaxable / 1000) * 1000;
      pensionBase = Math.min(Math.max(pensionBase, SALARY_RULES.pensionFloor), SALARY_RULES.pensionCap);
    }
    var pension = floor10(pensionBase * SALARY_RULES.pensionRate);
    var health = floor10(monthlyTaxable * SALARY_RULES.healthRate);
    var longTermCare = floor10(health * SALARY_RULES.longTermCareRate);
    var employment = floor10(monthlyTaxable * SALARY_RULES.employmentRate);
    var insuranceTotal = pension + health + longTermCare + employment;

    // 근로소득세 (연간 기준으로 계산)
    var annualNontaxable = monthlyNontaxable * 12;
    var grossAnnual = Math.max(0, annualSalary - annualNontaxable);
    var earnedDeduction = Math.floor(earnedIncomeDeduction(grossAnnual));
    var earnedIncome = Math.max(0, grossAnnual - earnedDeduction);
    var personalDeduction = dependents * SALARY_RULES.personalDeduction;
    var taxableIncome = Math.max(0, Math.floor(earnedIncome - personalDeduction));
    var computedTax = Math.max(0, Math.floor(basicIncomeTax(taxableIncome)));
    var creditInfo = earnedIncomeTaxCredit(computedTax, grossAnnual);
    var childCredit = childTaxCredit(children);
    var taxCreditsTotal = creditInfo.credit + childCredit;
    var annualIncomeTax = floor10(Math.max(0, computedTax - taxCreditsTotal));
    var annualLocalIncomeTax = floor10(annualIncomeTax * SALARY_RULES.localIncomeTaxRate);

    var monthlyIncomeTax = floor10(annualIncomeTax / 12);
    var monthlyLocalIncomeTax = floor10(monthlyIncomeTax * SALARY_RULES.localIncomeTaxRate);
    var monthlyTotalDeductions = insuranceTotal + monthlyIncomeTax + monthlyLocalIncomeTax;
    var monthlyNet = monthlyGross - monthlyTotalDeductions;

    var annualInsurance = insuranceTotal * 12;
    var annualTotalDeductions = annualInsurance + annualIncomeTax + annualLocalIncomeTax;
    var annualNet = annualSalary - annualTotalDeductions;
    var effectiveDeductionRate = (annualTotalDeductions / annualSalary) * 100;
    var netRatio = monthlyGross > 0 ? (monthlyNet / monthlyGross) * 100 : 0;

    return {
      ok: true,
      annualSalary: annualSalary,
      monthlyGross: monthlyGross,
      monthlyNontaxable: monthlyNontaxable,
      monthlyTaxable: monthlyTaxable,
      dependents: dependents,
      children: children,
      pensionBase: pensionBase,
      pensionCapped: monthlyTaxable > SALARY_RULES.pensionCap,
      pension: pension,
      health: health,
      longTermCare: longTermCare,
      employment: employment,
      insuranceTotal: insuranceTotal,
      grossAnnual: grossAnnual,
      earnedIncomeDeduction: earnedDeduction,
      earnedIncome: earnedIncome,
      personalDeduction: personalDeduction,
      taxableIncome: taxableIncome,
      computedTax: computedTax,
      earnedIncomeTaxCredit: creditInfo.credit,
      earnedIncomeTaxCreditRaw: creditInfo.raw,
      earnedIncomeTaxCreditCap: creditInfo.cap,
      childTaxCredit: childCredit,
      taxCreditsTotal: taxCreditsTotal,
      annualIncomeTax: annualIncomeTax,
      annualLocalIncomeTax: annualLocalIncomeTax,
      monthlyIncomeTax: monthlyIncomeTax,
      monthlyLocalIncomeTax: monthlyLocalIncomeTax,
      monthlyTotalDeductions: monthlyTotalDeductions,
      monthlyNet: monthlyNet,
      annualInsurance: annualInsurance,
      annualTotalDeductions: annualTotalDeductions,
      annualNet: annualNet,
      effectiveDeductionRate: effectiveDeductionRate,
      verdict: {
        level: 'good',
        title: '월 실수령액은 월 급여의 약 ' + netRatio.toFixed(1) + '%입니다',
        detail:
          '4대보험료와 근로소득세·지방소득세를 뺀 예상치입니다. 상여·수당, 연말정산 결과, 회사 급여 처리 방식에 따라 실제 금액은 달라질 수 있습니다.'
      }
    };
  }

  /* ---------------------------------------------------------------
   * 5) DSR(총부채원리금상환비율) 대출 한도
   * ------------------------------------------------------------- */

  /** 원리금균등상환 월 상환액에서 원금을 역산 */
  function inverseEqualPayment(monthlyPayment, annualRatePct, months) {
    if (!(monthlyPayment > 0) || !(months > 0)) return 0;
    var i = annualRatePct / 1200;
    if (i === 0) return monthlyPayment * months;
    return (monthlyPayment * (1 - Math.pow(1 + i, -months))) / i;
  }

  /**
   * DSR 대출 한도
   * @param {object} input
   * @param {number} input.annualIncome 연소득(원)
   * @param {number} [input.existingAnnualRepayment] 기존 대출 연 원리금 상환액(원)
   * @param {number} input.newRate 신규 대출 금리(%)
   * @param {number} input.years 대출 기간(년)
   * @param {number} input.dsrLimit DSR 한도(%) — 40(은행) 또는 50(비은행)
   * @param {number} [input.stressRate] 스트레스 금리(%p, 기본 1.5)
   */
  function dsr(input) {
    var income = toNumber(input.annualIncome);
    var existing =
      input.existingAnnualRepayment === undefined ||
      input.existingAnnualRepayment === null ||
      input.existingAnnualRepayment === ''
        ? 0
        : toNumber(input.existingAnnualRepayment);
    var rate = toNumber(input.newRate);
    var years = toNumber(input.years);
    var limitPct = toNumber(input.dsrLimit);
    var stressRate =
      input.stressRate === undefined || input.stressRate === null || input.stressRate === ''
        ? 1.5
        : toNumber(input.stressRate);

    var errors = [];
    if (!(income > 0)) errors.push('연소득을 0보다 크게 입력해 주세요.');
    if (income > 1000 * EOK) errors.push('연소득은 1,000억원 이하로 입력해 주세요.');
    if (!(existing >= 0)) errors.push('기존 대출 연 원리금 상환액은 0원 이상으로 입력해 주세요.');
    if (existing > 1000 * EOK) errors.push('기존 대출 연 원리금 상환액은 1,000억원 이하로 입력해 주세요.');
    if (!(rate >= 0) || rate > 30) errors.push('신규 대출 금리는 0~30% 사이로 입력해 주세요.');
    if (!(years >= 1) || years > 50) errors.push('대출 기간은 1~50년 사이로 입력해 주세요.');
    if (!(limitPct === 40 || limitPct === 50)) {
      errors.push('DSR 한도는 40%(은행) 또는 50%(비은행) 중에서 선택해 주세요.');
    }
    if (!(stressRate >= 0) || stressRate > 10) errors.push('스트레스 금리는 0~10%p 사이로 입력해 주세요.');
    if (errors.length) return { ok: false, errors: errors };

    var months = Math.round(years * 12);
    var totalAllowedAnnual = (income * limitPct) / 100;
    var availableAnnual = Math.max(0, totalAllowedAnnual - existing);
    var availableMonthly = availableAnnual / 12;
    var appliedRate = rate + stressRate;
    var maxPrincipalRaw = inverseEqualPayment(availableMonthly, appliedRate, months);
    var maxPrincipal = Math.floor(maxPrincipalRaw / MAN) * MAN;
    var actualMonthlyPayment = equalPayment(maxPrincipal, rate, months);
    var actualAnnualPayment = actualMonthlyPayment * 12;
    var stressMonthlyPayment = equalPayment(maxPrincipal, appliedRate, months);
    var withoutStressPrincipal = Math.floor(inverseEqualPayment(availableMonthly, rate, months) / MAN) * MAN;
    var existingDsrRatio = (existing / income) * 100;

    var verdict;
    if (availableAnnual <= 0) {
      verdict = {
        level: 'bad',
        title: '기존 대출 상환 부담으로 추가 대출 여력이 없습니다',
        detail:
          '기존 대출의 연 원리금 상환액이 연소득의 DSR 한도(' +
          limitPct +
          '%)를 이미 넘거나 같습니다. 기존 대출을 줄이거나 소득을 확인한 뒤 다시 계산하세요.'
      };
    } else if (!(maxPrincipal > 0)) {
      verdict = {
        level: 'neutral',
        title: '추가 대출 한도가 0원으로 계산됩니다',
        detail: '상환 여력이 작아 만원 단위 한도가 잡히지 않습니다. 대출 기간·금리·기존 대출 조건을 확인하세요.'
      };
    } else {
      verdict = {
        level: 'good',
        title: 'DSR ' + limitPct + '% 기준 예상 최대 한도는 약 ' + formatKoreanAmount(maxPrincipal) + '입니다',
        detail:
          '스트레스 금리 ' +
          stressRate +
          '%p를 더한 연 ' +
          Number(appliedRate.toFixed(2)) +
          '%·' +
          months +
          '개월 원리금균등상환으로 원금을 역산했습니다. 실제 한도는 LTV·담보가치·신용점수와 금융기관 심사에 따라 더 낮아질 수 있습니다.'
      };
    }

    return {
      ok: true,
      annualIncome: income,
      existingAnnualRepayment: existing,
      newRate: rate,
      years: years,
      months: months,
      dsrLimit: limitPct,
      stressRate: stressRate,
      appliedRate: appliedRate,
      totalAllowedAnnual: totalAllowedAnnual,
      availableAnnual: availableAnnual,
      availableMonthly: availableMonthly,
      maxPrincipal: maxPrincipal,
      actualMonthlyPayment: actualMonthlyPayment,
      actualAnnualPayment: actualAnnualPayment,
      stressMonthlyPayment: stressMonthlyPayment,
      withoutStressPrincipal: withoutStressPrincipal,
      existingDsrRatio: existingDsrRatio,
      remainingDsrRatio: limitPct - existingDsrRatio,
      verdict: verdict
    };
  }

  /* ---------------------------------------------------------------
   * 6) 전세 vs 월세 유불리
   * ------------------------------------------------------------- */

  /** 2026년 12월 기준 법정 전월세전환율 상한: 한국은행 기준금리 3.25% + 2%p */
  var RENT_LEGAL_CAP = 5.25;

  /**
   * 전세 vs 월세 유불리
   * @param {object} input
   * @param {number} input.jeonseDeposit 전세 보증금(원)
   * @param {number} input.cash 보유 현금(원)
   * @param {number} input.jeonseLoanRate 전세대출 금리(%)
   * @param {number} input.monthlyDeposit 월세 보증금(원)
   * @param {number} input.monthlyRent 월세(원)
   * @param {number} input.opportunityRate 예금·투자 기대수익률(%)
   */
  function rentCompare(input) {
    var jeonseDeposit = toNumber(input.jeonseDeposit);
    var cash = toNumber(input.cash);
    var jeonseRate = toNumber(input.jeonseLoanRate);
    var monthlyDeposit = toNumber(input.monthlyDeposit);
    var monthlyRent = toNumber(input.monthlyRent);
    var opportunityRate = toNumber(input.opportunityRate);

    var errors = [];
    if (!(jeonseDeposit > 0)) errors.push('전세 보증금을 0보다 크게 입력해 주세요.');
    if (jeonseDeposit > 500 * EOK) errors.push('전세 보증금은 500억원 이하로 입력해 주세요.');
    if (!(cash >= 0)) errors.push('보유 현금은 0원 이상으로 입력해 주세요.');
    if (cash > 500 * EOK) errors.push('보유 현금은 500억원 이하로 입력해 주세요.');
    if (!(jeonseRate >= 0) || jeonseRate > 30) errors.push('전세대출 금리는 0~30% 사이로 입력해 주세요.');
    if (!(monthlyDeposit >= 0)) errors.push('월세 보증금은 0원 이상으로 입력해 주세요.');
    if (monthlyDeposit > 500 * EOK) errors.push('월세 보증금은 500억원 이하로 입력해 주세요.');
    if (!(monthlyRent > 0)) errors.push('월세를 0보다 크게 입력해 주세요.');
    if (monthlyRent > 100 * EOK) errors.push('월세는 100억원 이하로 입력해 주세요.');
    if (!(opportunityRate >= 0) || opportunityRate > 30) {
      errors.push('예금·투자 기대수익률은 0~30% 사이로 입력해 주세요.');
    }
    if (errors.length) return { ok: false, errors: errors };

    var jeonseOwnCash = Math.min(cash, jeonseDeposit);
    var jeonseLoan = Math.max(0, jeonseDeposit - cash);
    var jeonseLoanInterest = (jeonseLoan * jeonseRate) / 100 / 12;
    var jeonseOpportunity = (jeonseOwnCash * opportunityRate) / 100 / 12;
    var jeonseMonthlyCost = jeonseLoanInterest + jeonseOpportunity;

    var wolseOwnCash = Math.min(cash, monthlyDeposit);
    var wolseLoan = Math.max(0, monthlyDeposit - cash);
    var wolseLoanInterest = (wolseLoan * jeonseRate) / 100 / 12;
    var wolseOpportunity = (wolseOwnCash * opportunityRate) / 100 / 12;
    var wolseMonthlyCost = monthlyRent + wolseLoanInterest + wolseOpportunity;

    var monthlyDifference = wolseMonthlyCost - jeonseMonthlyCost; // >0 이면 전세 유리
    var annualDifference = monthlyDifference * 12;
    var conversionRate = null;
    if (jeonseDeposit > monthlyDeposit) {
      conversionRate = ((monthlyRent * 12) / (jeonseDeposit - monthlyDeposit)) * 100;
    }
    var conversionRateOverCap = conversionRate !== null && conversionRate > RENT_LEGAL_CAP;

    var verdict;
    if (Math.abs(monthlyDifference) < 10000) {
      verdict = {
        level: 'neutral',
        title: '전세와 월세의 월 주거비가 비슷합니다',
        detail:
          '차이가 월 1만원 미만이라 어느 쪽이 유리하다고 보기 어렵습니다. 보증금 회수 위험, 중개수수료, 이사 비용과 거주 기간을 함께 보고 결정하세요.'
      };
    } else if (monthlyDifference > 0) {
      verdict = {
        level: 'good',
        title: '전세가 월 ' + formatKoreanAmount(monthlyDifference) + ' 유리합니다',
        detail:
          '전세의 월 주거비(대출 이자 + 현금 기회비용)가 월세의 월 주거비(월세 + 보증금 대출 이자 + 기회비용)보다 적습니다. 연간 차이는 약 ' +
          formatKoreanAmount(annualDifference) +
          '입니다.'
      };
    } else {
      verdict = {
        level: 'good',
        title: '월세가 월 ' + formatKoreanAmount(-monthlyDifference) + ' 유리합니다',
        detail:
          '월세의 월 주거비(월세 + 보증금 대출 이자 + 기회비용)가 전세의 월 주거비(대출 이자 + 현금 기회비용)보다 적습니다. 연간 차이는 약 ' +
          formatKoreanAmount(-annualDifference) +
          '입니다.'
      };
    }

    return {
      ok: true,
      jeonseDeposit: jeonseDeposit,
      cash: cash,
      jeonseLoanRate: jeonseRate,
      monthlyDeposit: monthlyDeposit,
      monthlyRent: monthlyRent,
      opportunityRate: opportunityRate,
      jeonseOwnCash: jeonseOwnCash,
      jeonseLoan: jeonseLoan,
      jeonseLoanInterest: jeonseLoanInterest,
      jeonseOpportunity: jeonseOpportunity,
      jeonseMonthlyCost: jeonseMonthlyCost,
      jeonseAnnualCost: jeonseMonthlyCost * 12,
      wolseOwnCash: wolseOwnCash,
      wolseLoan: wolseLoan,
      wolseLoanInterest: wolseLoanInterest,
      wolseOpportunity: wolseOpportunity,
      wolseMonthlyCost: wolseMonthlyCost,
      wolseAnnualCost: wolseMonthlyCost * 12,
      monthlyDifference: monthlyDifference,
      annualDifference: annualDifference,
      conversionRate: conversionRate,
      legalCap: RENT_LEGAL_CAP,
      conversionRateOverCap: conversionRateOverCap,
      verdict: verdict
    };
  }

  /* ---------------------------------------------------------------
   * 7) 퇴직금 (법정퇴직금 + 퇴직소득세 개략 추정)
   * -------------------------------------------------------------
   * 근로자퇴직급여 보장법 제8조(퇴직금 지급)·제4조(적용 범위),
   * 같은 법 시행령 제5조(평균임금 산정), 근로기준법 제2조 제1항 제6호(평균임금),
   * 소득세법 제48조(퇴직소득공제)·제55조 제2항(퇴직소득 기본세율)을 그대로 옮겼습니다.
   * 연간 상여금·연차수당은 법령이 정한 3개월분(연 3/12)으로 환산해 반영합니다.
   */

  var SEVERANCE_RULES = {
    minServiceDays: 365, // 계속근로기간 1년 이상이어야 법정 퇴직금 발생
    monthlyDays: 30, // 1일 평균임금 × 30일분
    bonusShare: 3 / 12, // 연간 상여금의 3/12
    leaveShare: 3 / 12, // 연간 미사용 연차수당의 3/12
    defaultPayDays: 91, // 퇴사일을 알 수 없을 때 쓰는 최근 3개월 일수
    localIncomeTaxRate: 0.1, // 지방소득세 = 퇴직소득세 × 10%
    maxServiceDays: 365 * 50,
    maxPay: 100 * EOK
  };

  var DATE_PATTERN = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/;
  var DAY_MS = 86400000;

  /** 'YYYY-MM-DD' · 'YYYY.MM.DD' · 'YYYY/MM/DD' → UTC 기준 날짜 객체 (없으면 null) */
  function parseDate(value) {
    if (value instanceof Date) {
      if (isNaN(value.getTime())) return null;
      return { year: value.getFullYear(), month: value.getMonth() + 1, day: value.getDate(), ms: Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()) };
    }
    if (value === null || value === undefined) return null;
    var match = DATE_PATTERN.exec(String(value).trim());
    if (!match) return null;
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var ms = Date.UTC(year, month - 1, day);
    var date = new Date(ms);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return { year: year, month: month, day: day, ms: ms };
  }

  /** 말일을 넘기지 않도록 월을 더한다 (2026-12-31 − 3개월 = 2026-09-30) */
  function shiftMonths(target, months) {
    var total = target.year * 12 + (target.month - 1) + months;
    var year = Math.floor(total / 12);
    var month = (total % 12 + 12) % 12;
    var lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    var day = Math.min(target.day, lastDay);
    return { year: year, month: month + 1, day: day, ms: Date.UTC(year, month, day) };
  }

  /** 근속연수공제 (소득세법 제48조 제1항 제2호) */
  function serviceYearDeduction(years) {
    if (!(years > 0)) return 0;
    if (years <= 5) return 1000000 * years;
    if (years <= 10) return 5000000 + 2000000 * (years - 5);
    if (years <= 20) return 15000000 + 2500000 * (years - 10);
    return 40000000 + 3000000 * (years - 20);
  }

  /** 환산급여공제 (소득세법 제48조 제1항 제3호) */
  function conversionWageDeduction(wage) {
    if (!(wage > 0)) return 0;
    if (wage <= 8000000) return wage;
    if (wage <= 70000000) return 8000000 + (wage - 8000000) * 0.6;
    if (wage <= 100000000) return 45200000 + (wage - 70000000) * 0.55;
    if (wage <= 300000000) return 61700000 + (wage - 100000000) * 0.45;
    return 151700000 + (wage - 300000000) * 0.35;
  }

  /**
   * 퇴직금 계산
   * @param {object} input
   * @param {string} input.hireDate 입사일 (YYYY-MM-DD)
   * @param {string} input.resignDate 퇴사일 (YYYY-MM-DD)
   * @param {'monthly'|'total'} [input.payMode] 월급 입력('monthly') 또는 3개월 합계 입력('total', 기본)
   * @param {number} input.payAmount 월급여 또는 최근 3개월 급여 합계(원, 세전)
   * @param {number} [input.annualBonus] 연간 상여금 총액(원, 기본 0)
   * @param {number} [input.annualLeaveAllowance] 연간 미사용 연차수당(원, 기본 0)
   * @param {number} [input.payDays] 최근 3개월 총 일수 (기본: 퇴사일 기준 실제 3개월 일수)
   */
  function severance(input) {
    var hire = parseDate(input.hireDate);
    var resign = parseDate(input.resignDate);
    var payMode = input.payMode === 'monthly' ? 'monthly' : 'total';
    var payAmount = toNumber(input.payAmount);
    var bonusInput = input.annualBonus === undefined || input.annualBonus === null || input.annualBonus === '' ? 0 : toNumber(input.annualBonus);
    var leaveInput =
      input.annualLeaveAllowance === undefined || input.annualLeaveAllowance === null || input.annualLeaveAllowance === ''
        ? 0
        : toNumber(input.annualLeaveAllowance);
    var payDaysInput =
      input.payDays === undefined || input.payDays === null || input.payDays === '' ? NaN : Math.round(toNumber(input.payDays));

    var errors = [];
    if (!hire) errors.push('입사일을 YYYY-MM-DD 형식으로 입력해 주세요.');
    if (!resign) errors.push('퇴사일을 YYYY-MM-DD 형식으로 입력해 주세요.');
    if (!(payAmount > 0)) errors.push('최근 3개월 급여(또는 월급여)를 0보다 크게 입력해 주세요.');
    if (payAmount > SEVERANCE_RULES.maxPay) errors.push('급여는 100억원 이하로 입력해 주세요.');
    if (!(bonusInput >= 0)) errors.push('연간 상여금은 0원 이상으로 입력해 주세요.');
    if (bonusInput > SEVERANCE_RULES.maxPay) errors.push('연간 상여금은 100억원 이하로 입력해 주세요.');
    if (!(leaveInput >= 0)) errors.push('연간 미사용 연차수당은 0원 이상으로 입력해 주세요.');
    if (leaveInput > SEVERANCE_RULES.maxPay) errors.push('연간 미사용 연차수당은 100억원 이하로 입력해 주세요.');
    if (hire && resign && resign.ms < hire.ms) errors.push('퇴사일은 입사일보다 뒤여야 합니다.');
    if (hire && resign && (resign.ms - hire.ms) / DAY_MS > SEVERANCE_RULES.maxServiceDays) {
      errors.push('재직기간은 50년 이하로 입력해 주세요.');
    }
    if (errors.length) return { ok: false, errors: errors };

    // 재직일수: 입사일부터 퇴사일까지(퇴사일 당일은 재직일수에 포함하지 않음)
    var workDays = Math.round((resign.ms - hire.ms) / DAY_MS);
    var eligible = workDays >= SEVERANCE_RULES.minServiceDays;

    // 최근 3개월 일수: 퇴사일 직전 3개월(예: 2026-12-31 퇴사 → 2026-10-01 ~ 12-31, 92일)
    var threeMonthsAgo = shiftMonths(resign, -3);
    var autoPayDays = Math.round((resign.ms - threeMonthsAgo.ms) / DAY_MS);
    var payDays = payDaysInput >= 28 && payDaysInput <= 184 ? payDaysInput : autoPayDays || SEVERANCE_RULES.defaultPayDays;

    var monthlyPay = payMode === 'monthly' ? payAmount : payAmount / 3;
    var threeMonthPay = payMode === 'monthly' ? payAmount * 3 : payAmount;
    var bonusShare = bonusInput * SEVERANCE_RULES.bonusShare;
    var leaveShare = leaveInput * SEVERANCE_RULES.leaveShare;
    var averageWageTotal = threeMonthPay + bonusShare + leaveShare;
    var averageDailyWage = averageWageTotal / payDays;
    // 1년 미만이면 법정 퇴직금은 0원입니다(평균임금은 참고값으로 남깁니다)
    var severancePay = eligible ? Math.round(averageDailyWage * SEVERANCE_RULES.monthlyDays * (workDays / 365)) : 0;

    var workYears = workDays / 365;
    var taxYears = Math.round(Math.max(workYears, 1) * 10000) / 10000; // 2024년 이후 퇴직분: 재직일수 ÷ 365, 1년 미만은 1년

    var serviceDeduction = 0;
    var convertedWage = 0;
    var convertedDeduction = 0;
    var taxBase = 0;
    var convertedTax = 0;
    var incomeTax = 0;
    var localIncomeTax = 0;

    if (eligible && severancePay > 0) {
      serviceDeduction = Math.round(Math.min(serviceYearDeduction(taxYears), severancePay));
      var afterService = Math.max(0, severancePay - serviceDeduction);
      convertedWage = Math.round((afterService * 12) / taxYears);
      convertedDeduction = Math.round(Math.min(conversionWageDeduction(convertedWage), convertedWage));
      taxBase = Math.max(0, Math.floor(convertedWage - convertedDeduction));
      convertedTax = basicIncomeTax(taxBase);
      incomeTax = floor10((convertedTax * taxYears) / 12);
      localIncomeTax = floor10(incomeTax * SEVERANCE_RULES.localIncomeTaxRate);
    }

    var totalTax = incomeTax + localIncomeTax;
    var netSeverance = Math.max(0, severancePay - totalTax);
    var effectiveTaxRate = severancePay > 0 ? (totalTax / severancePay) * 100 : 0;

    var reasons = [];
    if (!eligible) {
      reasons.push(
        '계속근로기간이 ' + workDays + '일(약 ' + workYears.toFixed(1) + '년)로 1년 미만입니다. 근로자퇴직급여 보장법 제4조에 따라 법정 퇴직금 지급 대상이 아닙니다.'
      );
      reasons.push('취업규칙이나 근로계약에서 정한 사내 퇴직금, 퇴직연금(DB·DC) 부담금은 별도로 확인해 보세요.');
    }

    var verdict;
    if (!eligible) {
      verdict = {
        level: 'bad',
        title: '법정 퇴직금이 발생하지 않습니다 (계속근로 1년 미만)',
        detail: reasons.join(' ')
      };
    } else {
      verdict = {
        level: 'good',
        title: '법정 퇴직금은 세전 ' + formatKoreanAmount(severancePay) + '입니다',
        detail:
          '재직 ' +
          workDays +
          '일(약 ' +
          workYears.toFixed(1) +
          '년) · 1일 평균임금 ' +
          formatKoreanAmount(Math.round(averageDailyWage)) +
          ' 기준입니다. 퇴직소득세·지방소득세를 빼면 약 ' +
          formatKoreanAmount(netSeverance) +
          '을 받습니다.'
      };
    }

    return {
      ok: true,
      eligible: eligible,
      reasons: reasons,
      hireDate: input.hireDate,
      resignDate: input.resignDate,
      workDays: workDays,
      workYears: workYears,
      minServiceDays: SEVERANCE_RULES.minServiceDays,
      payMode: payMode,
      monthlyPay: monthlyPay,
      threeMonthPay: threeMonthPay,
      payDays: payDays,
      autoPayDays: autoPayDays,
      annualBonus: bonusInput,
      bonusShare: bonusShare,
      annualLeaveAllowance: leaveInput,
      leaveShare: leaveShare,
      averageWageTotal: averageWageTotal,
      averageDailyWage: averageDailyWage,
      severancePay: severancePay,
      taxYears: taxYears,
      serviceDeduction: serviceDeduction,
      convertedWage: convertedWage,
      convertedDeduction: convertedDeduction,
      taxBase: taxBase,
      convertedTax: convertedTax,
      incomeTax: incomeTax,
      localIncomeTax: localIncomeTax,
      totalTax: totalTax,
      netSeverance: netSeverance,
      effectiveTaxRate: effectiveTaxRate,
      irpTaxDeferred: eligible ? totalTax : 0,
      verdict: verdict
    };
  }

  /* ---------------------------------------------------------------
   * 내보내기
   * ------------------------------------------------------------- */

  var API = {
    MAN: MAN,
    EOK: EOK,
    toNumber: toNumber,
    floor10: floor10,
    round4: round4,
    equalPayment: equalPayment,
    refinance: refinance,
    eitc: eitc,
    eitcRaw: eitcRaw,
    EITC_RULES: EITC_RULES,
    standardRate: standardRate,
    acquisitionTax: acquisitionTax,
    SALARY_RULES: SALARY_RULES,
    formatKoreanAmount: formatKoreanAmount,
    earnedIncomeDeduction: earnedIncomeDeduction,
    basicIncomeTax: basicIncomeTax,
    earnedIncomeTaxCredit: earnedIncomeTaxCredit,
    childTaxCredit: childTaxCredit,
    salary: salary,
    inverseEqualPayment: inverseEqualPayment,
    dsr: dsr,
    RENT_LEGAL_CAP: RENT_LEGAL_CAP,
    rentCompare: rentCompare,
    rent: rentCompare,
    SEVERANCE_RULES: SEVERANCE_RULES,
    parseDate: parseDate,
    shiftMonths: shiftMonths,
    serviceYearDeduction: serviceYearDeduction,
    conversionWageDeduction: conversionWageDeduction,
    severance: severance,
    severancePay: severance
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (root) {
    root.MoneyCalc = API;
  }
})(typeof window !== 'undefined' ? window : this);
