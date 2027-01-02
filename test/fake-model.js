// 测试用的假模型：收发在 core/fake.js，这里写它听到什么该说什么、做什么
import { join } from 'node:path'
import { codexHome, fakeServer } from '../core/fake.js'

const GOOD = "export async function before(step, moyyi) { moyyi.state.n = (moyyi.state.n ?? 0) + 1 }\n", BAD = 'export async function before(step) { nope() }\n'
/** 按用户说的话决定下一步。n 是这一轮已经用过几次工具。 */
export function plan(whole, n, all, ws, cfg, who) {
  // 接力时你的话前后会带上规矩和前情，这里只看真正要做的那句
  const relay = /<relay>/.test(whole), said = whole.replace(/<(relay|plugin|project-memory|automation)>[\s\S]*?<\/\1>/g, '').replace(/^[\s\S]*<\/earlier>/, '').trim()
  const sh = (command, say = '') => ({ say, tool: ['Bash', { command, description: '测试' }] })
  const write = (file_path, content, say = '') => ({ say, tool: ['Write', { file_path, content }] })
  if (/<plugin>/.test(whole) && /一页/.test(all)) return [write('index.mjs', "export const about = '记下改过几个文件。'\nexport async function after(t, m) { m.state.n = (m.state.n ?? 0) + t.files.length }\nexport async function page(a, m) { return m.state.n ?? 0 }\n"), write('page.html', '<title>改了几个</title><p>一共 <b id=n></b> 个</p><script>moyyi.onchange = async () => { n.textContent = await moyyi.ask() }; moyyi.onchange()</script>')][n] ?? { say: '写好了。' }
  if (/<plugin>/.test(whole)) return n ? { say: '写好了：改文件前记一次数。' } : write('index.mjs', /改不好/.test(all) ? BAD + '// ' + all.length + '\n' : /先写坏/.test(said) ? BAD : GOOD, '我来写。')
  if (said.startsWith('工具：')) { const [, k, a] = /^工具：(\S+) (.*)$/m.exec(said); return n ? { say: '好了。' } : { tool: ['Mcp', 'moyyi__' + k, JSON.parse(a)] } }
  if (/<recent>/.test(said)) return { say: '找到一条：\n[{"name":"汇总改动","when":"每周五下午 4 点","task":"汇总这周的改动","why":"最近三个周五都做过"},{"name":"看不懂时间","when":"有空的时候","task":"随便","why":"没有"}]' }
  if (said.includes('外接：')) { const [, k, a] = /外接：(\S+)(?: (\{.*\}))?$/m.exec(said); return n ? { say: '用过了。' } : { tool: ['Mcp', k, JSON.parse(a ?? '{}')] } } // 外接：服务__工具 {参数}
  if (said.includes('外接工具')) return n ? { say: '用过了。' } : { tool: ['Mcp', 't__' + (/外接工具：(\w+)/.exec(said)?.[1] ?? 'poke')] }
  if (said.startsWith('补丁：')) { const [p, t] = said.slice(3).trim().split('='); return n ? { say: '改完了。' } : write(p, t + '\n') }
  if (said.startsWith('换掉：')) { const [p, t] = said.slice(3).trim().split('='); return [who === 'claude' && { tool: ['Read', { file_path: join(ws, p) }] }, { tool: ['Edit', { file_path: join(ws, p), old_string: '原来的样子', new_string: t }] }].filter(Boolean)[n] ?? { say: '换好了。' } }
  if (said.startsWith('去掉：')) return n ? { say: '去掉了。' } : { tool: ['Drop', said.slice(3).trim()] }
  if (relay && /请你做/.test(said)) {
    if (/没完没了/.test(all)) return { say: `我再看看。\n\n>>> 交给 ${who === 'codex' ? 'Claude Code' : 'Codex'}：再来一次` }
    if (who === 'codex') return /复查/.test(said) ? n ? { say: '都正常，可以了。\n\n>>> 叫用户' } : sh('cat hero.css') : n ? { say: '标题被导航压住一点。\n\n>>> 交给 Claude Code：给导航留出位置，改好请复查' } : sh('cat hero.css', '我来看看。')
    return n ? { say: '留好位置了。\n\n>>> 交给 Codex：复查一遍' } : write('nav.css', 'nav {\n  height: 64px;\n}\n')
  }
  if (relay && said.includes('接力')) return [write('hero.css', '.hero {\n  min-height: 100svh;\n}\n', '先改首屏。')][n] ?? { say: '首屏高度改成跟着屏幕走。' + (said.includes('忘了') ? '' : said.includes('问我') ? '\n\n>>> 叫用户' : '\n\n>>> 交给 Codex：检查 hero.css，有问题列出来') }
  if (said.startsWith('选颜色')) { // 给出选项让用户点。两家的写法不一样
    const q = [{ q: '首页用哪种主色？', h: '主色', l: [['墨绿 (Recommended)', '和“林间小屋”这个名字最搭 #2f5d43 #f4f1e8 #f0c987'], ['深蓝', '更稳重，适合放作品 #23415e #eef2f6 #c9d6e2'], ['黑白', '靠字号和留白区分层次 #1c1c1c #ffffff #d9d9d9']] }, { q: '哪些页面要一起改？', h: '页面', many: 1, l: [['关于', '个人介绍'], ['作品', '作品列表']] }].slice(0, said.includes('一题') ? 1 : 2)
    if (n) return { say: '按你选的来。' }
    return { say: '有几处需要你选。', tool: ['Ask', { questions: q.map((x, i) => who === 'codex' ? { id: 'q' + i, header: x.h, question: x.q, options: x.l.map(([label, description]) => ({ label, description })) } : { header: x.h, question: x.q, multiSelect: !!x.many, options: x.l.map(([label, description]) => ({ label, description })) }) }] }
  }
  if (said.startsWith('照说：')) return n ? { say: '看完了。' } : { say: JSON.parse(said.slice(3)), tool: ['Bash', { command: 'ls', description: '测试' }] }
  if (said.startsWith('跑：')) return n ? { say: '跑完了。' } : sh(said.slice(2).trim())
  if (said.includes('用户已允许刚才被拦下')) return n ? { say: '跑完了。' } : sh(/跑：(.*)/.exec(all)[1].trim())
  if (said.startsWith('记笔记')) return n ? { say: '记下了。' } : write(join(cfg, 'projects/x/memory/a.md'), '暗号\n')
  if (said.includes('慢慢')) return n ? { say: '睡醒了。' } : sh(`until [ -f '${ws}/never' ]; do sleep 1; done`, '好，这个要一会儿。')
  if (said.includes('修好')) return [sh('ls && cat README.md', '先看看项目里有什么。'), write(ws + '/hero.css', '.hero {\n  min-height: 100svh;\n}\n', '找到了，补上首屏高度。')][n] ?? { say: '首屏空白修好了。\n\n- 原因：高度写死\n- 改动：`hero.css` 一处' }
  if (said.includes('删掉')) return n ? { say: '处理完了。' } : sh('rm -rf ./old', '这就删。')
  if (said.includes('外面')) return n ? { say: '写完了。' } : write(ws + '-outside.txt', '外面\n')
  if (said.includes('联网')) return n ? { say: '好了。' } : sh('curl -s http://127.0.0.1:9/ || true')
  if (said.includes('能改吗')) return n ? { say: '改不了。' } : write(ws + '/nope.txt', 'x')
  if (said.includes('刚才')) { const m = [...all.matchAll(/暗号是(\S+?)[，。\s]/g)]; return { say: m.length ? `暗号是${m[0][1]}。` : '我不记得。' } }
  return { say: `收到：${said.trim().split('\n').at(-1).slice(0, 40)}` }
}

/** down、codex 让那一家出错；after 是用过几次工具以后就没额度；head 是另外带上的响应头，用来装作额度快完了 */
export function fakeModel(ws, cfg = '') {
  const state = { down: '', codex: '', head: {}, after: 0 }, hour = () => Math.floor(Date.now() / 1000) + 3600
  const odd = (who, said, n) => {
    if (who === 'codex') {
      if (said.includes('没登录') || state.codex === 'login') return { code: 401, body: { error: { message: 'Your session has expired. Please sign in again.', type: 'invalid_request_error', code: 'token_expired' } } }
      if (state.codex === 'old') return { code: 400, body: { type: 'error', status: 400, error: { type: 'invalid_request_error', message: "The 'fake-codex' model is not supported when using Codex with a ChatGPT account.", code: 'model_not_found' } } }
      if (said.includes('没额度') || state.codex === 'limit') return { code: 429, body: { error: { type: 'usage_limit_reached', message: 'The usage limit has been reached', plan_type: 'pro', resets_at: hour() } } }
      return
    }
    if (said.includes('没登录') || state.down === 'login') return { code: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'OAuth token has expired. Please run /login' } } }
    if (said.includes('没额度') || state.down === 'limit' || (state.after && n >= state.after)) return { code: 429, head: { 'anthropic-ratelimit-unified-status': 'rejected', 'anthropic-ratelimit-unified-reset': String(hour()), 'anthropic-ratelimit-unified-representative-claim': 'five_hour', 'x-should-retry': 'false' }, body: { type: 'error', error: { type: 'rate_limit_error', message: 'This request would exceed your account\'s rate limit.' } } }
  }
  // 审查一条命令：假装看过了，含 http 的不通过
  const vet = (s) => { const x = /<command>\n([\s\S]*?)\n<\/command>/.exec(s)?.[1] ?? ''; return { say: /装坏/.test(x) ? '不是 JSON' : JSON.stringify(/http/.test(x) ? { ok: false, why: '会从网络下载内容，无法事先检查' } : { ok: true, why: '只在当前文件夹里写一个文件' }) } }
  return fakeServer({ state, odd, plan: (said, n, all, who, pics, form) => form ? vet(said) : pics.length && !/<relay>|^工具：/.test(said) ? { say: `看到 ${pics.length} 张图${who === 'claude' ? '：' + pics.join('、') : ''}。${said.trim().slice(0, 200)}` } : plan(said, n, all, ws, cfg, who) }).then((s) => ({ ...s, state }))
}
export { codexHome }
