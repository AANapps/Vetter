import { describe, expect, it } from 'vitest';
import { Calc, SHEET_FUNCTIONS, Workbook, renameSheetIn, setCells, sheetFromRows, shiftCells, shiftFormula, toText } from './spreadsheet';

// Expected values are Excel's own, most from the examples in Microsoft's help pages
const wb: Workbook = {
  sheets: [
    sheetFromRows('Jan', [['Region', 'Units', 'Date', 'Status'], ['North', 10, '2026-01-05', 'Yes'], ['South', 20, '2026-01-12', 'No'], ['North', 30, '2026-02-01', 'Yes'], ['East', null, '14/03/2026', 'n/a']]),
    sheetFromRows('Feb sales', [['Region', 'Units', 'Date', 'Status'], ['West', 5, '2026-02-05', 'Yes'], ['North', 15, '2026-02-06', 'Yes']]),
    sheetFromRows('Mar', [['Region', 'Units'], ['North', 100], ['Total', '=SUM(B2:B2)']]),
    sheetFromRows('Stats', [[1345, 3, 1], [1301, 4, 2], [1368, 5, 3], [1322, 2, 4], [1310, 3, 5], [1370, 4, 6], [1318, 5, 7], [1350, 6, 8], [1303, 4, 9], [1299, 7, 10]]),
    sheetFromRows('Work', []),
  ],
};
const calc = new Calc(wb);
const run = (f: string) => {
  const v = calc.evalFormula(f, 4) as unknown;
  if (v && typeof v === 'object' && ('v' in v || 'r1' in v)) {
    const m = (calc as unknown as { mat: (x: unknown) => unknown[][] }).mat(v);
    return m.length === 1 && m[0].length === 1 ? m[0][0] : m.map((row) => row.map((x) => (x && typeof x === 'object' ? String(x) : x)));
  }
  return v && typeof v === 'object' ? String(v) : v;
};
const check = (cases: [string, unknown][]) => {
  const wrong = cases.flatMap(([f, want]) => {
    const got = run(f);
    const ok = typeof want === 'number' ? typeof got === 'number' && Math.abs(got - want) <= Math.max(1e-7, Math.abs(want) * 2e-6) : JSON.stringify(got) === JSON.stringify(want);
    return ok ? [] : [`${f} gave ${JSON.stringify(got)}, not ${JSON.stringify(want)}`];
  });
  expect(wrong).toEqual([]);
};

describe('across sheets', () => {
  it('counts, adds and looks up on other sheets, one or several at once', () =>
    check([
      ['=COUNT(Jan!B2:B10)', 3], ["=COUNT('Feb sales'!B:B)", 2], ['=COUNT(Jan!C2:C5)', 4], ['=COUNTA(Jan!A:A)', 5], ['=COUNTBLANK(Jan!B2:B5)', 1],
      ["=COUNT('Jan:Mar'!B2:B4)", 7], ['=COUNT(Jan:Mar!B2)', 3], ["=SUM('Jan:Feb sales'!B2:B4)", 80], ['=AVERAGE(Jan:Mar!B2)', 115 / 3], ["=COUNTA('Jan:Mar'!A2:A5)", 8],
      ['=COUNTIF(Jan!A:A,"North")', 2], ["=COUNTIF('Feb sales'!D:D,\"Yes\")", 2], ['=COUNTIFS(Jan!A:A,"North",Jan!B:B,">15")', 1],
      ['=COUNTIF(Jan!A:A,"North")+COUNTIF(\'Feb sales\'!A:A,"North")', 3],
      ['=SUMPRODUCT(COUNTIF(INDIRECT("\'"&{"Jan","Feb sales"}&"\'!D2:D9"),"Yes"))', 4], ['=SUMPRODUCT(SUMIF(INDIRECT("\'"&{"Jan";"Feb sales"}&"\'!A:A"),"North",INDIRECT("\'"&{"Jan";"Feb sales"}&"\'!B:B")))', 55],
      ["=SUMIFS('Feb sales'!B:B,'Feb sales'!A:A,\"North\")", 15], ['=XLOOKUP("South",Jan!A:A,Jan!B:B)', 20], ['=VLOOKUP("West",\'Feb sales\'!A:C,2,FALSE)', 5],
      ['=SUM(Jan!2:3)', 30], ['=COUNT(Jan!2:2)', 2], ['=ROWS(Jan!A2:A5)', 4], ['=SHEETS()', 5], ['=SHEET(Mar!A1)', 3], ['=INDIRECT("Jan!B3")', 20], ['=COUNT(Nope!A1:A3)', 0],
    ]));
  it('keeps formulas pointing at a sheet that is renamed, and at what they meant when copied', () => {
    const w = renameSheetIn(setCells(wb, 4, { A1: "=COUNT(Jan!B:B)+SUM('Jan:Mar'!B2)" }), 0, 'January 26');
    expect(w.sheets[4].cells.A1).toBe("=COUNT('January 26'!B:B)+SUM('January 26:Mar'!B2)");
    expect(new Calc(w).value(4, 0, 0)).toBe(118);
    expect(shiftFormula('=SUM(Jan:Mar!B2)+SUM(3:4)', 1, 1)).toBe('=SUM(Jan:Mar!C3)+SUM(4:5)');
    expect(shiftCells(setCells(wb, 4, { A1: '=SUM(Jan!2:3)' }), 0, 'row', 0, 1).sheets[4].cells.A1).toBe('=SUM(Jan!3:4)');
  });
});

describe('dates and times', () => {
  it('works on dates held as text the way Excel works on its day numbers', () =>
    check([
      ['="2026-03-10"-"2026-03-01"', 9], ['=Jan!C2+30', '2026-02-04'], ['=30+Jan!C2', '2026-02-04'], ['=MAX(Jan!C2:C5)', '2026-03-14'], ['=MIN(Jan!C2:C4)', '2026-01-05'], ['=Jan!C2*1', 46027],
      ['=("17:30"-"09:00")*24', 8.5], ['=COUNTIF(Jan!C2:C5,">=2026-02-01")', 2], ['=COUNTIFS(Jan!C2:C5,">"&DATE(2026,1,10),Jan!C2:C5,"<01/03/2026")', 2],
      ['=DATE(2026,14,1)', '2027-02-01'], ['=EDATE("2026-01-31",1)', '2026-02-28'], ['=EOMONTH("2026-01-15",0)', '2026-01-31'], ['=WEEKDAY("2026-12-30")', 4], ['=WEEKDAY("2026-12-30",2)', 3], ['=WEEKNUM("2012-03-09")', 10], ['=WEEKNUM("2012-03-09",2)', 11], ['=ISOWEEKNUM("2012-03-09")', 10],
      ['=NETWORKDAYS("2012-10-01","2013-03-01")', 110], ['=NETWORKDAYS("2012-10-01","2013-03-01",{"2012-11-22","2012-12-04","2013-01-21"})', 107], ['=NETWORKDAYS.INTL("2006-01-01","2006-02-01",7,{"2006-01-02","2006-01-16"})', 22], ['=WORKDAY("2008-10-01",151)', '2009-04-30'], ['=WORKDAY.INTL("2012-01-01",90,11)', '2012-04-14'],
      ['=DATEDIF("2001-01-01","2003-01-01","Y")', 2], ['=DATEDIF("2001-06-01","2002-08-15","D")', 440], ['=DATEDIF("2001-06-01","2002-08-15","YD")', 75], ['=DAYS("2021-03-15","2021-02-01")', 42], ['=DAYS360("2011-01-01","2011-12-31")', 360],
      ['=YEARFRAC("2012-01-01","2012-07-30")', 0.58055556], ['=YEARFRAC("2012-01-01","2012-07-30",1)', 0.57650273], ['=YEARFRAC("2012-01-01","2012-07-30",3)', 0.57808219],
      ['=HOUR("2026-01-01 18:45")', 18], ['=MINUTE("12:45 PM")', 45], ['=TIME(14,30,0)', '14:30'], ['=TIMEVALUE("06:00")', 0.25], ['=YEAR("14 Mar 2026")', 2026], ['=DATEVALUE("22-Aug-2011")', '2011-08-22'], ['=ISNUMBER(Jan!C2)', true], ['=ISTEXT(Jan!A2)', true],
      ['=LEN(TODAY())', 10], ['=TODAY()-TODAY()', 0], ['=AVERAGE({"2026-01-01","2026-01-03"})', '2026-01-02'],
    ]));
  it('writes values with TEXT formats', () =>
    check([
      ['=TEXT(1234.567,"$#,##0.00")', '$1,234.57'], ['=TEXT(0.285,"0.0%")', '28.5%'], ['=TEXT(4.34,"# ?/?")', '4 1/3'], ['=TEXT(12200000,"0.00E+00")', '1.22E+07'], ['=TEXT(1234567898,"(###) ###-####")', '(123) 456-7898'],
      ['=TEXT(1234,"0000000")', '0001234'], ['=TEXT("2026-03-04","dddd d mmmm yyyy")', 'Wednesday 4 March 2026'], ['=TEXT("2026-03-04","dd/mm/yy")', '04/03/26'], ['=TEXT("2026-03-04 15:07","h:mm AM/PM")', '3:07 PM'], ['=TEXT(1.5,"[h]:mm")', '36:00'], ['=TEXT(-5,"0.00;(0.00)")', '(5.00)'], ['=TEXT(1500000,"0.0,,\\M")', '1.5M'], ['=TEXT(0,"#,##0")', '0'], ['=TEXT(1.5,"0.##")', '1.5'], ['=TEXT("2026-03-04","yyyy-mm")', '2026-03'], ['=TEXT("abc","0.00")', 'abc'],
    ]));
});

describe('statistics and maths', () => {
  it('matches Excel', () =>
    check([
      ['=STDEV.S(Stats!A1:A10)', 27.46391572], ['=STDEV.P(Stats!A1:A10)', 26.05455814], ['=VAR.S(Stats!A1:A10)', 754.2666667], ['=VAR.P(Stats!A1:A10)', 678.84], ['=LARGE(Stats!B1:B10,3)', 5], ['=SMALL(Stats!B1:B10,2)', 3], ['=LARGE(Stats!C1:C10,{1,2,3})', [[10, 9, 8]]],
      ['=RANK(5,Stats!B1:B10)', 3], ['=RANK.AVG(4,Stats!B1:B10)', 6], ['=RANK.EQ(4,Stats!B1:B10,1)', 4], ['=MODE.SNGL(Stats!B1:B10)', 4], ['=PERCENTILE.EXC({6,7,15,36,39,40,41,42,43,47,49},0.25)', 15], ['=QUARTILE.EXC({6,7,15,36,39,40,41,42,43,47,49},3)', 43], ['=PERCENTRANK.INC({13,12,11,8,4,3,2,1,1,1},2)', 0.333], ['=PERCENTRANK.EXC({1,2,3,6,6,6,7,8,9},7)', 0.7],
      ['=GEOMEAN({4,5,8,7,11,4,3})', 5.476986969], ['=HARMEAN({4,5,8,7,11,4,3})', 5.028375962], ['=TRIMMEAN({4,5,6,7,2,3,4,5,1,2,3},0.2)', 3.777777778], ['=AVEDEV({4,5,6,7,5,4,3})', 1.020408163], ['=DEVSQ({4,5,8,7,11,4,3})', 48], ['=SKEW({3,4,5,2,3,4,5,6,4,7})', 0.359543071], ['=KURT({3,4,5,2,3,4,5,6,4,7})', -0.151799637], ['=SKEW.P({3,4,5,2,3,4,5,6,4,7})', 0.303193339],
      ['=CORREL({3,2,4,5,6},{9,7,12,15,17})', 0.997054486], ['=RSQ({2,3,9,1,8,7,5},{6,5,11,7,5,4,4})', 0.057950192], ['=COVARIANCE.P({3,2,4,5,6},{9,7,12,15,17})', 5.2], ['=COVARIANCE.S({2,4,8},{5,11,12})', 9.666666667], ['=STEYX({2,3,9,1,8,7,5},{6,5,11,7,5,4,4})', 3.305718950], ['=FREQUENCY({79,85,78,85,50,81,95,88,97},{70,79,89})', [[1], [2], [4], [2]]],
      ['=NORM.DIST(42,40,1.5,TRUE)', 0.9087888], ['=NORM.INV(0.908789,40,1.5)', 42.000002], ['=NORM.S.DIST(1.333333,TRUE)', 0.908788726], ['=NORM.S.INV(0.908789)', 1.3333347], ['=BINOM.DIST(6,10,0.5,FALSE)', 0.205078125], ['=POISSON.DIST(2,5,TRUE)', 0.124652019], ['=EXPON.DIST(0.2,10,TRUE)', 0.864664717], ['=T.DIST.2T(1.959999998,60)', 0.054644930], ['=T.INV.2T(0.546449,60)', 0.606533], ['=CHISQ.DIST.RT(18.307,10)', 0.0500006], ['=CHISQ.INV.RT(0.050001,10)', 18.306973], ['=F.DIST.RT(15.20686486,6,4)', 0.01], ['=GAMMA.DIST(10.00001131,9,2,TRUE)', 0.068094], ['=BETA.DIST(2,8,10,TRUE,1,3)', 0.685470581], ['=WEIBULL.DIST(105,20,100,TRUE)', 0.929581390], ['=LOGNORM.DIST(4,3.5,1.2,TRUE)', 0.039083556], ['=HYPGEOM.DIST(1,4,8,20,FALSE)', 0.363261094], ['=NEGBINOM.DIST(10,5,0.25,FALSE)', 0.055048660], ['=CONFIDENCE.NORM(0.05,2.5,50)', 0.692951912], ['=CONFIDENCE.T(0.05,1,50)', 0.284196855],
      ['=T.TEST({3,4,5,8,9,1,2,4,5},{6,19,3,2,14,4,5,17,1},2,1)', 0.1960158], ['=T.TEST({3,4,5,8},{6,19,3,2,14},1,3)', run('=T.TEST({6,19,3,2,14},{3,4,5,8},1,3)')], ['=F.TEST({6,7,9,15,21},{20,28,31,38,40})', 0.648317847], ['=Z.TEST({3,6,7,8,6,5,4,2,1,9},4)', 0.090574197], ['=CHISQ.TEST({58,35;11,25;10,23},{45.35,47.65;17.56,18.44;16.09,16.91})', 0.000308192],
      ['=LINEST({1;9;5;7},{0;4;2;3})', [[2, 1]]], ['=TREND({1,2,3},{1,2,3},{4,5})', [[4, 5]]], ['=SLOPE({2,3,9,1,8,7,5},{6,5,11,7,5,4,4})', 0.305555556], ['=FORECAST.LINEAR(30,{6,7,9,15,21},{20,28,31,38,40})', 10.607253],
      ['=MROUND(1.3,0.2)', 1.4], ['=CEILING(2.5,1)', 3], ['=CEILING(-2.5,-2)', -4], ['=FLOOR(1.58,0.1)', 1.5], ['=CEILING.MATH(-5.5,2,-1)', -6], ['=FLOOR.MATH(-8.1,2)', -10], ['=EVEN(-1)', -2], ['=ODD(1.5)', 3], ['=ODD(2)', 3], ['=TRUNC(-8.9)', -8], ['=QUOTIENT(-10,3)', -3], ['=COMBIN(8,2)', 28], ['=COMBINA(4,3)', 20], ['=PERMUT(100,3)', 970200], ['=FACT(5)', 120], ['=FACTDOUBLE(7)', 105], ['=GCD(24,36)', 12], ['=LCM(24,36)', 72], ['=MULTINOMIAL(2,3,4)', 1260], ['=SUMSQ(3,4)', 25], ['=SIN(PI()/2)', 1], ['=ATAN2(1,1)', 0.785398163], ['=DEGREES(PI())', 180], ['=LOG(8,2)', 3], ['=LOG(86,2.7182818)', 4.4543473], ['=LN(86)', 4.4543473], ['=ROMAN(499)', 'CDXCIX'], ['=ARABIC("LVII")', 57], ['=BASE(7,2)', '111'], ['=DECIMAL("FF",16)', 255], ['=SERIESSUM(2,0,1,{1,2,3})', 17], ['=PERCENTOF({1,2},{1,2,3,4})', 0.3],
      ['=MMULT({1,3;7,2},{2,0;0,2})', [[2, 6], [14, 4]]], ['=MDETERM({1,3,8,5;1,3,6,1;1,1,1,0;7,3,10,2})', 88], ['=MINVERSE({4,-1;2,0})', [[0, 0.5], [-1, 2]]], ['=MUNIT(2)', [[1, 0], [0, 1]]],
      ['=SUBTOTAL(9,Stats!B1:B10)', 43], ['=SUBTOTAL(103,Stats!B1:B10)', 10], ['=AGGREGATE(14,6,Stats!C1:C10/(Stats!B1:B10=4),2)', 6], ['=MAXIFS(Jan!B2:B5,Jan!A2:A5,"North")', 30], ['=MINIFS(Jan!B2:B5,Jan!A2:A5,"North")', 10], ['=AVERAGEA({10,7,9,2},"0")', 5.6], ['=-2^2', 4], ['={1,2,3}*2', [[2, 4, 6]]],
    ]));
  it('money', () =>
    check([
      ['=PMT(0.08/12,10,10000)', -1037.032089], ['=IPMT(0.1/12,1,36,8000)', -66.66666667], ['=PPMT(0.1/12,1,24,2000)', -75.62318601], ['=PV(0.08/12,240,500,,0)', -59777.14585], ['=FV(0.06/12,10,-200,-500,1)', 2581.403374], ['=NPER(0.12/12,-100,-1000,10000,1)', 59.67386567], ['=RATE(48,-200,8000)', 0.007701472], ['=NPV(0.1,-10000,3000,4200,6800)', 1188.443412], ['=IRR({-70000,12000,15000,18000,21000,26000})', 0.086630948], ['=XIRR({-10000,2750,4250,3250,2750},{"2008-01-01","2008-03-01","2008-10-30","2009-02-15","2009-04-01"})', 0.373362535], ['=XNPV(0.09,{-10000,2750,4250,3250,2750},{"2008-01-01","2008-03-01","2008-10-30","2009-02-15","2009-04-01"})', 2086.647602], ['=MIRR({-120000,39000,30000,21000,37000,46000},0.1,0.12)', 0.126094131],
      ['=SLN(30000,7500,10)', 2250], ['=SYD(30000,7500,10,1)', 4090.909091], ['=DB(1000000,100000,6,1,7)', 186083.3333], ['=DDB(2400,300,3650,1)', 1.315068493], ['=VDB(2400,300,10,0,1)', 480], ['=VDB(2400,300,120,6,18)', 396.3060533], ['=EFFECT(0.0525,4)', 0.053542667], ['=NOMINAL(0.053543,4)', 0.052500320], ['=CUMIPMT(0.09/12,360,125000,13,24,0)', -11135.23213], ['=CUMPRINC(0.09/12,360,125000,13,24,0)', -934.1071234], ['=PDURATION(0.025,2000,2200)', 3.859866163], ['=RRI(96,10000,11000)', 0.000993307], ['=DOLLARDE(1.02,16)', 1.125], ['=FVSCHEDULE(1,{0.09,0.11,0.1})', 1.33089],
      ['=PRICE("2008-02-15","2017-11-15",0.0575,0.065,100,2,0)', 94.63436162], ['=YIELD("2008-02-15","2016-11-15",0.0575,95.04287,100,2,0)', 0.065], ['=DURATION("2018-07-01","2048-01-01",0.08,0.09,2,1)', 10.919145], ['=MDURATION("2008-01-01","2016-01-01",0.08,0.09,2,1)', 5.735669814], ['=COUPNUM("2007-01-25","2008-11-15",2,1)', 4], ['=COUPDAYBS("2011-01-25","2011-11-15",2,1)', 71], ['=COUPDAYSNC("2011-01-25","2011-11-15",2,1)', 110], ['=COUPNCD("2011-01-25","2011-11-15",2,1)', '2011-05-15'], ['=DISC("2018-07-01","2048-01-01",97.975,100,1)', 0.000686384], ['=PRICEMAT("2008-02-15","2008-04-13","2007-11-11",0.061,0.061,0)', 99.98449888], ['=YIELDMAT("2008-03-15","2008-11-03","2007-11-08",0.0625,100.0123,0)', 0.060954333], ['=TBILLEQ("2008-03-31","2008-06-01",0.0914)', 0.094151494], ['=TBILLPRICE("2008-03-31","2008-06-01",0.09)', 98.45], ['=ODDLPRICE("2008-02-07","2008-06-15","2007-10-15",0.0375,0.0405,100,2,0)', 99.87828601], ['=ODDLYIELD("2008-04-20","2008-06-15","2007-12-24",0.0375,99.875,100,2,0)', 0.045192229], ['=AMORLINC(2400,"2008-08-19","2008-12-31",300,1,0.15,1)', 360], ['=AMORDEGRC(2400,"2008-08-19","2008-12-31",300,1,0.15,1)', 776], ['=INTRATE("2008-02-15","2008-05-15",1000000,1014420,2)', 0.05768], ['=RECEIVED("2008-02-15","2008-05-15",1000000,0.0575,2)', 1014584.654], ['=ACCRINTM("2008-04-01","2008-06-15",0.1,1000,3)', 20.54794521],
    ]));
  it('engineering and databases', () =>
    check([
      ['=CONVERT(1,"lbm","kg")', 0.45359237], ['=CONVERT(68,"F","C")', 20], ['=BIN2DEC("1100100")', 100], ['=DEC2BIN(9,4)', '1001'], ['=DEC2HEX(100,4)', '0064'], ['=HEX2DEC("A5")', 165], ['=BITAND(13,25)', 9], ['=COMPLEX(3,4)', '3+4i'], ['=IMABS("5+12i")', 13], ['=IMSUM("3+4i","5-3i")', '8+i'], ['=ERF(0.745)', 0.707928920], ['=BESSELJ(1.9,2)', 0.329925829], ['=DELTA(5,4)', 0], ['=GESTEP(5,4)', 1],
      ['=DSUM(Jan!A1:B5,"Units",{"Region";"North"})', 40], ['=DCOUNT(Jan!A1:B5,"Units",{"Units";">15"})', 2], ['=DGET(Jan!A1:B5,"Units",{"Region";"South"})', 20], ['=DMAX(Jan!A1:B5,2,{"Region";"N"})', 30],
    ]));
});

describe('text, lookups and arrays', () => {
  it('matches Excel', () =>
    check([
      ['=TEXTBEFORE("Red riding hood’s, red hood","hood")', 'Red riding '], ['=TEXTAFTER("a-b-c","-",-1)', 'c'], ['=TEXTSPLIT("a,b;c,d",",",";")', [['a', 'b'], ['c', 'd']]], ['=REPLACE("abcdefghijk",6,5,"*")', 'abcde*k'], ['=REPT("*-",3)', '*-*-*-'], ['=SUBSTITUTE("Quarter 1, 2011","1","2",3)', 'Quarter 1, 2012'], ['=CHAR(65)', 'A'], ['=CODE("A")', 65], ['=UNICHAR(66)', 'B'], ['=FIXED(1234.567,1)', '1,234.6'], ['=NUMBERVALUE("2.500,27",",",".")', 2500.27], ['=T(19)', ''], ['=N(TRUE)', 1], ['=REGEXEXTRACT("Order 4512 now","\\d+")', '4512'], ['=REGEXTEST("ab1","\\d")', true], ['=REGEXREPLACE("a1b2","\\d","-")', 'a-b-'], ['=LEN(REPT("ab",10))', 20], ['=ARRAYTOTEXT({1,2;3,4},1)', '{1,2;3,4}'], ['=ENCODEURL("a b&c")', 'a%20b%26c'],
      ['=SWITCH(2,1,"one",2,"two","other")', 'two'], ['=CHOOSE(2,"a","b")', 'b'], ['=IFS(FALSE,1,TRUE,2)', 2], ['=XOR(TRUE,TRUE,TRUE)', true], ['=ISEVEN(4)', true], ['=TYPE("a")', 2], ['=ERROR.TYPE(#N/A)', 7], ['=ISERR(1/0)', true], ['=IFERROR(1/0,"none")', 'none'], ['=IF(FALSE,1,)', null],
      ['=XLOOKUP(25,Jan!B2:B4,Jan!A2:A4,"none",-1)', 'South'], ['=XLOOKUP(25,Jan!B2:B4,Jan!A2:A4,,1)', 'North'], ['=XLOOKUP("Nor*",Jan!A2:A5,Jan!B2:B5,,2,-1)', 30], ['=XLOOKUP("South",Jan!A2:A5,Jan!B2:D5)', [[20, '2026-01-12', 'No']]], ['=SUM(XLOOKUP("North",Jan!A2:A5,Jan!B2:B5):XLOOKUP("South",Jan!A2:A5,Jan!B2:B5))', 30], ['=XMATCH("South",Jan!A2:A5)', 2], ['=LOOKUP(4.19,{4.14,4.19,5.17},{"red","orange","yellow"})', 'orange'], ['=LOOKUP(2,1/(Jan!A2:A5="North"),Jan!B2:B5)', 30], ['=MATCH({"South";"East"},Jan!A2:A5,0)', [[2], [4]]], ['=INDEX(Jan!A2:B5,2,2)', 20], ['=SUM(INDEX(Jan!A2:B5,0,2))', 60], ['=SUM(OFFSET(Jan!B2,0,0,2,1))', 30], ['=ADDRESS(2,3)', '$C$2'], ['=ADDRESS(2,3,4,TRUE,"My sheet")', "'My sheet'!C2"], ['=ROW(Jan!A7)', 7], ['=COLUMN(C1)', 3], ['=SUM(ROW(1:4))', 10], ['=AREAS(A1)', 1], ['=FORMULATEXT(Mar!B3)', '=SUM(B2:B2)'], ['=HYPERLINK("https://x.co","Site")', 'Site'],
      ['=TRANSPOSE({1,2;3,4})', [[1, 3], [2, 4]]], ['=VSTACK({1,2},{3})', [[1, 2], [3, '#N/A']]], ['=HSTACK({1;2},{3;4})', [[1, 3], [2, 4]]], ['=TAKE({1;2;3},-2)', [[2], [3]]], ['=DROP({1;2;3},1)', [[2], [3]]], ['=TOCOL({1,2;3,4})', [[1], [2], [3], [4]]], ['=WRAPROWS({1,2,3},2,0)', [[1, 2], [3, 0]]], ['=CHOOSECOLS({1,2,3;4,5,6},3,1)', [[3, 1], [6, 4]]], ['=EXPAND({1},2,2,0)', [[1, 0], [0, 0]]], ['=SORT(UNIQUE(Jan!A2:A5))', [['East'], ['North'], ['South']]], ['=ROWS(UNIQUE(VSTACK(Jan!A2:A5,\'Feb sales\'!A2:A3)))', 4],
      ['=LET(x,5,y,x+1,x*y)', 30], ['=LAMBDA(a,b,a+b)(2,3)', 5], ['=LET(f,LAMBDA(n,n*2),f(4))', 8], ['=MAP({1,2,3},LAMBDA(x,x^2))', [[1, 4, 9]]], ['=REDUCE(0,{1,2,3},LAMBDA(a,b,a+b))', 6], ['=SCAN(0,{1,2,3},LAMBDA(a,b,a+b))', [[1, 3, 6]]], ['=BYROW({1,2;3,4},LAMBDA(r,SUM(r)))', [[3], [7]]], ['=BYCOL({1,2;3,4},MAX)', [[3, 4]]], ['=MAKEARRAY(2,2,LAMBDA(r,c,r*c))', [[1, 2], [2, 4]]], ['=LAMBDA(a,[b],IF(ISOMITTED(b),a,a+b))(2)', 2],
      ['=GROUPBY(Jan!A2:A5,Jan!B2:B5,SUM)', [['East', 0], ['North', 40], ['South', 20], ['Total', 60]]], ['=PIVOTBY(Jan!A2:A4,Jan!D2:D4,Jan!B2:B4,SUM)', [['', 'No', 'Yes', 'Total'], ['North', '', 40, 40], ['South', 20, '', 20], ['Total', 20, 40, 60]]],
    ]));
});

// Every function in Excel's own list, bar those that need a service or product outside the sheet
const EXCEL = `ABS ACCRINT ACCRINTM ACOS ACOSH ACOT ACOTH ADDRESS AGGREGATE AMORDEGRC AMORLINC AND ARABIC AREAS ARRAYTOTEXT ASC ASIN ASINH ATAN ATAN2 ATANH AVEDEV AVERAGE AVERAGEA AVERAGEIF AVERAGEIFS BASE BESSELI BESSELJ BESSELK BESSELY BETADIST BETA.DIST BETAINV BETA.INV BIN2DEC BIN2HEX BIN2OCT BINOMDIST BINOM.DIST BINOM.DIST.RANGE BINOM.INV BITAND BITLSHIFT BITOR BITRSHIFT BITXOR BYCOL BYROW CEILING CEILING.MATH CEILING.PRECISE CELL CHAR CHIDIST CHIINV CHITEST CHISQ.DIST CHISQ.DIST.RT CHISQ.INV CHISQ.INV.RT CHISQ.TEST CHOOSE CHOOSECOLS CHOOSEROWS CLEAN CODE COLUMN COLUMNS COMBIN COMBINA COMPLEX CONCAT CONCATENATE CONFIDENCE CONFIDENCE.NORM CONFIDENCE.T CONVERT CORREL COS COSH COT COTH COUNT COUNTA COUNTBLANK COUNTIF COUNTIFS COUPDAYBS COUPDAYS COUPDAYSNC COUPNCD COUPNUM COUPPCD COVAR COVARIANCE.P COVARIANCE.S CRITBINOM CSC CSCH CUMIPMT CUMPRINC DATE DATEDIF DATEVALUE DAVERAGE DAY DAYS DAYS360 DB DBCS DCOUNT DCOUNTA DDB DEC2BIN DEC2HEX DEC2OCT DECIMAL DEGREES DELTA DEVSQ DGET DISC DMAX DMIN DOLLAR DOLLARDE DOLLARFR DPRODUCT DROP DSTDEV DSTDEVP DSUM DURATION DVAR DVARP EDATE EFFECT ENCODEURL EOMONTH ERF ERF.PRECISE ERFC ERFC.PRECISE ERROR.TYPE EVEN EXACT EXP EXPAND EXPON.DIST EXPONDIST FACT FACTDOUBLE FALSE F.DIST FDIST F.DIST.RT FILTER FIND F.INV F.INV.RT FINV FISHER FISHERINV FIXED FLOOR FLOOR.MATH FLOOR.PRECISE FORECAST FORECAST.LINEAR FORMULATEXT FREQUENCY F.TEST FTEST FV FVSCHEDULE GAMMA GAMMA.DIST GAMMADIST GAMMA.INV GAMMAINV GAMMALN GAMMALN.PRECISE GAUSS GCD GEOMEAN GESTEP GROUPBY GROWTH HARMEAN HEX2BIN HEX2DEC HEX2OCT HLOOKUP HOUR HSTACK HYPERLINK HYPGEOM.DIST HYPGEOMDIST IF IFERROR IFNA IFS IMABS IMAGINARY IMARGUMENT IMCONJUGATE IMCOS IMCOSH IMCOT IMCSC IMCSCH IMDIV IMEXP IMLN IMLOG10 IMLOG2 IMPOWER IMPRODUCT IMREAL IMSEC IMSECH IMSIN IMSINH IMSQRT IMSUB IMSUM IMTAN INDEX INDIRECT INT INTERCEPT INTRATE IPMT IRR ISBLANK ISERR ISERROR ISEVEN ISFORMULA ISLOGICAL ISNA ISNONTEXT ISNUMBER ISODD ISOMITTED ISREF ISTEXT ISO.CEILING ISOWEEKNUM ISPMT JIS KURT LAMBDA LARGE LCM LEFT LEFTB LEN LENB LET LINEST LN LOG LOG10 LOGEST LOGINV LOGNORM.DIST LOGNORMDIST LOGNORM.INV LOOKUP LOWER MAKEARRAY MAP MATCH MAX MAXA MAXIFS MDETERM MDURATION MEDIAN MID MIDB MIN MINA MINIFS MINUTE MINVERSE MIRR MMULT MOD MODE MODE.MULT MODE.SNGL MONTH MROUND MULTINOMIAL MUNIT N NA NEGBINOM.DIST NEGBINOMDIST NETWORKDAYS NETWORKDAYS.INTL NOMINAL NORM.DIST NORMDIST NORMINV NORM.INV NORM.S.DIST NORMSDIST NORM.S.INV NORMSINV NOT NOW NPER NPV NUMBERVALUE OCT2BIN OCT2DEC OCT2HEX ODD ODDLPRICE ODDLYIELD OFFSET OR PDURATION PEARSON PERCENTILE.EXC PERCENTILE.INC PERCENTILE PERCENTOF PERCENTRANK.EXC PERCENTRANK.INC PERCENTRANK PERMUT PERMUTATIONA PHI PI PIVOTBY PMT POISSON.DIST POISSON POWER PPMT PRICE PRICEDISC PRICEMAT PROB PRODUCT PROPER PV QUARTILE QUARTILE.EXC QUARTILE.INC QUOTIENT RADIANS RAND RANDARRAY RANDBETWEEN RANK.AVG RANK.EQ RANK RATE RECEIVED REDUCE REGEXEXTRACT REGEXREPLACE REGEXTEST REPLACE REPT RIGHT RIGHTB ROMAN ROUND ROUNDDOWN ROUNDUP ROW ROWS RRI RSQ SCAN SEARCH SEC SECH SECOND SEQUENCE SERIESSUM SHEET SHEETS SIGN SIN SINH SKEW SKEW.P SLN SLOPE SMALL SORT SORTBY SQRT SQRTPI STANDARDIZE STDEV STDEV.P STDEV.S STDEVA STDEVP STDEVPA STEYX SUBSTITUTE SUBTOTAL SUM SUMIF SUMIFS SUMPRODUCT SUMSQ SUMX2MY2 SUMX2PY2 SUMXMY2 SWITCH SYD T TAN TANH TAKE TBILLEQ TBILLPRICE TBILLYIELD T.DIST T.DIST.2T T.DIST.RT TDIST TEXT TEXTAFTER TEXTBEFORE TEXTJOIN TEXTSPLIT TIME TIMEVALUE T.INV T.INV.2T TINV TOCOL TOROW TODAY TRANSPOSE TREND TRIM TRIMMEAN TRUE TRUNC T.TEST TTEST TYPE UNICHAR UNICODE UNIQUE UPPER VALUE VALUETOTEXT VAR VAR.P VAR.S VARA VARP VARPA VDB VLOOKUP VSTACK WEEKDAY WEEKNUM WEIBULL WEIBULL.DIST WORKDAY WORKDAY.INTL WRAPCOLS WRAPROWS XIRR XLOOKUP XMATCH XNPV XOR YEAR YEARFRAC YIELD YIELDDISC YIELDMAT Z.TEST ZTEST`.split(' ');
it('has every function in Excel’s list that works inside a sheet, each known when typed', () => {
  expect(EXCEL.filter((n) => !SHEET_FUNCTIONS.includes(n))).toEqual([]);
  expect(SHEET_FUNCTIONS.filter((n) => toText(calc.result(`=${n}(${n === 'TRUE' || n === 'FALSE' || n === 'PI' ? '' : '1'})`, 4)) === '#NAME?')).toEqual([]);
});
