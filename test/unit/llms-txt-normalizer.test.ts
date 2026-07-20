import type { LlmsTxtConfig } from '../../src/runtime/types'
import type { RuntimeI18nConfig } from '../../src/utils/i18n'
import { describe, expect, it } from 'vitest'
import { formatAvailableLanguagesSection, formatLlmsTxtPageLink, normalizeLlmsTxtConfig } from '../../src/runtime/llms-txt-format'

const RE_H2 = /^## (.+)$/
const RE_LINK = /^- \[([^\]]+)\]\(([^)]+)\)(?:: (.*))?$/

interface ParsedLink {
  title: string
  url: string
  description?: string
}

/** Mirrors the line-oriented assumptions of the llmstxt.org reference parser. */
function parseFileSections(markdown: string): Record<string, ParsedLink[]> {
  const sections: Record<string, ParsedLink[]> = {}
  let currentSection: string | undefined

  for (const line of markdown.split('\n')) {
    const heading = RE_H2.exec(line)
    if (heading) {
      const sectionName = heading[1]!
      currentSection = sectionName
      sections[sectionName] = []
      continue
    }
    if (!currentSection || !line.trim())
      continue

    const link = RE_LINK.exec(line)
    if (!link)
      throw new Error(`Invalid file-list entry in ${currentSection}: ${line}`)
    sections[currentSection]!.push({
      title: link[1]!,
      url: link[2]!,
      ...(link[3] && { description: link[3] }),
    })
  }

  return sections
}

describe('normalizeLlmsTxtConfig', () => {
  it('formats link descriptions on the same line', () => {
    const result = normalizeLlmsTxtConfig({
      sections: [{
        title: 'Documentation',
        links: [
          { title: 'Getting Started', href: '/start.md' },
          { title: 'API\nReference', href: ' /api.md ', description: 'Complete\n API reference' },
        ],
      }],
    })

    expect(result).toContain('- [Getting Started](/start.md)')
    expect(result).toContain('- [API Reference](/api.md): Complete API reference')
    expect(result).not.toContain('\n  Complete')
  })

  it('moves notes and section descriptions into the preamble', () => {
    const result = normalizeLlmsTxtConfig({
      notes: ['Generated automatically.', 'Prefer the stable API.'],
      sections: [{
        title: 'API Reference',
        description: ['Reference documentation.', 'Examples use TypeScript.'],
        links: [{ title: 'REST API', href: '/api.md' }],
      }],
    })

    const headingIndex = result.indexOf('## API Reference')
    expect(result.indexOf('**Notes:**')).toBeLessThan(headingIndex)
    expect(result.indexOf('Generated automatically.')).toBeLessThan(headingIndex)
    expect(result.indexOf('**API Reference:**')).toBeLessThan(headingIndex)
    expect(result.indexOf('Examples use TypeScript.')).toBeLessThan(headingIndex)
    expect(result).not.toContain('## Notes')
  })

  it('preserves Markdown preamble content outside file-list sections', () => {
    const result = normalizeLlmsTxtConfig({
      sections: [{
        title: 'Examples',
        description: '```bash\ncurl /api\n```',
        links: [{ title: 'Example', href: '/example.md' }],
      }],
    })

    expect(result).toMatch(/^\*\*Examples:\*\*[\s\S]*```bash[\s\S]*## Examples/)
  })

  it('flattens optional sections under the single special heading', () => {
    const result = normalizeLlmsTxtConfig({
      sections: [
        {
          title: 'Debug Endpoints',
          optional: true,
          links: [{ title: 'Debug Route', href: '/debug.md', description: 'Internal diagnostics' }],
        },
        {
          title: 'Legacy API',
          optional: true,
          links: [{ title: 'Version 1', href: '/v1.md' }],
        },
      ],
    })

    expect(result.match(/^## Optional$/gm)).toHaveLength(1)
    expect(result).not.toMatch(/^### /m)
    expect(result).toContain('- [Debug Route](/debug.md): Debug Endpoints — Internal diagnostics')
    expect(result).toContain('- [Version 1](/v1.md): Legacy API')
  })

  it('omits an empty optional file-list section', () => {
    const result = normalizeLlmsTxtConfig({
      sections: [{ title: 'Empty', optional: true }],
    })

    expect(result).toBe('')
  })

  it('keeps a description-only required section in the preamble without emitting an empty H2', () => {
    const result = normalizeLlmsTxtConfig({
      sections: [{ title: 'Context', description: 'Read this first.' }],
    })

    expect(result).toBe('**Context:**\n\nRead this first.')
    expect(result).not.toContain('## Context')
  })

  it('produces sections accepted by the reference-parser shape', () => {
    const config: LlmsTxtConfig = {
      notes: 'Use the stable documentation.',
      sections: [
        {
          title: 'Docs',
          description: 'Primary resources.',
          links: [
            { title: 'Guide', href: '/guide.md', description: 'Start here' },
            { title: 'API', href: '/api.md' },
          ],
        },
        {
          title: 'Examples',
          optional: true,
          links: [{ title: 'Demo', href: '/demo.md', description: 'Runnable project' }],
        },
      ],
    }

    const sections = parseFileSections(normalizeLlmsTxtConfig(config))
    expect(sections).toEqual({
      Docs: [
        { title: 'Guide', url: '/guide.md', description: 'Start here' },
        { title: 'API', url: '/api.md' },
      ],
      Optional: [
        { title: 'Demo', url: '/demo.md', description: 'Examples — Runnable project' },
      ],
    })
  })

  it('handles an empty configuration', () => {
    expect(normalizeLlmsTxtConfig({})).toBe('')
  })
})

describe('llms.txt generated file-list entries', () => {
  it('formats locale roots as canonical links by default', () => {
    const i18n: RuntimeI18nConfig = {
      defaultLocale: 'en',
      strategy: 'prefix_except_default',
      locales: [
        { code: 'en', hreflang: 'en', name: 'English' },
        { code: 'fr', hreflang: 'fr-FR', nativeName: 'Français' },
        { code: 'ja', hreflang: 'ja-JP' },
      ],
    }

    expect(formatAvailableLanguagesSection(i18n, new Map([
      ['en', 2],
      ['fr', 3],
    ]))).toEqual([
      '## Available Languages on Website',
      '',
      '- [English (en)](/): 2 pages; content included below.',
      '- [Français (fr)](/fr): 3 pages; visit this language for content.',
      '- [ja](/ja): 0 pages; visit this language for content.',
    ])
  })

  it('uses resolved Markdown links for locale roots when enabled', () => {
    const i18n: RuntimeI18nConfig = {
      defaultLocale: 'en',
      strategy: 'prefix_except_default',
      locales: [
        { code: 'en', hreflang: 'en', name: 'English' },
        { code: 'fr', hreflang: 'fr-FR', nativeName: 'Français' },
      ],
    }

    expect(formatAvailableLanguagesSection(
      i18n,
      new Map([['en', 2], ['fr', 3]]),
      pathname => pathname === '/' ? '/index.md' : `${pathname}.md`,
    )).toContain('- [Français (fr)](/fr.md): 3 pages; visit this language for content.')
  })

  it('normalizes multiline page descriptions onto one file-list line', () => {
    expect(formatLlmsTxtPageLink({
      pathname: '/guide/',
      href: '/guide.md',
      title: 'Guide',
      description: ' First line\n  second line ',
    })).toBe('- [Guide](/guide.md): First line second line')
  })

  it('keeps canonical extensionless URLs when no Markdown twin is selected', () => {
    expect(formatLlmsTxtPageLink({
      pathname: '/legacy/',
      title: 'Legacy',
    })).toBe('- [Legacy](/legacy/)')
  })

  it('keeps the canonical URL for file-like pages without Markdown twins', () => {
    expect(formatLlmsTxtPageLink({
      pathname: '/guide.html',
      title: 'HTML Guide',
    })).toBe('- [HTML Guide](/guide.html)')
  })

  it('truncates normalized page descriptions to 160 characters', () => {
    const description = `Start\n${'x'.repeat(170)}`

    const result = formatLlmsTxtPageLink({ pathname: '/long', href: '/long.md', description })

    expect(result).toBe(`- [/long](/long.md): ${`Start ${'x'.repeat(170)}`.substring(0, 160)}...`)
  })
})
