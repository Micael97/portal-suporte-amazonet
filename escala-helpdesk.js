function getGoogleWeekNumber(year, month, day) {
  const startUTC = Date.UTC(year, 0, 1);
  const currentUTC = Date.UTC(year, month, day);
  const dayOfYear = Math.floor((currentUTC - startUTC) / 86400000) + 1;
  const jan1Dow = new Date(year, 0, 1).getDay();
  return Math.floor((dayOfYear - 1 + jan1Dow) / 7) + 1;
}

function getGoogleWeekNumber(year, month, day) {
  const startUTC = Date.UTC(year, 0, 1);
  const currentUTC = Date.UTC(year, month, day);
  const dayOfYear = Math.floor((currentUTC - startUTC) / 86400000) + 1;
  const jan1Dow = new Date(year, 0, 1).getDay();
  return Math.floor((dayOfYear - 1 + jan1Dow) / 7) + 1;
}

function buildMonthDays(monthCfg) {
  const days = [];
  for (let d = 1; d <= monthCfg.daysCount; d++) {
    const dt = new Date(monthCfg.year, monthCfg.month, d);
    const dowIdx = dt.getDay();
    days.push({
      key: String(d).padStart(2, '0'),
      d: String(d),
      dow: DOW_LETTERS[dowIdx],
      dowIdx,
      weekNum: getGoogleWeekNumber(monthCfg.year, monthCfg.month, d),
      m: MONTH_SHORT[monthCfg.month],
      red: dowIdx === 0 || (monthCfg.month === 11 && d === 25)
    });
  }
  return days;
}

function getWeekRanges(days) {
  const ranges = [];
  let start = 0;
  for (let i = 0; i < days.length; i++) {
    if (days[i].dowIdx === 6 || i === days.length - 1) {
      const wNum = days[start].weekNum;
      ranges.push({
        id: `w${wNum}`,
        label: `Sem ${wNum} (${days[start].key}–${days[i].key})`,
        days: days.slice(start, i + 1)
      });
      start = i + 1;
    }
  }
  return ranges;
}
