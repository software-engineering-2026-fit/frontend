<script setup lang="ts">
const route = useRoute()
const workoutId = computed(() => String(route.params.id))

useHead({ title: 'Edit workout | L.O.G.' })
</script>

<template>
  <WorkoutEditor :workout-id="workoutId" />
</template>
