<script setup lang="ts">
import { messageFrom } from '../composables/useAuth'
import type { Workout } from '../composables/useWorkouts'

const auth = useAuth()
const api = useWorkoutApi()
const workouts = ref<Workout[]>([])
const users = ref<Array<{ id: string, name: string }>>([])
const openMenuId = ref<string | null>(null)
const activeWorkoutId = ref<string | null>(null)
const actionMode = ref<'report' | 'rate' | null>(null)
const reportReason = ref('')
const selectedRating = ref(0)
const errorMessage = ref<string | null>(null)
const successMessage = ref<string | null>(null)
const searchQuery = ref('')
const otherUsers = computed(() => users.value.filter(user => user.id !== auth.user.value?.id))
const normalizedSearch = computed(() => searchQuery.value.trim().toLowerCase())
const matchingUsers = computed(() => {
  const query = normalizedSearch.value
  if (!query) return []
  return otherUsers.value.filter(user => user.name.toLowerCase().includes(query))
})
const PAGE_SIZE = 10
const visibleWorkoutCount = ref(PAGE_SIZE)
const loadMoreSentinel = ref<HTMLElement | null>(null)
let scrollObserver: IntersectionObserver | null = null

const filteredWorkouts = computed(() => {
  const query = normalizedSearch.value
  const matching = !query
    ? workouts.value
    : workouts.value.filter(workout =>
        workout.name.toLowerCase().includes(query)
        || (workout.description ?? '').toLowerCase().includes(query)
        || (workout.creator_name ?? '').toLowerCase().includes(query)
        || (workout.exercise_names ?? []).some(name => name.toLowerCase().includes(query))
      )
  return [...matching].sort((a, b) => {
    const aTime = a.published_at ? new Date(a.published_at).getTime() : 0
    const bTime = b.published_at ? new Date(b.published_at).getTime() : 0
    if (aTime !== bTime) return bTime - aTime
    return a.name.localeCompare(b.name)
  })
})
const visibleWorkouts = computed(() =>
  filteredWorkouts.value.slice(0, visibleWorkoutCount.value)
)
const hasMoreWorkouts = computed(() =>
  visibleWorkoutCount.value < filteredWorkouts.value.length
)

watch(normalizedSearch, () => {
  visibleWorkoutCount.value = PAGE_SIZE
})

async function loadNextPage() {
  if (!hasMoreWorkouts.value) return
  visibleWorkoutCount.value += PAGE_SIZE
  await nextTick()
  if (hasMoreWorkouts.value && loadMoreSentinel.value) {
    const rect = loadMoreSentinel.value.getBoundingClientRect()
    if (rect.top <= window.innerHeight + 200) {
      await loadNextPage()
    }
  }
}

watch(loadMoreSentinel, (element) => {
  scrollObserver?.disconnect()
  scrollObserver = null
  if (!element) return
  scrollObserver = new IntersectionObserver((entries) => {
    if (entries.some(entry => entry.isIntersecting)) {
      void loadNextPage()
    }
  }, { rootMargin: '200px 0px' })
  scrollObserver.observe(element)
})

onBeforeUnmount(() => {
  scrollObserver?.disconnect()
  scrollObserver = null
})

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
  <main class="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
    <header>
      <h1 class="text-2xl font-bold tracking-tight text-zinc-950 dark:text-[#FAFAFA] sm:text-3xl">Social</h1>
    </header>

    <div class="mt-5">
      <div class="relative">
        <svg class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400 dark:text-[#71717A]" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="9" cy="9" r="5.5" />
          <path d="m13.5 13.5 3.5 3.5" />
        </svg>
        <input
          id="social-search"
          v-model="searchQuery"
          type="search"
          class="min-h-10 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] pl-9 pr-3 text-sm text-zinc-950 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#71717A] focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:outline-none focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]"
          placeholder="Search users or published workouts"
          aria-label="Search users or published workouts"
        >
      </div>
    </div>

    <p v-if="errorMessage" class="mt-4 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300" role="alert">
      {{ errorMessage }}
    </p>
    <p v-if="successMessage" class="mt-4 rounded-md border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300" role="status">
      {{ successMessage }}
    </p>

    <section v-if="normalizedSearch" class="mt-6" aria-labelledby="user-results-title">
      <h2 id="user-results-title" class="text-sm font-semibold uppercase tracking-wider text-zinc-600 dark:text-[#A1A1AA]">Users</h2>
      <p v-if="!matchingUsers.length" class="mt-2.5 rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] px-5 py-6 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
        No users match “{{ searchQuery.trim() }}”.
      </p>
      <div v-else class="mt-2.5 grid gap-2.5 sm:grid-cols-2">
        <article
          v-for="user in matchingUsers"
          :key="user.id"
          class="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-4 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B]"
        >
          <NuxtLink class="truncate text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA] hover:underline" :to="`/profile/${user.id}`">{{ user.name }}</NuxtLink>
        </article>
      </div>
    </section>

    <section class="mt-6" aria-labelledby="published-title">
      <h2 id="published-title" class="text-sm font-semibold uppercase tracking-wider text-zinc-600 dark:text-[#A1A1AA]">Recently published workouts</h2>
      <p v-if="!workouts.length" class="mt-2.5 rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] px-5 py-10 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
        No published workouts yet.
      </p>
      <p v-else-if="!filteredWorkouts.length" class="mt-2.5 rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] px-5 py-10 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
        No published workouts match “{{ searchQuery.trim() }}”.
      </p>
      <div v-else class="mt-2.5 grid grid-cols-1 gap-2.5">
        <article v-for="workout in visibleWorkouts" :key="workout.id" class="relative min-w-0 rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-4 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B]" :class="{ 'z-30': openMenuId === workout.id }">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0 flex-1">
              <NuxtLink class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA] hover:underline" :to="`/workouts/${workout.id}`">
                {{ workout.name }}
              </NuxtLink>
              <NuxtLink
                v-if="workout.created_by_id"
                class="mt-1.5 flex w-fit items-center gap-2 rounded-md text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
                :to="`/profile/${workout.created_by_id}`"
                :aria-label="`View ${workout.creator_name || 'creator'}'s profile`"
              >
                <span class="grid size-6 place-items-center rounded-md bg-zinc-950 dark:bg-[#FAFAFA] text-[11px] font-bold uppercase text-white dark:text-[#0A0A0B]" aria-hidden="true">
                  {{ workout.creator_name?.trim().charAt(0) || '?' }}
                </span>
                <span class="text-xs font-medium">{{ workout.creator_name || 'Unknown creator' }}</span>
              </NuxtLink>
              <div v-else class="mt-1.5 flex items-center gap-2 text-zinc-600 dark:text-[#A1A1AA]">
                <span class="grid size-6 place-items-center rounded-md bg-zinc-950 dark:bg-[#FAFAFA] text-[11px] font-bold uppercase text-white dark:text-[#0A0A0B]" aria-hidden="true">
                  {{ workout.creator_name?.trim().charAt(0) || '?' }}
                </span>
                <span class="text-xs font-medium">{{ workout.creator_name || 'Unknown creator' }}</span>
              </div>
              <div v-if="workout.exercise_names" class="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                <span v-for="exercise in workout.exercise_names.slice(0, 2)" :key="exercise" class="max-w-36 truncate rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:text-[#A1A1AA]">
                  {{ exercise }}
                </span>
                <span v-if="workout.exercise_names.length > 2" class="rounded-md bg-zinc-200 dark:bg-[#26262A] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-700 dark:text-[#FAFAFA]" :aria-label="`${workout.exercise_names.length - 2} more exercises`">
                  +{{ workout.exercise_names.length - 2 }}
                </span>
              </div>
              <p v-if="workout.description" class="mt-2 text-sm text-zinc-600 dark:text-[#A1A1AA]">{{ workout.description }}</p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <span v-if="workout.is_official" class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-900 dark:text-[#FAFAFA]">Official</span>
              <div class="relative">
                <button
                  class="grid size-8 place-items-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] text-zinc-700 dark:text-[#A1A1AA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B] hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
                  type="button"
                  :aria-label="`Workout actions for ${workout.name}`"
                  :aria-expanded="openMenuId === workout.id"
                  @click="openWorkoutMenu(workout.id)"
                >
                  <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <circle cx="10" cy="4" r="1.5" />
                    <circle cx="10" cy="10" r="1.5" />
                    <circle cx="10" cy="16" r="1.5" />
                  </svg>
                </button>
                <div v-if="openMenuId === workout.id" class="absolute right-0 z-10 mt-1.5 w-36 rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] py-1 shadow-lg">
                  <button
                    v-if="!workout.is_official && !(workout.is_owner ?? workout.created_by_id === auth.user.value?.id)"
                    class="block w-full px-3 py-1.5 text-left text-sm text-zinc-700 dark:text-[#A1A1AA] hover:bg-zinc-100 dark:hover:bg-[#18181B] hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
                    type="button"
                    @click="openAction(workout, 'report')"
                  >
                    Report
                  </button>
                  <button
                    class="block w-full px-3 py-1.5 text-left text-sm text-zinc-700 dark:text-[#A1A1AA] hover:bg-zinc-100 dark:hover:bg-[#18181B] hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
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
      <div
        v-if="hasMoreWorkouts"
        ref="loadMoreSentinel"
        class="flex justify-center py-4 text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]"
        role="status"
      >
        Loading more workouts…
      </div>
    </section>

    <div v-if="activeWorkout && actionMode" class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <section class="w-full max-w-md rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5 shadow-lg">
        <form v-if="actionMode === 'report'" @submit.prevent="reportWorkout">
          <h2 class="text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">Report workout</h2>
          <p class="mt-1 text-sm text-zinc-600 dark:text-[#A1A1AA]">{{ activeWorkout.name }}</p>
          <label class="mt-4 block text-xs font-semibold text-zinc-700 dark:text-[#A1A1AA]">
            Reason
            <textarea v-model="reportReason" class="mt-1.5 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 py-2 text-sm text-zinc-950 dark:text-[#FAFAFA] focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:outline-none focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]" rows="3" required />
          </label>
          <p v-if="errorMessage" class="mt-3 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-300" role="alert">
            {{ errorMessage }}
          </p>
          <div class="mt-5 flex justify-end gap-2">
            <button class="min-h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" @click="closeAction">Cancel</button>
            <button class="min-h-9 rounded-md bg-rose-600 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 dark:bg-rose-700 dark:hover:bg-rose-600" type="submit">Report</button>
          </div>
        </form>
        <form v-else @submit.prevent="rateWorkout">
          <h2 class="text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">Rate workout</h2>
          <p class="mt-1 text-sm text-zinc-600 dark:text-[#A1A1AA]">{{ activeWorkout.name }}</p>
          <label class="mt-4 block text-xs font-semibold text-zinc-700 dark:text-[#A1A1AA]">
            Rating
            <select v-model.number="selectedRating" class="mt-1.5 min-h-10 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-sm tabular-nums text-zinc-950 dark:text-[#FAFAFA] focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:outline-none focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]">
              <option :value="0">Select 1–5</option>
              <option v-for="rating in 5" :key="rating" :value="rating">{{ rating }}</option>
            </select>
          </label>
          <div class="mt-5 flex justify-end gap-2">
            <button class="min-h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" @click="closeAction">Cancel</button>
            <button class="min-h-9 rounded-md bg-zinc-950 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]" type="submit">Submit rating</button>
          </div>
        </form>
      </section>
    </div>
  </main>
</template>
