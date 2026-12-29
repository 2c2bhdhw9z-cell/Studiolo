// Unit tests for the Abacus formula engine: node --test tests/unit/abacus-engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWorkbook,
  evaluateOne,
  shiftFormula,
  adjustFormula,
  renameSheetRefs,
  dropSheetRefs,
  parseInput,
  inferFormat,
  colName,
  colIndex,
  parseRangeId,
  formatValue,
  parseDelimited,
  toDelimited,
  dateSerial,
  isError,
} from '../../web/apps/abacus/engine.js';

const v = (formula, cells = {}) => {
  const out = evaluateOne(formula, Object.fromEntries(Object.entries(cells).map(([k, x]) => [k, { v: x }])));
  return isError(out) ? out.code : out;
};

test('addresses', () => {
  assert.equal(colName(0), 'A');
  assert.equal(colName(25), 'Z');
  assert.equal(colName(26), 'AA');
  assert.equal(colName(51), 'AZ');
  assert.equal(colIndex('AZ'), 51);
  assert.deepEqual(parseRangeId('B5:A1'), { c1: 0, r1: 0, c2: 1, r2: 4 });
});

test('literals and arithmetic', () => {
  assert.equal(v('=6*7'), 42);
  assert.equal(v('=1+2*3'), 7);
  assert.equal(v('=(1+2)*3'), 9);
  assert.equal(v('=2^3^2'), 64);
  assert.equal(v('=-2^2'), 4);
  assert.equal(v('=10/4'), 2.5);
  assert.equal(v('=50%'), 0.5);
  assert.equal(v('="a"&"b"&1'), 'ab1');
  assert.equal(v('=TRUE'), true);
  assert.equal(v('=1<2'), true);
  assert.equal(v('="b">"A"'), true);
  assert.equal(v('=0.1+0.2=0.3'), true);
  assert.equal(v('=3<>3'), false);
  assert.equal(v('="x"=""'), false);
  assert.equal(parseInput('1,200.50'), 1200.5);
  assert.equal(parseInput('12%'), 0.12);
  assert.equal(parseInput('$40'), 40);
  assert.equal(parseInput('TRUE'), true);
  assert.equal(parseInput('hello'), 'hello');
  assert.equal(parseInput('2026-12-29'), dateSerial(2026, 12, 29));
  assert.equal(inferFormat('2026-12-29'), 'date');
  assert.equal(inferFormat('5%'), 'percent');
  assert.equal(inferFormat('$5'), 'currency');
  assert.equal(inferFormat('5'), null);
});

test('references, absolute references, ranges and other sheets', () => {
  assert.equal(v('=A1+B1', { A1: '2', B1: '3' }), 5);
  assert.equal(v('=$A$1*2', { A1: '21' }), 42);
  assert.equal(v('=SUM(A1:B2)', { A1: '1', A2: '2', B1: '3', B2: '4' }), 10);
  assert.equal(v('=A1+1'), 1, 'empty cells count as 0');
  const wb = {
    sheets: [
      { name: 'Sheet1', cells: { A1: { v: '=Sheet2!B2*2' }, A2: { v: "='My data'!A1+1" }, A3: { v: '=Nope!A1' } } },
      { name: 'Sheet2', cells: { B2: { v: '21' } } },
      { name: 'My data', cells: { A1: { v: '9' } } },
    ],
  };
  const calc = computeWorkbook(wb);
  assert.equal(calc.value(0, 'A1'), 42);
  assert.equal(calc.value(0, 'A2'), 10);
  assert.equal(calc.value(0, 'A3').code, '#REF!');
});

test('errors', () => {
  assert.equal(v('=1/0'), '#DIV/0!');
  assert.equal(v('=FOO(1)'), '#NAME?');
  assert.equal(v('=foo+1'), '#NAME?');
  assert.equal(v('="a"+1'), '#VALUE!');
  assert.equal(v('=#REF!+1'), '#REF!');
  assert.equal(v('=1+'), '#ERROR!');
  assert.equal(v('=A1+1', { A1: '=1/0' }), '#DIV/0!');
  const calc = computeWorkbook({ sheets: [{ name: 'S', cells: { A1: { v: '=B1+1' }, B1: { v: '=A1+1' }, C1: { v: '=C1' }, D1: { v: '=SUM(D2:D3)' }, D2: { v: '1' }, D3: { v: '=D1' } } }] });
  assert.equal(calc.value(0, 'A1').code, '#CYCLE!');
  assert.equal(calc.value(0, 'B1').code, '#CYCLE!');
  assert.equal(calc.value(0, 'C1').code, '#CYCLE!');
  assert.equal(calc.value(0, 'D1').code, '#CYCLE!');
  assert.equal(v('=IFERROR(1/0,"none")'), 'none');
  assert.equal(v('=IFERROR(A1,"none")', { A1: '=1/0' }), 'none');
});

test('aggregate functions', () => {
  const cells = { A1: '10', A2: '20', A3: 'text', A4: '', A5: '30', B1: 'TRUE' };
  assert.equal(v('=SUM(A1:A5)', cells), 60);
  assert.equal(v('=SUM(A1:A5,5,"5")', cells), 70);
  assert.equal(v('=AVERAGE(A1:A5)', cells), 20);
  assert.equal(v('=AVERAGE(A4)', cells), '#DIV/0!');
  assert.equal(v('=MIN(A1:A5)', cells), 10);
  assert.equal(v('=MAX(A1:A5)', cells), 30);
  assert.equal(v('=COUNT(A1:A5)', cells), 3);
  assert.equal(v('=COUNTA(A1:A5)', cells), 4);
  assert.equal(v('=MAX(C1:C3)'), 0);
});

test('logical functions', () => {
  assert.equal(v('=IF(1>2,"yes","no")'), 'no');
  assert.equal(v('=IF(A1,"yes")', { A1: 'TRUE' }), 'yes');
  assert.equal(v('=IF(FALSE,1)'), false);
  assert.equal(v('=IF(TRUE,1,1/0)'), 1, 'IF evaluates only the branch it takes');
  assert.equal(v('=AND(TRUE,1,2>1)'), true);
  assert.equal(v('=AND(TRUE,FALSE)'), false);
  assert.equal(v('=OR(FALSE,0,1)'), true);
  assert.equal(v('=NOT(TRUE)'), false);
});

test('math functions', () => {
  assert.equal(v('=ROUND(2.345,2)'), 2.35);
  assert.equal(v('=ROUND(1.005,2)'), 1.01);
  assert.equal(v('=ROUND(-2.5)'), -3);
  assert.equal(v('=ROUND(1234,-2)'), 1200);
  assert.equal(v('=ABS(-4)'), 4);
  assert.equal(v('=SQRT(16)'), 4);
  assert.equal(v('=SQRT(-1)'), '#NUM!');
  assert.equal(v('=POWER(2,10)'), 1024);
  assert.equal(v('=MOD(10,3)'), 1);
  assert.equal(v('=MOD(-1,3)'), 2);
  assert.equal(v('=MOD(1,0)'), '#DIV/0!');
  assert.equal(v('=INT(-1.5)'), -2);
  assert.equal(v('=INT(7.9)'), 7);
});

test('text functions', () => {
  assert.equal(v('=LEN("abc")'), 3);
  assert.equal(v('=UPPER("abc")'), 'ABC');
  assert.equal(v('=LOWER("ABC")'), 'abc');
  assert.equal(v('=TRIM("  a   b  ")'), 'a b');
  assert.equal(v('=LEFT("Abacus",3)'), 'Aba');
  assert.equal(v('=LEFT("Abacus")'), 'A');
  assert.equal(v('=RIGHT("Abacus",2)'), 'us');
  assert.equal(v('=MID("Abacus",2,3)'), 'bac');
  assert.equal(v('=CONCAT("a",A1:A2,1)', { A1: 'x', A2: '2' }), 'ax21');
  assert.equal(v('=LEN(A1)', { A1: '12.5' }), 4);
});

test('dates', () => {
  assert.equal(v('=DATE(2026,12,29)'), dateSerial(2026, 12, 29));
  assert.equal(v('=DATE(2026,1,1)-DATE(2025,1,1)'), 365);
  const now = new Date();
  assert.equal(v('=TODAY()'), dateSerial(now.getFullYear(), now.getMonth() + 1, now.getDate()));
  const n = v('=NOW()');
  assert.ok(n >= v('=TODAY()') && n < v('=TODAY()') + 1);
  assert.equal(formatValue(dateSerial(2026, 12, 29), 'date', 'en-US'), 'Dec 29, 2026');
});

test('conditional aggregates', () => {
  const cells = { A1: 'rent', B1: '900', A2: 'food', B2: '200', A3: 'food', B3: '150', A4: 'fun', B4: '50' };
  assert.equal(v('=SUMIF(A1:A4,"food",B1:B4)', cells), 350);
  assert.equal(v('=SUMIF(B1:B4,">100")', cells), 1250);
  assert.equal(v('=COUNTIF(A1:A4,"f*")', cells), 3);
  assert.equal(v('=COUNTIF(B1:B4,"<=150")', cells), 2);
  assert.equal(v('=COUNTIF(A1:A4,"<>food")', cells), 2);
  assert.equal(v('=COUNTIF(B1:B4,200)', cells), 1);
  assert.equal(v('=AVERAGEIF(A1:A4,"food",B1:B4)', cells), 175);
  assert.equal(v('=AVERAGEIF(A1:A4,"none",B1:B4)', cells), '#DIV/0!');
});

test('lookups', () => {
  const cells = { A1: '1', B1: 'one', A2: '2', B2: 'two', A3: '3', B3: 'three', D1: 'pear', D2: 'apple' };
  assert.equal(v('=VLOOKUP(2,A1:B3,2,FALSE)', cells), 'two');
  assert.equal(v('=VLOOKUP(2.5,A1:B3,2)', cells), 'two');
  assert.equal(v('=VLOOKUP(9,A1:B3,2,FALSE)', cells), '#N/A');
  assert.equal(v('=VLOOKUP(1,A1:B3,3,FALSE)', cells), '#REF!');
  assert.equal(v('=INDEX(A1:B3,3,2)', cells), 'three');
  assert.equal(v('=INDEX(A1:B3,4,1)', cells), '#REF!');
  assert.equal(v('=MATCH("apple",D1:D2,0)', cells), 2);
  assert.equal(v('=MATCH(2.5,A1:A3)', cells), 2);
  assert.equal(v('=INDEX(B1:B3,MATCH(3,A1:A3,0))', cells), 'three');
});

test('dependent formulas update when a cell changes', () => {
  const wb = { sheets: [{ name: 'S', cells: { A1: { v: '1' }, A2: { v: '2' }, A3: { v: '=SUM(A1:A2)' }, A4: { v: '=A3*10' } } }] };
  assert.equal(computeWorkbook(wb).value(0, 'A4'), 30);
  wb.sheets[0].cells.A1.v = '5';
  assert.equal(computeWorkbook(wb).value(0, 'A4'), 70);
});

test('shifting formulas for copy and fill', () => {
  assert.equal(shiftFormula('=A1+$B$1+B$2+$C3', 1, 1), '=B2+$B$1+C$2+$C4');
  assert.equal(shiftFormula('=SUM(A1:A5)', 0, 1), '=SUM(B1:B5)');
  assert.equal(shiftFormula('=A1', -1, 0), '=#REF!');
  assert.equal(shiftFormula('=Sheet2!A1&"A1"', 2, 0), '=Sheet2!A3&"A1"');
  assert.equal(shiftFormula('hello', 1, 1), 'hello');
});

test('inserting and deleting rows and columns adjusts references', () => {
  const ins = { formulaSheet: 'S', targetSheet: 'S', axis: 'row', at: 2, count: 1 };
  assert.equal(adjustFormula('=SUM(B1:B5)', ins), '=SUM(B1:B6)');
  assert.equal(adjustFormula('=B2+B3+$B$4', ins), '=B2+B4+$B$5');
  assert.equal(adjustFormula('=Other!B3', ins), '=Other!B3');
  assert.equal(adjustFormula('=B3', { ...ins, formulaSheet: 'Other' }), '=B3');
  assert.equal(adjustFormula('=S!B3', { ...ins, formulaSheet: 'Other' }), '=S!B4');
  const del = { formulaSheet: 'S', targetSheet: 'S', axis: 'row', at: 2, count: -1 };
  assert.equal(adjustFormula('=SUM(B1:B5)', del), '=SUM(B1:B4)');
  assert.equal(adjustFormula('=B3', del), '=#REF!');
  assert.equal(adjustFormula('=B4', del), '=B3');
  assert.equal(adjustFormula('=SUM(B3:B3)', del), '=SUM(#REF!)');
  const col = { formulaSheet: 'S', targetSheet: 'S', axis: 'col', at: 0, count: 2 };
  assert.equal(adjustFormula('=A1+B1', col), '=C1+D1');
});

test('renaming and deleting sheets rewrites references', () => {
  assert.equal(renameSheetRefs('=Sheet2!A1+sheet2!B1', 'Sheet2', 'Costs 2027'), "='Costs 2027'!A1+'Costs 2027'!B1");
  assert.equal(renameSheetRefs("='Costs 2027'!A1", 'Costs 2027', 'Costs'), '=Costs!A1');
  assert.equal(dropSheetRefs('=Sheet2!A1+A1', 'Sheet2'), '=#REF!+A1');
});

test('number formats', () => {
  assert.equal(formatValue(1234.5, 'number', 'en-US'), '1,234.50');
  assert.equal(formatValue(1234.5, 'currency', 'en-US'), '$1,234.50');
  assert.equal(formatValue(0.256, 'percent', 'en-US'), '25.6%');
  assert.equal(formatValue(0.1 + 0.2, 'general', 'en-US'), '0.3');
  assert.equal(formatValue(42, 'general', 'en-US'), '42');
});

test('CSV and TSV round trip', () => {
  const rows = [['Name', 'Note'], ['Ana', 'says "hi", twice'], ['Line', 'a\nb']];
  assert.deepEqual(parseDelimited(toDelimited(rows)), rows);
  assert.deepEqual(parseDelimited('a\tb\n1\t2', '\t'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseDelimited('x,y\r\n1,2\r\n'), [['x', 'y'], ['1', '2']]);
});

test('long fill-down chains evaluate without overflowing', () => {
  const cells = { A1: { v: '1' } };
  for (let r = 2; r <= 5000; r++) cells['A' + r] = { v: `=A${r - 1}+1` };
  const calc = computeWorkbook({ sheets: [{ name: 'S', cells }] });
  assert.equal(calc.value(0, 'A5000'), 5000);
  const calc2 = computeWorkbook({ sheets: [{ name: 'S', cells: { ...cells, B1: { v: '=SUM(A1:A5000)' } } }] });
  assert.equal(calc2.value(0, 'B1'), (5000 * 5001) / 2);
});
