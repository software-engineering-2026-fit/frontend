<script setup lang="ts">
import { ApiRequestError } from '../../composables/useAuth'
import type { Workout } from '../../composables/useWorkouts'

const workoutData = useWorkouts()
const auth = useAuth()
const sortByLastLogged = ref(true)
const searchQuery = ref('')
const api = useWorkoutApi()
const openMenuId = ref<string | null>(null)
const activeActionId = ref<string | null>(null)
const actionMode = ref<'share' | 'report' | null>(null)
const shareCode = ref('')
const shareEnabled = ref(false)
const isLoadingShareStatus = ref(false)
const isUpdatingShareStatus = ref(false)
const reportReason = ref('')
const actionError = ref<string | null>(null)
const deleteTarget = ref<{ id: string, name: string } | null>(null)
const ownershipByWorkoutId = ref<Record<string, boolean>>({})
const importDialogOpen = ref(false)
const importCode = ref('')
const importError = ref<string | null>(null)
const importSuccessMessage = ref<string | null>(null)
const isImporting = ref(false)
let shareCodeRequestId = 0
let shareUpdateRequestId = 0

useHead({ title: 'Workouts | L.O.G.' })

const visibleWorkouts = computed(() => {
  const result = [...workoutData.workouts.value]
  const query = searchQuery.value.trim().toLocaleLowerCase()
  const filtered = query
    ? result.filter(workout => [
      workout.name,
      workout.description,
      workout.creator_name,
      ...(workout.exercise_names ?? [])
    ].some(value => value?.toLocaleLowerCase().includes(query)))
    : result
  return filtered.sort((a, b) => {
    if (!sortByLastLogged.value) return a.name.localeCompare(b.name)
    const aDate = workoutData.lastLogFor(a.id)?.date ?? ''
    const bDate = workoutData.lastLogFor(b.id)?.date ?? ''
    return bDate.localeCompare(aDate) || a.name.localeCompare(b.name)
  })
})

onMounted(async () => {
  void workoutData.loadWorkoutLogs()
  await workoutData.loadWorkouts()
  await loadWorkoutCardMetadata()
})

function isOwnedWorkout(workout: typeof workoutData.workouts.value[number]): boolean {
  if (typeof workout.is_owner === 'boolean') return workout.is_owner
  if (workout.created_by_id) return workout.created_by_id === auth.user.value?.id
  return ownershipByWorkoutId.value[workout.id] === true
}

function canReportWorkout(workout: typeof workoutData.workouts.value[number]): boolean {
  if (typeof workout.is_owner === 'boolean' || workout.created_by_id) {
    return !isOwnedWorkout(workout)
  }
  return ownershipByWorkoutId.value[workout.id] === false
}

function isWorkoutShared(workout: Workout): boolean {
  return workout.is_published === true
    || workout.is_official === true
    || workout.share_enabled === true
}

function updateWorkoutShareState(workoutId: string, enabled: boolean) {
  for (const workout of workoutData.workouts.value) {
    if (workout.id === workoutId) {
      workout.share_enabled = enabled
      workout.is_published = enabled
      workout.published_at = enabled
        ? (workout.published_at ?? new Date().toISOString())
        : null
    }
  }
}

async function loadWorkoutCardMetadata() {
  await Promise.all(workoutData.workouts.value.map(async (workout) => {
    const tasks: Promise<void>[] = []
    if (!workout.exercise_names) {
      tasks.push(api.getWorkoutExercises(workout.id).then((exercises) => {
        workout.exercise_names = exercises.map(item => item.exercise.name)
      }))
    }

    if (typeof workout.is_owner !== 'boolean' && !workout.created_by_id) {
      tasks.push(api.getWorkoutMembers(workout.id).then((members) => {
        const owner = members.find(member => member.owner)
        ownershipByWorkoutId.value[workout.id] = owner?.user_id === auth.user.value?.id
        if (owner && !workout.created_by_id) {
          workout.created_by_id = owner.user_id
        }
        if (owner && !workout.creator_name) {
          workout.creator_name = owner.name
        }
      }).catch((error: unknown) => {
        if (error instanceof ApiRequestError && error.statusCode === 403) {
          ownershipByWorkoutId.value[workout.id] = false
          return
        }
        throw error
      }))
    }

    try {
      await Promise.all(tasks)
    } catch (error) {
      actionError.value = error instanceof Error
        ? error.message
        : 'Could not load workout card details.'
    }
  }))
}

function openActions(workoutId: string) {
  openMenuId.value = openMenuId.value === workoutId ? null : workoutId
  activeActionId.value = null
  actionMode.value = null
  shareCode.value = ''
  shareEnabled.value = false
}

function startAction(workout: { id: string }, mode: 'share' | 'report') {
  activeActionId.value = workout.id
  actionMode.value = mode
  openMenuId.value = null
  actionError.value = null
  reportReason.value = ''
  shareCode.value = ''
  if (mode === 'share') {
    void loadShareStatus(workout.id)
  }
}

async function loadShareStatus(workoutId: string) {
  const requestId = ++shareCodeRequestId
  isLoadingShareStatus.value = true
  try {
    const status = await api.getWorkoutShareStatus(workoutId)
    if (requestId === shareCodeRequestId && activeActionId.value === workoutId) {
      shareEnabled.value = status.enabled
      shareCode.value = status.share_code ?? ''
      updateWorkoutShareState(workoutId, status.enabled)
    }
  } catch (error) {
    if (requestId === shareCodeRequestId && activeActionId.value === workoutId) {
      actionError.value = error instanceof Error
        ? error.message
        : 'Could not load workout sharing status.'
    }
  } finally {
    if (requestId === shareCodeRequestId) {
      isLoadingShareStatus.value = false
    }
  }
}

async function toggleShareCode() {
  const workoutId = activeActionId.value
  if (!workoutId || actionMode.value !== 'share' || isUpdatingShareStatus.value) {
    return
  }

  const requestId = ++shareUpdateRequestId
  actionError.value = null
  isUpdatingShareStatus.value = true
  try {
    const status = await api.setWorkoutShareStatus(workoutId, !shareEnabled.value)
    if (requestId === shareUpdateRequestId && activeActionId.value === workoutId) {
      shareEnabled.value = status.enabled
      shareCode.value = status.share_code ?? ''
      updateWorkoutShareState(workoutId, status.enabled)
    }
  } catch (error) {
    if (requestId === shareUpdateRequestId && activeActionId.value === workoutId) {
      actionError.value = error instanceof Error
        ? error.message
        : 'Could not update workout sharing.'
    }
  } finally {
    if (requestId === shareUpdateRequestId) {
      isUpdatingShareStatus.value = false
    }
  }
}

async function submitReport() {
  if (!activeActionId.value || !reportReason.value.trim()) return
  try {
    await api.reportContent('workout', activeActionId.value, reportReason.value.trim())
    closeAction()
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Could not report this workout.'
  }
}

async function deleteWorkout(workoutId: string) {
  const workout = visibleWorkouts.value.find(item => item.id === workoutId)
  if (workout) {
    openMenuId.value = null
    deleteTarget.value = { id: workout.id, name: workout.name }
  }
}

async function confirmDeleteWorkout() {
  if (!deleteTarget.value) return
  try {
    await api.deleteWorkout(deleteTarget.value.id)
    deleteTarget.value = null
    closeAction()
    await workoutData.loadWorkouts()
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Could not delete this workout.'
  }
}

function closeAction() {
  shareCodeRequestId += 1
  shareUpdateRequestId += 1
  isLoadingShareStatus.value = false
  isUpdatingShareStatus.value = false
  activeActionId.value = null
  actionMode.value = null
  actionError.value = null
  shareCode.value = ''
  shareEnabled.value = false
}

function openImportDialog() {
  importDialogOpen.value = true
  importCode.value = ''
  importError.value = null
}

async function importWorkout() {
  if (!/^[A-Z0-9]{6}$/.test(importCode.value) || isImporting.value) {
    return
  }

  importError.value = null
  isImporting.value = true
  try {
    const workout = await api.importWorkoutCode(importCode.value)
    await workoutData.loadWorkouts()
    await loadWorkoutCardMetadata()
    importSuccessMessage.value = `Imported "${workout.name}" to your workout plans.`
    importDialogOpen.value = false
  } catch (error) {
    importError.value = error instanceof Error
      ? error.message
      : 'Could not import this workout.'
  } finally {
    isImporting.value = false
  }
}
</script>

<template>
  <main class="mx-auto w-full max-w-4xl px-4 pb-16 pt-10 sm:px-6 lg:px-8">
    <header class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-baseline gap-2.5">
        <h1 class="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-[#FAFAFA] sm:text-3xl">Workouts</h1>
        <span class="text-sm font-medium text-zinc-500 dark:text-[#A1A1AA] tabular-nums">
          {{ visibleWorkouts.length }} {{ visibleWorkouts.length === 1 ? 'plan' : 'plans' }}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          class="inline-flex h-9 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium text-zinc-600 dark:text-[#A1A1AA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B] hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
          type="button"
          @click="openImportDialog"
        >
          <span aria-hidden="true">↓</span> Import workout
        </button>
        <NuxtLink
          class="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B]"
          to="/workouts/new"
        >
          <span aria-hidden="true">+</span> Create workout
        </NuxtLink>
      </div>
    </header>

    <p v-if="importSuccessMessage" class="mb-4 rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-300" role="status">
      {{ importSuccessMessage }}
    </p>

    <div class="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
      <label class="relative block flex-1">
        <span class="sr-only">Search workout plans</span>
        <svg class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5" />
          <path d="m13 13 4 4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
        </svg>
        <input
          v-model="searchQuery"
          class="h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] pl-9 pr-3 text-sm text-zinc-900 dark:text-[#FAFAFA] outline-none transition placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-zinc-500"
          type="search"
          placeholder="Search plans, exercises, creators"
        >
      </label>
      <button
        class="inline-flex h-9 shrink-0 items-center justify-between gap-2 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-sm font-medium text-zinc-700 dark:text-[#E4E4E7] transition hover:bg-zinc-100 dark:hover:bg-[#18181B] sm:min-w-44"
        type="button"
        :aria-pressed="sortByLastLogged"
        @click="sortByLastLogged = !sortByLastLogged"
      >
        <span class="inline-flex items-center gap-2">
          <svg class="size-3.5 shrink-0 text-zinc-500 dark:text-[#A1A1AA]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M4 6h12M6 10h8M8 14h4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
          </svg>
          <span class="text-left">{{ sortByLastLogged ? 'Recently logged' : 'Sort by name' }}</span>
        </span>
        <svg class="size-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="m6 8 4 4 4-4" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
        </svg>
      </button>
    </div>

    <p v-if="workoutData.errorMessage.value" class="mb-4 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-300" role="alert">
      {{ workoutData.errorMessage.value }}
    </p>
    <p v-if="actionError" class="mb-4 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-300" role="alert">
      {{ actionError }}
    </p>
    <p v-if="workoutData.successMessage.value" class="mb-4 flex items-center gap-2 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-3.5 py-2.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA]" role="status">
      <svg class="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="m4 10 4 4 8-8" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" />
      </svg>
      {{ workoutData.successMessage.value }}
    </p>

    <div v-if="workoutData.isLoading.value && !workoutData.workouts.value.length" class="rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-5 py-12 text-center text-sm text-zinc-500 dark:text-[#A1A1AA]" aria-live="polite">
      Loading workout plans…
    </div>
    <div
      v-else-if="!visibleWorkouts.length && !workoutData.errorMessage.value"
      class="rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-5 py-12 text-center"
    >
      <strong class="block text-sm font-medium text-zinc-900 dark:text-[#FAFAFA]">{{ searchQuery.trim() ? 'No matching workout plans' : 'No workout plans yet' }}</strong>
      <span class="mt-1 block text-sm text-zinc-500 dark:text-[#A1A1AA]">{{ searchQuery.trim() ? 'Try a different name, exercise, or creator.' : 'No plans available.' }}</span>
    </div>
    <div v-else class="grid grid-cols-1 gap-2.5">
      <article
        v-for="workout in visibleWorkouts"
        :key="workout.id"
        class="group relative flex min-w-0 cursor-pointer flex-col gap-3 rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-4 py-3.5 transition hover:bg-zinc-50 dark:hover:bg-[#18181B]"
        :class="{ 'z-30': openMenuId === workout.id }"
        @click="navigateTo(`/workouts/${workout.id}`)"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="truncate text-base font-semibold tracking-tight text-zinc-950 dark:text-[#FAFAFA]">{{ workout.name }}</h2>
              <span
                class="inline-flex shrink-0 items-center text-zinc-400 dark:text-zinc-500"
                :class="isWorkoutShared(workout) ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400 dark:text-zinc-600'"
                role="img"
                :aria-label="isWorkoutShared(workout) ? 'Shared' : 'Not shared'"
                :title="isWorkoutShared(workout) ? 'Shared' : 'Not shared'"
              >
                <svg v-if="isWorkoutShared(workout)" class="size-3.5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5Z" stroke="currentColor" stroke-width="1.5" />
                  <circle cx="10" cy="10" r="2.2" stroke="currentColor" stroke-width="1.5" />
                </svg>
                <svg v-else class="size-3.5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5Z" stroke="currentColor" stroke-width="1.5" />
                  <circle cx="10" cy="10" r="2.2" stroke="currentColor" stroke-width="1.5" />
                  <path d="m3 17 14-14" stroke="currentColor" stroke-linecap="round" stroke-width="1.6" />
                </svg>
              </span>
            </div>

            <p
              v-if="workout.exercise_names?.length"
              class="mt-1 truncate text-xs text-zinc-500 dark:text-[#A1A1AA]"
            >
              {{ workout.exercise_names.slice(0, 2).join(' · ') }}<template v-if="workout.exercise_names.length > 2"> · +{{ workout.exercise_names.length - 2 }} more</template>
            </p>
          </div>

          <div class="relative shrink-0" @click.stop>
            <button
              class="grid size-8 place-items-center rounded-md text-zinc-500 dark:text-[#A1A1AA] transition hover:bg-zinc-100 dark:hover:bg-[#26262A]/60 hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
              type="button"
              :aria-expanded="openMenuId === workout.id"
              :aria-label="`Actions for ${workout.name}`"
              @click="openActions(workout.id)"
            >
              <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <circle cx="10" cy="4" r="1.5" />
                <circle cx="10" cy="10" r="1.5" />
                <circle cx="10" cy="16" r="1.5" />
              </svg>
            </button>
            <div v-if="openMenuId === workout.id" class="absolute right-0 z-20 mt-1.5 w-40 overflow-hidden rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] py-1 shadow-lg">
              <NuxtLink v-if="isOwnedWorkout(workout)" class="block w-full px-3 py-1.5 text-left text-sm text-zinc-700 dark:text-[#E4E4E7] hover:bg-zinc-100 dark:hover:bg-[#18181B]" :to="`/workouts/${workout.id}/edit`" @click="openMenuId = null">
                Edit
              </NuxtLink>
              <button v-if="isOwnedWorkout(workout) && !workout.is_imported && !workout.imported_from_id" class="block w-full px-3 py-1.5 text-left text-sm text-zinc-700 dark:text-[#E4E4E7] hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" @click="startAction(workout, 'share')">
                Share
              </button>
              <button v-if="canReportWorkout(workout)" class="block w-full px-3 py-1.5 text-left text-sm text-zinc-700 dark:text-[#E4E4E7] hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" @click="startAction(workout, 'report')">
                Report
              </button>
              <button v-if="isOwnedWorkout(workout)" class="block w-full px-3 py-1.5 text-left text-sm text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40" type="button" @click="deleteWorkout(workout.id)">
                Delete
              </button>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-[#A1A1AA]">
            <p class="inline-flex items-center gap-1 tabular-nums">
              <span>Last logged:</span>
              <time
                v-if="workoutData.lastLogFor(workout.id)"
                class="font-medium text-zinc-700 dark:text-zinc-300"
                :datetime="workoutData.lastLogFor(workout.id)?.date"
              >
                {{ workoutData.formatDate(workoutData.lastLogFor(workout.id)!.date) }}
              </time>
              <span v-else class="font-medium text-zinc-700 dark:text-zinc-300">Not yet</span>
            </p>
            <NuxtLink
              v-if="isWorkoutShared(workout) && workout.created_by_id && !isOwnedWorkout(workout)"
              class="inline-flex items-center gap-1.5 text-zinc-500 dark:text-[#A1A1AA] transition hover:text-zinc-900 dark:hover:text-[#FAFAFA]"
              :to="`/profile/${workout.created_by_id}`"
              :aria-label="`View ${workout.creator_name || 'creator'}'s profile`"
              @click.stop
            >
              <span class="grid size-4 shrink-0 place-items-center rounded bg-zinc-200 dark:bg-zinc-800 text-[10px] font-semibold uppercase text-zinc-700 dark:text-zinc-300" aria-hidden="true">
                {{ workout.creator_name?.trim().charAt(0) || '?' }}
              </span>
              <span class="font-medium">{{ workout.creator_name || 'View creator' }}</span>
            </NuxtLink>
          </div>

          <div class="ml-auto flex shrink-0 items-center gap-2" @click.stop>
            <NuxtLink
              class="inline-flex h-8 items-center justify-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B]"
              :to="`/workouts/${workout.id}`"
            >
              View plan
            </NuxtLink>
            <NuxtLink
              class="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
              :to="`/workouts/${workout.id}/log`"
            >
              <svg class="size-3 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M4.5 3.2v9.6a.5.5 0 0 0 .76.43l7.8-4.8a.5.5 0 0 0 0-.86l-7.8-4.8a.5.5 0 0 0-.76.43Z" />
              </svg>
              <span>Start workout</span>
            </NuxtLink>
          </div>
        </div>
      </article>
    </div>

    <div v-if="activeActionId && actionMode" class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <section class="w-full max-w-md rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5 shadow-xl">
        <div v-if="actionMode === 'share'">
          <h3 class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Share &amp; publish workout</h3>
          <p class="mt-1.5 text-sm text-zinc-600 dark:text-[#A1A1AA]">
            Turn sharing on to publish this workout to Social and your profile and generate a deterministic 6-character code that others can import. Turning it off unpublishes it and disables the code.
          </p>
          <div class="mt-4 flex items-center justify-between rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-3.5 py-2.5">
            <span class="text-sm font-medium text-zinc-800 dark:text-[#FAFAFA]">Workout sharing</span>
            <button
              class="relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-wait disabled:opacity-60"
              :class="shareEnabled ? 'bg-zinc-950 dark:bg-[#FAFAFA]' : 'bg-zinc-300 dark:bg-zinc-700'"
              type="button"
              role="switch"
              :aria-checked="shareEnabled"
              :aria-label="shareEnabled ? 'Disable workout sharing' : 'Enable workout sharing'"
              :disabled="isLoadingShareStatus || isUpdatingShareStatus"
              @click="toggleShareCode"
            >
              <span
                class="pointer-events-none inline-block size-5 translate-y-0.5 rounded-full bg-white dark:bg-[#0A0A0B] shadow transition-transform"
                :class="shareEnabled ? 'translate-x-5' : 'translate-x-0.5'"
              />
            </button>
          </div>
          <p class="mt-3 text-sm text-zinc-600 dark:text-[#A1A1AA]" role="status" aria-live="polite">
            <template v-if="isLoadingShareStatus">Loading sharing status…</template>
            <template v-else-if="isUpdatingShareStatus">Updating sharing status…</template>
            <template v-else-if="shareEnabled">Sharing is on. The workout is published in Social and on your profile, and anyone with the code can import it.</template>
            <template v-else>Sharing is off. The workout is unpublished and no import code is active.</template>
          </p>
          <div v-if="shareEnabled && shareCode" class="mt-3 flex min-h-14 items-center justify-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-4 py-3">
            <code class="select-all font-mono text-2xl font-semibold tracking-[0.3em] text-zinc-950 dark:text-[#FAFAFA] tabular-nums">
              {{ shareCode }}
            </code>
          </div>
          <div v-else-if="isLoadingShareStatus" class="mt-3 flex min-h-14 items-center justify-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-4 py-3">
            <span class="text-sm text-zinc-500 dark:text-[#A1A1AA]">
              Loading code…
            </span>
          </div>
        </div>
        <div v-else-if="actionMode === 'report'">
          <h3 class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Report workout</h3>
          <label class="mt-4 block text-xs font-medium text-zinc-700 dark:text-[#A1A1AA]">
            Reason
            <input v-model="reportReason" class="mt-1.5 h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-sm text-zinc-950 dark:text-[#FAFAFA] outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-zinc-500" placeholder="Describe the issue">
          </label>
        </div>

        <p v-if="actionError" class="mt-3 text-sm text-rose-700 dark:text-rose-400" role="alert">{{ actionError }}</p>
        <div class="mt-5 flex justify-end gap-2">
          <button class="h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" @click="closeAction">
            {{ actionMode === 'share' ? 'Done' : 'Cancel' }}
          </button>
          <button v-if="actionMode === 'report'" class="h-9 rounded-md bg-rose-700 px-3.5 text-sm font-medium text-white transition hover:bg-rose-800" type="button" @click="submitReport">Report</button>
        </div>
      </section>
    </div>

    <div v-if="importDialogOpen" class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="import-workout-title">
      <form class="w-full max-w-md rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5 shadow-xl" @submit.prevent="importWorkout">
        <h2 id="import-workout-title" class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Import workout</h2>
        <p class="mt-1.5 text-sm text-zinc-600 dark:text-[#A1A1AA]">Enter the 6-character share code you received.</p>
        <label class="mt-4 block text-xs font-medium text-zinc-700 dark:text-[#A1A1AA]">
          Share code
          <input
            v-model="importCode"
            class="mt-1.5 h-11 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-center font-mono text-lg uppercase tracking-[0.3em] text-zinc-950 dark:text-[#FAFAFA] outline-none tabular-nums focus:border-zinc-400 dark:focus:border-zinc-500"
            type="text"
            maxlength="6"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            aria-label="6-character workout share code"
            @input="importCode = importCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)"
          >
        </label>
        <p v-if="importError" class="mt-3 text-sm text-rose-700 dark:text-rose-400" role="alert">{{ importError }}</p>
        <div class="mt-5 flex justify-end gap-2">
          <button
            class="h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B]"
            type="button"
            :disabled="isImporting"
            @click="importDialogOpen = false"
          >
            Cancel
          </button>
          <button
            class="h-9 rounded-md bg-zinc-950 px-3.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
            type="submit"
            :disabled="importCode.length !== 6 || isImporting"
          >
            {{ isImporting ? 'Importing…' : 'Import workout' }}
          </button>
        </div>
      </form>
    </div>

    <div v-if="deleteTarget" class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-workout-title">
      <section class="w-full max-w-md rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5 shadow-xl">
        <h3 id="delete-workout-title" class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Delete workout?</h3>
        <p class="mt-1.5 text-sm text-zinc-600 dark:text-[#A1A1AA]">
          <strong class="font-medium text-zinc-900 dark:text-[#FAFAFA]">{{ deleteTarget.name }}</strong> will be deleted. Existing session logs will be kept and unlinked from this workout.
        </p>
        <div class="mt-5 flex justify-end gap-2">
          <button class="h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" @click="deleteTarget = null">Cancel</button>
          <button class="h-9 rounded-md bg-rose-700 px-3.5 text-sm font-medium text-white transition hover:bg-rose-800" type="button" @click="confirmDeleteWorkout">Delete</button>
        </div>
      </section>
    </div>

    <section v-if="workoutData.workoutHistory.value.length" class="mt-10 border-t border-zinc-200 dark:border-[#26262A] pt-6">
      <div class="mb-3 flex items-center justify-between">
        <h2 class="text-sm font-semibold text-zinc-900 dark:text-[#FAFAFA]">Recent activity</h2>
        <span class="text-xs text-zinc-500 dark:text-[#A1A1AA]">Synced with the API</span>
      </div>
      <ol class="divide-y divide-zinc-200 dark:divide-[#26262A] rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214]">
        <li v-for="log in workoutData.workoutHistory.value" :key="log.id" class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-zinc-900 dark:text-[#FAFAFA]">{{ log.name }}</p>
            <p class="mt-0.5 text-xs text-zinc-500 dark:text-[#A1A1AA] tabular-nums">
              {{ log.exercises.length }} {{ log.exercises.length === 1 ? 'set entry' : 'set entries' }}
            </p>
          </div>
          <time class="shrink-0 text-xs font-medium text-zinc-500 dark:text-[#A1A1AA] tabular-nums" :datetime="log.date">
            {{ workoutData.formatDate(log.date) }}
          </time>
        </li>
      </ol>
    </section>
  </main>
</template>
