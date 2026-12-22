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
  <main class="mx-auto w-full max-w-4xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
    <NuxtLink
      class="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 dark:text-[#A1A1AA] transition hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
      to="/workouts"
    >
      <span aria-hidden="true">←</span> Workouts
    </NuxtLink>

    <div v-if="isLoading" class="mt-6 rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-5 py-14 text-center text-sm text-zinc-500 dark:text-[#A1A1AA]" aria-live="polite">
      Loading workout plan…
    </div>
    <section v-else-if="errorMessage" class="mt-6 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#121214] p-6" role="alert">
      <h1 class="text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">Could not load this workout</h1>
      <p class="mt-1.5 text-sm text-rose-700 dark:text-rose-400">{{ errorMessage }}</p>
      <NuxtLink class="mt-4 inline-flex h-9 items-center rounded-md bg-zinc-950 px-3.5 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]" to="/workouts">
        Back to workouts
      </NuxtLink>
    </section>
    <template v-else-if="workout">
      <header class="mt-6 flex flex-col gap-4 border-b border-zinc-200 dark:border-[#26262A] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-[#FAFAFA] sm:text-3xl">{{ workout.name }}</h1>
            <span class="shrink-0 rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-2 py-0.5 text-xs font-medium text-zinc-600 dark:text-[#A1A1AA] tabular-nums">
              {{ exercises.length }} {{ exercises.length === 1 ? 'exercise' : 'exercises' }}
            </span>
          </div>
          <div class="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-zinc-500 dark:text-[#A1A1AA]">
            <NuxtLink
              v-if="workout.created_by_id"
              class="inline-flex items-center gap-2 transition hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
              :to="`/profile/${workout.created_by_id}`"
              :aria-label="`View ${workout.creator_name || 'creator'}'s profile`"
            >
              <span class="grid size-6 shrink-0 place-items-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] text-xs font-semibold uppercase text-zinc-700 dark:text-[#FAFAFA]" aria-hidden="true">
                {{ workout.creator_name?.trim().charAt(0) || '?' }}
              </span>
              <span class="font-medium">{{ workout.creator_name || 'View creator' }}</span>
            </NuxtLink>
            <p v-if="workout.published_at" class="text-xs tabular-nums">
              Published {{ formatPublishedDate(workout.published_at) }}
            </p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <NuxtLink
            v-if="isOwner"
            class="inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B]"
            :to="`/workouts/${workout.id}/edit`"
          >
            Edit workout
          </NuxtLink>
          <NuxtLink
            v-if="hasWorkoutAccess"
            class="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3.5 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
            :to="`/workouts/${workout.id}/log`"
          >
            <svg class="size-3 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M4.5 3.2v9.6a.5.5 0 0 0 .76.43l7.8-4.8a.5.5 0 0 0 0-.86l-7.8-4.8a.5.5 0 0 0-.76.43Z" />
            </svg>
            Log this workout
          </NuxtLink>
          <button
            v-else
            class="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-wait disabled:opacity-60 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
            type="button"
            :disabled="isImporting"
            @click="importWorkout"
          >
            <span aria-hidden="true">↓</span>
            {{ isImporting ? 'Importing…' : 'Import workout' }}
          </button>
        </div>
      </header>

      <p v-if="actionError" class="mt-4 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-300" role="alert">
        {{ actionError }}
      </p>

      <section class="mt-6" aria-labelledby="exercise-list-title">
        <div class="mb-3 flex items-center justify-between">
          <h2 id="exercise-list-title" class="text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">Exercise plan</h2>
          <span class="text-xs font-medium text-zinc-500 dark:text-[#A1A1AA] tabular-nums">{{ exercises.length }} total</span>
        </div>

        <p v-if="!exercises.length" class="rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-5 py-10 text-center text-sm text-zinc-500 dark:text-[#A1A1AA]">
          This plan has no exercises yet.
        </p>
        <div v-else class="overflow-hidden rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214]">
          <div class="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 border-b border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-[#A1A1AA] sm:grid">
            <span>Exercise</span>
            <span>Notes</span>
          </div>
          <ol class="divide-y divide-zinc-200 dark:divide-[#26262A]">
            <li v-for="(item, index) in exercises" :key="item.exercise.id" class="grid gap-2 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-4">
              <div class="flex min-w-0 items-center gap-3">
                <span class="grid size-7 shrink-0 place-items-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] text-xs font-semibold text-zinc-600 dark:text-[#A1A1AA] tabular-nums">{{ index + 1 }}</span>
                <div class="min-w-0">
                  <h3 class="truncate text-sm font-medium text-zinc-950 dark:text-[#FAFAFA]">{{ item.exercise.name }}</h3>
                  <p class="mt-0.5 truncate text-xs text-zinc-500 dark:text-[#A1A1AA]">
                    {{ [item.exercise.muscle_group, item.exercise.equipment].filter(Boolean).join(' · ') || item.exercise.description || 'Exercise' }}
                  </p>
                </div>
              </div>
              <span class="text-sm text-zinc-600 dark:text-[#A1A1AA]">{{ item.description || 'No plan notes' }}</span>
            </li>
          </ol>
        </div>
      </section>

      <section v-if="workoutData.lastLogFor(workout.id)" class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-4 py-3.5">
        <div>
          <p class="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-[#A1A1AA]">Last completed</p>
          <p class="mt-0.5 text-sm font-medium text-zinc-950 dark:text-[#FAFAFA] tabular-nums">
            {{ workoutData.formatDate(workoutData.lastLogFor(workout.id)!.date) }}
          </p>
        </div>
        <span class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-2.5 py-1 text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">Saved to your account</span>
      </section>
    </template>
  </main>
</template>
