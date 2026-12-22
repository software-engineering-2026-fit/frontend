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
  <main class="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
    <div
      v-if="isLoading"
      class="rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-5 py-16 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]"
      aria-live="polite"
    >
      Loading profile…
    </div>

    <section
      v-else-if="errorMessage"
      class="rounded-lg border border-rose-200 dark:border-rose-900/50 bg-white dark:bg-[#121214] p-6 sm:p-8"
      role="alert"
    >
      <h1 class="text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">Could not load this profile</h1>
      <p class="mt-2 text-sm text-rose-800 dark:text-rose-300">{{ errorMessage }}</p>
      <NuxtLink
        class="mt-5 inline-flex min-h-9 items-center rounded-md bg-zinc-950 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
        to="/workouts"
      >
        Back to workout plans
      </NuxtLink>
    </section>

    <template v-else-if="profile">
      <header class="flex flex-col gap-4 rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5 sm:flex-row sm:items-center sm:p-6">
        <span class="grid size-14 shrink-0 place-items-center rounded-md bg-zinc-950 dark:bg-[#FAFAFA] text-xl font-bold uppercase text-white dark:text-[#0A0A0B]" aria-hidden="true">
          {{ profile.name.trim().charAt(0) || '?' }}
        </span>
        <div class="min-w-0">
          <p class="text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-[#A1A1AA]">
            {{ isOwnProfile ? 'Your profile' : 'Profile' }}
          </p>
          <h1 class="mt-0.5 truncate text-2xl font-bold tracking-tight text-zinc-950 dark:text-[#FAFAFA] sm:text-3xl">
            {{ profile.name }}
          </h1>
        </div>
      </header>

      <div class="mt-6 border-b border-zinc-200 dark:border-[#26262A]">
        <nav class="-mb-px flex gap-6" role="tablist" aria-label="Profile sections">
          <button
            id="profile-workouts-tab"
            class="inline-flex items-center gap-2 border-b-2 px-1 pb-2.5 text-sm font-semibold transition-colors"
            :class="activeTab === 'workouts'
              ? 'border-zinc-950 dark:border-[#FAFAFA] text-zinc-950 dark:text-[#FAFAFA]'
              : 'border-transparent text-zinc-500 dark:text-[#A1A1AA] hover:border-zinc-300 dark:hover:border-[#3F3F46] hover:text-zinc-900 dark:hover:text-[#FAFAFA]'"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'workouts'"
            aria-controls="profile-workouts-panel"
            @click="activeTab = 'workouts'"
          >
            Published workouts
            <span class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-700 dark:text-[#A1A1AA]">
              {{ profile.published_workouts.length }}
            </span>
          </button>
          <button
            id="profile-ratings-tab"
            class="inline-flex items-center gap-2 border-b-2 px-1 pb-2.5 text-sm font-semibold transition-colors"
            :class="activeTab === 'ratings'
              ? 'border-zinc-950 dark:border-[#FAFAFA] text-zinc-950 dark:text-[#FAFAFA]'
              : 'border-transparent text-zinc-500 dark:text-[#A1A1AA] hover:border-zinc-300 dark:hover:border-[#3F3F46] hover:text-zinc-900 dark:hover:text-[#FAFAFA]'"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'ratings'"
            aria-controls="profile-ratings-panel"
            @click="activeTab = 'ratings'"
          >
            Ratings
            <span class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-700 dark:text-[#A1A1AA]">
              {{ profile.ratings.length }}
            </span>
          </button>
        </nav>
      </div>

      <section
        v-if="activeTab === 'workouts'"
        id="profile-workouts-panel"
        class="mt-4"
        role="tabpanel"
        aria-labelledby="profile-workouts-tab"
      >
        <p v-if="!profile.published_workouts.length" class="rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] px-5 py-10 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
          No published workouts yet.
        </p>
        <div v-else class="grid gap-2.5">
          <article
            v-for="workout in profile.published_workouts"
            :key="workout.id"
            class="rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-4 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B]"
          >
            <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div class="min-w-0">
                <NuxtLink class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA] hover:underline" :to="`/workouts/${workout.id}`">
                  {{ workout.name }}
                </NuxtLink>
                <p v-if="workout.published_at" class="mt-0.5 text-xs tabular-nums text-zinc-500 dark:text-[#A1A1AA]">
                  Published {{ formatPublishedDate(workout.published_at) }}
                </p>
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
              <span v-if="workout.is_official" class="w-fit shrink-0 rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-900 dark:text-[#FAFAFA]">
                Official
              </span>
            </div>
          </article>
        </div>
      </section>

      <section
        v-else
        id="profile-ratings-panel"
        class="mt-4"
        role="tabpanel"
        aria-labelledby="profile-ratings-tab"
      >
        <p v-if="!profile.ratings.length" class="rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] px-5 py-10 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
          No ratings yet.
        </p>
        <div v-else class="grid gap-2.5">
          <article
            v-for="item in profile.ratings"
            :key="item.workout_id"
            class="flex flex-col gap-2 rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-4 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B] sm:flex-row sm:items-center sm:justify-between"
          >
            <div class="min-w-0">
              <NuxtLink class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA] hover:underline" :to="`/workouts/${item.workout_id}`">
                {{ item.workout_name }}
              </NuxtLink>
              <p v-if="item.creator_name" class="mt-0.5 text-xs text-zinc-500 dark:text-[#A1A1AA]">
                by {{ item.creator_name }}
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <span class="text-sm tracking-wide text-amber-500" aria-hidden="true">{{ ratingStars(item.rating) }}</span>
              <span class="text-sm font-semibold tabular-nums text-zinc-700 dark:text-[#FAFAFA]" :aria-label="`Rated ${item.rating} out of 5`">
                {{ item.rating }}/5
              </span>
            </div>
          </article>
        </div>
      </section>
    </template>
  </main>
</template>
