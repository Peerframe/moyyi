// 两家 Agent 共用的话和判断
export const NAME = { claude: 'Claude Code', codex: 'Codex', harness: 'Harness' }

// 下面两条只管卡片上怎么写，问不问不靠它
const DELETE = /(^|[\s;&|(/\\'"`])(rm|rmdir|unlink|trash)(\s|$|['"`])|git\s+(rm|clean)\b|--?delete\b|unlinkSync|rmSync|rmdirSync|os\.(remove|unlink)|rmtree/
const DISCARD = /git\s+(reset\s.*--hard|checkout\s+(-f|--\s|\.)|restore\b|stash\b(?!\s+(list|show|pop|apply)))/
export const cmdTitle = (x) => DELETE.test(x) ? '请求删除文件' : DISCARD.test(x) ? '请求丢弃或暂存未提交的改动' : '请求运行命令'

export const NO = '用户看过这一步，点了“拒绝”。这是他的决定，不是系统拦截，也不是命令写错了。不要用别的办法做同一件事，也不用建议他自己去跑；跳过这一步，需要的话问他想怎么做。'
/** 问了几个问题，用户选了什么。picks 每题一组，空的是跳过 */
const SKIP = '（用户跳过了这个问题，由你决定）'
export const chosen = (qs, picks) => qs.map((_, i) => { const l = (Array.isArray(picks?.[i]) ? picks[i] : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, 20).map((x) => x.trim().slice(0, 4000)); return l.length ? l : [SKIP] })
export const skipped = (l) => l[0] === SKIP
export const NOTE = '你在 Moyyi 的窗口里跟用户说话，用他说话的语言回答。用户看不到工具的原始输出，最后用几句话说清结果。每次回复结束后，你留在后台的进程会停掉；需要一直开着的服务，请告诉用户自己去终端里运行哪条命令。'

/** 写插件时带上的话。怎么写在文件夹里的 说明.md，你也能打开看 */
export const PLUG = '<plugin>\n你在给用户写一个 Moyyi 插件，也就是他想要的一个小改动。先读当前文件夹里的 说明.md，照它把插件写在 index.mjs 里；他想要能看、能点的东西时，再写一个 page.html。不建别的文件，也不用自己运行：写完 Moyyi 会试一遍，再由用户决定要不要打开。他说得不清楚的地方，自己挑最简单、最常见的做法，写完用一两句话告诉他：它什么时候会做什么，东西放在哪。\n</plugin>'
/** 在工作树里做时带上的话 */
export const TREE = (t) => `<worktree>\n当前目录是一个 git 工作树，在分支 ${t.br} 上，从 ${t.from} 分出来，专门用来做这件事。只改这里的文件，不要动原来的项目文件夹。不用提交、合并或推送，用户确认后由 Moyyi 处理。没有提交的改动和 .gitignore 挡住的文件（比如 node_modules、.env）不在这里，需要时照项目的方式重新安装。\n</worktree>`
/** 插件拦下一步时，对 Agent 说的话 */
export const HELD = (t, why) => `用户的插件“${t}”拦下了这一步：${why}\n这是用户自己定的规矩，不是系统故障。不要用别的办法做同一件事；跳过这一步，需要的话问他想怎么做。`

/** 接力的规矩，点了两个以上的名字才会带上 */
export const relay = (who, team) => {
  const other = team.filter((a) => a !== who).map((a) => NAME[a])
  return `<relay>\n你是 ${NAME[who]}。这件事由你和 ${other.join('、')} 接力做，Moyyi 替你们传话，用户不用在中间转述。谁做哪一步，照用户的原话。只做轮到你的这一步，别替对方做，也不要自己去启动对方的程序。\n做完这一步，在回复的最后另起一行，写下面其中一种：\n${other.map((n) => `>>> 交给 ${n}：一两句话说清请它做什么`).join('\n')}\n>>> 叫用户\n还有轮到对方的步骤，或者查出了该由对方改的问题，就交过去。用户要的都做到了、该查的也查过了，或者有事只能由用户决定，就叫用户。这一行 Moyyi 会收走，用户看不到；前面照常写给用户看的话。\n</relay>`
}
const HAND = /(?:^|\n)[ \t*`]*>>>[ \t]*(交给|叫用户)([\s\S]*)$/
/** 收走最后那一行。返回 { rest, to, ask }，没写就返回 undefined */
export function hand(x) {
  const m = HAND.exec(x); if (!m) return
  const o = { rest: x.slice(0, m.index).trimEnd() }; if (m[1] !== '交给') return o
  const t = /^\s*(claude(?:\s*code)?|codex|harness)\s*[:：,，]?\s*([\s\S]*)$/i.exec(m[2]); if (t) { o.to = /^(codex|harness)/i.exec(t[1])?.[0].toLowerCase() ?? 'claude'; o.ask = t[2].replace(/[\s*`]+$/, '').slice(0, 2000) }
  return o
}
