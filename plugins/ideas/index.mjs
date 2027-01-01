// “每日思路”：每天让 Agent 看一遍最近的对话和改动，找出值得定期做的事，放进“新建自动化任务”。只给建议，不会自己新建。
export const name = '每日思路'
export const about = '每天看一遍最近的对话和改动，找出值得定期做的事，显示在“新建自动化任务”里，最多 3 条，每条写明原因。只给建议，不会自动新建。每天使用一次会员额度。'
export const icon = 'M6.800 15.500h4.400M6.600 12.800c0-1.500-2.100-2.500-2.100-5.300a4.500 4.500 0 0 1 9 0c0 2.800-2.100 3.800-2.100 5.300z'

const LONG = 14000, FEW = 5, day = (t) => new Date(t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
const cut = (x, n) => { const s = String(x ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s }

export const ideas = {
  /** 送给 Agent 的话。最近没说过几句就不问，不花额度 */
  ask({ chats, autos, lang }) {
    if (chats.reduce((n, c) => n + c.said.length, 0) < FEW) return
    let room = LONG; const l = []
    for (const c of chats) {
      const x = [`对话“${cut(c.t, 60)}”，文件夹 ${c.ws}`, ...c.said.map((s) => `- ${day(s.at)}：${cut(s.x, 240)}`), c.files.length ? `改过：${c.files.slice(0, 12).join('、')}` : ''].filter(Boolean).join('\n')
      if (x.length > room) break; room -= x.length; l.push(x)
    }
    return `下面是用户最近两周在各段对话里说过的话，和改过的文件。找出值得定期自动做的事：用户重复做过几次的，或者按规律该做却漏掉的。最多 3 条，没有就一条也不写，不要凑数。只根据下面的内容判断，不用看别的文件，不要修改任何东西。
${autos.length ? `\n已经有的自动化任务，不要重复：\n${autos.map((x) => `- ${cut(x, 200)}`).join('\n')}\n` : ''}
只回复一个 JSON 数组，不要写别的。每一条：
{"name": "名称，不超过 12 个字", "when": "时间，只能写成“每天早上 9 点”“工作日 18:30”“每周五下午 4 点”“每月 1 号上午 10 点”“每 2 小时”这样的说法", "task": "要做什么，一句话，写给执行的 Agent 看", "why": "为什么，写出看到的事实和次数，不超过 40 个字"}
name、task、why 用${lang === 'en' ? '英文' : '用户说话的语言'}写，when 一律用中文写。

<recent>
${l.join('\n\n')}
</recent>`
  },
  /** 从回复里取出那几条。写得不对的不要 */
  read(text) {
    const a = text.indexOf('['), b = text.lastIndexOf(']'); if (a < 0 || b < a) return []
    let l; try { l = JSON.parse(text.slice(a, b + 1)) } catch { return [] }
    return Array.isArray(l) ? l.filter((o) => ['name', 'when', 'task', 'why'].every((k) => typeof o?.[k] === 'string' && o[k].trim())).slice(0, 3).map((o) => ({ name: cut(o.name, 40), when: cut(o.when, 40), task: cut(o.task, 300), why: cut(o.why, 120) })) : []
  },
}
