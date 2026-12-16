const EXTENSION_PROTOCOLS = ['chrome-extension:', 'moz-extension:', 'safari-web-extension:']

/** True on a page served by a browser extension (popup, options, side panel...). */
export function isExtensionPage(loc?: { protocol: string }): boolean {
  const l = loc ?? (typeof location === 'undefined' ? undefined : location)
  return !!l && EXTENSION_PROTOCOLS.includes(l.protocol)
}

/** Reads a localStorage key. Returns null if missing, blocked or unavailable. */
export function readLocal(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Writes a localStorage key. Does nothing if blocked, full or unavailable. */
export function writeLocal(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return
    localStorage.setItem(key, value)
  } catch {
    // ignore: private mode, quota, disabled storage
  }
}
