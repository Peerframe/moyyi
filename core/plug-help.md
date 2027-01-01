# 写一个 Moyyi 插件

插件是用户自己的小改动。写在 `index.mjs` 里，导出下面的函数，用得到哪个写哪个。用户想要能看、能点的东西时，再写一个 `page.html`。
只用 Node 自带的东西，不装包，不再拆成别的文件。写完不用自己运行，Moyyi 会替你试，有问题会告诉你。

```js
export const about = '一两句话：什么时候做什么，内容放在哪'  // 用户在插件页上看到的说明。写得像软件里的功能说明：短，直接，不拟人，不聊天，比如“推送代码之前请求确认”
export const icon = 'M3 3h12v12H3z'  // 有自己的一页时，左侧入口的图标：18×18 里一条线，只写 path 的 d。不写就用通用的

/** Agent 改文件或跑命令之前叫一次，等你做完它才动手。最多 10 秒。
 *  什么都不返回，就放行；返回一句话，就拦下这一步，这句话是理由，Agent 和用户都看得到；
 *  返回 { ask: '一句话' }，就先停下来问用户，他点头才做，不点头就不做。 */
export async function before(step, moyyi) {
  step.agent    // 'claude' 或 'codex'
  step.kind     // 'edit' 改文件，'run' 跑命令
  step.files    // 改文件时：要改的文件，完整路径。可能还不存在（新建）。跑命令时是 []
  step.command  // 跑命令时：命令原文。命令会动到哪些文件，这里看不出来
  step.ws       // 工作区的完整路径
  step.chat     // 对话的名字
}

/** 一个 Agent 做完一轮之后叫一次。 */
export async function after(turn, moyyi) {
  turn.agent, turn.ws, turn.chat
  turn.how      // 'done' 做完了，'stopped' 用户按了停，'error' 出错了
  turn.said     // 它最后说的话
  turn.files    // 改过的文件：[{ path, add, del, gone }]，path 是完整路径
  turn.next     // 接力时，接着轮到谁：'claude'、'codex'，没有就是 undefined
}

/** Moyyi 开着时，每分钟叫一次。电脑睡着或 Moyyi 没开时会漏掉，
 *  所以要判断“过了 9 点，今天还没做过”，不要判断“正好 9 点”。 */
export async function minute(info, moyyi) {
  info.now      // 现在的时间，Date。只用它，不要自己 new Date()，不然没法试
  info.waiting  // 在等用户的对话：[{ chat, ws, minutes }]，minutes 是等了几分钟
  info.running  // 正在做的：[{ chat, ws, agent, minutes }]
}

/** 想每天从最近的对话里找出值得定期做的事时才写。一天最多一次，会用掉一次会员额度；Agent 只看不改，建议显示在“新建自动化任务”里。 */
export const ideas = {
  /** 返回要问 Agent 的话，不返回就不问。info.chats 是最近两周的对话：[{ t, ws, said: [{ at, x }], files }]，info.autos 是已有任务的内容，info.lang 是 'zh' 或 'en' */
  ask(info, moyyi) {},
  /** 从回复里取出建议，最多 3 条：[{ name, when, task, why }]。when 写成“每周五下午 4 点”这样的说法 */
  read(text, moyyi) { return [] },
}

/** 有 page.html 时才写。页面里调 moyyi.ask(x)，就会叫到这里，返回什么页面就拿到什么（要能变成 JSON）。最多 20 秒。
 *  试的时候会用 {} 叫一次，不能出错。 */
export async function page(ask, moyyi) {}

/** 用户在对话里说一句，就想让 Agent 用上这个插件时才写。名字用小写字母和下划线，跟别的插件不容易重样。 */
export const tools = {
  books_add: {
    t: '往书单里加',               // 过程里给用户看的，几个字
    about: '往用户的书单里加一本。用户说“记到书单里”时用它。',  // 给 Agent 看的：什么时候用。也可以写成 (moyyi) => 一段话，把现在有哪些带上
    in: { title: '书名', 'note?': '备注' },  // 要填什么。名字后面带问号就是可以不填；不是文字的，写成 JSON Schema，比如 { type: 'integer', description: '第几本' }
    // read: true,                 // 只看不改的写上，“仅可查看”时也能用
    // ask: (a, moyyi) => ({ t: '想删掉 1 本', code: a.title }),  // 删东西这类要用户先点头的才写。返回空就不问
    /** 返回一段话，Agent 接着往下说。做不成就 throw，把原因说清楚。c.pics 是用户在对话里附的图片，完整路径 */
    async run(a, moyyi, c) { return `加上了《${a.title}》` },  // 有自己的一页时可以返回 { text, go: { id: '1', t: '书单', n: 1 } }，回复下面会多一个能点的“书单 +1”
  },
}

export const net = true  // 要上网才写这一行。上网只用 fetch
```

`moyyi` 里有：

- `moyyi.dir`：这个插件自己的文件夹。**只能写这里**，别的地方写不了，也不能开别的程序。
- `moyyi.state`：一个普通对象，往里放的东西会自己存好，下次还在。变量不会留着，因为插件闲下来就会关掉。
- `moyyi.notify('一句话')`：弹一条系统提醒。同一件事只提醒一次，提醒过了记在 `moyyi.state` 里。
- `moyyi.side({ t: '小标题', l: [{ id: '1', t: '名字' }] })`：在左侧自己的入口下面放几行，最多 8 行，点了就打开自己的那一页。要有 `page.html`。会一直记着，`l` 空着就是拿掉。

`index.mjs` 里不要用 `setTimeout`、`setInterval` 等以后再做，要等就用 `minute`。
给用户看的时间、文件名里的时间都用本地时间：`new Date().toLocaleString('sv')` 得到 `2026-12-29 18:05:33`。`toISOString()` 是 UTC，会差几个小时。
能读的地方：不上网的插件哪里都能读；上网的只能读工作区和自己的文件夹。

## 自己的一页：page.html

写了 `page.html`，打开插件后左侧就多一个入口，点开是这一页。样式和脚本都写在这一个文件里。

- `<title>` 就是入口的名字，六个字以内。页面顶上已经有这个名字，里面不用再写一遍。
- 字体、颜色、按钮、输入框、表格、链接的样子都带好了，深色浅色会自己换，直接写标签就行。主要的按钮加 `class="pr"`。
- 要用颜色就用这些，不要自己定：`var(--tx)` 字，`var(--sf)` 次要的字，`var(--up)` 浮起来的块，`var(--ln)` 线，`var(--ok)` 好，`var(--wt)` 要留意，`var(--rd)` 出错。
- `await moyyi.ask(x)` 跟 `index.mjs` 要东西。`moyyi.onchange = 函数`，插件每动一次就叫一次，在里面重新要一遍，页面就跟着变。
- `moyyi.onopen = (id) => {}`：用户点了 `moyyi.side` 放的哪一行。点的是入口本身时，`id` 是 `undefined`，回到最开始那样就行。页面里自己走到了哪一行，用 `moyyi.at(id)` 说一声，左侧跟着亮；回到开头就 `moyyi.at()`。
- 离开这一页它就关掉，正在填的东西要留就交给 `index.mjs`。
- 页面自己不能上网，也读不到文件，要什么都让 `index.mjs` 去拿。外面的图片、脚本、字体都用不了。
- 没有 `localStorage`、`alert`、`confirm`。要记的东西交给 `index.mjs` 放进 `moyyi.state`。
- `moyyi.lang` 是界面的语言，`'zh'` 或 `'en'`。页面上的字想跟着换，就照它写两份；用户只用一种语言时不用管。
- `http` 开头的链接，用户点了会在浏览器里打开。按钮要打开网页就用 `moyyi.link('https://…')`。
- 窗口可能只有 480 像素宽，也可能很宽。

例子，记下每次改了哪些文件，在自己的一页里列出来：

```js
export const about = '每轮结束后记录修改过的文件，可在侧边栏的“改过的文件”中查看。'
export async function after(turn, moyyi) {
  if (turn.files.length) moyyi.state.list = [{ at: Date.now(), chat: turn.chat, files: turn.files.map((f) => f.path) }, ...moyyi.state.list ?? []].slice(0, 200)
}
export async function page(ask, moyyi) { return moyyi.state.list ?? [] }
```

```html
<title>改过的文件</title>
<p id="none" hidden>还没有。做完一轮，这里就有了。</p>
<table id="list"></table>
<script>
async function load() {
  const list = await moyyi.ask('list'), row = (x) => { const tr = document.createElement('tr'); for (const t of [new Date(x.at).toLocaleString('zh-CN'), x.chat, x.files.join('\n')]) tr.insertCell().textContent = t; return tr }
  document.getElementById('none').hidden = list.length > 0
  document.getElementById('list').replaceChildren(...list.map(row))
}
moyyi.onchange = load
load()
</script>
```

例子，改文件前先留一份原来的：

```js
import { copyFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'

export async function before(step, moyyi) {
  if (step.kind !== 'edit') return
  const to = join(moyyi.dir, new Date().toLocaleString('sv').replaceAll(':', '.')); await mkdir(to, { recursive: true })
  for (const f of step.files) if (existsSync(f)) await copyFile(f, join(to, basename(f)))
}
```
