import type { Plugin } from 'vite'

// De två typsnitten börjar hämtas direkt, i stället för när utseendet har lästs in. Då hoppar inte texten till när sidan öppnas.
export function typsnittForst(): Plugin {
  return {
    name: 'styrsam-typsnitt-forst',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (_html, ctx) => Object.keys(ctx.bundle ?? {}).filter((f) => /(jost|next)-latin-wght-normal.*\.woff2$/.test(f))
        .map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: './' + f, crossorigin: true }, injectTo: 'head' as const })),
    },
  }
}
