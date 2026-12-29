'use strict'
/** 造一个节点的描述。文字一律当文字放进页面，模型说的话不会变成网页代码。 */
const h = (tag, props, ...kids) => ({ tag, props: props ?? {}, kids: kids.flat(9).filter((k) => k !== null && k !== undefined && k !== false && k !== '') })

/** 把页面改成描述的样子，只动不一样的地方，光标、滚动和选中的文字都留着。 */
function patch(el, kids) {
  const old = [...el.childNodes], keyed = new Map(old.filter((n) => n.key !== undefined).map((n) => [n.key, n])), want = new Set(kids.map((k) => k.props?.key)); let i = 0
  for (const n of keyed.values()) if (!want.has(n.key)) n.remove() // 不要的先拿走，别的就不用挪位置。插件的页面一挪就会重新载入
  for (const k of kids) {
    const at = el.childNodes[i]; let n
    if (typeof k !== 'object') { n = at?.nodeType === 3 ? at : document.createTextNode(''); if (n.data !== String(k)) n.data = k }
    else {
      const key = k.props.key; n = key !== undefined ? keyed.get(key) : at?.nodeType === 1 && at.key === undefined ? at : undefined
      if (!n || n.tag !== k.tag) { n = k.tag === 'svg' || el.namespaceURI?.endsWith('svg') ? document.createElementNS('http://www.w3.org/2000/svg', k.tag) : document.createElement(k.tag); n.tag = k.tag; n.key = key; n.was = {} }
      // 同一份描述就不用再比，长对话里旧的段落都走这条
      if (n.v !== k) { set(n, k.props); patch(n, k.kids); n.v = k }
    }
    if (el.childNodes[i] !== n) el.insertBefore(n, el.childNodes[i] ?? null); i++
  }
  while (el.childNodes.length > i) el.lastChild.remove()
}
function set(n, props) {
  for (const p of new Set([...Object.keys(n.was), ...Object.keys(props)])) {
    const v = props[p]; if (p === 'key' || (n.was[p] === v && p !== 'value')) continue // 输入框里的字以页面上真的为准
    if (p.startsWith('on')) n[p] = v ?? null
    else if (p === 'value') { if (n.value !== v) n.value = v }
    else if (v === undefined || v === false || v === null) n.removeAttribute(p)
    else n.setAttribute(p, v === true ? '' : v)
  }
  n.was = props
}
