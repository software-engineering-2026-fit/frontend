<script setup lang="ts">
import { messageFrom } from '../../../composables/useAuth'
import type { Workout } from '../../../composables/useWorkouts'
import type { WorkoutExercise } from '../../../composables/useWorkoutApi'

const route = useRoute()
const api = useWorkoutApi()
const workoutData = useWorkouts()
const workout = ref<Workout | null>(null)
const exercises = ref<WorkoutExercise[]>([])
const isLoading = ref(true)
const errorMessage = ref<string | null>(null)
const actionError = ref<string | null>(null)
const isOwner = ref(false)
const isMember = ref(false)
const isImporting = ref(false)

const hasWorkoutAccess = computed(() => isOwner.value || isMember.value)

useHead({ title: 'Workout plan | L.O.G.' })

function formatPublishedDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value))
}


async function importWorkout() {
  if (!workout.value || hasWorkoutAccess.value || isImporting.value) return
  actionError.value = null
  isImporting.value = true
  try {
    const imported = await api.importWorkoutById(workout.value.id)
    await navigateTo(`/workouts/${imported.id}`)
  } catch (error) {
    actionError.value = messageFrom(error)
  } finally {
    isImporting.value = false
  }
}

onMounted(async () => {
  void workoutData.loadWorkoutLogs()
  try {
    const workoutId = String(route.params.id)
    const [workoutResult, exerciseResult] = await Promise.all([
      api.getWorkout(workoutId),
      api.getWorkoutExercises(workoutId)
    ])
    workout.value = workoutResult
    exercises.value = exerciseResult
    isOwner.value = workoutResult.is_owner === true
    isMember.value = workoutResult.is_member === true || isOwner.value
  } catch (error) {
    errorMessage.value = messageFrom(error)
  } finally {
    isLoading.value = false
  }
})
</script>

<template>
  <main class="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
    <NuxtLink
      class="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 dark:text-slate-400 transition hover:text-violet-800 dark:hover:text-violet-300"
      to="/workouts"
    >
      <span aria-hidden="true">←</span> Workout plans
    </NuxtLink>

    <div v-if="isLoading" class="mt-8 rounded-3xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 px-5 py-16 text-center text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
      Loading workout plan…
    </div>
    <section v-else-if="errorMessage" class="mt-8 rounded-3xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-6 shadow-sm sm:p-9" role="alert">
      <h1 class="text-xl font-bold text-slate-900 dark:text-slate-100">Could not load this workout</h1>
      <p class="mt-2 text-sm text-rose-800 dark:text-rose-300">{{ errorMessage }}</p>
      <NuxtLink class="mt-5 inline-flex min-h-10 items-center rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800" to="/workouts">
        Back to workout plans
      </NuxtLink>
    </section>
    <template v-else-if="workout">
      <header class="mt-7 flex flex-col gap-5 rounded-3xl border border-violet-100 dark:border-violet-900/60 bg-gradient-to-br from-white dark:from-slate-900 via-violet-50 dark:via-violet-950/50 to-fuchsia-50 dark:to-fuchsia-950/40 p-6 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-9">
        <div>
          <h1 class="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50 sm:text-4xl">{{ workout.name }}</h1>
          <NuxtLink
            v-if="workout.created_by_id"
            class="mt-3 flex w-fit items-center gap-2 rounded-sm hover:text-violet-800 dark:hover:text-violet-300"
            :to="`/profile/${workout.created_by_id}`"
            :aria-label="`View ${workout.creator_name || 'creator'}'s profile`"
          >
            <span class="grid size-8 shrink-0 place-items-center rounded-sm bg-violet-700 text-sm font-bold uppercase text-white" aria-hidden="true">
              {{ workout.creator_name?.trim().charAt(0) || '?' }}
            </span>
            <span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ workout.creator_name || 'View creator' }}</span>
          </NuxtLink>
          <p class="mt-3 text-sm text-slate-500 dark:text-slate-400">{{ exercises.length }} {{ exercises.length === 1 ? 'exercise' : 'exercises' }}</p>
          <p v-if="workout.published_at" class="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Published {{ formatPublishedDate(workout.published_at) }}
          </p>
        </div>
        <div class="flex flex-wrap gap-3">
          <NuxtLink
            v-if="isOwner"
            class="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-violet-300 dark:border-violet-700/70 bg-white dark:bg-slate-900 px-5 text-sm font-semibold text-violet-800 dark:text-violet-300 transition hover:bg-violet-50 dark:hover:bg-violet-950/40"
            :to="`/workouts/${workout.id}/edit`"
          >
            Edit workout
          </NuxtLink>
          <NuxtLink
            v-if="hasWorkoutAccess"
            class="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-800"
            :to="`/workouts/${workout.id}/log`"
          >
            Log this workout
            <span aria-hidden="true">→</span>
          </NuxtLink>
          <button
            v-else
            class="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-800 disabled:cursor-wait disabled:opacity-60"
            type="button"
            :disabled="isImporting"
            @click="importWorkout"
          >
            <span aria-hidden="true">↓</span>
            {{ isImporting ? 'Importing…' : 'Import workout' }}
          </button>
        </div>
      </header>

      <p v-if="actionError" class="mt-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-300" role="alert">
        {{ actionError }}
      </p>

      <section class="mt-6 overflow-hidden rounded-3xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 shadow-sm" aria-labelledby="exercise-list-title">
        <div class="flex items-center justify-between border-b border-violet-100 dark:border-violet-900/60 px-5 py-4 sm:px-7">
          <div>
            <h2 id="exercise-list-title" class="text-lg font-bold text-slate-900 dark:text-slate-100">Exercise plan</h2>
          </div>
          <span class="rounded-full bg-violet-100 dark:bg-violet-900/50 px-3 py-1 text-xs font-bold text-violet-800 dark:text-violet-300">{{ exercises.length }} total</span>
        </div>

        <p v-if="!exercises.length" class="px-5 py-12 text-center text-sm text-slate-500 dark:text-slate-400 sm:px-7">
          This plan has no exercises yet.
        </p>
        <div v-else>
          <div class="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 bg-slate-50 dark:bg-slate-800/70 px-7 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 sm:grid">
            <span>Exercise</span>
            <span>Notes</span>
          </div>
          <ol class="divide-y divide-slate-100 dark:divide-slate-800">
            <li v-for="(item, index) in exercises" :key="item.exercise.id" class="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-4 sm:px-7">
              <div class="flex min-w-0 items-center gap-3">
                <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-100 dark:bg-violet-900/50 text-sm font-bold text-violet-800 dark:text-violet-300">{{ index + 1 }}</span>
                <div class="min-w-0">
                  <h3 class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{{ item.exercise.name }}</h3>
                  <p class="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {{ [item.exercise.muscle_group, item.exercise.equipment].filter(Boolean).join(' · ') || item.exercise.description || 'Exercise' }}
                  </p>
                </div>
              </div>
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ item.description || 'No plan notes' }}</span>
            </li>
          </ol>
        </div>

      </section>

      <section v-if="workoutData.lastLogFor(workout.id)" class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-fuchsia-100 dark:border-fuchsia-900/60 bg-white dark:bg-slate-900 px-5 py-4 shadow-sm">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Last completed</p>
          <p class="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {{ workoutData.formatDate(workoutData.lastLogFor(workout.id)!.date) }}
          </p>
        </div>
        <span class="rounded-full bg-fuchsia-50 dark:bg-fuchsia-950/30 px-3 py-1.5 text-xs font-semibold text-fuchsia-800 dark:text-fuchsia-300">Saved to your account</span>
      </section>
    </template>
  </main>
</template>
