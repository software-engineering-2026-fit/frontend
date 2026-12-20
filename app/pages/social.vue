<script setup lang="ts">
import { messageFrom } from '../composables/useAuth'
import type { Workout } from '../composables/useWorkouts'

const auth = useAuth()
const api = useWorkoutApi()
const workouts = ref<Workout[]>([])
const users = ref<Array<{ id: string, name: string, email: string }>>([])
const openMenuId = ref<string | null>(null)
const activeWorkoutId = ref<string | null>(null)
const actionMode = ref<'report' | 'rate' | null>(null)
const reportReason = ref('')
const selectedRating = ref(0)
const errorMessage = ref<string | null>(null)
const successMessage = ref<string | null>(null)
const otherUsers = computed(() => users.value.filter(user => user.id !== auth.user.value?.id))

useHead({ title: 'Social | L.O.G.' })

onMounted(async () => {
  if (!auth.user.value) {
    await navigateTo('/login')
    return
  }
  await refresh()
})

async function refresh() {
  errorMessage.value = null
  try {
    workouts.value = await api.getPublishedWorkouts()
  } catch (error) {
    errorMessage.value = `Could not load published workouts. ${messageFrom(error)}`
    return
  }
  try {
    users.value = await api.getUsers()
  } catch (error) {
    errorMessage.value = `Could not load users. ${messageFrom(error)}`
  }
}

async function follow(userId: string) {
  if (!auth.user.value || userId === auth.user.value.id) {
    errorMessage.value = 'You cannot follow your own account.'
    return
  }
  try {
    await api.followUser(userId)
    successMessage.value = 'User followed.'
  } catch (error) {
    errorMessage.value = messageFrom(error)
  }
}

function openWorkoutMenu(workoutId: string) {
  openMenuId.value = openMenuId.value === workoutId ? null : workoutId
}

function openAction(workout: Workout, mode: 'report' | 'rate') {
  openMenuId.value = null
  activeWorkoutId.value = workout.id
  actionMode.value = mode
  reportReason.value = ''
  selectedRating.value = 0
  errorMessage.value = null
  successMessage.value = null
}

function closeAction() {
  activeWorkoutId.value = null
  actionMode.value = null
  reportReason.value = ''
  selectedRating.value = 0
}

const activeWorkout = computed(() =>
  workouts.value.find(workout => workout.id === activeWorkoutId.value) ?? null
)

async function reportWorkout() {
  if (!activeWorkout.value) return
  const reason = reportReason.value.trim()
  if (!reason) {
    errorMessage.value = 'Enter a reason before reporting this workout.'
    return
  }
  try {
    await api.reportContent('workout', activeWorkout.value.id, reason)
    closeAction()
    successMessage.value = 'Workout reported for moderator review.'
  } catch (error) {
    errorMessage.value = messageFrom(error)
  }
}

async function rateWorkout() {
  if (!activeWorkout.value) return
  const rating = selectedRating.value
  if (rating < 1) {
    errorMessage.value = 'Select a rating from 1 to 5.'
    return
  }
  try {
    await api.rateWorkout(activeWorkout.value.id, rating)
    closeAction()
    successMessage.value = `Workout rated ${rating}/5.`
  } catch (error) {
    errorMessage.value = messageFrom(error)
  }
}
</script>

<template>
  <main class="mx-auto w-full max-w-5xl px-4 pb-16 pt-10 sm:px-6 lg:px-8">
    <header>
      <h1 class="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Social</h1>
      <p class="mt-2 text-sm text-slate-600">Follow users and discover published workout plans.</p>
    </header>

    <p v-if="errorMessage" class="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
      {{ errorMessage }}
    </p>
    <p v-if="successMessage" class="mt-5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800" role="status">
      {{ successMessage }}
    </p>

    <section class="mt-7" aria-labelledby="people-title">
      <h2 id="people-title" class="text-lg font-bold text-slate-900">People</h2>
      <div class="mt-3 grid gap-3 sm:grid-cols-2">
        <article
          v-for="user in otherUsers"
          :key="user.id"
          class="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4"
        >
          <div>
            <h3 class="font-semibold text-slate-900">{{ user.name }}</h3>
            <p class="text-xs text-slate-500">{{ user.email }}</p>
          </div>
          <button class="min-h-9 rounded-lg border border-violet-300 px-3 text-xs font-semibold text-violet-800" type="button" @click="follow(user.id)">
            Follow
          </button>
        </article>
      </div>
    </section>

    <section class="mt-8" aria-labelledby="published-title">
      <h2 id="published-title" class="text-lg font-bold text-slate-900">Published workouts</h2>
      <p v-if="!workouts.length" class="mt-3 rounded-2xl border border-dashed border-violet-200 px-5 py-10 text-center text-sm text-slate-500">
        No published workouts yet.
      </p>
      <div v-else class="mt-3 grid gap-4">
        <article v-for="workout in workouts" :key="workout.id" class="relative rounded-2xl border border-violet-100 bg-white p-5">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <NuxtLink class="text-base font-bold text-slate-900 hover:text-violet-800" :to="`/workouts/${workout.id}`">
                {{ workout.name }}
              </NuxtLink>
              <div class="mt-1.5 flex items-center gap-2">
                <span class="grid size-8 place-items-center rounded-sm bg-violet-700 text-sm font-bold uppercase text-white" aria-hidden="true">
                  {{ workout.creator_name?.trim().charAt(0) || '?' }}
                </span>
                <span class="text-xs font-medium text-slate-600">{{ workout.creator_name || 'Unknown creator' }}</span>
              </div>
              <div v-if="workout.exercise_names" class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                <span v-for="exercise in workout.exercise_names.slice(0, 2)" :key="exercise" class="max-w-32 truncate rounded-full bg-slate-100 px-2 py-1">
                  {{ exercise }}
                </span>
                <span v-if="workout.exercise_names.length > 2" class="grid size-6 place-items-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700" :aria-label="`${workout.exercise_names.length - 2} more exercises`">
                  +{{ workout.exercise_names.length - 2 }}
                </span>
                <span class="text-slate-500">
                  {{ workout.exercise_names.length }} {{ workout.exercise_names.length === 1 ? 'exercise' : 'exercises' }}
                </span>
              </div>
              <p v-if="workout.description" class="mt-1 text-sm text-slate-600">{{ workout.description }}</p>
            </div>
            <div class="flex items-center gap-2">
              <span v-if="workout.is_official" class="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800">Official</span>
              <div class="relative">
                <button
                  class="grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-700 hover:border-violet-300 hover:bg-violet-50"
                  type="button"
                  :aria-label="`Workout actions for ${workout.name}`"
                  :aria-expanded="openMenuId === workout.id"
                  @click="openWorkoutMenu(workout.id)"
                >
                  <svg class="size-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <circle cx="10" cy="4" r="1.5" />
                    <circle cx="10" cy="10" r="1.5" />
                    <circle cx="10" cy="16" r="1.5" />
                  </svg>
                </button>
                <div v-if="openMenuId === workout.id" class="absolute right-0 z-10 mt-2 w-40 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                  <button
                    v-if="!(workout.is_owner ?? workout.created_by_id === auth.user.value?.id)"
                    class="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-violet-50"
                    type="button"
                    @click="openAction(workout, 'report')"
                  >
                    Report
                  </button>
                  <button
                    class="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-violet-50"
                    type="button"
                    @click="openAction(workout, 'rate')"
                  >
                    Rate
                  </button>
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>

    <div v-if="activeWorkout && actionMode" class="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true">
      <section class="w-full max-w-md rounded-2xl border border-violet-200 bg-white p-5 shadow-xl">
        <form v-if="actionMode === 'report'" @submit.prevent="reportWorkout">
          <h2 class="text-lg font-bold text-slate-900">Report workout</h2>
          <p class="mt-1 text-sm text-slate-600">{{ activeWorkout.name }}</p>
          <label class="mt-4 block text-xs font-semibold text-slate-700">
            Reason
            <textarea v-model="reportReason" class="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" rows="3" required />
          </label>
          <div class="mt-5 flex justify-end gap-2">
            <button class="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700" type="button" @click="closeAction">Cancel</button>
            <button class="min-h-10 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white" type="submit">Report</button>
          </div>
        </form>
        <form v-else @submit.prevent="rateWorkout">
          <h2 class="text-lg font-bold text-slate-900">Rate workout</h2>
          <p class="mt-1 text-sm text-slate-600">{{ activeWorkout.name }}</p>
          <label class="mt-4 block text-xs font-semibold text-slate-700">
            Rating
            <select v-model.number="selectedRating" class="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm">
              <option :value="0">Select 1–5</option>
              <option v-for="rating in 5" :key="rating" :value="rating">{{ rating }}</option>
            </select>
          </label>
          <div class="mt-5 flex justify-end gap-2">
            <button class="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700" type="button" @click="closeAction">Cancel</button>
            <button class="min-h-10 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white" type="submit">Submit rating</button>
          </div>
        </form>
      </section>
    </div>
  </main>
</template>
