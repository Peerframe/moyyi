'use strict'
/* 自动化任务的时间：下一次是什么时候，从一句话里认出时间。界面和后台共用这一份，在后台是 globalThis.When */
globalThis.When = (() => {
  const ALL = [1, 2, 3, 4, 5, 6, 7]
  /** 从 t 往后，第一次是什么时候 */
  function nextAt(w, t = Date.now()) {
    const d = new Date(t); if (w.k === 'gap') { d.setMinutes(0, 0, 0); d.setHours(d.getHours() + w.n); return d.getTime() }
    const [hh, mm] = w.h.split(':').map(Number)
    for (let i = 0; i < 800; i++) { const e = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, hh, mm); if (e.getTime() > t && (w.k === 'month' ? e.getDate() === Math.min(w.n, new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate()) : w.d.includes(e.getDay() || 7))) return e.getTime() }
    return t
  }
  /** 从话里认出时间：每天早上 9 点、工作日 18:30、每周一三五上午十点、每月 1 号、每 2 小时。认出的那几个字记下位置 */
  const NUM = '〇一二三四五六七八九十', num1 = (s) => { if (/^\d+$/.test(s)) return +s; s = s.replace('两', '二'); const i = s.indexOf('十'); return i < 0 ? NUM.indexOf(s) : (i ? NUM.indexOf(s[0]) : 1) * 10 + (s[i + 1] ? NUM.indexOf(s[i + 1]) : 0) }
  const PART = { 凌晨: 2, 清晨: 7, 早上: 9, 早晨: 9, 上午: 9, 早: 9, 中午: 12, 下午: 15, 傍晚: 18, 晚上: 21, 夜里: 22, 晚: 21 }, CN = '[一二两三四五六七八九十]'
  function readCn(x) {
    const g = new RegExp(`每隔?\\s*(\\d{1,2}|${CN}{1,3})?\\s*个?(?:小时|钟头)`).exec(x)
    if (g) { const n = Math.min(24, Math.max(1, g[1] ? num1(g[1]) : 1)); return { w: { k: 'gap', n }, l: [[g.index, g.index + g[0].length]] } }
    const D = [[/每个?(?:天|日)|天天/, () => ({ k: 'day', d: ALL })], [/每(?=早|晚)/, () => ({ k: 'day', d: ALL })], [/(?:每个?)?工作日/, () => ({ k: 'day', d: [1, 2, 3, 4, 5] })], [/(?:每个?)?周末/, () => ({ k: 'day', d: [6, 7] })],
      [/每个?(?:周|星期|礼拜)([一二三四五六日天])\s*(?:到|至|-|~)\s*(?:周|星期|礼拜)?([一二三四五六日天])/, (m) => { const [a, z] = [m[1], m[2]].map((y) => '一二三四五六日'.indexOf(y.replace('天', '日')) + 1); return { k: 'day', d: ALL.filter((y) => a <= z ? y >= a && y <= z : y >= a || y <= z) } }],
      [/每个?(?:周|星期|礼拜)([一二三四五六日天](?:[、，,和及\s]*(?:周|星期)?[一二三四五六日天])*)(?!次)/, (m) => ({ k: 'day', d: [...new Set([...m[1].matchAll(/[一二三四五六日天]/g)].map((y) => '一二三四五六日'.indexOf(y[0].replace('天', '日')) + 1))].sort() })],
      [new RegExp(`每个?月(?:的)?\\s*(\\d{1,2}|${CN}{1,3})\\s*[号日]`), (m) => ({ k: 'month', n: Math.min(31, Math.max(1, num1(m[1]))) })], [/每个?月/, () => ({ k: 'month', n: 1 })], [/每个?(?:周|星期|礼拜)(?![一二三四五六日天])/, () => ({ k: 'day', d: [1] })]]
    let day, at; for (const [re, f] of D) { const m = re.exec(x); if (m) { day = f(m); at = [m.index, m.index + m[0].length]; break } }
    const TM = new RegExp(`(${Object.keys(PART).join('|')})?\\s*(?:(\\d{1,2})[:：](\\d{2})|(\\d{1,2}|${CN}{1,3})\\s*点钟?\\s*(半|一刻|三刻|\\d{1,2}(?=\\s*分)|\\d{2})?(?:\\s*分)?)`, 'g'); let hh, mm = 0, tm
    for (const m of x.matchAll(TM)) { const near = at && m.index >= at[1] && !x.slice(at[1], m.index).replace(/[\s的在，,]/g, ''); if (!m[1] && !m[2] && !near) continue; hh = m[2] ? +m[2] : num1(m[4]); mm = m[3] ? +m[3] : m[5] ? { 半: 30, 一刻: 15, 三刻: 45 }[m[5]] ?? +m[5] : 0; if (/下午|傍晚|晚|夜/.test(m[1] ?? '') && hh < 12) hh += 12; if (m[1] === '中午' && hh < 3) hh += 12; if (/凌晨|夜|晚/.test(m[1] ?? '') && (hh === 12 || hh === 24)) hh = 0; if (hh > 23 || mm > 59) { hh = undefined; continue } tm = [m.index + (m[0].length - m[0].trimStart().length), m.index + m[0].trimEnd().length]; break }
    if (hh === undefined && at) { const m = new RegExp(`^[\\s的]*(${Object.keys(PART).join('|')})`).exec(x.slice(at[1])); if (m) { hh = PART[m[1]]; tm = [at[1], at[1] + m[0].length] } }
    if (!day && hh === undefined) return null
    return { day, w: { ...(day ?? { k: 'day', d: ALL }), h: `${String(hh ?? 9).padStart(2, '0')}:${String(mm).padStart(2, '0')}` }, l: [at, tm].filter(Boolean).sort((a, b) => a[0] - b[0]) }
  }
  /** 去掉时间，剩下的是要做的事；第一句当名称 */
  const taskOf = (x, l = []) => { let t = x; for (const [a, b] of [...l].reverse()) t = t.slice(0, a) + t.slice(b); return t.trim().replace(/^[\s，,、。；;的时候都就]+/, '').replace(/[\s，,]+$/, '') }
  const titleOf = (x) => { const t = x.split(/[，。；\n,;]/)[0].trim(); let n = 0, i = 0; for (; i < t.length && n < 36; i++) n += t.charCodeAt(i) > 255 ? 2 : 1; return i < t.length ? t.slice(0, i).trimEnd() + '…' : t }
  /** 英文：every day at 9 am、weekdays 18:30、every Monday and Friday at 10、every 2 hours、monthly on the 1st */
  const ED = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], DW = '(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?s?'
  function readEn(x) {
    const s = x.toLowerCase(), pick = (re) => re.exec(s), at2 = (m) => [m.index, m.index + m[0].length], g = pick(/\b(?:every\s+(?:(\d{1,2})\s+)?hours?|hourly)\b/); if (g) return { w: { k: 'gap', n: Math.min(24, Math.max(1, +(g[1] ?? 1))) }, l: [at2(g)] }
    const D = [[/\b(?:every\s+weekday|(?:on\s+)?weekdays)\b/, () => ({ k: 'day', d: [1, 2, 3, 4, 5] })], [/\b(?:every\s+weekend|(?:on\s+)?weekends)\b/, () => ({ k: 'day', d: [6, 7] })], [/\b(?:every\s?day|daily|every\s+(?:morning|afternoon|evening|night))\b/, () => ({ k: 'day', d: ALL })],
      [/\b(?:every\s+month|monthly)(?:\s+on\s+(?:the|day)\s+(\d{1,2})(?:st|nd|rd|th)?)?\b/, (m) => ({ k: 'month', n: Math.min(31, Math.max(1, +(m[1] ?? 1))) })], [new RegExp(`\\b(?:every|on)\\s+${DW}(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)${DW})*\\b`), (m) => ({ k: 'day', d: ED.flatMap((d, i) => new RegExp(`\\b${d}`).test(m[0]) ? [i + 1] : []) })], [/\b(?:every\s+week|weekly)\b/, () => ({ k: 'day', d: [1] })]]
    let day, at; for (const [re, f] of D) { const m = pick(re); if (m) { day = f(m); at = at2(m); break } } if (!day) return null
    const t = /\b(?:at\s+)?(?:(\d{1,2}):(\d{2})\s*([ap]m)?|(\d{1,2})\s*([ap]m)|(noon|midnight))\b|\bat\s+(\d{1,2})\b/.exec(s); let hh = { morning: 9, afternoon: 15, evening: 18, night: 21 }[/^.{0,24}?\b(morning|afternoon|evening|night)\b/.exec(s.slice(at[0], at[1] + 12))?.[1]] ?? 9, mm = 0
    if (t) { const p = t[3] ?? t[5]; hh = t[6] ? t[6] === 'noon' ? 12 : 0 : +(t[1] ?? t[4] ?? t[7]); mm = +(t[2] ?? 0); if (p === 'pm' && hh < 12) hh += 12; if (p === 'am' && hh === 12) hh = 0; if (hh > 23 || mm > 59) { hh = 9; mm = 0 } }
    return { w: { ...day, h: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}` }, l: [at, t && at2(t)].filter(Boolean).sort((a, b) => a[0] - b[0]) }
  }
  /** 只认出几点、没认出哪天的，再按英文看一遍 */
  const readWhen = (x) => { const c = readCn(x), r = c?.day || c?.w.k === 'gap' ? c : readEn(x) ?? c; return r && { w: r.w, l: r.l } }
  return { nextAt, readWhen, taskOf, titleOf }
})()
