import type { ApplyOptions } from './apply'
import type { ThemePreference, ValueMap } from './types'

/** `applyTheme` options that fit in an inline script: the target can only be `<html>`. */
export type SerializableApplyOptions = Omit<ApplyOptions, 'target'> & { target?: 'html' }

export interface ThemeScriptOptions {
  /** localStorage key, the same one given to `localStorageStorage`. */
  key: string
  /** Preference used when the storage has nothing valid. Default `'system'`. */
  default?: ThemePreference
  /** Values stored for each preference, as in the controller. */
  values?: ValueMap
  /** Same options as the controller's `apply`. */
  apply?: SerializableApplyOptions
}

// The config object is `c`: k key, v value map, d default, D dark class, L light class,
// A attribute, R remove attribute on system, S color-scheme, T theme colors.
// Plain ES5 so it runs before any polyfill. Reproduces fromStored, resolveTheme and applyTheme.
const BODY =
  'var s=null,P=["light","dark","system"],p=c.d,i,v,t,n,f,o,M="meta[name=\\"theme-color\\"]",' +
  'D=document,e=D.documentElement,h=D.head;' +
  'try{s=localStorage.getItem(c.k)}catch(x){}' +
  'for(i=0;i<3;i++){v=c.v[P[i]];if((v==null?P[i]:v)===s){p=P[i];break}}' +
  't=p=="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):p;' +
  'n=t=="dark"?c.D:c.L;f=t=="dark"?c.L:c.D;' +
  'if(f&&f!==n)e.classList.remove(f);if(n)e.classList.add(n);' +
  'if(c.A){if(p=="system"&&c.R)e.removeAttribute(c.A);else e.setAttribute(c.A,p=="system"?t:p)}' +
  'if(c.S)e.style.colorScheme=t;' +
  'if(c.T&&h){o=h.querySelector(M)||D.querySelector(M);' +
  'if(!o){o=D.createElement("meta");o.setAttribute("name","theme-color");h.appendChild(o)}' +
  'o.setAttribute("content",c.T[t])}'

/**
 * Source of an inline `<head>` script that applies the theme before the page paints,
 * with the same result as `createThemeController({ storage: localStorageStorage(key), ... })`.
 * Never writes to localStorage and never throws in the page.
 */
export function themeScript(options: ThemeScriptOptions): string {
  const apply = options.apply ?? {}
  if (apply.target !== undefined && apply.target !== 'html') {
    throw new TypeError("themeScript: apply.target can only be 'html'")
  }
  const { darkClass = 'dark', lightClass = false, attribute = false, attributeOnSystem = 'resolved' } = apply
  const config = {
    k: options.key,
    v: options.values ?? {},
    d: options.default ?? 'system',
    D: darkClass,
    L: lightClass,
    A: attribute,
    R: attributeOnSystem === 'remove',
    S: !!apply.colorScheme,
    T: apply.themeColor ? { light: apply.themeColor.light, dark: apply.themeColor.dark } : false,
  }
  const json = JSON.stringify(config)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  return `(function(){try{var c=${json};${BODY}}catch(e){}})()`
}
