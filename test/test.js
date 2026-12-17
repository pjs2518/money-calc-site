/**
 * 계산 엔진 테스트 (Node.js)
 * 실행: node test/test.js
 */
'use strict';

const assert = require('assert');
const calc = require('../calc.js');

let pass = 0;
let fail = 0;
const failures = [];

function test(name, fn) {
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

function close(actual, expected, tolerance, label) {
  const diff = Math.abs(actual - expected);
  assert.ok(
    diff <= tolerance,
    (label || '') + ' 기대값 ' + expected + ', 실제값 ' + actual + ' (차이 ' + diff + ')'
  );
}

console.log('\n[1] 원리금균등상환 기본 공식');
test('월 상환액: 3억 / 4.5% / 300개월', () => {
  const pay = calc.equalPayment(300000000, 4.5, 300);
  close(pay, 1667497, 5, 'monthly');
});
test('월 상환액: 3억 / 0% / 120개월 = 원금 균등', () => {
  assert.strictEqual(Math.round(calc.equalPayment(300000000, 0, 120)), 2500000);
});
test('월 상환액: 1억 / 3.5% / 360개월', () => {
  const pay = calc.equalPayment(100000000, 3.5, 360);
  close(pay, 449049, 5, 'monthly');
});

console.log('\n[2] 대환 손익 계산');
const loanBase = {
  principal: 300000000,
  currentRate: 4.5,
  newRate: 3.5,
  months: 300,
  penaltyRate: 1.3,
  elapsedMonths: 0
};
test('기본 시나리오: 이자 절감·수수료·손익분기 계산', () => {
  const r = calc.refinance(loanBase);
  assert.strictEqual(r.ok, true);
  // 1.3% 요율, 경과 0개월 → 수수료 3,900,000원
  assert.strictEqual(r.penalty, 3900000);
  close(r.effectivePenaltyRate, 1.3, 1e-9);
  close(r.monthlySaving, 165626, 100, 'monthlySaving');
  // 이자 절감 = 월 절감 × 잔여 개월
  assert.strictEqual(r.interestSaved, r.monthlySaving * 300);
  assert.strictEqual(r.breakEvenMonths, Math.ceil(3900000 / r.monthlySaving));
  assert.strictEqual(r.netBenefit, r.interestSaved - r.penalty);
  assert.strictEqual(r.verdict.level, 'good');
  assert.ok(r.paybackWithinTerm);
});
test('경과 기간에 따른 수수료 슬라이딩 (24/36)', () => {
  const r = calc.refinance(Object.assign({}, loanBase, { elapsedMonths: 24 }));
  close(r.effectivePenaltyRate, 1.3 * (12 / 36), 1e-9);
  assert.strictEqual(r.penalty, 1300000);
});
test('3년(36개월) 경과 → 수수료 0원', () => {
  const r = calc.refinance(Object.assign({}, loanBase, { elapsedMonths: 36 }));
  assert.strictEqual(r.penalty, 0);
  assert.strictEqual(r.breakEvenMonths, 0);
  assert.strictEqual(r.verdict.level, 'good');
});
test('신규 금리가 더 높으면 손해 판정', () => {
  const r = calc.refinance(Object.assign({}, loanBase, { newRate: 4.8 }));
  assert.strictEqual(r.monthlySaving <= 0, true);
  assert.strictEqual(r.verdict.level, 'bad');
});
test('수수료가 커서 남은 기간 내 회수 불가 → 손해 판정', () => {
  const r = calc.refinance({
    principal: 100000000,
    currentRate: 4.0,
    newRate: 3.9,
    months: 12,
    penaltyRate: 1.3,
    elapsedMonths: 0
  });
  assert.strictEqual(r.verdict.level, 'bad');
  assert.strictEqual(r.paybackWithinTerm, false);
});
test('잘못된 입력은 오류로 반환', () => {
  const r = calc.refinance({ principal: 0, currentRate: 4, newRate: 3, months: 0, penaltyRate: 1 });
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.length >= 2);
});
test('쉼표·원 단위 문자열 입력 허용', () => {
  const r = calc.refinance({ principal: '300,000,000원', currentRate: '4.5', newRate: '3.5', months: '300', penaltyRate: '1.3', elapsedMonths: '0' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.penalty, 3900000);
});

console.log('\n[3] 근로장려금 자격·금액 (2026년 귀속 기준)');
test('단독 300만원 → 점증구간 1,237,500원', () => {
  const r = calc.eitc({ type: 'single', income: 3000000, assets: 0 });
  assert.strictEqual(r.eligible, true);
  assert.strictEqual(r.section, 'phase-in');
  assert.strictEqual(r.finalAmount, 1237500);
});
test('단독 600만원 → 평탄구간 최대 1,650,000원', () => {
  const r = calc.eitc({ type: 'single', income: 6000000, assets: 0 });
  assert.strictEqual(r.section, 'flat');
  assert.strictEqual(r.finalAmount, 1650000);
});
test('단독 1,200만원 → 점감구간 1,269,231원', () => {
  const r = calc.eitc({ type: 'single', income: 12000000, assets: 0 });
  assert.strictEqual(r.section, 'phase-out');
  close(r.finalAmount, 1269231, 10, 'eitc');
});
test('홑벌이 2,200만원 → 1,583,333원', () => {
  const r = calc.eitc({ type: 'singleWorker', income: 22000000, assets: 0 });
  close(r.finalAmount, 1583333, 10, 'eitc');
});
test('맞벌이 1,800만원 → 3,177,778원', () => {
  const r = calc.eitc({ type: 'dualWorker', income: 18000000, assets: 0 });
  close(r.finalAmount, 3177780, 20, 'eitc');
});
test('맞벌이 4,000만원 → 489,000원 수준', () => {
  const r = calc.eitc({ type: 'dualWorker', income: 40000000, assets: 0 });
  close(r.finalAmount, 488889, 10, 'eitc');
});
test('단독 2,200만원 → 자격 없음', () => {
  const r = calc.eitc({ type: 'single', income: 22000000, assets: 0 });
  assert.strictEqual(r.eligible, false);
  assert.strictEqual(r.finalAmount, 0);
});
test('소득 0원 → 자격 없음', () => {
  const r = calc.eitc({ type: 'single', income: 0, assets: 0 });
  assert.strictEqual(r.eligible, false);
});
test('재산 1억 8,000만원 → 50% 감액', () => {
  const full = calc.eitc({ type: 'single', income: 6000000, assets: 0 });
  const cut = calc.eitc({ type: 'single', income: 6000000, assets: 180000000 });
  assert.strictEqual(cut.assetReduced, true);
  assert.strictEqual(cut.finalAmount, Math.floor((full.finalAmount * 0.5) / 10) * 10);
});
test('재산 2억 5,000만원 → 지급 대상 아님', () => {
  const r = calc.eitc({ type: 'dualWorker', income: 10000000, assets: 250000000 });
  assert.strictEqual(r.eligible, false);
  assert.strictEqual(r.finalAmount, 0);
  assert.ok(r.reasons.length >= 1);
});
test('기한 후 신청 → 5% 감액', () => {
  const normal = calc.eitc({ type: 'singleWorker', income: 9000000, assets: 0 });
  const late = calc.eitc({ type: 'singleWorker', income: 9000000, assets: 0, lateFiling: true });
  assert.strictEqual(late.finalAmount, Math.floor((normal.finalAmount * 0.95) / 10) * 10);
});
test('점감구간 소액(단독 2,180만원) → 최소 3만원 보정', () => {
  const r = calc.eitc({ type: 'single', income: 21800000, assets: 0 });
  assert.strictEqual(r.floorApplied, 'min-30000');
  assert.strictEqual(r.finalAmount, 30000);
});
test('산정액 1만 5,000원 미만 → 0원', () => {
  const r = calc.eitc({ type: 'single', income: 21990000, assets: 0 });
  assert.strictEqual(r.finalAmount, 0);
});
test('점증구간 소액(단독 20만원) → 최소 10만원 보정', () => {
  const r = calc.eitc({ type: 'single', income: 200000, assets: 0 });
  assert.strictEqual(r.floorApplied, 'min-100000');
  assert.strictEqual(r.finalAmount, 100000);
});
test('가구 유형 미선택 → 오류', () => {
  const r = calc.eitc({ type: 'unknown', income: 1000000, assets: 0 });
  assert.strictEqual(r.ok, false);
});

console.log('\n[4] 취득세 (2026년 지방세법)');
test('표준세율: 6억 1%, 7억 1.67%, 8억 2.33%, 9억 3%, 12억 3%', () => {
  assert.strictEqual(calc.standardRate(600000000), 0.01);
  assert.strictEqual(calc.standardRate(700000000), 0.0167);
  assert.strictEqual(calc.standardRate(800000000), 0.0233);
  assert.strictEqual(calc.standardRate(900000000), 0.03);
  assert.strictEqual(calc.standardRate(1200000000), 0.03);
  assert.strictEqual(calc.standardRate(650000000), 0.0133);
  assert.strictEqual(calc.standardRate(850000000), 0.0267);
});
test('6억 / 1주택 / 85㎡ 이하 → 총 660만원 (1.1%)', () => {
  const r = calc.acquisitionTax({ price: 600000000, houses: 1, regulated: true, areaOver85: false });
  assert.strictEqual(r.acquisition, 6000000);
  assert.strictEqual(r.education, 600000);
  assert.strictEqual(r.rural, 0);
  assert.strictEqual(r.total, 6600000);
});
test('6억 / 1주택 / 85㎡ 초과 → 총 780만원 (1.3%)', () => {
  const r = calc.acquisitionTax({ price: 600000000, houses: 1, regulated: false, areaOver85: true });
  assert.strictEqual(r.rural, 1200000);
  assert.strictEqual(r.total, 7800000);
});
test('8억 / 1주택 / 85㎡ 초과 → 취득세 1,864만원, 총 2,210만 4,000원', () => {
  const r = calc.acquisitionTax({ price: 800000000, houses: 1, regulated: true, areaOver85: true });
  assert.strictEqual(r.acquisition, 18640000);
  assert.strictEqual(r.education, 1864000);
  assert.strictEqual(r.rural, 1600000);
  assert.strictEqual(r.total, 22104000);
});
test('7억 / 1주택 / 85㎡ 이하 → 취득세 1,169만원', () => {
  const r = calc.acquisitionTax({ price: 700000000, houses: 1, regulated: false, areaOver85: false });
  assert.strictEqual(r.acquisition, 11690000);
  assert.strictEqual(r.total, 12859000);
});
test('8억 / 조정대상지역 2주택 → 8% 중과, 총 9.0%', () => {
  const r = calc.acquisitionTax({ price: 800000000, houses: 2, regulated: true, areaOver85: true });
  assert.strictEqual(r.heavy, true);
  assert.strictEqual(r.acquisition, 64000000);
  assert.strictEqual(r.education, 3200000);
  assert.strictEqual(r.rural, 4800000);
  assert.strictEqual(r.total, 72000000);
});
test('8억 / 비조정 2주택 → 표준세율 적용', () => {
  const r = calc.acquisitionTax({ price: 800000000, houses: 2, regulated: false, areaOver85: false });
  assert.strictEqual(r.heavy, false);
  assert.strictEqual(r.acquisition, 18640000);
});
test('8억 / 조정 2주택 + 일시적 2주택 → 표준세율', () => {
  const r = calc.acquisitionTax({ price: 800000000, houses: 2, regulated: true, areaOver85: false, temporarySecond: true });
  assert.strictEqual(r.heavy, false);
  assert.strictEqual(r.acquisition, 18640000);
});
test('10억 / 비조정 3주택 → 8%, 85㎡ 초과 농특세 0.6%', () => {
  const r = calc.acquisitionTax({ price: 1000000000, houses: 3, regulated: false, areaOver85: true });
  assert.strictEqual(r.acquisition, 80000000);
  assert.strictEqual(r.education, 4000000);
  assert.strictEqual(r.rural, 6000000);
  assert.strictEqual(r.total, 90000000);
});
test('10억 / 조정 3주택 → 12%, 농특세 1.0%', () => {
  const r = calc.acquisitionTax({ price: 1000000000, houses: 3, regulated: true, areaOver85: true });
  assert.strictEqual(r.acquisition, 120000000);
  assert.strictEqual(r.education, 4000000);
  assert.strictEqual(r.rural, 10000000);
  assert.strictEqual(r.total, 134000000);
});
test('5억 / 4주택 이상 → 12% 중과', () => {
  const r = calc.acquisitionTax({ price: 500000000, houses: 4, regulated: false, areaOver85: false });
  assert.strictEqual(r.rate, 0.12);
  assert.strictEqual(r.acquisition, 60000000);
});
test('잘못된 입력 → 오류', () => {
  const r = calc.acquisitionTax({ price: -1, houses: 0, regulated: false, areaOver85: false });
  assert.strictEqual(r.ok, false);
});

console.log('\n[5] 월급 실수령액 (2026년 기준)');
test('근로소득공제 구간별 공제액 (소득세법 제47조)', () => {
  assert.strictEqual(calc.earnedIncomeDeduction(5000000), 3500000);
  assert.strictEqual(calc.earnedIncomeDeduction(15000000), 7500000);
  assert.strictEqual(calc.earnedIncomeDeduction(45000000), 12000000);
  assert.strictEqual(calc.earnedIncomeDeduction(100000000), 14750000);
  assert.strictEqual(calc.earnedIncomeDeduction(200000000), 16750000);
  assert.strictEqual(calc.earnedIncomeDeduction(500000000), 20000000);
});
test('기본세율 누진공제 (6~45%)', () => {
  assert.strictEqual(calc.basicIncomeTax(14000000), 840000);
  assert.strictEqual(calc.basicIncomeTax(50000000), 6240000);
  assert.strictEqual(calc.basicIncomeTax(88000000), 15360000);
  assert.strictEqual(calc.basicIncomeTax(150000000), 37060000);
});
test('근로소득세액공제: 산출세액 130만원 이하 55%, 한도 74만원', () => {
  const low = calc.earnedIncomeTaxCredit(1000000, 20000000);
  assert.strictEqual(low.credit, 550000);
  assert.strictEqual(low.cap, 740000);
  const high = calc.earnedIncomeTaxCredit(5000000, 100000000);
  assert.strictEqual(high.cap, 500000);
  assert.strictEqual(high.credit, 500000);
});
test('자녀세액공제: 1명 25만·2명 55만·3명 95만·4명 135만', () => {
  assert.strictEqual(calc.childTaxCredit(0), 0);
  assert.strictEqual(calc.childTaxCredit(1), 250000);
  assert.strictEqual(calc.childTaxCredit(2), 550000);
  assert.strictEqual(calc.childTaxCredit(3), 950000);
  assert.strictEqual(calc.childTaxCredit(4), 1350000);
});
test('연봉 5,000만원 · 비과세 20만원 · 본인 1명 기준 실수령액', () => {
  const r = calc.salary({ annualSalary: 50000000, monthlyNontaxable: 200000, dependents: 1, children: 0 });
  assert.strictEqual(r.ok, true);
  close(r.monthlyGross, 4166666.6667, 0.01, 'monthlyGross');
  close(r.monthlyTaxable, 3966666.6667, 0.01, 'monthlyTaxable');
  assert.strictEqual(r.pension, 178470);
  assert.strictEqual(r.health, 140610);
  assert.strictEqual(r.longTermCare, 18200);
  assert.strictEqual(r.employment, 35690);
  assert.strictEqual(r.insuranceTotal, 372970);
  assert.strictEqual(r.taxableIncome, 33970000);
  assert.strictEqual(r.computedTax, 3835500);
  assert.strictEqual(r.earnedIncomeTaxCredit, 660000);
  assert.strictEqual(r.annualIncomeTax, 3175500);
  assert.strictEqual(r.monthlyIncomeTax, 264620);
  assert.strictEqual(r.monthlyLocalIncomeTax, 26460);
  assert.strictEqual(r.monthlyTotalDeductions, 664050);
  close(r.monthlyNet, 3502616.6667, 0.01, 'monthlyNet');
  assert.strictEqual(r.annualNet, 42031310);
});
test('국민연금 기준소득월액 상한 659만원 적용', () => {
  const r = calc.salary({ annualSalary: 150000000, monthlyNontaxable: 0, dependents: 1, children: 0 });
  assert.strictEqual(r.pensionBase, 6590000);
  assert.strictEqual(r.pension, 296550);
  assert.strictEqual(r.pensionCapped, true);
});
test('국민연금 기준소득월액 하한 41만원 적용', () => {
  const r = calc.salary({ annualSalary: 4800000, monthlyNontaxable: 0, dependents: 1, children: 0 });
  assert.strictEqual(r.pensionBase, 410000);
  assert.strictEqual(r.pension, 18450);
});
test('부양가족 4명 · 8~20세 자녀 2명 → 자녀세액공제 55만원 반영', () => {
  const r = calc.salary({ annualSalary: 50000000, monthlyNontaxable: 200000, dependents: 4, children: 2 });
  assert.strictEqual(r.childTaxCredit, 550000);
  assert.strictEqual(r.annualIncomeTax, 1950500);
  assert.strictEqual(r.monthlyIncomeTax, 162540);
  close(r.monthlyNet, 3614906.6667, 0.01, 'monthlyNet');
});
test('비과세액을 늘리면 과세 급여와 공제가 줄어든다', () => {
  const a = calc.salary({ annualSalary: 50000000, monthlyNontaxable: 0, dependents: 1, children: 0 });
  const b = calc.salary({ annualSalary: 50000000, monthlyNontaxable: 200000, dependents: 1, children: 0 });
  assert.ok(b.monthlyNet > a.monthlyNet);
  assert.ok(b.monthlyIncomeTax < a.monthlyIncomeTax);
});
test('잘못된 급여 입력 → 오류', () => {
  const r1 = calc.salary({ annualSalary: 0, monthlyNontaxable: 0, dependents: 1, children: 0 });
  assert.strictEqual(r1.ok, false);
  const r2 = calc.salary({ annualSalary: 12000000, monthlyNontaxable: 1200000, dependents: 1, children: 0 });
  assert.strictEqual(r2.ok, false);
  const r3 = calc.salary({ annualSalary: 50000000, monthlyNontaxable: 200000, dependents: 1, children: 1 });
  assert.strictEqual(r3.ok, false);
});

console.log('\n[6] DSR 대출 한도 (스트레스 금리 포함)');
test('원리금균등상환 공식의 역함수', () => {
  const pay = calc.equalPayment(100000000, 4.5, 360);
  close(calc.inverseEqualPayment(pay, 4.5, 360), 100000000, 1, 'principal');
  assert.strictEqual(calc.inverseEqualPayment(1000000, 0, 120), 120000000);
});
test('연소득 6,000만·40%·4.5%·30년·스트레스 1.5%p → 3억 3,358만원', () => {
  const r = calc.dsr({ annualIncome: 60000000, existingAnnualRepayment: 0, newRate: 4.5, years: 30, dsrLimit: 40, stressRate: 1.5 });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.totalAllowedAnnual, 24000000);
  assert.strictEqual(r.availableAnnual, 24000000);
  assert.strictEqual(r.availableMonthly, 2000000);
  close(r.appliedRate, 6.0, 1e-9, 'appliedRate');
  assert.strictEqual(r.maxPrincipal, 333580000);
  close(r.actualMonthlyPayment, 1690200.86, 1, 'actualMonthlyPayment');
  assert.strictEqual(r.withoutStressPrincipal, 394720000);
  assert.strictEqual(r.verdict.level, 'good');
});
test('DSR 한도 50% → 한도 확대 (4억 1,697만원)', () => {
  const r = calc.dsr({ annualIncome: 60000000, existingAnnualRepayment: 0, newRate: 4.5, years: 30, dsrLimit: 50, stressRate: 1.5 });
  assert.strictEqual(r.maxPrincipal, 416970000);
  assert.strictEqual(r.availableAnnual, 30000000);
});
test('기존 대출 연 원리금 1,200만원 → 여력 절반, 한도 1억 6,679만원', () => {
  const r = calc.dsr({ annualIncome: 60000000, existingAnnualRepayment: 12000000, newRate: 4.5, years: 30, dsrLimit: 40, stressRate: 1.5 });
  assert.strictEqual(r.availableAnnual, 12000000);
  assert.strictEqual(r.maxPrincipal, 166790000);
  close(r.existingDsrRatio, 20, 1e-9, 'existingDsrRatio');
});
test('스트레스 금리 0.75%p → 1.5%p보다 한도가 크다', () => {
  const base = { annualIncome: 60000000, existingAnnualRepayment: 0, newRate: 4.5, years: 30, dsrLimit: 40, stressRate: 1.5 };
  const low = calc.dsr(Object.assign({}, base, { stressRate: 0.75 }));
  const high = calc.dsr(base);
  assert.strictEqual(low.maxPrincipal, 362180000);
  assert.ok(low.maxPrincipal > high.maxPrincipal);
});
test('기존 대출이 DSR 한도를 넘으면 한도 0원 · 여력 없음 판정', () => {
  const r = calc.dsr({ annualIncome: 60000000, existingAnnualRepayment: 30000000, newRate: 4.5, years: 30, dsrLimit: 40, stressRate: 1.5 });
  assert.strictEqual(r.availableAnnual, 0);
  assert.strictEqual(r.maxPrincipal, 0);
  assert.strictEqual(r.verdict.level, 'bad');
});
test('잘못된 DSR 입력 → 오류', () => {
  const r = calc.dsr({ annualIncome: 0, existingAnnualRepayment: -1, newRate: 40, years: 0, dsrLimit: 30, stressRate: -1 });
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.length >= 4);
});

console.log('\n[7] 전세 vs 월세 유불리');
const rentBase = {
  jeonseDeposit: 300000000,
  cash: 100000000,
  jeonseLoanRate: 3.8,
  monthlyDeposit: 50000000,
  monthlyRent: 800000,
  opportunityRate: 3.0
};
test('기본 시나리오: 전세 883,333원 vs 월세 925,000원 → 전세 월 41,667원 유리', () => {
  const r = calc.rentCompare(rentBase);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.jeonseOwnCash, 100000000);
  assert.strictEqual(r.jeonseLoan, 200000000);
  assert.strictEqual(r.wolseOwnCash, 50000000);
  assert.strictEqual(r.wolseLoan, 0);
  close(r.jeonseLoanInterest, 633333.3333, 0.01, 'jeonseLoanInterest');
  close(r.jeonseOpportunity, 250000, 0.01, 'jeonseOpportunity');
  close(r.jeonseMonthlyCost, 883333.3333, 0.01, 'jeonseMonthlyCost');
  close(r.wolseOpportunity, 125000, 0.01, 'wolseOpportunity');
  close(r.wolseMonthlyCost, 925000, 0.01, 'wolseMonthlyCost');
  close(r.monthlyDifference, 41666.6667, 0.01, 'monthlyDifference');
  close(r.annualDifference, 500000, 0.01, 'annualDifference');
  close(r.conversionRate, 3.84, 1e-9, 'conversionRate');
  assert.strictEqual(r.conversionRateOverCap, false);
  assert.ok(r.verdict.title.indexOf('전세') !== -1);
});
test('보유 현금 2,000만원 → 월세 보증금 대출 이자 반영', () => {
  const r = calc.rentCompare(Object.assign({}, rentBase, { cash: 20000000 }));
  assert.strictEqual(r.jeonseLoan, 280000000);
  assert.strictEqual(r.wolseLoan, 30000000);
  close(r.wolseLoanInterest, 95000, 0.01, 'wolseLoanInterest');
  close(r.wolseMonthlyCost, 945000, 0.01, 'wolseMonthlyCost');
  assert.strictEqual(r.verdict.level, 'neutral');
});
test('월세 60만원이면 월세가 유리 (월 차이 -158,333원)', () => {
  const r = calc.rentCompare(Object.assign({}, rentBase, { monthlyRent: 600000 }));
  close(r.monthlyDifference, -158333.3333, 0.01, 'monthlyDifference');
  assert.ok(r.verdict.title.indexOf('월세') !== -1);
  assert.strictEqual(r.verdict.level, 'good');
});
test('전월세 전환율 5.25% 초과 → 법정 상한 초과 표시', () => {
  const r = calc.rentCompare(Object.assign({}, rentBase, { monthlyRent: 1200000 }));
  close(r.conversionRate, 5.76, 1e-9, 'conversionRate');
  assert.strictEqual(r.conversionRateOverCap, true);
});
test('월세 보증금이 전세 보증금 이상이면 전환율 계산 불가(null)', () => {
  const r = calc.rentCompare(Object.assign({}, rentBase, { monthlyDeposit: 350000000 }));
  assert.strictEqual(r.conversionRate, null);
  assert.strictEqual(r.conversionRateOverCap, false);
});
test('잘못된 전세·월세 입력 → 오류', () => {
  const r = calc.rentCompare({ jeonseDeposit: 0, cash: -1, jeonseLoanRate: 40, monthlyDeposit: -1, monthlyRent: 0, opportunityRate: 40 });
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.length >= 5);
});

console.log('\n[8] 퇴직금 · 퇴직소득세 (2026년 기준)');
test('근속연수공제 구간 (소득세법 제48조)', () => {
  assert.strictEqual(calc.serviceYearDeduction(3), 3000000);
  assert.strictEqual(calc.serviceYearDeduction(5), 5000000);
  assert.strictEqual(calc.serviceYearDeduction(10), 15000000);
  assert.strictEqual(calc.serviceYearDeduction(20), 40000000);
  assert.strictEqual(calc.serviceYearDeduction(25), 55000000);
});
test('환산급여공제 구간 (소득세법 제48조)', () => {
  assert.strictEqual(calc.conversionWageDeduction(5000000), 5000000);
  assert.strictEqual(calc.conversionWageDeduction(8000000), 8000000);
  assert.strictEqual(calc.conversionWageDeduction(70000000), 45200000);
  assert.strictEqual(calc.conversionWageDeduction(100000000), 61700000);
  assert.strictEqual(calc.conversionWageDeduction(300000000), 151700000);
  assert.strictEqual(calc.conversionWageDeduction(102000000), 62600000);
});
test('날짜 파싱: 하이픈·점·슬래시 표기와 잘못된 날짜', () => {
  const a = calc.parseDate('2026-12-31');
  assert.strictEqual(a.year, 2026);
  assert.strictEqual(a.month, 12);
  assert.strictEqual(a.day, 31);
  assert.strictEqual(calc.parseDate('2026.1.5').day, 5);
  assert.strictEqual(calc.parseDate('2026/01/05').month, 1);
  assert.strictEqual(calc.parseDate('2026-02-30'), null);
  assert.strictEqual(calc.parseDate('2026-13-01'), null);
  assert.strictEqual(calc.parseDate(''), null);
  assert.strictEqual(calc.parseDate(undefined), null);
});
test('3개월 전 날짜는 말일을 넘기지 않는다', () => {
  const a = calc.shiftMonths({ year: 2026, month: 12, day: 31 }, -3);
  assert.strictEqual(a.month, 9);
  assert.strictEqual(a.day, 30);
  const b = calc.shiftMonths({ year: 2026, month: 5, day: 31 }, -3);
  assert.strictEqual(b.month, 2);
  assert.strictEqual(b.day, 28);
});

const sevBase = {
  hireDate: '2020-01-01',
  resignDate: '2026-12-31',
  payMode: 'monthly',
  payAmount: 3500000,
  annualBonus: 7000000,
  annualLeaveAllowance: 0
};
test('기본 시나리오: 재직 2,556일 · 3개월 92일 · 퇴직금 27,972,901원', () => {
  const r = calc.severance(sevBase);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.eligible, true);
  assert.strictEqual(r.workDays, 2556);
  assert.strictEqual(r.payDays, 92);
  assert.strictEqual(r.threeMonthPay, 10500000);
  assert.strictEqual(r.bonusShare, 1750000);
  close(r.workYears, 7.0027, 0.0001, 'workYears');
  close(r.averageDailyWage, 133152.1739, 0.01, 'averageDailyWage');
  assert.strictEqual(r.severancePay, 27972901);
});
test('퇴직소득세 체계: 근속연수공제 → 환산급여 → 환산급여공제 → 기본세율', () => {
  const r = calc.severance(sevBase);
  assert.strictEqual(r.taxYears, 7.0027);
  assert.strictEqual(r.serviceDeduction, 9005400);
  assert.strictEqual(r.convertedWage, 32503179);
  assert.strictEqual(r.convertedDeduction, 22701907);
  assert.strictEqual(r.taxBase, 9801272);
  assert.strictEqual(r.incomeTax, 343170);
  assert.strictEqual(r.localIncomeTax, 34310);
  assert.strictEqual(r.totalTax, 377480);
  assert.strictEqual(r.netSeverance, 27595421);
  close(r.effectiveTaxRate, 1.3494, 0.001, 'effectiveTaxRate');
  assert.strictEqual(r.irpTaxDeferred, 377480);
  assert.strictEqual(r.verdict.level, 'good');
});
test('월급여 모드와 3개월 합계 모드는 같은 결과를 낸다', () => {
  const monthly = calc.severance(sevBase);
  const total = calc.severance(Object.assign({}, sevBase, { payMode: 'total', payAmount: 10500000 }));
  assert.strictEqual(total.severancePay, monthly.severancePay);
  assert.strictEqual(total.netSeverance, monthly.netSeverance);
  close(total.monthlyPay, 3500000, 1e-6, 'monthlyPay');
});
test('연간 상여금·연차수당은 3/12만 평균임금에 반영된다', () => {
  const r = calc.severance(
    Object.assign({}, sevBase, { annualBonus: 12000000, annualLeaveAllowance: 1200000 })
  );
  assert.strictEqual(r.bonusShare, 3000000);
  assert.strictEqual(r.leaveShare, 300000);
  assert.strictEqual(r.averageWageTotal, 10500000 + 3000000 + 300000);
  const only = calc.severance(Object.assign({}, sevBase, { annualBonus: 0, annualLeaveAllowance: 0 }));
  assert.ok(r.severancePay > only.severancePay);
});
test('1년 미만(305일) 근속 → 법정 퇴직금 미발생, 세금 0원', () => {
  const r = calc.severance({ hireDate: '2026-03-01', resignDate: '2026-12-31', payMode: 'total', payAmount: 9000000 });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.workDays, 305);
  assert.strictEqual(r.eligible, false);
  assert.strictEqual(r.severancePay, 0);
  assert.strictEqual(r.netSeverance, 0);
  assert.strictEqual(r.totalTax, 0);
  assert.strictEqual(r.verdict.level, 'bad');
  assert.ok(r.reasons.length >= 1);
  close(r.averageDailyWage, 97826.087, 0.01, 'averageDailyWage');
});
test('정확히 365일 근속이면 지급 대상', () => {
  const r = calc.severance({ hireDate: '2025-01-01', resignDate: '2026-01-01', payMode: 'monthly', payAmount: 3000000 });
  assert.strictEqual(r.workDays, 365);
  assert.strictEqual(r.eligible, true);
  assert.ok(r.severancePay > 0);
});
test('근속연수 1년 미만은 1년으로 보고 세금을 계산한다', () => {
  const r = calc.severance({ hireDate: '2025-01-01', resignDate: '2026-01-01', payMode: 'monthly', payAmount: 3000000 });
  assert.strictEqual(r.taxYears, 1);
  assert.strictEqual(r.serviceDeduction, 1000000);
});
test('3개월 일수를 직접 넣으면 그 값으로 나눈다', () => {
  const auto = calc.severance(sevBase);
  const manual = calc.severance(Object.assign({}, sevBase, { payDays: 90 }));
  assert.strictEqual(manual.payDays, 90);
  assert.ok(manual.averageDailyWage > auto.averageDailyWage);
  assert.ok(manual.severancePay > auto.severancePay);
});
test('점(.) 형식 날짜도 받아들인다', () => {
  const r = calc.severance(Object.assign({}, sevBase, { hireDate: '2020.1.1', resignDate: '2026.12.31' }));
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.workDays, 2556);
});
test('퇴사일이 입사일보다 앞서거나 날짜가 잘못되면 오류', () => {
  const r1 = calc.severance(Object.assign({}, sevBase, { resignDate: '2019-12-31' }));
  assert.strictEqual(r1.ok, false);
  assert.ok(r1.errors.join(' ').indexOf('퇴사일은 입사일보다') !== -1);
  const r2 = calc.severance(Object.assign({}, sevBase, { hireDate: '2020-02-30' }));
  assert.strictEqual(r2.ok, false);
  const r3 = calc.severance({ hireDate: '', resignDate: '', payMode: 'monthly', payAmount: 0 });
  assert.strictEqual(r3.ok, false);
  assert.ok(r3.errors.length >= 3);
  const r4 = calc.severance(Object.assign({}, sevBase, { annualBonus: -1 }));
  assert.strictEqual(r4.ok, false);
});

console.log('\n──────────────────────────────');
console.log('통과 ' + pass + ' / 실패 ' + fail + ' (전체 ' + (pass + fail) + ')');
if (fail > 0) {
  failures.forEach((f) => console.log('  · ' + f.name + ': ' + f.message));
  process.exit(1);
}
console.log('모든 테스트 통과');
