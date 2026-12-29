'use strict'
const WHO = { claude: 'Claude Code', codex: 'Codex', harness: 'Harness' }
/** 按量计费的。只有选了它，或者写了 @Harness 才会用 */
const PAID = ['harness'], FREE = Object.keys(WHO).filter((a) => !PAID.includes(a))
/** 话里叫了谁来做事，按先后排。光是提到名字不算，比如“把 README 里的 Codex 改成大写” */
function called(t) {
  // 英文只认说得明白的：hand it to Codex、have Codex review it；“the Codex review page”不算
  const EN1 = '(?:hand|pass|give|send)(?:\\s+(?:it|this|that|them))?(?:\\s+(?:off|over))?\\s+to', EN2 = 'do|does|reviews?|checks?|fix(?:es)?|writes?|tests?|changes?|edits?|makes?|builds?|implements?|finish(?:es)?|continues?|looks?|verify|verifies|refactors?|updates?|adds?|removes?'
  const verb = '来|先|再|去|你|帮|接着|继续|负责|检查|复查|核对|看|修|做|查|审|写|改|测', out = []
  for (const [a, n] of [['claude', 'claude(?:\\s*code)?'], ['codex', 'codex']]) {
    const m = new RegExp(`(?:@|让|叫|请|给|由|找|换|麻烦)\\s*${n}(?![\\w-])|(?<![\\w-])${n}\\s*(?:${verb})(?!的|过|成|为|到)|(?:^|[。！？!?；;\\n]|\\.\\s)\\s*${n}\\s*[，,：:]|${EN1}\\s*${n}(?![\\w-])|(?:ask|let|have|get|tell|then|and)\\s+${n}\\s+(?:to\\s+)?(?:${EN2})\\b`, 'i').exec(t)
    if (m) out.push([a, m.index])
  }
  const at = /@harness(?![\w-])/i.exec(t); if (at) out.push(['harness', at.index])
  return out.sort((x, y) => x[1] - y[1]).map(([a]) => a)
}
