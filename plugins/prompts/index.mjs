// “常用指令”：把常说的一大段要求存起来，起个名字，以后说名字就行。哪个 Agent 都能用，换了工作区也在。
export const name = '常用指令'
export const about = '保存常用的要求，之后说出名称即可使用，所有工作区和 Agent 通用。例如“把这段要求存为‘代码审查’”，以后说“按‘代码审查’检查这次改动”。'
export const icon = 'M4.500 2.800h9a1 1 0 0 1 1 1v11.400L9 12l-5.500 3.200V3.800a1 1 0 0 1 1-1zM6.500 6h5M6.500 8.700h3'

const MOST = 100, LONG = 8000
const fail = (x) => { throw Object.assign(new Error(x), { stack: '' }) } // 给人看的话，不带第几行
const list = (m) => m.state.list ??= []
const title = (x) => String(x ?? '').replace(/\s+/g, ' ').trim().replace(/^[“”"'「『‘’]+|[“”"'」』‘’]+$/g, '').slice(0, 30) || fail('请写指令的名称')
const same = (x) => x.replace(/\s/g, '').toLowerCase()
const exact = (m, t) => list(m).find((p) => same(p.t) === same(t))
/** 按名字找。差一点也认得，像的不止一个就不猜 */
function find(m, x) {
  const t = title(x), p = exact(m, t); if (p) return p; const near = list(m).filter((p) => same(p.t).includes(same(t)) || same(t).includes(same(p.t))); return near.length === 1 ? near[0] : fail(`没有叫“${t}”的常用指令。${has(m)}`)
}
const has = (m) => list(m).length ? `现在有：${list(m).map((p) => p.t).join('、')}。` : '现在一条也没有。'

export const tools = {
  prompts_look: {
    t: '查看常用指令', read: true, in: { 'name?': '指令的名称。不写就列出全部名称' },
    about: (m) => `取出用户存好的常用指令。${has(m)}用户提到其中的名称，比如“按代码审查来”“用发版说明那条”，先用它取出全文，再照着做。用户这次另外说了什么，以这次说的为准。`,
    run: (a, m) => { if (!String(a.name ?? '').trim()) return has(m); const p = find(m, a.name); return `常用指令“${p.t}”：\n${p.x}` },
  },
  prompts_save: {
    t: '保存常用指令', in: { name: '名称，几个字，用户说了叫什么就用什么', text: '指令全文。用户给了原文就照原样存，不要改写或删减' },
    about: (m) => `存一条常用指令。只在用户说“把这段存为……”“以后我说……就这样做”时才用，不要自己决定存。同名的会换成新的。${has(m)}`,
    ask(a, m) { const p = exact(m, title(a.name)); return p && p.x !== String(a.text ?? '').trim() ? { t: `请求替换常用指令“${p.t}”`, code: String(a.text ?? '').trim() } : undefined },
    run(a, m) {
      const t = title(a.name), x = String(a.text ?? '').trim(), l = list(m), p = exact(m, t); if (!x) fail('text 要写指令全文'); if (x.length > LONG) fail(`一条最多 ${LONG} 个字，这条有 ${x.length} 个`)
      if (p) { const was = p.x; if (was === x) return `“${p.t}”本来就是这样，没有变。`; p.x = x; p.at = Date.now(); return `已替换“${p.t}”。原来的内容是：\n${was}` }
      if (l.length >= MOST) fail(`最多存 ${MOST} 条，请先删掉不用的`); l.push({ t, x, at: Date.now() }); return `已存为“${t}”。以后说这个名称就能用。`
    },
  },
  prompts_remove: {
    t: '删除常用指令', in: { name: '指令的名称' }, about: '删掉一条常用指令。只有用户明确说要删才用。',
    ask(a, m) { const p = find(m, a.name); return { t: `请求删除常用指令“${p.t}”`, code: p.x } },
    run(a, m) { const p = find(m, a.name); m.state.list = list(m).filter((x) => x !== p); return `已删除“${p.t}”。原来的内容是：\n${p.x}` },
  },
}
