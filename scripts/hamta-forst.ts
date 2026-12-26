import type { HtmlTagDescriptor, IndexHtmlTransformContext, Plugin } from 'vite'

// Det sidan alltid behöver börjar hämtas direkt, i stället för när webbläsaren har läst sig fram till det:
// de två typsnitten, så att texten inte hoppar till, och i den riktiga appen filen med själva appen.
export function hamtaForst(appen = false): Plugin {
  const lank = (attrs: HtmlTagDescriptor['attrs']): HtmlTagDescriptor => ({ tag: 'link', attrs, injectTo: 'head' })
  const filer = (bundle: IndexHtmlTransformContext['bundle']): HtmlTagDescriptor[] => {
    const alla = Object.values(bundle ?? {})
    const typsnitt = alla.filter((f) => /(jost|next)-latin-wght-normal.*\.woff2$/.test(f.fileName)).map((f) => lank({ rel: 'preload', as: 'font', type: 'font/woff2', href: './' + f.fileName, crossorigin: true }))
    const app = alla.find((f) => f.type === 'chunk' && !!f.facadeModuleId?.endsWith('/src/live/LiveApp.tsx'))
    if (!appen || app?.type !== 'chunk') return typsnitt
    return [...typsnitt, ...[app.fileName, ...app.imports].filter((n) => !alla.some((f) => f.fileName === n && f.type === 'chunk' && f.isEntry)).map((f) => lank({ rel: 'modulepreload', fetchpriority: 'low', crossorigin: true, href: './' + f }))]
  }
  return { name: 'styrsam-hamta-forst', apply: 'build', transformIndexHtml: { order: 'post', handler: (_html, ctx) => filer(ctx.bundle) } }
}
