<script setup lang="ts">
import { ApiRequestError } from '../../composables/useAuth'
import type { Workout } from '../../composables/useWorkouts'

const workoutData = useWorkouts()
const auth = useAuth()
const sortByLastLogged = ref(true)
const searchQuery = ref('')
const api = useWorkoutApi()
const publishedWorkouts = ref<Workout[]>([])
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
  const workoutsById = new Map<string, Workout>()
  for (const workout of publishedWorkouts.value) {
    workoutsById.set(workout.id, workout)
  }
  for (const workout of workoutData.workouts.value) {
    workoutsById.set(workout.id, workout)
  }

  const result = [...workoutsById.values()]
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
  void api.getPublishedWorkouts().then(result => {
    publishedWorkouts.value = result
  }).catch(() => {
    publishedWorkouts.value = []
  })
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
  for (const workout of [...workoutData.workouts.value, ...publishedWorkouts.value]) {
    if (workout.id === workoutId) {
      workout.share_enabled = enabled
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
    <div class="mb-7 flex flex-col gap-3 sm:mb-9 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Workouts</h1>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <button
          class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-200 bg-white px-4 text-sm font-semibold text-violet-800 shadow-sm transition hover:bg-violet-50"
          type="button"
          @click="openImportDialog"
        >
          <span aria-hidden="true">↓</span> Import workout
        </button>
        <NuxtLink
          class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-800"
          to="/workouts/new"
        >
          <span aria-hidden="true">+</span> Create workout
        </NuxtLink>
      </div>
    </div>

    <p v-if="importSuccessMessage" class="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
      {{ importSuccessMessage }}
    </p>

    <section
      class="overflow-hidden rounded-3xl border border-violet-100 bg-white/90 shadow-[0_20px_60px_-35px_rgba(91,33,182,0.3)]"
      aria-labelledby="active-title"
    >
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100 bg-white px-5 py-4 sm:px-7">
        <div>
          <h2 id="active-title" class="text-lg font-bold text-slate-900">Active plans</h2>
        </div>
        <span class="rounded-full bg-white px-3 py-1 text-xs font-semibold text-violet-800 ring-1 ring-violet-100">
          {{ visibleWorkouts.length }}
          {{ visibleWorkouts.length === 1 ? 'plan' : 'plans' }}
        </span>
      </div>

      <div class="px-4 py-5 sm:px-7 sm:py-6">
        <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 class="text-sm font-semibold text-slate-700">Workout plans</h3>
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label class="relative block sm:w-64">
              <span class="sr-only">Search workout plans</span>
              <svg class="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5" />
                <path d="m13 13 4 4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
              </svg>
              <input
                v-model="searchQuery"
                class="min-h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                type="search"
                placeholder="Search plans, exercises, creators"
              >
            </label>
            <button
              class="inline-flex min-h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 shadow-sm transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-800"
              type="button"
              :aria-pressed="sortByLastLogged"
              @click="sortByLastLogged = !sortByLastLogged"
            >
              <svg class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="m4 6 4 4 4-4" />
              </svg>
              {{ sortByLastLogged ? 'Recently logged' : 'Sort by name' }}
            </button>
          </div>
        </div>

      <p v-if="workoutData.errorMessage.value" class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
        {{ workoutData.errorMessage.value }}
      </p>
      <p v-if="actionError" class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
        {{ actionError }}
      </p>
      <p v-if="workoutData.successMessage.value" class="mb-4 flex items-center gap-2 border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-medium text-violet-800" role="status">
        <svg class="size-5 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="m4 10 4 4 8-8" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" />
        </svg>
        {{ workoutData.successMessage.value }}
      </p>

      <div v-if="workoutData.isLoading.value" class="rounded-2xl border border-dashed border-violet-200 bg-violet-50/50 px-5 py-12 text-center text-sm text-slate-500" aria-live="polite">
        Loading workout plans…
      </div>
      <div
        v-else-if="!visibleWorkouts.length && !workoutData.errorMessage.value"
        class="rounded-2xl border border-dashed border-violet-200 bg-violet-50/50 px-5 py-12 text-center"
      >
        <span class="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-violet-100 text-violet-700">
          <svg class="size-6" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M6 4h12a2 2 0 0 1 2 2v14l-8-4-8 4V6a2 2 0 0 1 2-2Z" stroke="currentColor" stroke-linejoin="round" stroke-width="1.6" />
          </svg>
        </span>
        <strong class="block text-sm font-semibold text-slate-800">{{ searchQuery.trim() ? 'No matching workout plans' : 'No workout plans yet' }}</strong>
        <span class="mt-1 block text-sm text-slate-500">{{ searchQuery.trim() ? 'Try a different name, exercise, or creator.' : 'No plans available.' }}</span>
      </div>
      <div v-else class="grid gap-3">
        <article
          v-for="workout in visibleWorkouts"
          :key="workout.id"
          class="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md sm:p-5"
        >
          <div class="flex min-w-0 items-start gap-3 sm:gap-4">
            <span class="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-800">
              <svg class="size-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M6 9v6m12-6v6M3 10v4m18-4v4M6 12h12" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" />
              </svg>
            </span>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h3 class="truncate text-base font-semibold text-slate-900 sm:text-lg">{{ workout.name }}</h3>
                <span
                  class="grid size-6 shrink-0 place-items-center rounded-full"
                  :class="isWorkoutShared(workout) ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'"
                  role="img"
                  :aria-label="isWorkoutShared(workout) ? 'Shared' : 'Not shared'"
                  :title="isWorkoutShared(workout) ? 'Shared' : 'Not shared'"
                >
                  <svg v-if="isWorkoutShared(workout)" class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5Z" stroke="currentColor" stroke-width="1.5" />
                    <circle cx="10" cy="10" r="2.2" stroke="currentColor" stroke-width="1.5" />
                  </svg>
                  <svg v-else class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5Z" stroke="currentColor" stroke-width="1.5" />
                    <circle cx="10" cy="10" r="2.2" stroke="currentColor" stroke-width="1.5" />
                    <path d="m3 17 14-14" stroke="currentColor" stroke-linecap="round" stroke-width="1.7" />
                  </svg>
                </span>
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
              <p class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <svg class="size-3.5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5" />
                <path d="M10 6v4l2.5 1.5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
              </svg>
              <span>Last logged</span>
              <time
                v-if="workoutData.lastLogFor(workout.id)"
                class="font-medium text-slate-700"
                :datetime="workoutData.lastLogFor(workout.id)?.date"
              >
                {{ workoutData.formatDate(workoutData.lastLogFor(workout.id)!.date) }}
              </time>
              <span v-else class="font-medium text-slate-700">Not yet</span>
              </p>
            </div>
          </div>
          <div class="flex shrink-0 flex-col gap-2 self-start sm:flex-row">
            <NuxtLink
              class="inline-flex min-h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-800 sm:min-h-10 sm:px-4 sm:text-sm"
              :to="`/workouts/${workout.id}`"
            >
              View plan
            </NuxtLink>
            <NuxtLink
              class="inline-flex min-h-9 items-center justify-center gap-2 rounded-xl bg-violet-700 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 sm:min-h-10 sm:px-4 sm:text-sm"
              :to="`/workouts/${workout.id}/log`"
            >
              <span aria-hidden="true">+</span>
              <span>Log workout</span>
            </NuxtLink>
            <div class="relative">
              <button
                class="grid size-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:bg-violet-50"
                type="button"
                :aria-expanded="openMenuId === workout.id"
                :aria-label="`Actions for ${workout.name}`"
                @click="openActions(workout.id)"
              >
                <svg class="size-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <circle cx="10" cy="4" r="1.5" />
                  <circle cx="10" cy="10" r="1.5" />
                  <circle cx="10" cy="16" r="1.5" />
                </svg>
              </button>
              <div v-if="openMenuId === workout.id" class="absolute right-0 z-20 mt-2 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                <NuxtLink v-if="isOwnedWorkout(workout)" class="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-violet-50" :to="`/workouts/${workout.id}/edit`" @click="openMenuId = null">
                  Edit
                </NuxtLink>
                <button v-if="isOwnedWorkout(workout)" class="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-violet-50" type="button" @click="startAction(workout, 'share')">
                  Share
                </button>
                <button v-if="canReportWorkout(workout)" class="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-violet-50" type="button" @click="startAction(workout, 'report')">
                  Report
                </button>
                <button v-if="isOwnedWorkout(workout)" class="block w-full px-4 py-2 text-left text-sm text-rose-700 hover:bg-rose-50" type="button" @click="deleteWorkout(workout.id)">
                  Delete
                </button>
              </div>
            </div>
          </div>
        </article>
      </div>

      <div v-if="activeActionId && actionMode" class="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true">
        <section class="w-full max-w-md rounded-2xl border border-violet-200 bg-white p-5 shadow-xl">
          <div v-if="actionMode === 'share'">
            <h3 class="text-lg font-bold text-slate-900">Share workout</h3>
            <p class="mt-2 text-sm text-slate-600">
              Turn sharing on to generate a deterministic 6-character code that others can import.
            </p>
            <div class="mt-4 flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
              <span class="text-sm font-semibold text-slate-700">Workout sharing</span>
              <button
                class="relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-wait disabled:opacity-60"
                :class="shareEnabled ? 'bg-violet-700' : 'bg-slate-300'"
                type="button"
                role="switch"
                :aria-checked="shareEnabled"
                :aria-label="shareEnabled ? 'Disable workout sharing' : 'Enable workout sharing'"
                :disabled="isLoadingShareStatus || isUpdatingShareStatus"
                @click="toggleShareCode"
              >
                <span
                  class="pointer-events-none inline-block size-5 translate-y-0.5 rounded-full bg-white shadow transition-transform"
                  :class="shareEnabled ? 'translate-x-5' : 'translate-x-0.5'"
                />
              </button>
            </div>
            <p class="mt-3 text-sm text-slate-500" role="status" aria-live="polite">
              <template v-if="isLoadingShareStatus">Loading sharing status…</template>
              <template v-else-if="isUpdatingShareStatus">Updating sharing status…</template>
              <template v-else-if="shareEnabled">Sharing is on. Anyone with the code can import this workout.</template>
              <template v-else>Sharing is off. No import code is active.</template>
            </p>
            <div v-if="shareEnabled && shareCode" class="mt-3 flex min-h-16 items-center justify-center rounded-xl bg-violet-50 px-4 py-3">
              <code class="select-all font-mono text-2xl font-bold tracking-[0.3em] text-violet-900">
                {{ shareCode }}
              </code>
            </div>
            <div v-else-if="isLoadingShareStatus" class="mt-3 flex min-h-16 items-center justify-center rounded-xl bg-violet-50 px-4 py-3">
              <span class="text-sm text-slate-500">
                Loading code…
              </span>
            </div>
          </div>
          <div v-else-if="actionMode === 'report'">
            <h3 class="text-lg font-bold text-slate-900">Report workout</h3>
            <label class="mt-4 block text-xs font-semibold text-slate-700">
              Reason
              <input v-model="reportReason" class="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm" placeholder="Describe the issue">
            </label>
          </div>

          <p v-if="actionError" class="mt-3 text-sm text-rose-700" role="alert">{{ actionError }}</p>
          <div class="mt-5 flex justify-end gap-2">
            <button class="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700" type="button" @click="closeAction">
              {{ actionMode === 'share' ? 'Done' : 'Cancel' }}
            </button>
            <button v-if="actionMode === 'report'" class="min-h-10 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white" type="button" @click="submitReport">Report</button>
          </div>
        </section>
      </div>

      <div v-if="importDialogOpen" class="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="import-workout-title">
        <form class="w-full max-w-md rounded-2xl border border-violet-200 bg-white p-5 shadow-xl" @submit.prevent="importWorkout">
          <h2 id="import-workout-title" class="text-lg font-bold text-slate-900">Import workout</h2>
          <p class="mt-2 text-sm text-slate-600">Enter the 6-character share code you received.</p>
          <label class="mt-4 block text-xs font-semibold text-slate-700">
            Share code
            <input
              v-model="importCode"
              class="mt-1.5 min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-center font-mono text-lg uppercase tracking-[0.3em] outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
              type="text"
              maxlength="6"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              aria-label="6-character workout share code"
              @input="importCode = importCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)"
            >
          </label>
          <p v-if="importError" class="mt-3 text-sm text-rose-700" role="alert">{{ importError }}</p>
          <div class="mt-5 flex justify-end gap-2">
            <button
              class="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700"
              type="button"
              :disabled="isImporting"
              @click="importDialogOpen = false"
            >
              Cancel
            </button>
            <button
              class="min-h-10 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              type="submit"
              :disabled="importCode.length !== 6 || isImporting"
            >
              {{ isImporting ? 'Importing…' : 'Import workout' }}
            </button>
          </div>
        </form>
      </div>

      <div v-if="deleteTarget" class="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-workout-title">
        <section class="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-5 shadow-xl">
          <h3 id="delete-workout-title" class="text-lg font-bold text-slate-900">Delete workout?</h3>
          <p class="mt-2 text-sm text-slate-600">
            <strong>{{ deleteTarget.name }}</strong> and its exercises and workout history will be deleted.
          </p>
          <div class="mt-5 flex justify-end gap-2">
            <button class="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700" type="button" @click="deleteTarget = null">Cancel</button>
            <button class="min-h-10 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white" type="button" @click="confirmDeleteWorkout">Delete</button>
          </div>
        </section>
      </div>

      <div v-if="workoutData.workoutHistory.value.length" class="mt-8 border-t border-slate-100 pt-6">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-semibold text-slate-800">Recent activity</h3>
          <span class="text-xs text-slate-400">Synced with the API</span>
        </div>
        <ol class="divide-y divide-slate-100">
          <li v-for="log in workoutData.workoutHistory.value" :key="log.id" class="flex flex-wrap items-center justify-between gap-2 py-3">
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-slate-800">{{ log.name }}</p>
              <p class="mt-0.5 text-xs text-slate-500">
                {{ log.exercises.length }} {{ log.exercises.length === 1 ? 'set entry' : 'set entries' }}
              </p>
            </div>
            <time class="shrink-0 text-xs font-medium text-slate-600" :datetime="log.date">
              {{ workoutData.formatDate(log.date) }}
            </time>
          </li>
        </ol>
      </div>
      </div>
    </section>
  </main>
</template>
