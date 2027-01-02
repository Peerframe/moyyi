// 英文界面：用到的每句话都有英文，要填的内容一个不少，后台送来的话认得出来
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import '../ui/words.js'
const { EN, SAID, T, C, speak, Lang, says } = globalThis.Words, R = join(import.meta.dirname, '..'), ZH = /[\u3400-\u9fff\u3000-\u303f\uff01-\uff5e]/

/** 把 T('…') 和 T`…` 里的那句找出来，${} 换成 {}，里面套着的也找 */
function said(src) {
  const out = []; let i = 0
  const quote = (q) => { let s = ''; i++; while (src[i] !== q) { if (src[i] === '\\') { s += src[i + 1] === 'n' ? '\n' : src[i + 1]; i += 2 } else s += src[i++] } i++; return s }
  const tpl = () => { let s = ''; i++; while (src[i] !== '`') { if (src[i] === '\\') { s += src[i + 1]; i += 2 } else if (src.startsWith('${', i)) { i += 2; code('}'); i++; s += '{}' } else s += src[i++] } i++; return s }
  const code = (end) => { let d = 0; while (i < src.length) {
    if (end && !d && src[i] === end) return; const w = !/[\w$.]/.test(src[i - 1] ?? ' ')
    if (w && src.startsWith("T('", i)) { i += 2; out.push(quote("'")) } else if (w && src.startsWith('T`', i)) { i++; out.push(tpl()) }
    else if (src.startsWith('/*', i)) i = src.indexOf('*/', i) + 2; else if (src.startsWith('// ', i)) i = src.indexOf('\n', i); else if (src[i] === '/' && /[(,=:&|!?]\s*$/.test(src.slice(Math.max(0, i - 4), i))) { i++; let c = 0; while (src[i] !== '/' || c) { if (src[i] === '\\') i++; else if (src[i] === '[') c = 1; else if (src[i] === ']') c = 0; i++ } i++ }
    else if (src[i] === "'" || src[i] === '"') quote(src[i]); else if (src[i] === '`') tpl(); else { if (src[i] === '{') d++; if (src[i] === '}') d--; i++ }
  } }
  code(); return out
}
const uses = readdirSync(join(R, 'ui')).filter((f) => f.endsWith('.js') && f !== 'words.js').flatMap((f) => said(readFileSync(join(R, 'ui', f), 'utf8')))
const holes = (s) => (s.match(/\{\}/g) ?? []).length, filled = (s) => { let i = -1; return new Set([...s.matchAll(/\{(\d*)\}/g)].map((m) => m[1] ? +m[1] : ++i)).size }

test('界面用到的每句话都有英文，表里也没有多出来的', () => {
  assert.ok(uses.length > 700, `只找到 ${uses.length} 句`); assert.deepEqual([...new Set(uses)].filter((k) => !(k in EN)), [], '缺英文')
  const used = new Set(uses); assert.deepEqual(Object.keys(EN).filter((k) => !used.has(k)), [], '已经没有用到')
})
test('英文里没有中文，要填的一个不少', () => { for (const [k, v] of [...Object.entries(EN), ...Object.entries(SAID)]) { assert.ok(!ZH.test(v), `${k} → ${v}`); assert.equal(filled(v), holes(k), `${k} → ${v}`) } })
test('内置插件的页面也一样', () => {
  const x = readFileSync(join(R, 'plugins/apps/page.html'), 'utf8'), js = x.slice(x.indexOf('<script>') + 8, x.lastIndexOf('</script>')), en = new Function(`return ${/const EN = (\{[\s\S]*?\n\})/.exec(js)[1]}`)()
  assert.deepEqual([...new Set(said(js.slice(js.indexOf('const put1'))))].filter((k) => !(k in en)), []); for (const [k, v] of Object.entries(en)) { assert.ok(!ZH.test(v), v); assert.equal(filled(v), holes(k), k) }
})
test('换语言马上生效；中文时原样，人写的话不动', () => {
  assert.equal(T('发送'), '发送'); assert.equal(C('Codex 未登录'), 'Codex 未登录'); assert.equal(speak('en'), true); assert.equal(speak('en'), false)
  try {
    assert.equal(T('发送'), 'Send'); assert.equal(T`${1} 个文件`, '1 file'); assert.equal(T`${2} 个文件`, '2 files'); assert.equal(T`已撤销“${'首屏'}”中 ${3} 个文件的改动`, 'Undid changes to 3 files in “首屏”'); assert.equal(T`${5} 小时##额度`, '5 hours'); assert.equal(T`${5} 小时前`, '5h ago')
    assert.equal(C('无法添加到 Codex：请输入完整的网址'), 'Can’t add it to Codex: Enter a complete URL'); assert.equal(C('已完成，修改 1 个文件'), 'Done, 1 file changed'); assert.equal(C('无法启动 Codex'), 'Can’t start Codex'); assert.equal(C('修好了，你看看'), '修好了，你看看'); assert.equal(C(undefined), undefined); assert.equal(C('读取：一段用户写的话'), '读取：一段用户写的话')
  } finally { speak('zh') }
  assert.equal(T`${5} 小时##额度`, '5 小时'); assert.equal(Lang.on, 'zh')
})
/** 后台送到界面的每一类话，抽着看能不能认出来 */
test('后台送来的话都有英文', () => {
  const src = readdirSync(join(R, 'core')).filter((f) => ['app.js', 'claude.js', 'codex.js', 'harness.js', 'link.js', 'tree.js', 'back.js', 'risk.js', 'memory.js', 'past.js', 'skills.js', 'service.js', 'kit.js', 'wire.js', 'line.js'].includes(f)).map((f) => readFileSync(join(R, 'core', f), 'utf8')).join('\n'), keys = new Set([...Object.keys(SAID), ...Object.keys(EN)]), lost = []
  for (const m of src.matchAll(/(?:\bx: |\bmore: |\btip\(|\bcut: |\bring\([\w]+, |\bbad: |\bt: |\bno: |\bask: |\bwhy: |\b(?:bad|no)\('\w*', (?:has \? )?|\['(?:url|key|)', |\bno: [^\n]{0,90}?\[')(?:'([^']*)'|`([^`]*)`)/g)) { const k = (m[1] ?? m[2]).replaceAll('\\n', '\n').replace(/\$\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}'); if (ZH.test(k) && !keys.has(k) && C1(k)) lost.push(k) }
  // 这几句要看填进去的是什么，下面分开看；“问”和给 Harness 的两个工具是写给 Agent 的
  assert.deepEqual(lost.filter((k) => !['问', '另一个对话正在此文件夹中运行，停止后才能{}', '{}：{} {}', '请求{}', '没有这个工具。先用 connector_tools 查看有哪些。', '查看连接器的工具', '使用连接器'].includes(k)), [])
  for (const k of ['另一个对话正在此文件夹中运行，停止后才能撤销', '另一个对话正在此文件夹中运行，停止后才能恢复', '另一个对话正在此文件夹中运行，停止后才能合并', '部分改动未恢复：a b.txt 之后又有改动', '未能恢复：a.txt 没有备份', '未能撤销：没有可撤销的改动', '未能撤销：a.txt 无法写入', '未能压缩：没有可压缩的内容', 'SKILL.md 开头缺少名称和说明', 'SKILL.md 缺少说明（description）', 'SKILL.md 缺少名称（name）']) assert.ok(!C1(k), k)
})
test('连接器的工具名换成看得懂的话，整句也有英文', () => {
  for (const [x, n, w] of [['notion-create-pages', 'notion', '新建页面'], ['createIssue', 'linear', '新建任务'], ['list_projects', 'vercel', '查看项目'], ['search', 'x', '搜索'], ['notion-duplicate-page', 'notion', '复制页面'], ['run_sql', 'supabase', ''], ['constructor', 'x', '']]) assert.equal(says(x, n), w, x)
  speak('en'); try { assert.equal(C('请求在 Notion 中新建页面'), 'Wants to create pages in Notion'); assert.equal(C('请求使用 Supabase 的 run_sql'), 'Wants to use run_sql from Supabase'); for (const k of ['Notion 需要重新登录', '已登录', '可以关闭这个页面，回到 Moyyi。', '无法连接 mcp.notion.com：HTTP 503', 'Codex 无法登录：没有回应', '标题', '关键词', '其余 3 项未显示']) assert.ok(!ZH.test(C(k)), k) } finally { speak('zh') }
})
/** 拼起来的句子也算认得出 */
const C1 = (k) => { speak('en'); try { return ZH.test(C(k.replaceAll('{}', 'x'))) } finally { speak('zh') } }
