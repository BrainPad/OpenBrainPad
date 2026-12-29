<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { fetchOgImage } from '../composables/useOgImage'

const props = defineProps<{
  title: string
  url: string
  description: string
  author: string
  linkText: string
  label?: string
}>()

const ogImage = ref<string | null>(null)
const imageError = ref(false)
const loading = ref(true)

onMounted(async () => {
  ogImage.value = await fetchOgImage(props.url)
  loading.value = false
})
</script>

<template>
  <a :href="url" target="_blank" rel="noopener" class="obp-featured">
    <div class="obp-featured-thumb">
      <img
        v-if="ogImage && !imageError"
        :src="ogImage"
        alt=""
        loading="lazy"
        @error="imageError = true"
        class="obp-featured-thumb-img"
      />
      <div v-else-if="loading" class="obp-card-placeholder" />
      <div v-else class="obp-featured-thumb-fallback" aria-hidden="true" />
    </div>
    <div class="obp-featured-body">
      <p class="obp-featured-label">{{ label ?? 'プロジェクト発足記事' }}</p>
      <p class="obp-featured-title">{{ title }}</p>
      <p class="obp-featured-desc">{{ description }}</p>
      <p class="obp-featured-meta">
        <span class="obp-featured-author">{{ author }}</span>
        <span class="obp-featured-link">{{ linkText }}</span>
      </p>
    </div>
  </a>
</template>
