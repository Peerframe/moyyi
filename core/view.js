// 预览：把一次改动里的页面和图片整理成一份，交给界面画。“修改前”用的是动手前留的那份副本，不用再存一遍。
// 页面里的样式和图片都塞进同一份里，脚本、外部资源、内嵌的别的页面一律去掉：界面那边不联网，也不运行它。
import { readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, normalize } from 'node:path'
import { inside } from './safe.js'

const PIC = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', ico: 'image/x-icon' }
const ONE = 6e6, ALL = 14e6, MANY = 120 // 单个文件、一共多大、最多几个
const ext = (p) => extname(p).slice(1).toLowerCase()
export const kind = (p) => /^html?$/.test(ext(p)) ? 'page' : PIC[ext(p)] && ext(p) !== 'ico' ? 'pic' : /^(md|markdown)$/.test(ext(p)) ? 'doc' : undefined

/** 按路径取文件。old 是改动前的样子：[路径, 内容在哪]，空的是那时还没有；没列出来的就是没变过，用现在的 */
export function reader(ws, old) {
  return (p) => { if (old?.has(p)) { const f = old.get(p); if (!f) return; try { return readFileSync(f) } catch { return } } const f = join(ws, p); if (!inside(f, ws)) return; try { const s = statSync(f); return s.isFile() && s.size <= ONE ? readFileSync(f) : undefined } catch {} }
}

/** 页面 → 一份不靠别的文件的页面。blank 是去掉脚本以后什么都不剩 */
export function page(p, get) {
  const src = get(p); if (!src) return; let sum = src.length, n = 0; const had = new Map(), top = dirname(p) === '.' ? '' : dirname(p)
  const take = (u, dir) => {
    u = u.trim().replace(/&amp;/g, '&'); if (!u || /^([a-z][\w+.-]*:|\/\/|#)/i.test(u)) return; let x = u.replace(/[?#].*$/, ''); try { x = decodeURIComponent(x) } catch {}
    // 从根写起的，先当作在工作区里，再到放静态文件的地方找
    for (const at of x[0] === '/' ? [top, '', 'public', 'static', 'src'] : [dir]) { const f = normalize(join(at, x)); if (f.startsWith('..')) continue; if (had.has(f)) return { f, d: had.get(f) }; const d = get(f); if (d) { if (n >= MANY || sum + d.length > ALL) return; n++; sum += d.length; had.set(f, d); return { f, d } } }
  }
  const pic = (u, dir) => { const t = PIC[ext(u.replace(/[?#].*$/, ''))], r = t && take(u, dir); return r && `data:${t};base64,${r.d.toString('base64')}` }
  const css = (x, dir, deep = 0) => x.replace(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/gi, (_, u, m) => { const r = deep < 4 && take(u, dir); return r ? wrap(css(r.d.toString(), dirname(r.f), deep + 1), m.trim()) : '' })
    .replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)/gi, (all, a, b, c) => { const u = (a ?? b ?? c).trim(); if (/^(data:|#)/i.test(u)) return all; const d = pic(u, dir); return d ? `url("${d}")` : 'none' })
  const wrap = (x, m) => m ? `@media ${m}{${x}}` : x, safe = (x) => x.replace(/<\/style/gi, '<\\/style')
  const attr = (t, k) => { const m = new RegExp(`\\s${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(t); return m && (m[1] ?? m[2] ?? m[3]) }
  const raw = src.toString().replace(/^\uFEFF/, ''), js = /<script\b/i.test(raw)
  let out = raw.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|noscript|iframe|object|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '').replace(/<(?:script|iframe|object|embed|base|frame)\b[^>]*>/gi, '').replace(/<meta\b[^>]*http-equiv[^>]*>/gi, '')
  out = out.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (_, a, x, z) => a + safe(css(x, top)) + z)
  out = out.replace(/<link\b[^>]*>/gi, (t) => { if (!/\bstylesheet\b/i.test(attr(t, 'rel') ?? '')) return ''; const r = take(attr(t, 'href') ?? '', top), m = attr(t, 'media'); return r ? `<style${m ? ` media="${m.replace(/"/g, '')}"` : ''}>${safe(css(r.d.toString(), dirname(r.f)))}</style>` : '' })
  out = out.replace(/<(img|source|video|audio|image|input)\b[^>]*>/gi, (t) => t.replace(/\ssrcset\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/(\s(?:src|poster|xlink:href|href)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (all, k, a, b, c) => { const u = a ?? b ?? c; if (/^data:image\//i.test(u)) return all; const d = pic(u, top); return d ? `${k}"${d}"` : '' }))
  out = out.replace(/(\sstyle\s*=\s*)"([^"]*url\([^"]*)"/gi, (_, k, x) => `${k}"${css(x.replace(/&quot;/g, "'"), top).replace(/"/g, "'")}"`)
  const body = /<body\b[^>]*>([\s\S]*)/i.exec(out)?.[1] ?? out.replace(/<head\b[\s\S]*?<\/head\s*>/i, ''), bare = body.replace(/<style\b[\s\S]*?<\/style\s*>/gi, '')
  if (js && !/<(img|svg|canvas|video|input)\b/i.test(bare) && !bare.replace(/<[^>]*>|&nbsp;|\s/g, '')) return { blank: 1 }
  return { html: out }
}

/** 一个文件画给你看的样子 */
export function view(p, get) {
  const k = kind(p); if (k === 'page') return page(p, get) ?? {}
  const d = get(p); return !d ? {} : k === 'pic' ? { url: `data:${PIC[ext(p)]};base64,${d.toString('base64')}` } : k === 'doc' ? { x: d.toString('utf8', 0, 60000) } : {}
}
/** 这些改过的文件里，哪些有样子可看。只改了样式的，找离它最近的那个首页 */
export function shows(files, ws) {
  const l = files.filter((f) => !f.gone && f.p[0] !== '/' && kind(f.p)).map((f) => f.p), rank = (p) => ({ page: 0, pic: 2, doc: 3 })[kind(p)] + (kind(p) === 'page' && !/^index\.html?$/i.test(basename(p)) ? 1 : 0)
  if (!l.some((p) => kind(p) === 'page')) for (const f of files) if (!f.gone && ext(f.p) === 'css' && f.p[0] !== '/') { for (let d = dirname(f.p); ; d = dirname(d)) { const p = d === '.' ? 'index.html' : join(d, 'index.html'); try { if (statSync(join(ws, p)).isFile()) { if (!l.includes(p)) l.push(p); break } } catch {} if (d === '.') break } }
  return l.sort((a, b) => rank(a) - rank(b) || a.split('/').length - b.split('/').length).slice(0, 12)
}
