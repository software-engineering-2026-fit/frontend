<script setup lang="ts">
const route = useRoute()
const userId = computed(() => {
  const value = route.params.userId
  return Array.isArray(value) ? value[0] : value
})
</script>

<template>
  <ProfileView :user-id="userId" />
</template>
