// 按量计费服务的密钥，和连接器的登录信息。只放在 macOS 的钥匙串里，设置和对话里都没有。
// 走系统自带的 security：写的时候从标准输入交给它，不放在命令后面，别的程序看不到。
import { execFile, spawn } from 'node:child_process'

const BIN = '/usr/bin/security'
/** 密钥里能有的字：看得见的英文、数字和符号。再长的不像密钥，也超过了 security 一行能收的长度 */
export const isKey = (x) => typeof x === 'string' && /^[\x21-\x7e]{1,1800}$/.test(x)
const run = (args) => new Promise((ok) => execFile(BIN, args, { timeout: 60000 }, (e, out) => ok(e ? undefined : String(out).replace(/\n$/, ''))))

/** S 是钥匙串里显示的名称。file 只有试的时候才给：放到另外一个钥匙串里 */
export const keychain = (file, S = 'Moyyi API') => {
  const at = file ? [file] : [], v = {
    get: (id) => run(['find-generic-password', '-a', id, '-s', S, '-w', ...at]),
    async put(id, key) {
      if (!/^[\w-]{1,64}$/.test(id) || !isKey(key)) return false
      await new Promise((ok) => { const p = spawn(BIN, ['-i'], { stdio: ['pipe', 'ignore', 'ignore'] }); p.on('error', ok); p.on('close', ok); p.stdin.on('error', () => {}); p.stdin.end(`add-generic-password -U -a ${id} -s "${S}" -l "${S}" -X ${Buffer.from(key).toString('hex')}${file ? ` "${file}"` : ''}\n`) })
      return await v.get(id) === key
    },
    drop: (id) => run(['delete-generic-password', '-a', id, '-s', S, ...at]),
  }
  return v
}
/** 只记在内存里，测试用 */
export const memory = () => { const m = new Map(); return { all: m, get: async (id) => m.get(id), put: async (id, k) => { if (!isKey(k)) return false; m.set(id, k); return true }, drop: async (id) => { m.delete(id) } } }
/** 登录信息比密钥长，一条放不下就拆开存，第一条写着一共几条 */
export const purse = (v) => {
  const rest = async (id, from, to) => { for (let i = from; i < to; i++) await v.drop(`${id}-${i}`) }, count = async (id) => Number(/^(\d{1,2})\./.exec(await v.get(id) ?? '')?.[1] ?? 0)
  return {
    async put(id, o) {
      const l = Buffer.from(JSON.stringify(o)).toString('base64url').match(/.{1,1700}/g), was = await count(id); if (l.length > 20) return false
      for (let i = 1; i < l.length; i++) if (!await v.put(`${id}-${i}`, l[i])) return false
      if (!await v.put(id, `${l.length}.${l[0]}`)) return false; await rest(id, l.length, was); return true
    },
    async get(id) { const a = await v.get(id), n = Number(/^(\d{1,2})\./.exec(a ?? '')?.[1] ?? 0); if (!n) return; const l = [a.slice(a.indexOf('.') + 1)]; for (let i = 1; i < n; i++) { const x = await v.get(`${id}-${i}`); if (!x) return; l.push(x) } try { return JSON.parse(Buffer.from(l.join(''), 'base64url').toString()) } catch {} },
    async drop(id) { const n = await count(id); await v.drop(id); await rest(id, 1, n) },
  }
}
