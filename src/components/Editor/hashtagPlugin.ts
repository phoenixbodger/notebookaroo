import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

/**
 * Matches a `#word` hashtag (a leading letter, then letters/digits/_ /-).
 * Requires a letter after the `#` so "Issue #42" and similar are not styled.
 */
const HASHTAG_RE = /#\p{L}[\p{L}\p{N}_-]*/gu

export interface Hashtag {
  name: string
  from: number
  to: number
}

export const hashtagPluginKey = new PluginKey('hashtag')

/**
 * A ProseMirror plugin that decorates `#hashtag` tokens as the user types,
 * rendering them as accent "pill" chips without changing the underlying
 * document. Each decorated span carries a `data-tag` attribute so clicks can
 * be routed to the tag manager.
 */
export function hashtagPlugin(): Plugin {
  return new Plugin({
    key: hashtagPluginKey,
    props: {
      decorations(state) {
        const decos: Decoration[] = []
        state.doc.descendants((node, pos) => {
          if (!node.isText) return
          const text = node.text ?? ''
          if (!text.includes('#')) return

          HASHTAG_RE.lastIndex = 0
          let match: RegExpExecArray | null
          while ((match = HASHTAG_RE.exec(text)) !== null) {
            const start = match.index
            // Do not decorate `#` that follows a word character or another `#`
            // (e.g. "URL#fragment", "##foo") — only standalone tokens.
            const before = start > 0 ? text[start - 1] : ''
            if (/[\p{L}\p{N}#]/u.test(before)) {
              if (match.index === HASHTAG_RE.lastIndex) HASHTAG_RE.lastIndex++
              continue
            }
            const from = pos + start
            const to = from + match[0].length
            if (to <= state.doc.content.size) {
              decos.push(
                Decoration.inline(from, to, {
                  class: 'hashtag',
                  'data-tag': match[0].slice(1),
                }),
              )
            }
          }
        })
        return DecorationSet.create(state.doc, decos)
      },
    },
  })
}
