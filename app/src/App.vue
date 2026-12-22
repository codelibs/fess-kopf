<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {RouterView} from 'vue-router';
import {NConfigProvider} from 'naive-ui';
import AlertList from '@/components/AlertList.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import InfoDialog from '@/components/InfoDialog.vue';
import ClusterStats from '@/components/ClusterStats.vue';
import AppHeader from '@/components/AppHeader.vue';
import {startPolling, stopPolling, useCluster} from '@/composables/useCluster';
import {probeCapabilities} from '@/composables/useCapabilities';
import {getSettings} from '@/api/settings';
import {locale} from '@/i18n';
import {NAIVE_LOCALES} from '@/i18n/naive';
import {
  applyScheme,
  baseTheme,
  DARK,
  isDark,
  LIGHT,
  osPrefersDark,
  themeOverrides,
  watchOsScheme,
} from '@/theme';

const osDark = ref(osPrefersDark());
const dark = computed(() => isDark(getSettings().theme, osDark.value));
const theme = computed(() => baseTheme(dark.value));
const overrides = computed(() => themeOverrides(dark.value ? DARK : LIGHT));
const naiveLocale = computed(() => NAIVE_LOCALES[locale.value]);

const {connected} = useCluster();

let stopWatchingScheme = (): void => {};

// A change of the operating system's scheme repaints the page, not only the
// Naive UI components, because the layout layer reads the custom properties.
watch(dark, (isNowDark) => applyScheme(isNowDark, document.documentElement));

onMounted(() => {
  stopWatchingScheme = watchOsScheme((isNowDark) => {
    osDark.value = isNowDark;
  });
  startPolling();
  // Once, beside the first poll rather than inside it: what a cluster can do
  // changes when a node restarts, not every refresh_rate.
  void probeCapabilities();
});

// The first render can easily precede the cluster's first response, and a
// probe that could not reach the server did not answer. probeCapabilities()
// returns immediately once it has, so this costs nothing after that.
watch(connected, (isConnected) => {
  if (isConnected) {
    void probeCapabilities();
  }
});
onBeforeUnmount(() => {
  stopWatchingScheme();
  stopPolling();
});
</script>

<template>
  <NConfigProvider :theme="theme" :theme-overrides="overrides" :locale="naiveLocale">
    <AppHeader />
    <ClusterStats />
    <AlertList />
    <main class="k-page">
      <RouterView />
    </main>
    <ConfirmDialog />
    <InfoDialog />
  </NConfigProvider>
</template>
