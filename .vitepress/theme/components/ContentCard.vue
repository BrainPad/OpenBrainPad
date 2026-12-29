<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useData } from 'vitepress'
import { fetchOgImage } from '../composables/useOgImage'
// サムネの対応表（npm run og:update で更新）
import ogImageMap from '../data/og-images.json'

const knownOgImages: Record<string, string> = ogImageMap

const { site } = useData()

const props = defineProps<{
  title: string
  url: string
  description?: string
  source: 'speakerdeck' | 'note' | 'qiita' | 'zenn' | 'brainpad' | 'blog' | 'podcast' | 'connpass' | 'media' | 'book' | 'spreadsheet' | 'competitive' | 'news'
  author?: string
  episode?: string
  image?: string
  imageFit?: 'cover' | 'contain'
}>()

const ogImage = ref<string | null>(null)
const imageError = ref(false)
const imageLoaded = ref(false)
const loading = ref(true)
const viewCount = ref<string | null>(null)

const isPodcast = computed(() => props.source === 'podcast')
const isSpeakerDeck = computed(() => props.source === 'speakerdeck')
const isBook = computed(() => props.source === 'book')

const sourceConfig = computed(() => {
  const map: Record<string, { label: string }> = {
    speakerdeck: { label: 'Speaker Deck' },
    note:         { label: 'note' },
    qiita:        { label: 'Qiita' },
    zenn:         { label: 'Zenn' },
    brainpad:     { label: '公式ブログ' },
    blog:         { label: 'ブログ' },
    podcast:      { label: 'Podcast' },
    connpass:     { label: 'connpass' },
    media:        { label: 'メディア掲載' },
    book:         { label: '書籍' },
    spreadsheet:  { label: 'スプレッドシート' },
    competitive:  { label: '競技プログラミング' },
    news:         { label: '当社ニュースリリース' },
  }
  return map[props.source] ?? map.blog
})

/** URL から ISBN-13 を抽出（ハイフンあり・なし両対応） */
function extractIsbn(url: string): string | null {
  const m = url.match(/97[89][\-\d]{9,}/)
  if (!m) return null
  const cleaned = m[0].replace(/-/g, '')
  return cleaned.length === 13 ? cleaned : null
}

/**
 * 書籍 URL から表紙画像 URL を直接構築する
 * - 技術評論社 (gihyo.jp): 公式 CDN URL を構築
 * - ISBN が URL に含まれる場合: OpenLibrary カバー画像 (書影なし時は 404)
 * - それ以外: null を返し microlink OGP にフォールバック
 */
function buildBookCoverUrl(url: string): string | null {
  // 技術評論社 — /book/{year}/{isbn-with-hyphens}
  const gihyo = url.match(/gihyo\.jp\/book\/(\d{4})\/(978[\-\d]+)/)
  if (gihyo) {
    const isbn = gihyo[2].replace(/-/g, '')
    return `https://gihyo.jp/assets/images/cover/${gihyo[1]}/thumb/TH800_${isbn}.jpg`
  }

  // ISBN が URL に含まれる出版社 (翔泳社など)
  const isbn = extractIsbn(url)
  if (isbn) {
    return `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`
  }

  return null
}

/** Speaker Deck と同じ 2有効数字丸め表示 */
function formatLikeSD(num: number): string {
  if (num <= 0) return '0'
  const mag = Math.pow(10, Math.floor(Math.log10(num)) - 1)
  const rounded = Math.round(num / mag) * mag
  if (rounded >= 1000) {
    const k = rounded / 1000
    return k % 1 === 0 ? `${k}k` : `${k.toFixed(1)}k`
  }
  return String(rounded)
}

async function fetchSpeakerDeckViews(url: string): Promise<string | null> {
  try {
    const proxies: Array<() => Promise<string | null>> = [
      async () => {
        const r = await fetch(`https://corsproxy.io/?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(8000) })
        if (!r.ok) return null
        return r.text()
      },
      async () => {
        const r = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(8000) })
        if (!r.ok) return null
        const { contents } = await r.json()
        return contents ?? null
      },
      async () => {
        const r = await fetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(8000) })
        if (!r.ok) return null
        return r.text()
      },
    ]
    for (const proxy of proxies) {
      try {
        const html = await proxy()
        if (!html || html.length < 100) continue
        const match = html.match(/title=(?:"|&quot;)([\d,]+)\s+views(?:"|&quot;)/)
        if (!match) continue
        const num = parseInt(match[1].replace(/,/g, ''), 10)
        if (isNaN(num) || num <= 0) continue
        return formatLikeSD(num)
      } catch { /* try next */ }
    }
    return null
  } catch {
    return null
  }
}

let lookedUp = false

/** 画像が読み込めないときは、microlink 経由の OGP を 1 回だけ試す */
async function handleImageError() {
  if (lookedUp) {
    imageError.value = true
    return
  }
  lookedUp = true
  const failed = ogImage.value
  ogImage.value = null
  const found = await fetchOgImage(props.url)
  if (found && found !== failed) {
    ogImage.value = found
  } else {
    imageError.value = true
  }
}

onMounted(async () => {
  if (isPodcast.value) { loading.value = false; return }

  // image prop が指定されていれば OGP フェッチをスキップ
  if (props.image) {
    const base = site.value.base ?? '/'
    // ルート相対パス ("/foo.svg") に base が付いていない場合は補完する
    ogImage.value = props.image.startsWith('/') && !props.image.startsWith(base)
      ? base + props.image.slice(1)
      : props.image
    loading.value = false
    return
  }

  // 書籍: 出版社別の直接 CDN URL または OpenLibrary カバー画像を優先利用
  // URL が null の場合は microlink OGP にフォールバック（handleImageError 経由）
  if (isBook.value) {
    const coverUrl = buildBookCoverUrl(props.url)
    if (coverUrl) {
      ogImage.value = coverUrl
      loading.value = false
      return
    }
  }

  if (isSpeakerDeck.value) {
    fetchSpeakerDeckViews(props.url).then(v => { viewCount.value = v })
  }

  // 対応表にあれば、その画像を使う
  const known = knownOgImages[props.url]
  if (known) {
    ogImage.value = known
    loading.value = false
    return
  }

  lookedUp = true
  ogImage.value = await fetchOgImage(props.url)
  loading.value = false
})
</script>

<template>
  <a
    :href="url"
    target="_blank"
    rel="noopener"
    :class="['obp-card', `obp-src-${source}`, isBook ? 'obp-card-book' : '', isPodcast ? 'obp-card-episode' : '']"
  >

    <!-- ===== 書籍: 表紙と情報 ===== -->
    <template v-if="isBook">
      <div class="obp-book-cover">
        <img
          v-if="ogImage && !imageError"
          :src="ogImage"
          alt=""
          loading="lazy"
          @error="handleImageError"
          class="obp-book-cover-img"
        />
        <div v-else-if="loading" class="obp-card-placeholder" />
        <div v-else class="obp-book-cover-fallback" aria-hidden="true">
          <span>{{ title }}</span>
        </div>
      </div>
      <div class="obp-card-body">
        <p class="obp-card-title"><span>{{ title }}</span></p>
        <p v-if="author" class="obp-card-author">{{ author }}</p>
        <p v-if="description" class="obp-card-desc">{{ description }}</p>
      </div>
    </template>

    <!-- ===== Podcast: エピソード番号つきの曲目リスト形式 ===== -->
    <template v-else-if="isPodcast">
      <p class="obp-ep"><span class="obp-ep-prefix">ep.</span>{{ episode }}</p>
      <div class="obp-card-body">
        <p class="obp-card-title"><span>{{ title }}</span></p>
        <p v-if="description" class="obp-card-desc">{{ description }}</p>
        <p v-if="author" class="obp-card-author">{{ author }}</p>
      </div>
    </template>

    <!-- ===== その他: OGP 画像のサムネイルと情報 ===== -->
    <template v-else>
      <div class="obp-card-media">
        <!-- 画像が出るまでは記事名の札を見せる -->
        <div v-if="!imageLoaded" class="obp-card-fallback" aria-hidden="true">
          <div class="obp-card-fallback-inner">
            <span class="obp-card-fallback-title">{{ title }}</span>
          </div>
        </div>
        <img
          v-if="ogImage && !imageError"
          :src="ogImage"
          alt=""
          loading="lazy"
          @load="imageLoaded = true"
          @error="handleImageError"
          :class="['obp-card-thumb-img', { 'is-loaded': imageLoaded, 'is-contain': imageFit === 'contain' }]"
        />
      </div>
      <div class="obp-card-body">
        <p class="obp-card-title"><span>{{ title }}</span></p>
        <p v-if="description" class="obp-card-desc">{{ description }}</p>
        <p class="obp-card-meta">
          <span class="obp-card-source">{{ sourceConfig.label }}</span>
          <span v-if="episode" class="obp-card-episode-num">#{{ episode }}</span>
          <span v-if="author" class="obp-card-author">{{ author }}</span>
          <span v-if="viewCount" class="obp-card-views">👀 {{ viewCount }}</span>
        </p>
      </div>
    </template>

  </a>
</template>
