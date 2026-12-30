import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, effectScope } from 'vue'
import { mount } from '@vue/test-utils'
import { createThemeController } from '../src/core/controller'
import { provideTheme, useTheme } from '../src/vue'

const make = () => createThemeController({ apply: false, default: 'light', matchMedia: undefined })

function track(controller: ReturnType<typeof make>) {
  let active = 0
  const original = controller.subscribe
  vi.spyOn(controller, 'subscribe').mockImplementation((listener) => {
    active++
    const off = original(listener)
    return () => {
      active--
      off()
    }
  })
  return () => active
}

describe('useTheme (Vue)', () => {
  it('refleja los cambios del controlador', async () => {
    const controller = make()
    const C = defineComponent({
      setup() {
        const t = useTheme(controller)
        return () => h('button', { onClick: () => void t.setPreference('dark') }, `${t.preference.value}/${t.resolved.value}`)
      },
    })
    const wrapper = mount(C)
    expect(wrapper.text()).toBe('light/light')
    await wrapper.trigger('click')
    await nextTick()
    expect(wrapper.text()).toBe('dark/dark')
    await controller.toggle()
    await nextTick()
    expect(wrapper.text()).toBe('light/light')
  })

  it('toggle pasa las opciones al controlador', async () => {
    const controller = make()
    await controller.setPreference('dark')
    const C = defineComponent({
      setup() {
        const t = useTheme(controller)
        return () => h('button', { onClick: () => void t.toggle({ revertToSystem: true }) }, t.preference.value)
      },
    })
    const wrapper = mount(C)
    await wrapper.trigger('click')
    await nextTick()
    expect(wrapper.text()).toBe('system')
  })

  it('al desmontar se desuscribe', () => {
    const controller = make()
    const active = track(controller)
    const C = defineComponent({
      setup() {
        useTheme(controller)
        return () => h('div')
      },
    })
    const wrapper = mount(C)
    expect(active()).toBe(1)
    wrapper.unmount()
    expect(active()).toBe(0)
  })

  it('en un scope de efectos se desuscribe al pararlo', () => {
    const controller = make()
    const active = track(controller)
    const scope = effectScope()
    scope.run(() => useTheme(controller))
    expect(active()).toBe(1)
    scope.stop()
    expect(active()).toBe(0)
  })

  it('fuera de un scope funciona y no avisa', () => {
    const controller = make()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const t = useTheme(controller)
    expect(t.ready.value).toBe(true)
    expect(t.systemDark.value).toBe(false)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('useTheme() reads the controller provided with provideTheme', async () => {
    const c = make()
    const C = defineComponent({
      setup() {
        const t = useTheme()
        return () => h('span', t.resolved.value)
      },
    })
    const wrapper = mount(C, { global: { plugins: [{ install: (app) => provideTheme(app, c) }] } })
    expect(wrapper.text()).toBe('light')
    await c.setPreference('dark')
    await nextTick()
    expect(wrapper.text()).toBe('dark')
  })

  it('useTheme() without a provided controller throws the documented message', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const C = defineComponent({
      setup() {
        useTheme()
        return () => h('div')
      },
    })
    expect(() => mount(C)).toThrow(
      'theme-flow: no theme controller provided. Call provideTheme(app, controller) or pass one to useTheme().' +
        ' If you did, useTheme() must be called inside setup() or app.runWithContext().',
    )
    warn.mockRestore()
  })

  it('useTheme(controller) still works without provideTheme', () => {
    const c = make()
    const C = defineComponent({
      setup() {
        const t = useTheme(c)
        return () => h('span', t.resolved.value)
      },
    })
    expect(mount(C).text()).toBe('light')
  })
})
