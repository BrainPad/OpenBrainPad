<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { withBase } from 'vitepress'

// 目の中心（eye）、黒目の定位置（rest）、向きごとに黒目が動ける距離（reach。10° 刻みで半周分）。単位はロゴ画像の px
const EYES = [
  { src: '/logo-motion/pupil-o.png', eye: [61.18, 68.05], rest: [81.03, 57.31], reach: [19.9, 19.4, 19.2, 19.3, 19.7, 20.3, 21.1, 22.2, 23.4, 24.6, 25.6, 26.1, 25.9, 25.1, 24, 22.8, 21.6, 20.6] },
  { src: '/logo-motion/pupil-p.png', eye: [165.5, 68.1], rest: [184.56, 57.31], reach: [19.2, 18.8, 18.6, 18.7, 19, 19.6, 20.4, 21.5, 22.7, 23.9, 24.8, 25.2, 25, 24.3, 23.2, 22, 20.8, 19.9] },
]
const RANGE = 120 // 目の中心からこの距離までカーソルを追う（画面上の px）
const NEAR = 48 // 両目の真ん中からこれより近いと、近さに応じて黒目を目の中央へ寄せる
const GUIDE = '.VPNavBarMenuLink, .VPNavBarSocialLinks a, .obp-hero-actions a, .ev-tile' // 視線誘導：ここにカーソルを載せると目がそちらを見る
const LIFT = 4 // 視線誘導のとき、上下の向きをこの倍率で強調する

const logo = ref<HTMLElement>()
const layered = ref(false) // 動かす画像を重ねるか。動きを減らす設定のときは重ねない
const ready = ref(false) // 重ねる画像を読み込み終えたか
const blinking = ref(false)
const offsets = ref(EYES.map(() => [0, 0])) // 黒目の、定位置からのずれ

const stop = new AbortController()
let pointer: { x: number; y: number } | null = null
let guide: Element | null = null
let frame = 0

function place() {
  frame = 0
  if (!logo.value) return
  const box = logo.value.getBoundingClientRect(), k = box.width / 1024
  const at = EYES.map((e) => [box.left + e.eye[0] * k, box.top + e.eye[1] * k])
  const mid = [(at[0][0] + at[1][0]) / 2, (at[0][1] + at[1][1]) / 2]
  if (guide && !guide.isConnected) guide = null
  // 目を向ける先（両目の真ん中から見た位置）。カーソルを載せた対象、近くのカーソルの順に決める
  let aim: number[] | null = null
  if (guide) {
    const g = guide.getBoundingClientRect()
    aim = [g.left + g.width / 2 - mid[0], (g.top + g.height / 2 - mid[1]) * LIFT]
  } else if (pointer && at.some(([x, y]) => Math.hypot(pointer!.x - x, pointer!.y - y) <= RANGE)) {
    aim = [pointer.x - mid[0], pointer.y - mid[1]]
  }
  let qx = 0, qy = 0
  if (aim) {
    // 向きと大きさは両目の真ん中から測り、左右の目で揃える
    const [x, y] = aim, d = Math.hypot(x, y) || 1
    const a = (Math.atan2(y, x) * 18 / Math.PI + 36) % 36, n = Math.floor(a) // 向き（10° 刻みの番号）
    const r = Math.min(...EYES.map((e) => e.reach[n % 18] + (e.reach[(n + 1) % 18] - e.reach[n % 18]) * (a - n))) * Math.min(1, d / NEAR)
    qx = x / d * r
    qy = y / d * r
  }
  offsets.value = EYES.map((e) => (aim ? [e.eye[0] + qx - e.rest[0], e.eye[1] + qy - e.rest[1]] : [0, 0]))
}

function ask() {
  frame ||= requestAnimationFrame(place)
}

function later(fn: () => void, ms: number) {
  setTimeout(() => { if (!stop.signal.aborted) fn() }, ms)
}

function start() {
  const on = { passive: true, signal: stop.signal }
  addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse') return
    pointer = { x: ev.clientX, y: ev.clientY }
    ask()
  }, on)
  document.documentElement.addEventListener('pointerleave', () => { pointer = guide = null; ask() }, on)
  addEventListener('scroll', () => { if (pointer) ask() }, on)
  addEventListener('pointerover', (ev) => {
    if (ev.pointerType !== 'mouse') return
    const el = (ev.target as Element).closest?.(GUIDE) ?? null
    if (el !== guide) { guide = el; ask() }
  }, on)

  const shut = () => { blinking.value = true; later(() => { blinking.value = false }, 120) }
  let turn = 0, twice = Math.floor(Math.random() * 5) // 5 回のうち 1 回は 2 連続で瞬きする
  const blink = () => {
    if (!document.hidden) {
      shut()
      if (turn === twice) later(shut, 200)
      if (++turn === 5) { turn = 0; twice = Math.floor(Math.random() * 5) }
    }
    later(blink, 2600 + Math.random() * 3800)
  }
  later(blink, 1800)
}

onMounted(async () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  layered.value = true
  await nextTick()
  const layers = [...logo.value!.querySelectorAll<HTMLImageElement>('img:not(.obp-logo-still)')]
  try { await Promise.all(layers.map((img) => img.decode())) } catch { return }
  if (stop.signal.aborted) return
  ready.value = true
  start()
})

onUnmounted(() => {
  stop.abort()
  cancelAnimationFrame(frame)
})
</script>

<template>
  <span ref="logo" class="obp-logo-motion" :class="{ 'is-ready': ready, 'is-blink': blinking }">
    <img class="obp-logo-still" :src="withBase('/logo-hero.png')" alt="OpenBrainPad" width="1024" height="221" />
    <template v-if="layered">
      <img class="obp-logo-base" :src="withBase('/logo-motion/base.png')" alt="" aria-hidden="true" />
      <img class="obp-logo-white" :src="withBase('/logo-motion/white.png')" alt="" aria-hidden="true" />
      <img
        v-for="(eye, i) in EYES"
        :key="eye.src"
        class="obp-logo-pupil"
        :src="withBase(eye.src)"
        alt=""
        aria-hidden="true"
        :style="{ '--dx': offsets[i][0].toFixed(2), '--dy': offsets[i][1].toFixed(2) }"
      />
    </template>
  </span>
</template>
