// 一条命令会碰到什么：连到哪里、会不会删东西、会不会发出去、碰不碰密钥文件。risk 管卡片上怎么写，must 和 keyed 管哪些每次都要问。
const RULES = [
  ['del', /(?<![\w./-])(?:rm|rmdir|unlink|trash|shred)(?:\s+-[\w-]+)+|(?<![\w./-])(?:rm|rmdir|unlink|trash|shred)(?=\s)|(?<![\w-])--?delete(?:-[a-z]+)?\b|\bgit\s+(?:rm|clean)(?:\s+-[\w-]+)*|\bgit\s+branch\s+-D\b|unlinkSync|rmSync|rmdirSync|os\.(?:remove|unlink)|rmtree/g],
  ['drop', /\bgit\s+(?:reset\s[^;&|\n]*--hard\b|checkout\s+(?:-f\b|--\s|\.(?=\s|$))|restore\b)/g],
  ['out', /\bgit\s+push\b|(?<![\w-])(?:npm|pnpm|yarn|bun|cargo|gem|twine)\s+(?:run\s+)?(?:publish|deploy|release|upload)\b|\bgh\s+(?:release|pr|issue|gist|repo)\s+(?:create|delete|edit|merge|close|comment)\b|\bdocker\s+push\b|(?<![\w-])(?:vercel|netlify|wrangler|firebase|fly|surge)\b[^;&|\n]*\b(?:deploy|publish|--prod)\b/g],
  ['root', /(?<![\w./-])(?:sudo|doas)(?=\s)/g],
]
const NET = /(?<![\w./-])(?:curl|wget|ssh|scp|sftp|ftp|nc|telnet|rsync(?=[^;&|\n]*(?:\S@\S|\S:\S|::))|gh|git\s+(?:push|pull|fetch|clone|ls-remote|submodule\s+update)|(?:npm|pnpm|yarn|bun)\s+(?:i|install|add|ci|update|upgrade|publish|create|dlx|x)|npx|bunx|pip3?\s+(?:install|download)|uv\s+(?:add|sync|pip)|brew\s+(?:install|upgrade|update)|cargo\s+(?:install|publish|add)|docker\s+(?:pull|push|login)|vercel|netlify|wrangler)(?=\s|$)/
/** 命令里写着的地址。认不出就只说会连接网络 */
const hosts = (x) => [...new Set([...x.matchAll(/https?:\/\/(?:[^\s/@'"]+@)?([\w.-]+)/gi), ...x.matchAll(/(?<![\w./-])[\w.-]+@([\w-]+(?:\.[\w-]+)+)(?=:)/gi), ...x.matchAll(/(?<![\w./-])ssh\s(?:[^;&|\n]*?\s)?(?:[\w.-]+@)?([\w-]+(?:\.[\w-]+)+)/gi)].map((m) => m[1].toLowerCase()))].slice(0, 3)

/** 按 ; | & 和换行拆开，引号里的不拆。$( ) 和反引号里的另算一段 */
function parts(cmd) {
  const out = []; let w = '', q = ''
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i]
    if (c === '\\' && q !== "'") { if (cmd[i + 1] === '\n') w += ' '; else w += c + (cmd[i + 1] ?? ''); i++; continue }
    if (q !== "'" && (c === '`' || (c === '$' && cmd[i + 1] === '('))) { const end = c === '`' ? cmd.indexOf('`', i + 1) : close(cmd, i + 1); if (end > 0) { out.push(...parts(cmd.slice(i + (c === '`' ? 1 : 2), end))); w += '_'; i = end; continue } }
    if (q) { if (c === q) q = ''; w += c; continue }
    if (c === '"' || c === "'") { q = c; w += c; continue }
    if (/[;|&\n(){}]/.test(c)) { out.push(w); w = '' } else w += c
  }
  return [...out, w].map((x) => x.trim()).filter(Boolean)
}
const close = (s, i) => { let n = 0; for (; i < s.length; i++) if (s[i] === '(') n++; else if (s[i] === ')' && !--n) return i; return -1 }
/** 命令前面可以带的：变量、sudo、npx 这些 */
const LEAD = /^(?:(?:[A-Za-z_]\w*=(?:"[^"]*"|'[^']*'|\S*)|sudo|doas|time|env|command|exec|nohup|then|do|else|if|while|!|xargs(?:\s+-\S+)*|npx(?:\s+(?:-y|--yes))?|bunx|(?:pnpm|yarn)\s+(?:dlx|exec)|timeout\s+\S+)\s+)+/
const SHELL = /^(?:\S*\/)?(?:(?:ba|z|da)?sh\s+(?:-\w+\s+)*-\w*c|eval)\s+(["'])([\s\S]*)\1/
const PM = '(?:npm|pnpm|yarn|bun)(?:\\s+-\\S+)*', JOB = '[\\w:.-]*(?:deploy|publish|release)[\\w:.-]*'
/** 推送、发包、部署都长什么样 */
const SHIP = [
  /^git\s+(?:(?:-[cC]\s+\S+|-\S+)\s+)*push(?=\s|$)/, /^gh\s+(?:pr|issue|release|gist|repo|workflow)\s+(?:create|merge|edit|delete|close|reopen|comment|review|upload|run)\b/,
  new RegExp(`^(?:${PM}|cargo|poetry|uv|lerna|changeset|vsce|ovsx)\\s+(?:npm\\s+)?publish\\b`), /^(?:python3?\s+-m\s+)?twine\s+upload\b/, /^(?:gem|docker(?:\s+image)?|dotnet\s+nuget|pod\s+trunk)\s+push\b/, /^docker\s+(?:buildx\s+)?build\b.*\s--push\b/,
  /^(?:vercel|netlify|wrangler|firebase|fly|flyctl|surge|railway|gcloud|aws|az|serverless|sls|sam|cdk|eb|amplify|kamal|mvn|gradle|\.\/gradlew)\s(?:.*[\s:])?(?:deploy|publish|up|--prod)(?=\s|$)/, /^(?:vercel|surge)$/, /^aws\s+s3\s+(?:sync|cp|mv|rm)\b/,
  /^(?:terraform|tofu|pulumi)\s+(?:.*\s)?(?:apply|up|destroy)(?=\s|$)/, /^kubectl\s+(?:.*\s)?(?:apply|create|delete|patch|replace|edit|scale|set|rollout\s+(?:restart|undo))(?=\s|$)/, /^helm\s+(?:install|upgrade|uninstall|rollback)\b/, /^(?:scp|rsync)\s.*\s[\w.@-]+:\S*$/,
  new RegExp(`^${PM}\\s+(?:run\\s+)?${JOB}(?=\\s|$)|^(?:make|just)\\s+(?:.*\\s)?${JOB}(?=\\s|$)|^(?:(?:(?:ba|z)?sh|node|bun|tsx|python3?|ruby)\\s+)?[\\w./~-]*(?:deploy|publish|release)[\\w-]*\\.(?:sh|[cm]?[jt]s|py|rb)\\b|^\\.{1,2}/[\\w./-]*(?:deploy|publish|release)[\\w-]*(?=\\s|$)`),
]
/** 命令里往外发的那几段，返回原文。写在脚本文件里面的认不出来，除非脚本的名字里有 deploy、publish、release */
export function ships(cmd, deep = 0) {
  return parts(String(cmd ?? '').slice(0, 20000)).flatMap((p) => {
    const x = p.replace(LEAD, ''), sub = SHELL.exec(x)?.[2]; if (sub !== undefined) return deep < 3 ? ships(sub, deep + 1) : []
    if (/\s--dry-run\b|\s(?:--help|-h)(?=\s|$)/.test(x)) return []; for (const re of SHIP) { const m = re.exec(x); if (m) return [m[0]] } return []
  })
}

/** 一条命令拆成几串，每串是用 | 接起来的几段。$( )、反引号和 <( ) 里下载了东西的，换成 HOT。写进文件的长段文字（heredoc）不算命令，除非交给 sh */
const HOT = '\u0001', GET = /^(?:\S*\/)?(?:curl|wget|aria2c)(?=\s|$)/
function flow(cmd, deep = 0) {
  const s = cmd.replace(/<<-?\s*(["']?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g, (m, q, tag, rest, i, all) => /(?:^|[\s/])(?:ba|z|da|k)?sh(?:\s+-s)?\s*$/.test(all.slice(0, i)) ? '\n' + m.slice(m.indexOf('\n')) : rest), out = [[]]; let w = '', q = '', lost = 0
  const cut = (on) => { if (w.trim()) out.at(-1).push(w.trim()); w = ''; if (!on) out.push([]) }
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1]
    if (c === '\\' && q !== "'") { w += n === '\n' ? ' ' : c + (n ?? ''); i++; continue }
    const sub = q !== "'" && (c === '`' || (c === '$' && n === '(')), pipe = !q && c === '<' && n === '('
    if ((sub || pipe) && lost < 20) { // 没有收尾的太多，就不再一个个找
      const end = c === '`' ? s.indexOf('`', i + 1) : close(s, i + 1)
      if (end > 0) { const x = s.slice(i + (c === '`' ? 1 : 2), end), l = deep < 5 ? flow(x, deep + 1) : [[x]]; out.unshift(...l); w += l.flat().some((y) => GET.test(y.replace(LEAD, ''))) ? HOT : '_'; i = end; continue }
      lost++
    }
    if (q) { if (c === q) q = ''; w += c; continue }
    if (c === '"' || c === "'") { q = c; w += c; continue }
    if (c === '&' && (s[i - 1] === '>' || n === '>')) { w += c; continue }
    if (c === '|' && n !== '|') { if (n === '&') i++; cut(true); continue }
    if (/[;|&\n(){}]/.test(c)) { if (n === c) i++; cut() } else w += c
  }
  cut(); return out.filter((l) => l.length)
}
/** 一段命令 → { c 命令名, a 参数, to 写进哪些文件, from 从哪个文件读进来 } */
function seg(x) {
  const l = x.replace(LEAD, '').match(/(?:\\.|"(?:\\.|[^"\\])*"|'[^']*'|[^\s"'\\])+/g) ?? [], a = [], to = []; let from
  const bare = (w) => w?.replace(/\\(.)|["']/g, '$1')
  for (let i = 0; i < l.length; i++) { const m = /^(?:\d*|&)(>>?|<)(?!<)(&?)\|?(.*)$/s.exec(l[i]); if (!m) { a.push(bare(l[i])); continue } const f = bare(m[3] || l[++i]); if (m[2] || !f) continue; if (m[1] === '<') from = f; else to.push(f) }
  const c = a.shift() ?? ''; if (c === 'tee') to.push(...a.filter((w) => w[0] !== '-')); return { c, a, to, from }
}
/** 它运行的是什么：'-' 是接进来的内容，其余是文件名或写在命令里的代码 */
function runs(c, a) {
  if (c === 'eval') return a.join(' '); if (c === 'source' || c === '.') return a[0]
  if (!/^(?:\S*\/)?(?:(?:ba|z|da|k|fi)?sh|python[\d.]*|node|ruby|perl|php|osascript)$/.test(c)) return /^\w+=/.test(c) ? '' : c
  const sh = /sh$/.test(c)
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '/dev/stdin' || a[i][0] !== '-') return a[i] === '/dev/stdin' ? '-' : a[i]; if (a[i] === '-' || (sh && /^-[a-z]*s$/.test(a[i]))) return '-'
    if (sh && /^-[a-z]*o$/.test(a[i])) i++; else if (sh ? /^-[a-z]*c$/.test(a[i]) : /^-(?:[a-zA-Z]*[cemnpr]$|-(?:eval|print|version|help)\b)/.test(a[i])) return a[i + 1] ?? ''
  }
  return '-'
}
/** 下载用的命令把东西存成了什么文件 */
function saved(c, a) {
  const w = /wget$/.test(c), out = [], url = a.findLast((x) => /^\w+:\/\//.test(x)) ?? a.findLast((x) => x[0] !== '-'), name = url?.replace(/[?#].*/, '').split('/').at(-1)
  for (let i = 0; i < a.length; i++) { const m = /^--output(?:-document)?(?:=(.*))?$/.exec(a[i]) ?? (w ? /^-[a-zA-Z]*O(.+)?$/ : /^-[a-zA-Z]*o(.+)?$/).exec(a[i]); if (m) out.push(m[1] ?? a[i + 1]) }
  if (w ? !out.length : a.some((x) => /^(?:-[a-zA-Z]*O[a-zA-Z]*|--remote-name(?:-all)?)$/.test(x))) out.push(name); return out
}
/** 下载来的东西直接拿去运行：接进 sh、写在 $( ) 里，或者存成文件后在同一条命令里跑。分两条命令做的认不出来 */
export function brings(cmd, deep = 0) {
  const have = new Set(), f = (x) => String(x ?? '').replace(/^\.\//, ''), keep = (l) => l.filter((x) => x && x !== '-').forEach((x) => have.add(f(x)))
  for (const line of flow(String(cmd ?? '').slice(0, 20000))) {
    let got = false
    for (const x of line) {
      const sub = SHELL.exec(x.replace(LEAD, ''))?.[2]; if (sub !== undefined && deep < 3 && brings(sub, deep + 1)) return true
      const { c, a, to, from } = seg(x); if (GET.test(c)) { got = true; keep([...saved(c, a), ...to]); continue }
      if (from && have.has(f(from))) got = true; const r = runs(c, a); if (r === '-' ? got : r?.includes(HOT) || have.has(f(r))) return true; if (got) keep(to)
    }
  }
  return false
}
/** 命令用 > 和 tee 写哪些文件。换过文件夹、名字里有变量或通配符的说不准，不算 */
export function outs(cmd) {
  const l = flow(String(cmd ?? '').slice(0, 20000)).flat().map(seg); if (l.some(({ c }) => /^(?:cd|pushd|popd)$/.test(c))) return []
  return [...new Set(l.flatMap(({ to }) => to))].filter((x) => !/[$*?[\]{}~\u0001]|^\/dev\/|^-$/.test(x)).slice(0, 8)
}

/** 放密钥的文件：.env、证书、SSH 私钥。.env.example 这类是给人看的样子，不算 */
const KEY = /(?:^|\/)(?:\.env(?:\.[^/]+)?|[^/]+\.(?:pem|p12|pfx)|id_(?:rsa|dsa|ecdsa|ed25519)|\.ssh\/[^/]+)$/i, SAMPLE = /\.(?:example|sample|template|dist)$/i
export const secret = (p) => (KEY.test(p) || /\.key$/i.test(p)) && !SAMPLE.test(p)
/** 命令里提到密钥文件。x.key 在代码里太常见，命令里不认 */
const names = (cmd) => String(cmd ?? '').slice(0, 20000).split(/[\s'"`=;|&<>(){},:@]+/).map((w) => w.replace(/(?<=\w)[*?]+$/, '')).some((w) => KEY.test(w) && !SAMPLE.test(w))

/** 返回 { l: [[种类, 说法]], hot: [命令里要标出来的原文] }；没什么可说的返回 undefined */
export function risk(cmd) {
  const x = String(cmd ?? '').slice(0, 20000), hot = new Set(), has = new Set(); for (const [k, re] of RULES) for (const m of x.matchAll(re)) { has.add(k); hot.add(m[0]) }
  for (const m of ships(x)) { has.add('out'); hot.add(m) }
  const h = NET.test(x) ? hosts(x) : [], l = []; if (h.length) l.push(['net', `连接 ${h.join('、')}`]); else if (NET.test(x) || has.has('out')) l.push(['net', '会连接网络'])
  if (has.has('out')) l.push(['out', '会发布到外部']); if (has.has('del')) l.push(['del', '会删除内容']); if (has.has('drop')) l.push(['del', '会丢弃未提交的改动']); if (has.has('root')) l.push(['root', '使用管理员权限'])
  return l.length ? { l, hot: [...hot].slice(0, 12) } : undefined
}

const MUST = { del: '删除文件', drop: '丢弃改动', out: '发布到外部', root: '使用管理员权限', key: '涉及密钥文件的操作', get: '下载后直接运行的命令' }, told = (k) => k && `${MUST[k]}不会自动批准，每次都由你决定。`
/** 除了完全权限，每次都要你点头的命令。返回卡片上的一句话，不用的返回 undefined。只读的命令先用 justReads 放过去 */
export function must(cmd) { const x = String(cmd ?? ''); return told(RULES.find(([k, re]) => x.search(re) >= 0 || (k === 'out' && ships(x).length))?.[0] ?? (names(x) ? 'key' : brings(x) ? 'get' : undefined)) }
/** 动到密钥文件的，不管是改文件还是跑命令。返回的话跟 must 一样 */
export const keyed = ({ files = [], command }) => told(files.some(secret) || names(command) ? 'key' : undefined)
/** 自动审查没有批准，说成一句话 */
export const refusal = (why) => { const x = String(why ?? '').replace(/^\[([^\]]+)\]\s*$/, '$1').trim(); return !x || /classifier unavailable|could not evaluate|cannot determine/i.test(x) ? '自动审查暂时不可用，请你决定。' : `自动审查未批准：${x.slice(0, 300).replace(/[。.]$/, '')}。` }
