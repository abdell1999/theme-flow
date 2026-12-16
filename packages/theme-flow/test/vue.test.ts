import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, effectScope } from 'vue'
import { mount } from '@vue/test-utils'
import { createThemeController } from '../src/core/controller'
import { useTheme } from '../src/vue'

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
})
