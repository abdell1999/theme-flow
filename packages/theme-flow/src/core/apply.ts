import type { ThemeState } from './types'

export interface ApplyOptions {
  /** Where the class and attribute go. Default `'html'`. */
  target?: 'html' | 'body' | Element | (() => Element | null)
  /** Class for the dark theme. Default `'dark'`; `false` never touches it. */
  darkClass?: string | false
  /** Class for the light theme. Default `false`. */
  lightClass?: string | false
  /** Attribute that receives the theme (`light`/`dark`). Default `false`. */
  attribute?: string | false
  /** With preference `system`: write the resolved value or remove the attribute. Default `'resolved'`. */
  attributeOnSystem?: 'resolved' | 'remove'
  /** Set `color-scheme` on the root element. Default `false`. */
  colorScheme?: boolean
  /** Color for `<meta name="theme-color">`. */
  themeColor?: { light: string; dark: string }
}

function resolveTarget(target: ApplyOptions['target'], doc: Document): Element | null {
  if (target === undefined || target === 'html') return doc.documentElement
  if (target === 'body') return doc.body
  if (typeof target === 'function') return target()
  return target
}

export function applyTheme(
  state: ThemeState,
  options: ApplyOptions = {},
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document,
): void {
  if (!doc) return
  const { darkClass = 'dark', lightClass = false, attribute = false, attributeOnSystem = 'resolved' } = options
  const dark = state.resolved === 'dark'

  const el = resolveTarget(options.target, doc)
  if (el) {
    const on = dark ? darkClass : lightClass
    const off = dark ? lightClass : darkClass
    if (off && off !== on) el.classList.remove(off)
    if (on) el.classList.add(on)
    if (attribute) {
      if (state.preference === 'system' && attributeOnSystem === 'remove') el.removeAttribute(attribute)
      else el.setAttribute(attribute, state.preference === 'system' ? state.resolved : state.preference)
    }
  }

  if (options.colorScheme && doc.documentElement) {
    ;(doc.documentElement as HTMLElement).style.colorScheme = state.resolved
  }

  if (options.themeColor && doc.head) {
    let meta = doc.head.querySelector('meta[name="theme-color"]') ?? doc.querySelector('meta[name="theme-color"]')
    if (!meta) {
      meta = doc.createElement('meta')
      meta.setAttribute('name', 'theme-color')
      doc.head.appendChild(meta)
    }
    meta.setAttribute('content', options.themeColor[state.resolved])
  }
}
