<script setup lang="ts">
const { resolved, setPreference } = useTheme()
</script>

<template>
  <main>
    <h1>theme-flow + Nuxt</h1>
    <p id="resolved">{{ resolved }}</p>
    <button id="light" type="button" @click="setPreference('light')">Claro</button>
    <button id="dark" type="button" @click="setPreference('dark')">Oscuro</button>
    <button id="system" type="button" @click="setPreference('system')">Sistema</button>
  </main>
</template>

<style>
html { background: #ffffff; color: #111111; }
html.dark { background: #111111; color: #f5f5f5; }
</style>
