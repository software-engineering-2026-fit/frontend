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
    <header class="flex flex-col gap-4 border-b border-zinc-200 pb-5 dark:border-[#26262A] sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p class="text-[11px] font-medium uppercase tracking-wider text-zinc-600 dark:text-[#A1A1AA]">Dashboard</p>
        <h1 class="mt-1 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-[#FAFAFA] sm:text-3xl">
          Hi, {{ greetingName }}
        </h1>
      </div>
      <NuxtLink
        class="inline-flex min-h-9 w-fit items-center rounded-md bg-zinc-950 px-3.5 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
        to="/workouts"
      >
        View workout plans
      </NuxtLink>
    </header>

    <section class="grid grid-cols-3 border-b border-zinc-200 dark:border-[#26262A]" aria-label="Workout summary">
      <article class="border-r border-zinc-200 py-5 pr-4 last:border-r-0 dark:border-[#26262A] sm:px-6 sm:first:pl-0">
        <p class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">Workout plans</p>
        <p class="mt-1.5 text-3xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-[#FAFAFA]">{{ workoutData.workouts.value.length }}</p>
      </article>
      <article class="border-r border-zinc-200 px-4 py-5 last:border-r-0 dark:border-[#26262A] sm:px-6">
        <p class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">Sessions logged</p>
        <p class="mt-1.5 text-3xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-[#FAFAFA]">{{ workoutData.workoutLogs.value.length }}</p>
      </article>
      <article class="py-5 pl-4 sm:px-6 sm:last:pr-0">
        <p class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">Active sessions</p>
        <p class="mt-1.5 text-3xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-[#FAFAFA]">{{ workoutData.activeSessions.value.length }}</p>
      </article>
      <p v-if="workoutData.errorMessage.value" class="col-span-3 border-t border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300" role="alert">
        {{ workoutData.errorMessage.value }}
      </p>
    </section>

    <section class="mt-6" aria-labelledby="active-sessions-heading">
      <h2 id="active-sessions-heading" class="text-base font-semibold tracking-tight text-zinc-950 dark:text-[#FAFAFA]">
        Active sessions
        <span class="ml-1 text-sm font-normal tabular-nums text-zinc-600 dark:text-[#A1A1AA]">({{ workoutData.activeSessions.value.length }})</span>
      </h2>

      <p
        v-if="workoutData.isLoadingLogs.value && !workoutData.activeSessions.value.length"
        class="mt-3 border-y border-zinc-200 py-6 text-sm text-zinc-600 dark:border-[#26262A] dark:text-[#A1A1AA]"
        aria-live="polite"
      >
        Loading active sessions…
      </p>
      <p
        v-else-if="!workoutData.activeSessions.value.length"
        class="mt-3 border-y border-zinc-200 py-6 text-sm text-zinc-600 dark:border-[#26262A] dark:text-[#A1A1AA]"
      >
        No active sessions right now.
      </p>
      <ul v-else class="mt-2 divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-[#26262A] dark:border-[#26262A]">
        <li
          v-for="session in workoutData.activeSessions.value"
          :key="session.id"
          class="px-2 py-4 transition hover:bg-zinc-50 dark:hover:bg-[#121214] sm:px-3"
        >
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0">
              <h3 class="truncate text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA] sm:text-base">{{ session.name }}</h3>
              <p class="mt-0.5 text-xs tabular-nums text-zinc-600 dark:text-[#A1A1AA]">
                Started {{ workoutData.formatDate(session.date) }}
              </p>
              <p
                v-if="session.exercises.length"
                class="mt-2 inline-flex items-center gap-1.5 text-xs font-medium tabular-nums text-zinc-900 dark:text-[#FAFAFA]"
              >
                <svg class="size-3.5 text-zinc-500 dark:text-[#A1A1AA]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M5 4v12m10-12v12M2.5 7v6m15-6v6M5 10h10" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
                </svg>
                Reps recorded {{ recordedExerciseCount(session) }}
              </p>
              <p v-else class="mt-2 text-xs text-zinc-600 dark:text-[#A1A1AA]">No reps recorded yet.</p>
            </div>
            <NuxtLink
              v-if="session.workoutId"
              class="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md bg-zinc-950 px-3.5 text-xs font-medium text-white transition hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
              :to="`/workouts/${session.workoutId}/log?sessionId=${session.id}`"
            >
              Continue session
            </NuxtLink>
            <span
              v-else
              class="inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-zinc-100 px-3 text-xs font-medium text-zinc-600 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#A1A1AA]"
            >
              Deleted workout
            </span>
          </div>
        </li>
      </ul>
    </section>
  </main>
</template>
