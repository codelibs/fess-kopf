import {afterEach, describe, expect, it, vi} from 'vitest';
import {flushPromises, mount} from '@vue/test-utils';
import {nextTick} from 'vue';
import App from '@/App.vue';
import {resetSettingsForTest} from '@/api/settings';
import {resetCapabilitiesForTest} from '@/composables/useCapabilities';
import {resetClusterForTest} from '@/composables/useCluster';
import {router} from '@/router';
import {applyScheme, DARK, isDark, LIGHT, osPrefersDark, watchOsScheme} from '@/theme';
import {okRoutes, stubFetch} from './api/routes';

/** A matchMedia whose answer the test can change, as the operating system does. */
function stubScheme(initialDark: boolean): (dark: boolean) => void {
  let matches = initialDark;
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      get matches() {
        return query === '(prefers-color-scheme: dark)' && matches;
      },
      media: query,
      addEventListener: (_: string, l: (e: MediaQueryListEvent) => void) => listeners.add(l),
      removeEventListener: (_: string, l: (e: MediaQueryListEvent) => void) =>
        listeners.delete(l),
    })),
  );
  return (dark) => {
    matches = dark;
    listeners.forEach((l) => l({matches: dark} as MediaQueryListEvent));
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetClusterForTest();
  resetCapabilitiesForTest();
  document.documentElement.removeAttribute('style');
});

describe('isDark', () => {
  it('is dark for dark, whatever the operating system says', () => {
    expect(isDark('dark', false)).toBe(true);
    expect(isDark('dark', true)).toBe(true);
  });

  it('follows the operating system for auto', () => {
    expect(isDark('auto', true)).toBe(true);
    expect(isDark('auto', false)).toBe(false);
  });

  it('keeps fess and light light on a dark system', () => {
    expect(isDark('fess', true)).toBe(false);
    expect(isDark('light', true)).toBe(false);
  });
});

describe('operating system scheme', () => {
  it('reads the current scheme and reports a change until unsubscribed', () => {
    const set = stubScheme(false);
    expect(osPrefersDark()).toBe(false);
    const seen: boolean[] = [];
    const stop = watchOsScheme((dark) => seen.push(dark));
    set(true);
    expect(osPrefersDark()).toBe(true);
    stop();
    set(false);
    expect(seen).toEqual([true]);
  });
});

describe('applyScheme', () => {
  it('publishes the palette and the colour scheme together', () => {
    const root = document.documentElement;
    applyScheme(true, root);
    expect(root.style.getPropertyValue('--k-canvas')).toBe(DARK.canvas);
    expect(root.style.colorScheme).toBe('dark');
    applyScheme(false, root);
    expect(root.style.getPropertyValue('--k-canvas')).toBe(LIGHT.canvas);
    expect(root.style.colorScheme).toBe('light');
  });
});

describe('App with theme auto', () => {
  it('repaints when the operating system changes scheme', async () => {
    const set = stubScheme(false);
    stubFetch({routes: okRoutes()});
    resetSettingsForTest({theme: 'auto'});
    await router.push('/cluster');
    await router.isReady();
    const wrapper = mount(App, {global: {plugins: [router]}});
    const root = document.documentElement;

    set(true);
    await vi.waitFor(() => expect(root.style.getPropertyValue('--k-canvas')).toBe(DARK.canvas));
    expect(root.style.colorScheme).toBe('dark');

    set(false);
    await vi.waitFor(() => expect(root.style.getPropertyValue('--k-canvas')).toBe(LIGHT.canvas));
    wrapper.unmount();
  });

  it('stays light on a dark system when the theme is light', async () => {
    const set = stubScheme(false);
    stubFetch({routes: okRoutes()});
    resetSettingsForTest({theme: 'light'});
    await router.push('/cluster');
    await router.isReady();
    const wrapper = mount(App, {global: {plugins: [router]}});
    set(true);
    // Wait for the watcher's flush and for whatever it starts. One microtask is
    // not enough: a repaint that lands a tick later would be missed, and this
    // case would pass for an isDark that follows the system.
    await nextTick();
    await flushPromises();
    expect(document.documentElement.style.getPropertyValue('--k-canvas')).toBe('');
    wrapper.unmount();
  });
});
