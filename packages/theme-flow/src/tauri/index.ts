import type { ThemeController } from '../core/controller'

/** The part of a Tauri window that theme-flow uses. */
export interface TauriThemeWindow {
  setTheme(theme: 'light' | 'dark' | null): Promise<void>
}

export interface TauriWindowThemeOptions {
  /** Window to theme. Default: the current Tauri window. */
  window?: TauriThemeWindow
}

/**
 * Keeps the native window theme (title bar, Mica) in step with the preference.
 * `system` becomes `null`, which hands the choice back to the OS.
 * `applied` resolves once the stored preference has been sent (with an asynchronous store,
 * after it answers) and never rejects.
 */
export function tauriWindowTheme(
  controller: ThemeController,
  options: TauriWindowThemeOptions = {},
): { applied: Promise<void>; stop(): void } {
  let stopped = false
  let running = false
  let inFlight: Promise<void> = Promise.resolve()
  let lastSent: string | undefined
  let windowPromise: Promise<TauriThemeWindow | undefined> | undefined

  const getWindow = async (): Promise<TauriThemeWindow | undefined> => {
    if (options.window) return options.window
    windowPromise ??= (async () => {
      try {
        const m = await import('@tauri-apps/api/window')
        return m.getCurrentWindow() as TauriThemeWindow
      } catch (err) {
        console.error('theme-flow: could not get the Tauri window', err)
        return undefined
      }
    })()
    return windowPromise
  }

  /**
   * Sends the latest preference, one call at a time; intermediate values are skipped. Never rejects.
   * While a run is in progress, returns that run's promise.
   */
  const pump = (): Promise<void> => {
    if (running) return inFlight
    inFlight = run()
    return inFlight
  }

  const run = async (): Promise<void> => {
    running = true
    try {
      while (!stopped && controller.state.preference !== lastSent) {
        const pref = controller.state.preference
        lastSent = pref
        const win = await getWindow()
        if (stopped) break
        if (!win) continue
        try {
          await win.setTheme(pref === 'system' ? null : pref)
        } catch (err) {
          console.error('theme-flow: setTheme failed', err)
        }
        // Back from a forced theme the webview only reports the OS theme once the override is gone.
        if (!stopped && pref === 'system' && controller.state.preference === 'system') {
          controller.refreshSystem()
        }
      }
    } catch (err) {
      console.error('theme-flow: unexpected error', err)
    } finally {
      running = false
    }
  }

  const unsubscribe = controller.subscribe(() => {
    void pump()
  })
  const applied = (async () => {
    await pump()
    try {
      await controller.ready
    } catch {
      // ready never rejects; guard anyway
    }
    await pump()
  })()

  return {
    applied,
    stop() {
      stopped = true
      unsubscribe()
    },
  }
}
