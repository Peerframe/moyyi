'use strict'
/** 小号 Markdown：标题、列表、代码、表格、引用、加粗、链接。认不出来的照原样显示。 */
function md(src, link, copy) {
  const inline = (s) => {
    const out = [], re = /(`+)([\s\S]+?)\1|\*\*([\s\S]+?)\*\*|(?<![\w*])\*([^*\n]+?)\*(?![\w*])|\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()，。；：、！？）”]+)/g; let m, at = 0
    while ((m = re.exec(s))) {
      if (m.index > at) out.push(s.slice(at, m.index)); at = re.lastIndex
      if (m[2] !== undefined) out.push(h('code', null, m[2])); else if (m[3] !== undefined) out.push(h('b', null, inline(m[3]))); else if (m[4] !== undefined) out.push(h('em', null, m[4]))
      else { const u = m[6] ?? m[7]; out.push(/^https?:\/\//.test(u) ? h('a', { href: u, title: u, onclick: (e) => { e.preventDefault(); link(u) } }, m[5] ?? u) : h('code', null, m[5])) }
    }
    if (at < s.length) out.push(s.slice(at)); return out
  }
  const L = src.replace(/\r/g, '').split('\n'), out = []; let i = 0
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((x) => inline(x.trim()))
  const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/
  const list = (dep) => {
    const first = item.exec(L[i]), num = /\d/.test(first[2]), li = []
    while (i < L.length) {
      const m = item.exec(L[i])
      if (m && m[1].length >= dep + 2 && li.length) { li.at(-1).push(list(m[1].length)); continue }
      if (m && m[1].length >= dep - 1 && /\d/.test(m[2]) === num) { li.push([inline(m[3].replace(/^\[([ x])\]\s/i, (_, x) => x === ' ' ? '☐ ' : '☑ '))]); i++; continue }
      if (!m && L[i].trim() && /^\s{2,}/.test(L[i]) && li.length) { li.at(-1).push(' ', inline(L[i].trim())); i++; continue }
      if (!L[i].trim() && item.exec(L[i + 1] ?? '')?.[1].length >= dep) { i++; continue }
      break
    }
    return h(num ? 'ol' : 'ul', num ? { start: parseInt(first[2]) } : null, li.map((x) => h('li', null, x)))
  }
  while (i < L.length) {
    const l = L[i]; let m
    if (!l.trim()) { i++; continue }
    if ((m = /^\s*(```+|~~~+)/.exec(l))) { const b = []; i++; while (i < L.length && !L[i].trim().startsWith(m[1])) b.push(L[i++]); i++; out.push(h('div', { class: 'cb' }, h('pre', null, h('code', null, b.join('\n'))), copy?.(b.join('\n')))); continue }
    if ((m = /^#{1,6}\s+(.*?)#*$/.exec(l))) { out.push(h('h3', null, inline(m[1]))); i++; continue }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push(h('hr')); i++; continue }
    if (item.test(l)) { out.push(list(item.exec(l)[1].length)); continue }
    if (/^\s*>/.test(l)) { const b = []; while (i < L.length && /^\s*>/.test(L[i])) b.push(L[i++].replace(/^\s*>\s?/, '')); out.push(h('blockquote', null, md(b.join('\n'), link, copy))); continue }
    if (l.includes('|') && /^\s*\|?[\s:|-]*-[\s:|-]*$/.test(L[i + 1] ?? '') && L[i + 1].includes('|')) { const hd = cells(l), rows = []; i += 2; while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(cells(L[i++])); out.push(h('div', { class: 'tw' }, h('table', null, h('thead', null, h('tr', null, hd.map((c) => h('th', null, c)))), h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => h('td', null, c)))))))); continue }
    const b = []; while (i < L.length && L[i].trim() && !/^\s*(```|~~~|#{1,6}\s|>)/.test(L[i]) && !(b.length && item.test(L[i]))) b.push(L[i++]); if (!b.length) b.push(L[i++])
    out.push(h('p', null, inline(b.join('\n'))))
  }
  return out
}
