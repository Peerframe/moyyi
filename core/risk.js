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

const MUST = { del: '删除文件', drop: '丢弃改动', out: '发布到外部', root: '使用管理员权限', key: '涉及密钥文件的操作' }, told = (k) => k && `${MUST[k]}不会自动批准，每次都由你决定。`
/** 除了完全权限，每次都要你点头的命令。返回卡片上的一句话，不用的返回 undefined。只读的命令先用 justReads 放过去 */
export function must(cmd) { const x = String(cmd ?? ''); return told(RULES.find(([k, re]) => x.search(re) >= 0 || (k === 'out' && ships(x).length))?.[0] ?? (names(x) ? 'key' : undefined)) }
/** 动到密钥文件的，不管是改文件还是跑命令。返回的话跟 must 一样 */
export const keyed = ({ files = [], command }) => told(files.some(secret) || names(command) ? 'key' : undefined)
/** 自动审查没有批准，说成一句话 */
export const refusal = (why) => { const x = String(why ?? '').replace(/^\[([^\]]+)\]\s*$/, '$1').trim(); return !x || /classifier unavailable|could not evaluate|cannot determine/i.test(x) ? '自动审查暂时不可用，请你决定。' : `自动审查未批准：${x.slice(0, 300).replace(/[。.]$/, '')}。` }
