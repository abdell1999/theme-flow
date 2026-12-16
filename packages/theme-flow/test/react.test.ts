import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createThemeController } from '../src/core/controller'
import { useTheme } from '../src/react'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const make = () => createThemeController({ apply: false, default: 'light' })

function Probe(props: { controller: ReturnType<typeof make> }) {
  const t = useTheme(props.controller)
  return createElement('button', { onClick: () => void t.setPreference('dark') }, `${t.preference}/${t.resolved}`)
}

describe('useTheme (React)', () => {
  it('el texto cambia con setPreference y toggle', async () => {
    const controller = make()
    const el = document.createElement('div')
    const root = createRoot(el)
    await act(async () => root.render(createElement(Probe, { controller })))
    expect(el.textContent).toBe('light/light')
    await act(async () => el.querySelector('button')!.click())
    expect(el.textContent).toBe('dark/dark')
    await act(async () => controller.toggle())
    expect(el.textContent).toBe('light/light')
    await act(async () => root.unmount())
  })

  it('al desmontar se desuscribe', async () => {
    const controller = make()
    let active = 0
    const original = controller.subscribe
    vi.spyOn(controller, 'subscribe').mockImplementation((l) => {
      active++
      const off = original(l)
      return () => {
        active--
        off()
      }
    })
    const root = createRoot(document.createElement('div'))
    await act(async () => root.render(createElement(Probe, { controller })))
    expect(active).toBe(1)
    await act(async () => root.unmount())
    expect(active).toBe(0)
  })
})
