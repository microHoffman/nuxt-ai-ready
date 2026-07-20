import { defineNuxtConfig } from 'nuxt/config'

export default defineNuxtConfig({
  extends: ['../basic'],
  aiReady: {
    llmsTxt: {
      markdownLinks: true,
    },
  },
})
