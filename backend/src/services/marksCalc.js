// Percentage over the components actually entered, using the subject's configurable maxima.
const KEYS = ['ca1', 'ca2', 'ta', 'endSem'];
function calc(mark, maxMarks) {
  let total = 0, max = 0;
  for (const k of KEYS) if (mark[k] != null) { total += mark[k]; max += maxMarks[k]; }
  return { total, max, percent: max ? +(100 * total / max).toFixed(1) : null };
}
module.exports = { KEYS, calc };
