import { createResolver } from '@nuxt/kit'
import { $fetch, setup, url } from '@nuxt/test-utils/e2e'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

describe('llms.txt canonical links beneath an app base URL', async () => {
  await setup({
    rootDir: resolve('../fixtures/llms-txt-base-url-runtime'),
    dev: false,
    server: true,
  })

  it('reapplies the app base to sitemap links when Markdown links are disabled', async () => {
    await $fetch('/docs/api/__seed-page', {
      method: 'POST',
      body: { action: 'delete', route: '/docs/about' },
    })

    const response = await fetch(url('/docs/llms.txt'))
    const llmsTxt = await response.text()

    expect(response.status, llmsTxt).toBe(200)

    expect(llmsTxt).toContain('[/about](/docs/about)')
    expect(llmsTxt).toContain('[/docs/api](/docs/docs/api)')
    expect(llmsTxt).not.toContain('[/about](/about)')
    expect(llmsTxt).not.toContain('.md)')
  })

  it('normalizes persisted routes that already include the app base', async () => {
    await $fetch('/docs/api/__seed-page', {
      method: 'POST',
      body: {
        action: 'upsert',
        route: '/docs/about',
        title: 'Persisted About',
      },
    })

    const llmsTxt = await $fetch('/docs/llms.txt') as string

    expect(llmsTxt).toContain('[Persisted About](/docs/about)')
    expect(llmsTxt).not.toContain('/docs/docs/about')
    expect(llmsTxt.match(/\]\(\/docs\/about\)/g)).toHaveLength(1)
  })
})
