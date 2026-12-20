<script setup lang="ts">
import { ApiRequestError, messageFrom, useAuth } from '../../../composables/useAuth'
import type { Workout } from '../../../composables/useWorkouts'
import type { WorkoutExercise } from '../../../composables/useWorkoutApi'

const route = useRoute()
const auth = useAuth()
const api = useWorkoutApi()
const workoutData = useWorkouts()
const workout = ref<Workout | null>(null)
const exercises = ref<WorkoutExercise[]>([])
const isLoading = ref(true)
const errorMessage = ref<string | null>(null)
const actionMessage = ref<string | null>(null)
const isOwner = ref(false)
const isPublishing = ref(false)

useHead({ title: 'Workout plan | L.O.G.' })

function formatPublishedDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value))
}

async function publishWorkout() {
  if (!workout.value || !isOwner.value || isPublishing.value) return
  isPublishing.value = true
  try {
    workout.value = await api.publishWorkout(workout.value.id)
    actionMessage.value = 'Workout published successfully.'
  } catch (error) {
    errorMessage.value = messageFrom(error)
  } finally {
    isPublishing.value = false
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
    try {
      const members = await api.getWorkoutMembers(workoutId)
      isOwner.value = members.some(
        member => member.owner && member.user_id === auth.user.value?.id
      )
    } catch (error) {
      if (!(error instanceof ApiRequestError && error.statusCode === 403)) {
        throw error
      }
    }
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
      class="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-violet-800"
      to="/workouts"
    >
      <span aria-hidden="true">←</span> Workout plans
    </NuxtLink>

    <div v-if="isLoading" class="mt-8 rounded-3xl border border-violet-100 bg-white px-5 py-16 text-center text-sm text-slate-500" aria-live="polite">
      Loading workout plan…
    </div>
    <section v-else-if="errorMessage" class="mt-8 rounded-3xl border border-rose-200 bg-white p-6 shadow-sm sm:p-9" role="alert">
      <h1 class="text-xl font-bold text-slate-900">Could not load this workout</h1>
      <p class="mt-2 text-sm text-rose-800">{{ errorMessage }}</p>
      <NuxtLink class="mt-5 inline-flex min-h-10 items-center rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800" to="/workouts">
        Back to workout plans
      </NuxtLink>
    </section>
    <template v-else-if="workout">
      <header class="mt-7 flex flex-col gap-5 rounded-3xl border border-violet-100 bg-gradient-to-br from-white via-violet-50 to-fuchsia-50 p-6 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-9">
        <div>
          <h1 class="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{{ workout.name }}</h1>
          <p class="mt-3 text-sm text-slate-500">{{ exercises.length }} {{ exercises.length === 1 ? 'exercise' : 'exercises' }}</p>
          <p v-if="workout.published_at" class="mt-1 text-sm text-slate-500">
            Published {{ formatPublishedDate(workout.published_at) }}
          </p>
        </div>
        <div class="flex flex-wrap gap-3">
          <NuxtLink
            v-if="isOwner"
            class="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-violet-300 bg-white px-5 text-sm font-semibold text-violet-800 transition hover:bg-violet-50"
            :to="`/workouts/${workout.id}/edit`"
          >
            Edit workout
          </NuxtLink>
          <NuxtLink
            class="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-800"
            :to="`/workouts/${workout.id}/log`"
          >
            Log this workout
            <span aria-hidden="true">→</span>
          </NuxtLink>
        </div>
        <button
          v-if="isOwner && !workout.is_published"
          class="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-violet-300 px-5 text-sm font-semibold text-violet-800"
          type="button"
          :disabled="isPublishing"
          @click="publishWorkout"
        >
          {{ isPublishing ? 'Publishing…' : 'Publish workout' }}
        </button>
      </header>

      <p v-if="actionMessage" class="mt-4 border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
        {{ actionMessage }}
      </p>

      <section class="mt-6 overflow-hidden rounded-3xl border border-violet-100 bg-white shadow-sm" aria-labelledby="exercise-list-title">
        <div class="flex items-center justify-between border-b border-violet-100 px-5 py-4 sm:px-7">
          <div>
            <h2 id="exercise-list-title" class="text-lg font-bold text-slate-900">Exercise plan</h2>
          </div>
          <span class="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800">{{ exercises.length }} total</span>
        </div>

        <p v-if="!exercises.length" class="px-5 py-12 text-center text-sm text-slate-500 sm:px-7">
          This plan has no exercises yet.
        </p>
        <div v-else>
          <div class="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 bg-slate-50 px-7 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:grid">
            <span>Exercise</span>
            <span>Notes</span>
          </div>
          <ol class="divide-y divide-slate-100">
            <li v-for="(item, index) in exercises" :key="item.exercise.id" class="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-4 sm:px-7">
              <div class="flex min-w-0 items-center gap-3">
                <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-100 text-sm font-bold text-violet-800">{{ index + 1 }}</span>
                <div class="min-w-0">
                  <h3 class="truncate text-sm font-semibold text-slate-900">{{ item.exercise.name }}</h3>
                  <p class="mt-0.5 truncate text-xs text-slate-500">
                    {{ [item.exercise.muscle_group, item.exercise.equipment].filter(Boolean).join(' · ') || item.exercise.description || 'Exercise' }}
                  </p>
                </div>
              </div>
              <span class="text-sm text-slate-600">{{ item.description || 'No plan notes' }}</span>
            </li>
          </ol>
        </div>

      </section>

      <section v-if="workoutData.lastLogFor(workout.id)" class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-fuchsia-100 bg-white px-5 py-4 shadow-sm">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Last completed</p>
          <p class="mt-1 text-sm font-semibold text-slate-900">
            {{ workoutData.formatDate(workoutData.lastLogFor(workout.id)!.date) }}
          </p>
        </div>
        <span class="rounded-full bg-fuchsia-50 px-3 py-1.5 text-xs font-semibold text-fuchsia-800">Saved to your account</span>
      </section>
    </template>
  </main>
</template>
