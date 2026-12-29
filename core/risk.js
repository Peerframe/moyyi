// 一条要你点头的命令会碰到什么：连到哪里、会不会删东西、会不会发出去。只管卡片上怎么写，问不问不靠它。
const RULES = [
  ['del', /(?<![\w./-])(?:rm|rmdir|unlink|trash|shred)(?:\s+-[\w-]+)+|(?<![\w./-])(?:rm|rmdir|unlink|trash|shred)(?=\s)|(?<![\w-])--?delete(?:-[a-z]+)?\b|\bgit\s+(?:rm|clean)(?:\s+-[\w-]+)*|\bgit\s+branch\s+-D\b|unlinkSync|rmSync|rmdirSync|os\.(?:remove|unlink)|rmtree/g],
  ['drop', /\bgit\s+(?:reset\s[^;&|\n]*--hard\b|checkout\s+(?:-f\b|--\s|\.(?=\s|$))|restore\b)/g],
  ['out', /\bgit\s+push\b|(?<![\w-])(?:npm|pnpm|yarn|bun|cargo|gem|twine)\s+(?:run\s+)?(?:publish|deploy|release|upload)\b|\bgh\s+(?:release|pr|issue|gist|repo)\s+(?:create|delete|edit|merge|close|comment)\b|\bdocker\s+push\b|(?<![\w-])(?:vercel|netlify|wrangler|firebase|fly|surge)\b[^;&|\n]*\b(?:deploy|publish|--prod)\b/g],
  ['root', /(?<![\w./-])(?:sudo|doas)(?=\s)/g],
]
const NET = /(?<![\w./-])(?:curl|wget|ssh|scp|sftp|ftp|nc|telnet|rsync(?=[^;&|\n]*(?:\S@\S|\S:\S|::))|gh|git\s+(?:push|pull|fetch|clone|ls-remote|submodule\s+update)|(?:npm|pnpm|yarn|bun)\s+(?:i|install|add|ci|update|upgrade|publish|create|dlx|x)|npx|bunx|pip3?\s+(?:install|download)|uv\s+(?:add|sync|pip)|brew\s+(?:install|upgrade|update)|cargo\s+(?:install|publish|add)|docker\s+(?:pull|push|login)|vercel|netlify|wrangler)(?=\s|$)/
/** 命令里写着的地址。认不出就只说会连接网络 */
const hosts = (x) => [...new Set([...x.matchAll(/https?:\/\/(?:[^\s/@'"]+@)?([\w.-]+)/gi), ...x.matchAll(/(?<![\w./-])[\w.-]+@([\w-]+(?:\.[\w-]+)+)(?=:)/gi), ...x.matchAll(/(?<![\w./-])ssh\s(?:[^;&|\n]*?\s)?(?:[\w.-]+@)?([\w-]+(?:\.[\w-]+)+)/gi)].map((m) => m[1].toLowerCase()))].slice(0, 3)

/** 返回 { l: [[种类, 说法]], hot: [命令里要标出来的原文] }；没什么可说的返回 undefined */
export function risk(cmd) {
  const x = String(cmd ?? '').slice(0, 20000), hot = new Set(), has = new Set(); for (const [k, re] of RULES) for (const m of x.matchAll(re)) { has.add(k); hot.add(m[0]) }
  const h = NET.test(x) ? hosts(x) : [], l = []; if (h.length) l.push(['net', `连接 ${h.join('、')}`]); else if (NET.test(x) || has.has('out')) l.push(['net', '会连接网络'])
  if (has.has('out')) l.push(['out', '会发布到外部']); if (has.has('del')) l.push(['del', '会删除内容']); if (has.has('drop')) l.push(['del', '会丢弃未提交的改动']); if (has.has('root')) l.push(['root', '使用管理员权限'])
  return l.length ? { l, hot: [...hot].slice(0, 12) } : undefined
}

const MUST = { del: '删除文件', drop: '丢弃改动', out: '发布到外部', root: '使用管理员权限' }
/** 自动审查时也一定要你点头的。返回卡片上的一句话，不用的返回 undefined */
export function must(cmd) { const x = String(cmd ?? ''), k = RULES.find(([, re]) => x.search(re) >= 0)?.[0]; return k && `${MUST[k]}不会自动批准，每次都由你决定。` }
/** 自动审查没有批准，说成一句话 */
export const refusal = (why) => { const x = String(why ?? '').replace(/^\[([^\]]+)\]\s*$/, '$1').trim(); return !x || /classifier unavailable|could not evaluate|cannot determine/i.test(x) ? '自动审查暂时不可用，请你决定。' : `自动审查未批准：${x.slice(0, 300).replace(/[。.]$/, '')}。` }
