// カードのサムネの対応表（.vitepress/theme/data/og-images.json）を作り直す。
// カードを足したときに npm run og:update で実行する。

import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pagePath = resolve(root, 'index.md')
const mapPath = resolve(root, '.vitepress/theme/data/og-images.json')

const USER_AGENT = 'Mozilla/5.0 (compatible; og-image-fetcher)'
const TIMEOUT_MS = 20000
const PARALLEL = 6

/** index.md から、サムネを調べる対象のページの URL を、出てくる順に集める */
function collectUrls(markdown) {
  const urls = []
  for (const tag of markdown.matchAll(/<ContentCard\b([\s\S]*?)\/>/g)) {
    const attrs = Object.fromEntries([...tag[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]))
    if (!attrs.url || attrs.image) continue
    if (attrs.source === 'podcast' || attrs.source === 'book') continue
    if (!urls.includes(attrs.url)) urls.push(attrs.url)
  }
  return urls
}

function decodeEntities(text) {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/** HTML の meta タグから、サムネの URL を取り出す */
function extractOgImage(html, pageUrl) {
  const found = {}
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = {}
    for (const m of tag[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs[m[1].toLowerCase()] = m[2] ?? m[3]
    }
    const key = (attrs.property ?? attrs.name ?? '').toLowerCase()
    if (attrs.content && !(key in found)) found[key] = attrs.content
  }
  const raw = found['og:image'] ?? found['og:image:secure_url'] ?? found['twitter:image']
  if (!raw) return null
  try {
    const url = new URL(decodeEntities(raw).trim(), pageUrl)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

async function get(url, accept) {
  return fetch(url, {
    headers: { 'User-Agent': USER_AGENT, 'Accept': accept, 'Accept-Language': 'ja' },
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
}

/** ページを読み、サムネの URL を返す。その画像が実際に取れることも確かめる */
async function resolveImage(pageUrl) {
  const page = await get(pageUrl, 'text/html,*/*;q=0.8')
  if (!page.ok) throw new Error(`ページが取れない（${page.status}）`)
  const image = extractOgImage(await page.text(), page.url || pageUrl)
  if (!image) throw new Error('ページにサムネの指定がない')

  const res = await get(image, 'image/*')
  const type = res.headers.get('content-type') ?? ''
  await res.body?.cancel()
  if (!res.ok || !type.startsWith('image/')) throw new Error(`画像が取れない（${res.status} ${type}）`)
  return image
}

async function inParallel(items, limit, worker) {
  const results = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await worker(items[i]).then(value => ({ value }), error => ({ error }))
    }
  }))
  return results
}

const urls = collectUrls(await readFile(pagePath, 'utf8'))
const previous = await readFile(mapPath, 'utf8').then(JSON.parse, () => ({}))
const results = await inParallel(urls, PARALLEL, resolveImage)

const map = {}
const counts = { added: 0, changed: 0, same: 0, kept: 0, missing: 0 }
const problems = []
urls.forEach((url, i) => {
  const { value, error } = results[i]
  if (value) {
    map[url] = value
    counts[!(url in previous) ? 'added' : previous[url] === value ? 'same' : 'changed']++
    return
  }
  const reason = error?.cause?.code ?? error?.message ?? String(error)
  if (url in previous) {
    map[url] = previous[url]
    counts.kept++
    problems.push(`前回の値を残した: ${url}（${reason}）`)
  } else {
    counts.missing++
    problems.push(`対応表に入れられなかった: ${url}（${reason}）`)
  }
})
const removed = Object.keys(previous).filter(url => !(url in map)).length

await mkdir(dirname(mapPath), { recursive: true })
await writeFile(mapPath, JSON.stringify(map, null, 2) + '\n')

console.log(`対象 ${urls.length} 件: 追加 ${counts.added}、変更 ${counts.changed}、変更なし ${counts.same}、前回の値を残した ${counts.kept}、入れられなかった ${counts.missing}、削除 ${removed}`)
for (const line of problems) console.log(`  ${line}`)
