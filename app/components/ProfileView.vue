<script setup lang="ts">
import { messageFrom } from '../composables/useAuth'
import type { UserProfile } from '../composables/useWorkoutApi'

const props = defineProps<{
  userId?: string | null
}>()

const auth = useAuth()
const api = useWorkoutApi()
const profile = ref<UserProfile | null>(null)
const isLoading = ref(true)
const errorMessage = ref<string | null>(null)
const activeTab = ref<'workouts' | 'ratings'>('workouts')

const targetUserId = computed(() => props.userId || auth.user.value?.id || null)
const isOwnProfile = computed(() => Boolean(
  profile.value && auth.user.value?.id === profile.value.id
))

useHead({
  title: computed(() => (
    profile.value
      ? `${profile.value.name} | Profile | L.O.G.`
      : 'Profile | L.O.G.'
  ))
})

watch(targetUserId, loadProfile, { immediate: true })

async function loadProfile() {
  const userId = targetUserId.value
  if (!userId) {
    isLoading.value = false
    errorMessage.value = 'Could not determine which profile to load.'
    return
  }

  isLoading.value = true
  errorMessage.value = null
  try {
    profile.value = await api.getUserProfile(userId)
  } catch (error) {
    profile.value = null
    errorMessage.value = messageFrom(error)
  } finally {
    isLoading.value = false
  }
}

function formatPublishedDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium'
  }).format(new Date(value))
}

function ratingStars(rating: number): string {
  return '★'.repeat(rating) + '☆'.repeat(5 - rating)
}
</script>

<template>
  <main class="mx-auto w-full max-w-5xl px-4 pb-16 pt-10 sm:px-6 lg:px-8">
    <div
      v-if="isLoading"
      class="rounded-3xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 px-5 py-16 text-center text-sm text-slate-500 dark:text-slate-400"
      aria-live="polite"
    >
      Loading profile…
    </div>

    <section
      v-else-if="errorMessage"
      class="rounded-3xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-6 shadow-sm sm:p-9"
      role="alert"
    >
      <h1 class="text-xl font-bold text-slate-900 dark:text-slate-100">Could not load this profile</h1>
      <p class="mt-2 text-sm text-rose-800 dark:text-rose-300">{{ errorMessage }}</p>
      <NuxtLink
        class="mt-5 inline-flex min-h-10 items-center rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800"
        to="/workouts"
      >
        Back to workout plans
      </NuxtLink>
    </section>

    <template v-else-if="profile">
      <header class="flex flex-col gap-4 rounded-3xl border border-violet-100 dark:border-violet-900/60 bg-gradient-to-br from-white dark:from-slate-900 via-violet-50 dark:via-violet-950/50 to-fuchsia-50 dark:to-fuchsia-950/40 p-6 shadow-sm sm:flex-row sm:items-center sm:p-9">
        <span class="grid size-16 shrink-0 place-items-center rounded-2xl bg-violet-700 text-2xl font-bold uppercase text-white" aria-hidden="true">
          {{ profile.name.trim().charAt(0) || '?' }}
        </span>
        <div class="min-w-0">
          <p class="text-xs font-semibold uppercase tracking-wider text-violet-800 dark:text-violet-300">
            {{ isOwnProfile ? 'Your profile' : 'Profile' }}
          </p>
          <h1 class="mt-1 truncate text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50 sm:text-4xl">
            {{ profile.name }}
          </h1>
        </div>
      </header>

      <div class="mt-7 border-b border-slate-200 dark:border-slate-700">
        <nav class="-mb-px flex gap-6" role="tablist" aria-label="Profile sections">
          <button
            id="profile-workouts-tab"
            class="inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-semibold transition"
            :class="activeTab === 'workouts'
              ? 'border-violet-700 text-slate-950 dark:text-slate-50'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-800 dark:hover:text-slate-200'"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'workouts'"
            aria-controls="profile-workouts-panel"
            @click="activeTab = 'workouts'"
          >
            Published workouts
            <span class="rounded-full bg-violet-100 dark:bg-violet-900/50 px-2 py-0.5 text-xs font-bold text-violet-800 dark:text-violet-300">
              {{ profile.published_workouts.length }}
            </span>
          </button>
          <button
            id="profile-ratings-tab"
            class="inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-semibold transition"
            :class="activeTab === 'ratings'
              ? 'border-violet-700 text-slate-950 dark:text-slate-50'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-800 dark:hover:text-slate-200'"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'ratings'"
            aria-controls="profile-ratings-panel"
            @click="activeTab = 'ratings'"
          >
            Ratings
            <span class="rounded-full bg-violet-100 dark:bg-violet-900/50 px-2 py-0.5 text-xs font-bold text-violet-800 dark:text-violet-300">
              {{ profile.ratings.length }}
            </span>
          </button>
        </nav>
      </div>

      <section
        v-if="activeTab === 'workouts'"
        id="profile-workouts-panel"
        class="mt-5"
        role="tabpanel"
        aria-labelledby="profile-workouts-tab"
      >
        <p v-if="!profile.published_workouts.length" class="rounded-2xl border border-dashed border-violet-200 dark:border-violet-800/60 px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No published workouts yet.
        </p>
        <div v-else class="grid gap-4">
          <article
            v-for="workout in profile.published_workouts"
            :key="workout.id"
            class="rounded-2xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 p-5"
          >
            <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div class="min-w-0">
                <NuxtLink class="text-base font-bold text-slate-900 dark:text-slate-100 hover:text-violet-800 dark:hover:text-violet-300" :to="`/workouts/${workout.id}`">
                  {{ workout.name }}
                </NuxtLink>
                <p v-if="workout.published_at" class="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Published {{ formatPublishedDate(workout.published_at) }}
                </p>
                <div v-if="workout.exercise_names" class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span v-for="exercise in workout.exercise_names.slice(0, 2)" :key="exercise" class="max-w-32 truncate rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-1">
                    {{ exercise }}
                  </span>
                  <span v-if="workout.exercise_names.length > 2" class="grid size-6 place-items-center rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-300" :aria-label="`${workout.exercise_names.length - 2} more exercises`">
                    +{{ workout.exercise_names.length - 2 }}
                  </span>
                </div>
                <p v-if="workout.description" class="mt-2 text-sm text-slate-500 dark:text-slate-400">{{ workout.description }}</p>
              </div>
              <span v-if="workout.is_official" class="w-fit rounded-full bg-violet-100 dark:bg-violet-900/50 px-3 py-1 text-xs font-bold text-violet-800 dark:text-violet-300">
                Official
              </span>
            </div>
          </article>
        </div>
      </section>

      <section
        v-else
        id="profile-ratings-panel"
        class="mt-5"
        role="tabpanel"
        aria-labelledby="profile-ratings-tab"
      >
        <p v-if="!profile.ratings.length" class="rounded-2xl border border-dashed border-violet-200 dark:border-violet-800/60 px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No ratings yet.
        </p>
        <div v-else class="grid gap-3">
          <article
            v-for="item in profile.ratings"
            :key="item.workout_id"
            class="flex flex-col gap-3 rounded-2xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div class="min-w-0">
              <NuxtLink class="text-base font-bold text-slate-900 dark:text-slate-100 hover:text-violet-800 dark:hover:text-violet-300" :to="`/workouts/${item.workout_id}`">
                {{ item.workout_name }}
              </NuxtLink>
              <p v-if="item.creator_name" class="mt-1 text-xs text-slate-500 dark:text-slate-400">
                by {{ item.creator_name }}
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <span class="text-base tracking-wide text-amber-500" aria-hidden="true">{{ ratingStars(item.rating) }}</span>
              <span class="text-sm font-semibold text-slate-700 dark:text-slate-300" :aria-label="`Rated ${item.rating} out of 5`">
                {{ item.rating }}/5
              </span>
            </div>
          </article>
        </div>
      </section>
    </template>
  </main>
</template>
