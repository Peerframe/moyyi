// “应用”：清单和收藏夹放在一处。左侧有一页能看能改；在对话里说一句，Agent 也能往里加。
// 文字都在 moyyi.state 里，图片在旁边的 pics/ 里。
import { randomUUID } from 'node:crypto'
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'

export const about = '统一管理清单和收藏夹。可以在侧边栏的“应用”中查看和编辑，也可以在对话中让 Agent 添加，例如“把这个链接收进灵感库”。'
export const icon = 'M4 3.500h10a1 1 0 0 1 1 1v2H3v-2a1 1 0 0 1 1-1zM4 6.500v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-7M7.500 9.500h3'

const KIND = { list: '清单', box: '收藏夹' }, PIC = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', gif: 'gif', webp: 'webp' }, SIDE = 8, PART = 3e6, BIG = 2e7
const fail = (x) => { throw Object.assign(new Error(x), { stack: '' }) } // 给人看的话，不带第几行
const text = (x, n) => String(x ?? '').replace(/\r\n?/g, '\n').trim().slice(0, n)
const line = (x, n) => text(x, 6000).replace(/\s*\n\s*/g, ' ').slice(0, n)
const open = (m) => { const s = m.state; s.n ??= 0; s.apps ??= []; s.items ??= []; return s }
/** 链接只认 http 和 https；光写了 example.com 就补上 */
function link(x) {
  const u = text(x, 2048); if (!u) return ''
  try { const p = new URL(/^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]|$)/.test(u) ? 'https://' + u : u); if (/^https?:$/.test(p.protocol) && p.hostname) return p.href } catch {}
  return fail('链接要以 http:// 或 https:// 开头')
}
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }

/* 应用 */
const same = (x) => text(x, 60).replace(/[\s“”"'「」《》]/g, '').toLowerCase()
/** 按名字找。写得差一点也认得出来，比如“灵感”就是“灵感库”；像的不止一个就不猜 */
function named(s, t) {
  const k = same(t), all = s.apps.find((a) => same(a.t) === k); if (all || !k) return all
  const near = s.apps.filter((a) => same(a.t).includes(k) || k.includes(same(a.t))); return near.length === 1 ? near[0] : undefined
}
const one = (s, id) => s.apps.find((a) => a.id === id) ?? fail('应用不存在')
const title = (s, t, self) => { const n = line(t, 20) || fail('请输入名称'); if (s.apps.some((a) => a !== self && same(a.t) === same(n))) fail(`已经有“${n}”了，换个名字`); return n }
function make(m, { t, kind }) {
  const s = open(m), n = title(s, t); if (!Object.hasOwn(KIND, kind)) fail('要选清单，还是收藏夹')
  const a = { id: 'a' + ++s.n, t: n, kind, at: Date.now() }; s.apps.push(a); return a
}
/** 置顶的放到左侧自己的入口下面 */
const side = (m) => m.side({ t: '置顶应用', l: open(m).apps.filter((a) => a.pin).map(({ id, t }) => ({ id, t })) })

/* 里面的一条 */
const item = (s, id) => s.items.find((i) => i.id === Number(id)) ?? fail('内容不存在')
const spot = (m, f) => join(m.dir, 'pics', f)
const ready = (m) => mkdirSync(join(m.dir, 'pics'), { recursive: true })
/** 页面给的图是 data: 开头的一串，Agent 给的是文件在哪 */
function picture(m, x) {
  const g = /^data:image\/(png|jpeg|gif|webp);base64,/.exec(String(x).slice(0, 40)); ready(m)
  if (g) { const f = `${randomUUID().slice(0, 13)}.${g[1] === 'jpeg' ? 'jpg' : g[1]}`; writeFileSync(spot(m, f), Buffer.from(x.slice(g[0].length), 'base64')); return f }
  const e = extname(x).slice(1).toLowerCase(); if (!Object.hasOwn(PIC, e)) fail(`${x} 不是图片，只收 png、jpg、gif、webp`)
  if (!existsSync(x)) fail(`找不到图片 ${x}`); if (statSync(x).size > BIG) fail('图片太大了，要在 20 MB 以内'); const f = `${randomUUID().slice(0, 13)}.${e}`; copyFileSync(x, spot(m, f)); return f
}
const unpic = (m, i) => { for (const f of [i.pic, i.small]) if (f) rmSync(spot(m, f), { force: true }); delete i.pic; delete i.small }
/** 新的一条，或者改旧的。没写标题就拿链接、备注顶上 */
function fill(m, i, v) {
  const u = 'url' in v ? link(v.url) : i.url ?? '', x = 'x' in v ? text(v.x, 6000) : i.x ?? '', t = 't' in v ? line(v.t, 150) : i.t ?? '', pic = v.pic ? picture(m, v.pic) : undefined
  if (!t && !u && !x && !pic && !(i.pic && v.pic !== '')) fail('请输入内容')
  if (pic || v.pic === '') unpic(m, i); if (pic) i.pic = pic
  i.t = t || (u ? host(u) : line(x, 40)) || '一张图'; for (const [k, y] of [['url', u], ['x', x], ['tag', 'tag' in v ? line(v.tag, 32) : i.tag ?? '']]) if (y) i[k] = y; else delete i[k]
  return i
}
const fresh = (s, a) => ({ id: ++s.n, app: a.id, at: Date.now() })
const mark = (i, k, on) => { if (on) i[k] = Date.now(); else delete i[k] }
const cut = (m, ids) => { const s = open(m); for (const id of ids) unpic(m, item(s, id)); s.items = s.items.filter((i) => !ids.includes(i.id)) }

/* 给页面用 */
const view = (m, at) => {
  const s = open(m), n = {}, left = {}; for (const i of s.items) { n[i.app] = (n[i.app] ?? 0) + 1; if (!i.done) left[i.app] = (left[i.app] ?? 0) + 1 }
  const a = s.apps.find((x) => x.id === at); return { apps: s.apps.map(({ id, t, kind, pin }) => ({ id, t, kind, pin: !!pin, n: n[id] ?? 0, left: left[id] ?? 0 })), at: a?.id, items: a ? s.items.filter((i) => i.app === a.id) : [], draft: s.draft }
}
const DO = {
  make: (m, a) => make(m, a).id,
  name: (m, a) => { const s = open(m), x = one(s, a.id); x.t = title(s, a.t, x); side(m) },
  pin: (m, a) => { const s = open(m), x = one(s, a.id); if (a.on && !x.pin && s.apps.filter((y) => y.pin).length >= SIDE) fail(`侧边栏最多固定 ${SIDE} 个，请先移除一个`); if (a.on) x.pin = true; else delete x.pin; side(m) },
  drop: (m, a) => { const s = open(m), x = one(s, a.id); cut(m, s.items.filter((i) => i.app === x.id).map((i) => i.id)); s.apps = s.apps.filter((y) => y !== x); side(m) },
  put: (m, a) => { const s = open(m), v = a.v ?? {}; if (a.id) fill(m, item(s, a.id), v); else { const p = one(s, a.app), n = s.n; try { s.items.unshift(fill(m, fresh(s, p), v)) } catch (e) { s.n = n; throw e } } if (s.draft?.k === `${a.app}:${a.id ?? ''}`) delete s.draft },
  done: (m, a) => mark(item(open(m), a.id), 'done', a.on),
  star: (m, a) => mark(item(open(m), a.id), 'star', a.on),
  cut: (m, a) => cut(m, [item(open(m), a.id).id]),
  // 填到一半走开了，下次打开还在。图片不留
  keep: (m, a) => { const s = open(m); if (a.draft) s.draft = a.draft; else delete s.draft },
  small: (m, a) => { const i = item(open(m), a.id); if (i.pic === a.f && !i.small) i.small = picture(m, a.pic) },
}
/** 一张图，一次给一段，大图也送得过去 */
function pic(m, a) {
  const i = item(open(m), a.id), f = !a.full && i.small || i.pic || fail('没有图'), d = openSync(spot(m, f)), at = a.i * PART
  try { const all = statSync(spot(m, f)).size, b = Buffer.alloc(Math.min(PART, Math.max(0, all - at))); readSync(d, b, 0, b.length, at); return { head: at ? '' : `data:image/${PIC[extname(f).slice(1)]};base64,`, b: b.toString('base64'), more: at + b.length < all, small: f === i.small, f: i.pic } } finally { closeSync(d) }
}
export async function page(ask, moyyi) {
  const { do: k, at, ...a } = ask ?? {}; if (k === 'pic') return pic(moyyi, a); if (k && !Object.hasOwn(DO, k)) fail('页面与插件版本不一致，请重新启用插件')
  const to = k ? DO[k](moyyi, a) : undefined; return view(moyyi, k === 'make' ? to : at)
}

/* 给 Agent 用 */
const count = (s, a) => { const l = s.items.filter((i) => i.app === a.id), n = l.filter((i) => !i.done).length; return a.kind === 'list' && n < l.length ? `${l.length} 条，还剩 ${n} 条没做完` : `${l.length} 条` }
const has = (m) => { const s = open(m); return s.apps.length ? `现在有：${s.apps.map((a) => `${a.t}（${KIND[a.kind]}，${count(s, a)}）`).join('、')}。` : '现在一个应用也没有。' }
const say = (a, i) => [`#${i.id} ${a.kind === 'list' ? i.done ? '[做完了] ' : '[没做完] ' : ''}${i.t}`, i.url, i.tag && `标签：${i.tag}`, i.star && '加了星', i.pic && '有图', i.x && `备注：${line(i.x, 300)}`].filter(Boolean).join(' · ')
const kindOf = (x) => Object.keys(KIND).find((k) => k === x || KIND[k] === x) ?? fail('kind 要写“清单”或“收藏夹”')
const ids = (s, a) => { const l = [...new Set([a.ids].flat().map(Number))]; if (!l.length || l.some((x) => !x)) fail('ids 要写编号，先用 apps_look 看'); for (const x of l) if (!s.items.some((i) => i.id === x)) fail(`没有 #${x} 这一条，先用 apps_look 看编号`); return l }
const FIELDS = { title: { type: 'string', description: '标题，一句话' }, link: { type: 'string', description: '网址' }, note: { type: 'string', description: '备注' }, tag: { type: 'string', description: '一个标签' }, picture: { type: 'string', description: '图片：电脑上的完整路径；用户在对话里附的图写“附图1”“附图2”' } }
/** Agent 那边的叫法 → 存的时候的叫法 */
const from = (v, c) => { const o = {}; for (const [k, to] of [['title', 't'], ['link', 'url'], ['note', 'x'], ['tag', 'tag'], ['picture', 'pic']]) if (v[k] !== undefined) o[to] = v[k]; const n = /^附图\s*(\d+)$/.exec(o.pic ?? '')?.[1]; if (n) o.pic = c?.pics?.[n - 1] ?? fail(`没有附图${n}`); return o }

export const tools = {
  apps_look: {
    t: '看“应用”里的东西', read: true,
    about: (m) => `看用户存在 Moyyi“应用”里的东西，有清单和收藏夹两种。${has(m)}不带 app 就列出有哪些应用；带上 app 就列出里面的内容，# 后面是编号。`,
    in: { 'app?': '应用的名字', 'find?': '只看含有这些字的', 'left?': { type: 'boolean', description: '只看清单里没做完的' } },
    run(a, m) {
      const s = open(m); if (!text(a.app, 60)) return has(m); const p = named(s, a.app) ?? fail(`没有叫“${a.app}”的应用。${has(m)}`), w = line(a.find, 200).toLowerCase().split(' ').filter(Boolean)
      const l = s.items.filter((i) => i.app === p.id && !(a.left && i.done) && w.every((k) => [i.t, i.x, i.url, i.tag].join('\n').toLowerCase().includes(k))); return `${p.t}（${KIND[p.kind]}，${count(s, p)}）${l.length ? '：\n' + l.slice(0, 80).map((i) => say(p, i)).join('\n') + (l.length > 80 ? `\n还有 ${l.length - 80} 条没有列出来，用 find 缩小范围` : '') : w.length || a.left ? '里没有符合的' : '里还没有内容'}`
    },
  },
  apps_add: {
    t: '往“应用”里加',
    about: (m) => `往用户的“应用”里加东西。用户说“收进灵感库”“记到清单里”“建一个观影清单”这类话时用它，不要另外建文件。${has(m)}要放进去的应用还没有，就带上 kind，会一起建好。`,
    in: { app: '应用的名字', items: { type: 'array', description: '要加的，按顺序。只建应用、先不加东西就给空的', items: { type: 'object', properties: FIELDS } }, 'kind?': { type: 'string', enum: ['清单', '收藏夹'], description: '应用还没有时才写。清单：一条一条，做完打勾；收藏夹：链接、图片和想法' } },
    run(a, m, c) {
      const s = open(m), l = [a.items ?? []].flat().map((v) => typeof v === 'string' ? { title: v } : v ?? {}); let p = named(s, a.app), made = false; if (!p) { if (!a.kind) fail(`没有叫“${line(a.app, 60)}”的应用。${has(m)}要新建，就带上 kind 再来一次。`); p = make(m, { t: a.app, kind: kindOf(a.kind) }); made = true } else if (!l.length) return `“${p.t}”本来就有，${count(s, p)}。`
      const got = [], old = [], bad = []
      for (const v of l) {
        try { const o = from(v, c), u = o.url ? link(o.url) : '', t = line(o.t, 150), dup = [...got, ...s.items].find((i) => i.app === p.id && (u ? i.url === u : !o.pic && t && i.t === t && !i.done)); if (dup) old.push(dup); else got.push(fill(m, fresh(s, p), o)) } catch (e) { bad.push(`“${line(v.title ?? v.link ?? v.picture, 40)}”没加上：${e.message}`) }
      }
      s.items.unshift(...got); if (bad.length && !got.length && !old.length) fail(bad.join('\n'))
      return { text: [made && `建好了“${p.t}”（${KIND[p.kind]}）。`, got.length && `加进“${p.t}”了：${got.map((i) => `#${i.id} ${i.t}`).join('、')}。现在 ${count(s, p)}。`, old.length && `本来就有，没有重复加：${old.map((i) => `#${i.id} ${i.t}`).join('、')}。`, ...bad].filter(Boolean).join('\n'), go: { id: p.id, t: p.t, n: got.length } }
    },
  },
  apps_change: {
    t: '改“应用”里的内容',
    about: '改用户“应用”里的内容：打勾、加星、改字、换图。先用 apps_look 看编号。一次给几个编号，就一起打勾或加星。',
    in: { ids: { type: 'array', items: { type: 'integer' }, description: '编号' }, 'done?': { type: 'boolean', description: '清单里的，做完了没有' }, 'star?': { type: 'boolean', description: '要不要加星' }, ...Object.fromEntries(Object.entries(FIELDS).map(([k, v]) => [k + '?', v])) },
    run(a, m, c) {
      const s = open(m), l = ids(s, a), o = from(a, c); if (Object.keys(o).length && l.length > 1) fail('改字、换图一次只能改一条')
      for (const x of l) { const i = item(s, x); if (Object.keys(o).length) fill(m, i, o); for (const k of ['done', 'star']) if (typeof a[k] === 'boolean') mark(i, k, a[k]) }
      const i = item(s, l[0]), p = one(s, i.app); return { text: `改好了：\n${l.map((x) => say(p, item(s, x))).join('\n')}`, go: { id: p.id, t: p.t } }
    },
  },
  apps_remove: {
    t: '从“应用”里删掉',
    about: '从用户的“应用”里删掉几条。用户明确说要删才用，删之前 Moyyi 会先问用户。先用 apps_look 看编号。做完了的只要打勾，不用删。',
    in: { ids: { type: 'array', items: { type: 'integer' }, description: '编号' } },
    ask(a, m) { const s = open(m), l = ids(s, a).map((x) => item(s, x)); return { t: `请求从“${one(s, l[0].app).t}”中删除 ${l.length} 条内容`, code: l.map((i) => i.t).join('\n') } },
    run(a, m) { const s = open(m), l = ids(s, a), p = one(s, item(s, l[0]).app), t = l.map((x) => item(s, x).t); cut(m, l); return { text: `删掉了：${t.join('、')}。“${p.t}”现在 ${count(s, p)}。`, go: { id: p.id, t: p.t } } },
  },
}
