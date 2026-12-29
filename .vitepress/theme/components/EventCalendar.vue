<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { EVENTS, type EventItem } from '../data/events'

declare const __OBP_BUILD_TIME__: string

const KIND = {
  b2b: '公開b2b',
  meetup: '白金鉱業 Meetup',
}
const PAGE_URL = 'https://brainpad.github.io/OpenBrainPad/#open-b2b'
const CONNPASS_URL = 'https://brainpad-meetup.connpass.com/'
const DOW = ['日', '月', '火', '水', '木', '金', '土']

// ビルドした日時で描いておき、ページを開いたら今の日時で描き直す
const now = ref(new Date(__OBP_BUILD_TIME__))

// 判定はすべて日本時間で行う
const today = computed(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(now.value))
const list = computed(() => EVENTS
  .map((e, id) => ({
    ...e,
    id,
    month: e.date.slice(0, 7),
    past: new Date(`${e.date}T${e.end || '23:59'}:00+09:00`) < now.value,
    title: e.type === 'b2b' ? `${e.round} 公開b2b` : KIND[e.type],
  }))
  .sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || ''))))
// 月の切り替えは「今月以降で、イベントがある月」だけを出す
const months = computed(() => [...new Set(list.value.map((e) => e.month))].filter((m) => m >= today.value.slice(0, 7)))

const month = ref('')
const selectedId = ref<number | null>(null)
const selected = computed(() => list.value.find((e) => e.id === selectedId.value) ?? null)

/** 次に開催するイベントと、その月を表示する */
function showNext() {
  const next = list.value.find((e) => !e.past)
  month.value = next ? next.month : today.value.slice(0, 7)
  selectedId.value = next ? next.id : null
}

function showMonth(m: string) {
  month.value = m
  const inMonth = list.value.filter((e) => e.month === m)
  selectedId.value = (inMonth.find((e) => !e.past) ?? inMonth[0])?.id ?? null
}

const tabsEl = ref<HTMLElement>()

/** 左右の矢印キーで月を切り替える */
async function stepMonth(step: number) {
  const m = months.value[months.value.indexOf(month.value) + step]
  if (!m) return
  showMonth(m)
  await nextTick()
  tabsEl.value?.querySelector<HTMLElement>('[aria-selected=true]')?.focus({ preventScroll: true })
}

showNext()
onMounted(() => {
  now.value = new Date()
  showNext()
})

const tabs = computed(() => (months.value.length ? months.value : [month.value]).map((m) => {
  const inMonth = list.value.filter((e) => e.month === m)
  return { month: m, count: inMonth.length, kinds: [...new Set(inMonth.map((e) => e.type))] }
}))

const calendar = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(null)
  const inMonth = list.value.filter((e) => e.month === month.value)
  // イベントがある曜日の列だけ幅を広げ、スマホでもイベント名が読めるようにする
  const weight = DOW.map((_, w) => (inMonth.some((e) => (lead + Number(e.date.slice(8)) - 1) % 7 === w) ? 1.6 : 1))
  const total = weight.reduce((a, b) => a + b)
  const weeks = []
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7).map((d) => {
      if (!d) return null
      const date = `${month.value}-${String(d).padStart(2, '0')}`
      return { d, today: date === today.value, events: inMonth.filter((e) => e.date === date) }
    }))
  }
  return { y, m, weeks, widths: weight.map((w) => `${(w / total * 100).toFixed(2)}%`) }
})

const legend = computed(() => (Object.keys(KIND) as EventItem['type'][])
  .filter((k) => list.value.some((e) => e.type === k && months.value.includes(e.month))))
const hasTentative = computed(() => list.value.some((e) => e.tentative && !e.past))

function dayLabel(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return `${m}月${d}日（${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`
}

function googleUrl(e: EventItem & { title: string }) {
  const t = (h = '') => `${e.date.replace(/-/g, '')}T${h.replace(':', '')}00`
  const details = `データサイエンティスト集団が、ふだんの社内勉強会を社外に公開します。\n\n発表:\n${(e.talks || []).map((x) => `・${x}`).join('\n')}\n\nZoom の参加URLは、開催前に下記のページに掲載します。\n${PAGE_URL}`
  const q = { action: 'TEMPLATE', text: e.title, dates: `${t(e.start)}/${t(e.end)}`, ctz: 'Asia/Tokyo', details, location: 'Zoom' }
  return 'https://calendar.google.com/calendar/render?' + Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
}
</script>

<template>
  <div class="ev-grid">
    <div>
      <div class="ev-bar">
        <p id="ev-year" class="ev-year">{{ month.slice(0, 4) }}年</p>
        <div
          ref="tabsEl"
          class="ev-tabs"
          role="tablist"
          aria-label="表示する月"
          @keydown.right.prevent="stepMonth(1)"
          @keydown.left.prevent="stepMonth(-1)"
        >
          <button
            v-for="tab in tabs"
            :key="tab.month"
            type="button"
            role="tab"
            class="ev-tab"
            aria-controls="ev-cal"
            :aria-selected="tab.month === month"
            :tabindex="tab.month === month ? 0 : -1"
            :aria-label="`${tab.month.slice(0, 4)}年${+tab.month.slice(5)}月（イベント${tab.count}件）`"
            @click="showMonth(tab.month)"
          >{{ +tab.month.slice(5) }}月<span class="ev-dots" aria-hidden="true"><i v-for="k in tab.kinds" :key="k" :class="`is-${k}`" /></span></button>
        </div>
      </div>
      <div id="ev-cal" role="tabpanel" aria-labelledby="ev-year">
        <table class="ev-cal">
          <caption class="visually-hidden">{{ calendar.y }}年{{ calendar.m }}月のイベントカレンダー</caption>
          <colgroup>
            <col v-for="(width, i) in calendar.widths" :key="i" :style="{ width }" />
          </colgroup>
          <thead>
            <tr>
              <th v-for="w in DOW" :key="w" scope="col">{{ w }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(week, i) in calendar.weeks" :key="i">
              <td
                v-for="(day, j) in week"
                :key="j"
                :class="{ 'has-event': day?.events.length, 'is-today': day?.today }"
              >
                <template v-if="day">
                  <span class="ev-day">{{ day.d }}</span>
                  <button
                    v-for="e in day.events"
                    :key="e.id"
                    type="button"
                    :class="['ev-tile', `is-${e.type}`, { 'is-tentative': e.tentative, 'is-past': e.past }]"
                    :aria-pressed="e.id === selectedId"
                    @click="selectedId = e.id"
                  >
                    <span v-if="e.start">{{ e.start }}</span>
                    <span class="ev-tile-name">{{ KIND[e.type] }}</span>
                    <span v-if="e.round">{{ e.round }}</span>
                    <span v-if="e.topic" class="ev-tile-topic">{{ e.topic }}</span>
                    <span v-if="e.past || e.tentative">{{ e.past ? '終了' : '予定' }}</span>
                  </button>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <ul class="ev-legend">
        <li v-for="k in legend" :key="k"><span :class="['ev-key', `is-${k}`]" />{{ KIND[k] }}</li>
        <li v-if="hasTentative"><span class="ev-key is-tentative" />点線は予定（内容・日程は変わることがあります）</li>
      </ul>
    </div>

    <!-- 選んだイベントの内容と参加方法 -->
    <div id="open-b2b" class="ev-detail" aria-live="polite">
      <template v-if="!selected">
        <p class="ev-headline">次回の日程は決まり次第、ここでお知らせします</p>
        <p class="ev-more"><a href="#study">これまでの社内勉強会の資料を見る</a></p>
      </template>
      <template v-else>
        <p class="ev-kind"><span :class="['ev-key', `is-${selected.type}`]" />{{ selected.title }}{{ selected.past ? '（終了）' : selected.tentative ? '（予定）' : '' }}</p>
        <p class="ev-date">
          <span>{{ dayLabel(selected.date) }}</span>
          <span v-if="selected.start">{{ selected.start }}〜{{ selected.end }}</span>
        </p>
        <template v-if="selected.type === 'meetup'">
          <p class="ev-headline">{{ selected.headline || 'テーマは決まり次第お知らせします' }}</p>
          <p class="ev-text">データ職種の方や、データ分析に興味のある学生向けの勉強会＆交流会です。3〜4名のゲストが20分ずつ登壇します。</p>
          <div class="ev-actions">
            <a class="obp-btn obp-btn-listen" :href="selected.url || CONNPASS_URL" target="_blank" rel="noopener">connpass で日程・申し込みを見る</a>
          </div>
          <p class="ev-more"><a :href="`${CONNPASS_URL}presentation/`" target="_blank" rel="noopener">これまでの発表資料を見る</a></p>
        </template>
        <template v-else-if="selected.tentative && !selected.past">
          <p class="ev-headline">発表内容は決まり次第、ここに掲載します</p>
          <p class="ev-text">これまでの社内勉強会で扱ったテーマは、公開資料で確認できます。</p>
          <p class="ev-more"><a href="#study">社内勉強会の資料を見る</a></p>
        </template>
        <template v-else>
          <p class="ev-headline">{{ selected.headline }}</p>
          <ul v-if="selected.talks" class="ev-talks">
            <li v-for="talk in selected.talks" :key="talk">{{ talk }}</li>
          </ul>
          <p v-if="selected.past && selected.slides" class="ev-more"><a :href="selected.slides" target="_blank" rel="noopener">発表資料を見る</a></p>
          <template v-if="!selected.past">
            <p class="ev-place">
              <b>オンライン（Zoom）</b>
              <template v-if="selected.zoomUrl">
                <code>{{ selected.zoomUrl }}</code>
                <small>URLの1文字目の「g」を「h」に置き換えて開いてください。</small>
              </template>
              <span v-else>参加URLは開催前にここに掲載します</span>
            </p>
            <div class="ev-actions">
              <a class="obp-btn obp-btn-open" :href="googleUrl(selected)" target="_blank" rel="noopener">Google カレンダーに追加</a>
              <a v-if="selected.questionUrl" class="obp-btn ev-btn-sub" :href="selected.questionUrl" target="_blank" rel="noopener">事前質問を送る</a>
            </div>
            <p v-if="selected.related" class="ev-more">関連資料：<a :href="selected.related.url" target="_blank" rel="noopener">{{ selected.related.label }}</a></p>
          </template>
        </template>
      </template>
    </div>
  </div>
</template>
