<script setup lang="ts">
import type { WorkoutLog } from '../composables/useWorkouts'

const auth = useAuth()
const workoutData = useWorkouts()

useHead({ title: 'Home | L.O.G.' })

const greetingName = computed(() => auth.user.value?.name.split(' ')[0] ?? 'there')

function recordedExerciseCount(session: WorkoutLog): number {
  return new Set(session.exercises.map(exercise => exercise.exerciseId)).size
}

onMounted(() => {
  void workoutData.loadWorkouts()
  void workoutData.loadWorkoutLogs()
})
</script>

<template>
  <main class="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
    <header class="border-b border-slate-200 dark:border-slate-700 pb-5">
      <p class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Dashboard</p>
      <h1 class="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">
        Hi, {{ greetingName }}
      </h1>
      <NuxtLink
        class="mt-4 inline-flex min-h-10 items-center rounded-sm bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800"
        to="/workouts"
      >
        View workout plans
      </NuxtLink>
    </header>

    <section class="grid grid-cols-3 border-b border-slate-200 dark:border-slate-700" aria-label="Workout summary">
      <article class="border-r border-slate-200 dark:border-slate-700 py-5 pr-4 last:border-r-0 sm:px-6">
        <p class="text-sm text-slate-500 dark:text-slate-400">Workout plans</p>
        <p class="mt-1 text-3xl font-bold text-slate-950 dark:text-slate-50">{{ workoutData.workouts.value.length }}</p>
      </article>
      <article class="border-r border-slate-200 dark:border-slate-700 px-4 py-5 last:border-r-0 sm:px-6">
        <p class="text-sm text-slate-500 dark:text-slate-400">Sessions logged</p>
        <p class="mt-1 text-3xl font-bold text-slate-950 dark:text-slate-50">{{ workoutData.workoutLogs.value.length }}</p>
      </article>
      <article class="py-5 pl-4 sm:px-6">
        <p class="text-sm text-slate-500 dark:text-slate-400">Active sessions</p>
        <p class="mt-1 text-3xl font-bold text-slate-950 dark:text-slate-50">{{ workoutData.activeSessions.value.length }}</p>
      </article>
      <p v-if="workoutData.errorMessage.value" class="col-span-3 border-t border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-300" role="alert">
        {{ workoutData.errorMessage.value }}
      </p>
    </section>

    <section class="mt-6" aria-labelledby="active-sessions-heading">
      <h2 id="active-sessions-heading" class="text-lg font-bold text-slate-950 dark:text-slate-50">
        Active sessions
        <span class="ml-1 text-sm font-normal text-slate-500 dark:text-slate-400">({{ workoutData.activeSessions.value.length }})</span>
      </h2>

      <p
        v-if="workoutData.isLoadingLogs.value && !workoutData.activeSessions.value.length"
        class="mt-3 border-y border-slate-200 dark:border-slate-700 py-6 text-sm text-slate-500 dark:text-slate-400"
        aria-live="polite"
      >
        Loading active sessions…
      </p>
      <p
        v-else-if="!workoutData.activeSessions.value.length"
        class="mt-3 border-y border-slate-200 dark:border-slate-700 py-6 text-sm text-slate-500 dark:text-slate-400"
      >
        No active sessions right now.
      </p>
      <ul v-else class="mt-2 divide-y divide-slate-200 dark:divide-slate-700 border-y border-slate-200 dark:border-slate-700">
        <li
          v-for="session in workoutData.activeSessions.value"
          :key="session.id"
          class="py-4"
        >
          <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div class="min-w-0">
              <h3 class="truncate text-base font-bold text-slate-950 dark:text-slate-50">{{ session.name }}</h3>
              <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Started {{ workoutData.formatDate(session.date) }}
              </p>
              <p
                v-if="session.exercises.length"
                class="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-violet-800 dark:text-violet-300"
              >
                <svg class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M5 4v12m10-12v12M2.5 7v6m15-6v6M5 10h10" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
                </svg>
                Reps recorded {{ recordedExerciseCount(session) }}
              </p>
              <p v-else class="mt-2 text-sm text-slate-500 dark:text-slate-400">No reps recorded yet.</p>
            </div>
            <NuxtLink
              v-if="session.workoutId"
              class="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white transition hover:bg-violet-800"
              :to="`/workouts/${session.workoutId}/log?sessionId=${session.id}`"
            >
              Continue session
            </NuxtLink>
            <span
              v-else
              class="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-4 text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Deleted workout
            </span>
          </div>
        </li>
      </ul>
    </section>
  </main>
</template>
