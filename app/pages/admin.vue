<script setup lang="ts">
import { messageFrom } from '../composables/useAuth'
import type {
  AdminReport,
  AdminReportStatus,
  AdminUser,
  Exercise
} from '../composables/useWorkoutApi'
import type { Workout } from '../composables/useWorkouts'

const auth = useAuth()
const api = useWorkoutApi()
const adminWorkouts = ref<Workout[]>([])
const officialWorkouts = computed(() => adminWorkouts.value.filter(workout => workout.is_official))
const communityWorkouts = computed(() =>
  adminWorkouts.value.filter(workout => !workout.is_official && workout.is_published)
)
const COMMUNITY_PAGE_SIZE = 5
const communityWorkoutQuery = ref('')
const communityPage = ref(1)
const previewWorkout = ref<Workout | null>(null)

const filteredCommunityWorkouts = computed(() => {
  const query = communityWorkoutQuery.value.trim().toLocaleLowerCase()
  if (!query) return communityWorkouts.value
  return communityWorkouts.value.filter(workout => [
    workout.name,
    workout.description,
    ...(workout.exercise_names ?? [])
  ].some(value => value?.toLocaleLowerCase().includes(query)))
})

const communityTotalPages = computed(() =>
  Math.max(1, Math.ceil(filteredCommunityWorkouts.value.length / COMMUNITY_PAGE_SIZE))
)

const paginatedCommunityWorkouts = computed(() => {
  const safePage = Math.min(Math.max(1, communityPage.value), communityTotalPages.value)
  const start = (safePage - 1) * COMMUNITY_PAGE_SIZE
  return filteredCommunityWorkouts.value.slice(start, start + COMMUNITY_PAGE_SIZE)
})

const previewWorkoutExercises = computed(() => {
  const workout = previewWorkout.value
  if (!workout) return []
  const byId = new Map(exerciseLibrary.value.map(item => [item.id, item]))
  const ids = workout.exercise_ids ?? []
  const names = workout.exercise_names ?? []
  if (ids.length) {
    return ids.map((id, index) => {
      const exercise = byId.get(id)
      return {
        id,
        name: exercise?.name ?? names[index] ?? 'Exercise',
        muscle_group: exercise?.muscle_group ?? null,
        equipment: exercise?.equipment ?? null
      }
    })
  }
  return names.map((name, index) => ({
    id: `${index}-${name}`,
    name,
    muscle_group: null,
    equipment: null
  }))
})

watch(communityWorkoutQuery, () => {
  communityPage.value = 1
})

watch(communityTotalPages, (pages) => {
  if (communityPage.value > pages) {
    communityPage.value = pages
  }
})

function openPreviewWorkout(workout: Workout) {
  previewWorkout.value = workout
}

function closePreviewWorkout() {
  previewWorkout.value = null
}

function handlePreviewKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && previewWorkout.value) {
    closePreviewWorkout()
  }
}
const exerciseLibrary = ref<Exercise[]>([])
const users = ref<AdminUser[]>([])
const reports = ref<AdminReport[]>([])
const isLoading = ref(true)
const isSaving = ref(false)
const isModerating = ref(false)
const deleteTarget = ref<{ kind: 'workout' | 'exercise', id: string, name: string } | null>(null)
const errorMessage = ref<string | null>(null)
const successMessage = ref<string | null>(null)
const userQuery = ref('')
const reportQuery = ref('')
const exerciseQuery = ref('')
const exerciseScope = ref<'all' | 'official' | 'community'>('all')
const workoutExerciseQuery = ref('')
const reportStatusFilter = ref<'all' | AdminReportStatus>('all')
const editorKind = ref<'workout' | 'exercise' | null>(null)
const editingWorkoutId = ref<string | null>(null)
const editingExerciseId = ref<string | null>(null)
const selectedExerciseIds = ref<string[]>([])
const activeReport = ref<AdminReport | null>(null)
const banTarget = ref<AdminUser | null>(null)
const banReason = ref('')
const exerciseScopeOptions = [
  { value: 'all', label: 'All' },
  { value: 'official', label: 'Official' },
  { value: 'community', label: 'Community' }
] as const
const workoutForm = reactive({ name: '', description: '' })
const exerciseForm = reactive({
  name: '',
  description: '',
  muscleGroup: '',
  equipment: ''
})

useHead({ title: 'Admin dashboard | L.O.G.' })

function exerciseMatchesQuery(exercise: Exercise, query: string): boolean {
  return [
    exercise.name,
    exercise.description,
    exercise.muscle_group,
    exercise.equipment
  ].some(value => value?.toLocaleLowerCase().includes(query))
}

const filteredUsers = computed(() => {
  const query = userQuery.value.trim().toLocaleLowerCase()
  if (!query) return users.value
  return users.value.filter(user =>
    `${user.name} ${user.email}`.toLocaleLowerCase().includes(query)
  )
})

const filteredExerciseLibrary = computed(() => {
  const query = exerciseQuery.value.trim().toLocaleLowerCase()
  return exerciseLibrary.value.filter((exercise) => {
    const matchesScope = exerciseScope.value === 'all'
      || (exerciseScope.value === 'official' ? exercise.is_official : !exercise.is_official)
    return matchesScope && (!query || exerciseMatchesQuery(exercise, query))
  })
})

const filteredWorkoutExerciseOptions = computed(() => {
  const query = workoutExerciseQuery.value.trim().toLocaleLowerCase()
  if (!query) return exerciseLibrary.value
  return exerciseLibrary.value.filter(exercise => exerciseMatchesQuery(exercise, query))
})

const filteredReports = computed(() => {
  const query = reportQuery.value.trim().toLocaleLowerCase()
  return reports.value.filter((report) => {
    const matchesStatus = reportStatusFilter.value === 'all'
      || report.status === reportStatusFilter.value
    const matchesQuery = !query || [
      report.content_title,
      report.content_type,
      report.reporter_name,
      report.reason
    ].some(value => value.toLocaleLowerCase().includes(query))
    return matchesStatus && matchesQuery
  })
})

const openReportCount = computed(() =>
  reports.value.filter(report => report.status !== 'resolved').length
)

onMounted(async () => {
  window.addEventListener('keydown', handlePreviewKeydown)
  if (!auth.user.value?.is_admin) {
    await navigateTo('/')
    return
  }
  await loadDashboard()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handlePreviewKeydown)
})

async function loadDashboard() {
  isLoading.value = true
  errorMessage.value = null
  try {
    const [workouts, exercises, loadedUsers, loadedReports] = await Promise.all([
      api.getAdminWorkouts(),
      api.getAdminExercises(),
      api.getAdminUsers(),
      api.getAdminReports()
    ])
    adminWorkouts.value = workouts
    exerciseLibrary.value = exercises
    users.value = loadedUsers
    reports.value = loadedReports
  } catch (error) {
    errorMessage.value = messageFrom(error)
  } finally {
    isLoading.value = false
  }
}

function openCreateWorkout() {
  editingWorkoutId.value = null
  workoutForm.name = ''
  workoutForm.description = ''
  selectedExerciseIds.value = []
  workoutExerciseQuery.value = ''
  editorKind.value = 'workout'
}

function openEditWorkout(workout: Workout) {
  editingWorkoutId.value = workout.id
  workoutForm.name = workout.name
  workoutForm.description = workout.description ?? ''
  selectedExerciseIds.value = [...(workout.exercise_ids ?? [])]
  workoutExerciseQuery.value = ''
  editorKind.value = 'workout'
}

function openCreateExercise() {
  editingExerciseId.value = null
  exerciseForm.name = ''
  exerciseForm.description = ''
  exerciseForm.muscleGroup = ''
  exerciseForm.equipment = ''
  editorKind.value = 'exercise'
}

function openEditExercise(exercise: Exercise) {
  editingExerciseId.value = exercise.id
  exerciseForm.name = exercise.name
  exerciseForm.description = exercise.description ?? ''
  exerciseForm.muscleGroup = exercise.muscle_group ?? ''
  exerciseForm.equipment = exercise.equipment ?? ''
  editorKind.value = 'exercise'
}

function closeEditor() {
  if (isSaving.value) return
  editorKind.value = null
  editingWorkoutId.value = null
  editingExerciseId.value = null
}

async function saveWorkout() {
  if (!workoutForm.name.trim() || isSaving.value) return
  isSaving.value = true
  errorMessage.value = null
  successMessage.value = null
  try {
    const description = workoutForm.description.trim() || null
    if (editingWorkoutId.value) {
      await api.updateAdminWorkout(
        editingWorkoutId.value,
        workoutForm.name,
        description,
        selectedExerciseIds.value
      )
      successMessage.value = 'Official workout updated.'
    } else {
      await api.createAdminWorkout(
        workoutForm.name,
        description,
        selectedExerciseIds.value
      )
      successMessage.value = 'Official workout created and published.'
    }
    editorKind.value = null
    await loadDashboard()
  } catch (error) {
    errorMessage.value = messageFrom(error)
  } finally {
    isSaving.value = false
  }
}

async function saveExercise() {
  if (!exerciseForm.name.trim() || isSaving.value) return
  isSaving.value = true
  errorMessage.value = null
  successMessage.value = null
  const exercise = {
    name: exerciseForm.name.trim(),
    description: exerciseForm.description.trim() || null,
    muscle_group: exerciseForm.muscleGroup.trim() || null,
    equipment: exerciseForm.equipment.trim() || null
  }
  try {
    if (editingExerciseId.value) {
      await api.updateAdminExercise(editingExerciseId.value, exercise)
      successMessage.value = 'Exercise updated.'
    } else {
      await api.createAdminExercise(exercise)
      successMessage.value = 'Official exercise added.'
    }
    editorKind.value = null
    await loadDashboard()
  } catch (error) {
    errorMessage.value = messageFrom(error)
  } finally {
    isSaving.value = false
  }
}

async function promoteExercise(exercise: Exercise) {
  if (isModerating.value) return
  isModerating.value = true
  errorMessage.value = null
  successMessage.value = null
  try {
    await api.promoteExercise(exercise.id)
    successMessage.value = `${exercise.name} is now an official exercise.`
    await loadDashboard()
  } catch (error) {
    errorMessage.value = messageFrom(error)
  } finally {
    isModerating.value = false
  }
}

async function promoteWorkout(workout: Workout) {
  if (isModerating.value) return
  isModerating.value = true
  errorMessage.value = null
  successMessage.value = null
  try {
    await api.promoteWorkout(workout.id)
    successMessage.value = `${workout.name} is now an official workout.`
    await loadDashboard()
  } catch (error) {
    errorMessage.value = messageFrom(error)
  } finally {
    isModerating.value = false
  }
}

function askDeleteWorkout(workout: Workout) {
  deleteTarget.value = { kind: 'workout', id: workout.id, name: workout.name }
}

function askDeleteExercise(exercise: Exercise) {
  deleteTarget.value = { kind: 'exercise', id: exercise.id, name: exercise.name }
}

async function confirmDelete() {
  if (!deleteTarget.value || isModerating.value) return
  const target = deleteTarget.value
  isModerating.value = true
  errorMessage.value = null
  successMessage.value = null
  try {
    if (target.kind === 'workout') {
      await api.deleteAdminWorkout(target.id)
      successMessage.value = `Workout "${target.name}" was deleted.`
    } else {
      await api.deleteAdminExercise(target.id)
      successMessage.value = `Exercise "${target.name}" was deleted.`
    }
    deleteTarget.value = null
    await loadDashboard()
  } catch (error) {
    errorMessage.value = messageFrom(error)
  } finally {
    isModerating.value = false
  }
}

async function toggleBan(user: AdminUser) {
  if (user.id === auth.user.value?.id) {
    errorMessage.value = 'You cannot ban your own account.'
    return
  }
  if (!user.is_banned) {
    banTarget.value = user
    banReason.value = ''
    return
  }
  await updateUserBan(user, false)
}

async function confirmBanUser() {
  if (!banTarget.value || !banReason.value.trim()) return
  await updateUserBan(banTarget.value, true, banReason.value.trim())
  if (!errorMessage.value) {
    banTarget.value = null
    banReason.value = ''
  }
}

async function updateUserBan(user: AdminUser, banned: boolean, reason?: string) {
  errorMessage.value = null
  successMessage.value = null
  try {
    await api.banUser(user.id, banned, reason)
    successMessage.value = !banned
      ? `${user.name} can access their account again.`
      : `${user.name} has been banned.`
    await loadDashboard()
  } catch (error) {
    errorMessage.value = messageFrom(error)
  }
}

async function changeReportStatus(report: AdminReport, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (!['new', 'in_review', 'resolved'].includes(value)) return
  const nextStatus = value as AdminReportStatus
  const previousStatus = report.status
  report.status = nextStatus
  errorMessage.value = null
  try {
    await api.setAdminReportStatus(report.id, nextStatus)
  } catch (error) {
    report.status = previousStatus
    errorMessage.value = messageFrom(error)
  }
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Unknown date'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(date)
}

function reportReference(id: string): string {
  return `R-${id.slice(0, 3).toUpperCase()}`
}

function exerciseCount(workout: Workout): number {
  return workout.exercise_ids?.length ?? workout.exercise_names?.length ?? 0
}
</script>

<template>
  <main class="mx-auto w-full max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
    <header class="mb-6">
      <h1 class="text-2xl font-bold tracking-tight text-zinc-950 dark:text-[#FAFAFA] sm:text-3xl">Admin dashboard</h1>
    </header>

    <p v-if="errorMessage" class="mb-4 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300" role="alert">
      {{ errorMessage }}
    </p>
    <p v-if="successMessage" class="mb-4 rounded-md border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300" role="status">
      {{ successMessage }}
    </p>

    <div v-if="isLoading" class="rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-5 py-16 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]" aria-live="polite">
      Loading admin dashboard…
    </div>

    <div v-else class="grid gap-4 lg:grid-cols-2">
      <section class="rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-4 sm:p-5" aria-labelledby="official-workouts-heading">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <h2 id="official-workouts-heading" class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Official workouts</h2>
              <span class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-700 dark:text-[#A1A1AA]">{{ officialWorkouts.length }}</span>
            </div>
          </div>
          <button class="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md bg-zinc-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]" type="button" @click="openCreateWorkout">
            <span aria-hidden="true">+</span> Add official workout
          </button>
        </div>

        <p v-if="!officialWorkouts.length" class="mt-4 rounded-md border border-dashed border-zinc-200 dark:border-[#26262A] px-4 py-6 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
          No official workouts yet.
        </p>
        <ul v-else class="mt-4 divide-y divide-zinc-200 dark:divide-[#26262A] border-t border-zinc-200 dark:border-[#26262A]">
          <li v-for="workout in officialWorkouts" :key="workout.id" class="flex items-center justify-between gap-3 px-1 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B]">
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">{{ workout.name }}</p>
              <p class="mt-0.5 truncate text-xs text-zinc-600 dark:text-[#A1A1AA]">
                <span class="tabular-nums">{{ exerciseCount(workout) }}</span> {{ exerciseCount(workout) === 1 ? 'exercise' : 'exercises' }}
                <span v-if="workout.description"> · {{ workout.description }}</span>
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <span class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-2 py-0.5 text-[11px] font-semibold text-zinc-700 dark:text-[#A1A1AA]">
                {{ workout.is_published ? 'Published' : 'Draft' }}
              </span>
              <button class="min-h-8 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-2.5 text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" @click="openEditWorkout(workout)">
                Edit
              </button>
              <button class="min-h-8 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50" type="button" :disabled="isModerating" @click="askDeleteWorkout(workout)">
                Delete
              </button>
            </div>
          </li>
        </ul>
      </section>

      <section class="rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-4 sm:p-5" aria-labelledby="community-workouts-heading">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <h2 id="community-workouts-heading" class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Community workouts</h2>
            <span class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-700 dark:text-[#A1A1AA]">{{ filteredCommunityWorkouts.length }}</span>
          </div>
          <label v-if="communityWorkouts.length" class="relative w-full sm:w-64">
            <span class="sr-only">Search community workouts</span>
            <svg class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400 dark:text-[#71717A]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5" />
              <path d="m13 13 4 4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
            </svg>
            <input
              v-model="communityWorkoutQuery"
              type="search"
              placeholder="Search published workouts"
              class="min-h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] pl-9 pr-3 text-sm text-zinc-950 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#71717A] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]"
            >
          </label>
        </div>

        <p v-if="!communityWorkouts.length" class="mt-4 rounded-md border border-dashed border-zinc-200 dark:border-[#26262A] px-4 py-6 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
          No published community workouts yet.
        </p>
        <p v-else-if="!filteredCommunityWorkouts.length" class="mt-4 rounded-md border border-dashed border-zinc-200 dark:border-[#26262A] px-4 py-6 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
          No published workouts match this search.
        </p>
        <template v-else>
          <ul class="mt-4 divide-y divide-zinc-200 dark:divide-[#26262A] border-t border-zinc-200 dark:border-[#26262A]">
            <li v-for="workout in paginatedCommunityWorkouts" :key="workout.id" class="flex flex-wrap items-center justify-between gap-3 px-1 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B]">
              <button
                type="button"
                class="min-w-0 flex-1 text-left outline-none focus-visible:underline"
                @click="openPreviewWorkout(workout)"
              >
                <p class="truncate text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">
                  {{ workout.name }}
                  <span v-if="workout.is_flagged" class="ml-1.5 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">Flagged</span>
                </p>
                <p class="mt-0.5 truncate text-xs text-zinc-600 dark:text-[#A1A1AA]">
                  <span class="tabular-nums">{{ exerciseCount(workout) }}</span> {{ exerciseCount(workout) === 1 ? 'exercise' : 'exercises' }}
                  <span v-if="workout.description"> · {{ workout.description }}</span>
                </p>
              </button>
              <div class="flex shrink-0 items-center gap-1.5">
                <button class="min-h-8 rounded-md border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition-colors hover:bg-emerald-100 dark:hover:bg-emerald-900/40 disabled:opacity-50" type="button" :disabled="isModerating" @click="promoteWorkout(workout)">
                  Promote
                </button>
                <button class="min-h-8 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50" type="button" :disabled="isModerating" @click="askDeleteWorkout(workout)">
                  Delete
                </button>
              </div>
            </li>
          </ul>

          <div v-if="communityTotalPages > 1" class="mt-3 flex items-center justify-between border-t border-zinc-200 dark:border-[#26262A] pt-3 text-xs text-zinc-600 dark:text-[#A1A1AA]">
            <span class="tabular-nums">
              Page {{ communityPage }} of {{ communityTotalPages }}
            </span>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                class="min-h-8 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-2.5 font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B] disabled:cursor-not-allowed disabled:opacity-40"
                :disabled="communityPage <= 1"
                @click="communityPage -= 1"
              >
                Previous
              </button>
              <button
                type="button"
                class="min-h-8 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-2.5 font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B] disabled:cursor-not-allowed disabled:opacity-40"
                :disabled="communityPage >= communityTotalPages"
                @click="communityPage += 1"
              >
                Next
              </button>
            </div>
          </div>
        </template>
      </section>

      <section class="rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-4 sm:p-5" aria-labelledby="exercise-library-heading">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <h2 id="exercise-library-heading" class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Exercise library</h2>
              <span class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-700 dark:text-[#A1A1AA]">{{ exerciseLibrary.length }}</span>
            </div>
          </div>
          <button class="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md bg-zinc-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]" type="button" @click="openCreateExercise">
            <span aria-hidden="true">+</span> Add new exercise
          </button>
        </div>

        <div v-if="exerciseLibrary.length" class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <label class="relative block min-w-0 flex-1">
            <span class="sr-only">Search exercises</span>
            <svg class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400 dark:text-[#71717A]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5" />
              <path d="m13 13 4 4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
            </svg>
            <input v-model="exerciseQuery" class="min-h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] pl-9 pr-3 text-sm text-zinc-950 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#71717A] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]" placeholder="Search exercises">
          </label>
          <div class="inline-flex shrink-0 self-start rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] p-0.5 sm:self-auto" role="group" aria-label="Filter exercises by type">
            <button
              v-for="option in exerciseScopeOptions"
              :key="option.value"
              class="min-h-8 rounded-md px-2.5 text-xs font-medium transition-colors"
              :class="exerciseScope === option.value ? 'bg-white dark:bg-[#121214] text-zinc-950 dark:text-[#FAFAFA] shadow-xs' : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-950 dark:hover:text-[#FAFAFA]'"
              type="button"
              :aria-pressed="exerciseScope === option.value"
              @click="exerciseScope = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <p v-if="!exerciseLibrary.length" class="mt-4 rounded-md border border-dashed border-zinc-200 dark:border-[#26262A] px-4 py-6 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
          No exercises yet.
        </p>
        <p v-else-if="!filteredExerciseLibrary.length" class="mt-4 rounded-md border border-dashed border-zinc-200 dark:border-[#26262A] px-4 py-6 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
          {{ exerciseQuery.trim() ? 'No exercises match this search.' : 'No exercises in this category.' }}
        </p>
        <ul v-else class="mt-4 max-h-[22rem] divide-y divide-zinc-200 dark:divide-[#26262A] overflow-y-auto border-t border-zinc-200 dark:border-[#26262A] pr-1">
          <li v-for="exercise in filteredExerciseLibrary" :key="exercise.id" class="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 px-1 py-2.5 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B]">
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">{{ exercise.name }}</p>
              <p class="mt-0.5 truncate text-xs text-zinc-600 dark:text-[#A1A1AA]">
                {{ [exercise.muscle_group, exercise.equipment].filter(Boolean).join(' · ') || exercise.description || 'Exercise' }}
              </p>
            </div>
            <div class="flex shrink-0 flex-wrap items-center gap-1.5">
              <span class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:text-[#A1A1AA]">
                {{ exercise.is_official ? 'Official' : 'Community' }}
              </span>
              <span v-if="exercise.is_flagged" class="rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                Flagged
              </span>
              <button v-if="!exercise.is_official" class="min-h-8 rounded-md border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition-colors hover:bg-emerald-100 dark:hover:bg-emerald-900/40 disabled:opacity-50" type="button" :disabled="isModerating" @click="promoteExercise(exercise)">
                Promote
              </button>
              <button class="min-h-8 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-2.5 text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" @click="openEditExercise(exercise)">
                Edit
              </button>
              <button class="min-h-8 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50" type="button" :disabled="isModerating" @click="askDeleteExercise(exercise)">
                Delete
              </button>
            </div>
          </li>
        </ul>
      </section>

      <section class="min-w-0 overflow-hidden rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-4 sm:p-5" aria-labelledby="user-management-heading">
        <div class="flex items-center justify-between gap-3">
          <h2 id="user-management-heading" class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">User management</h2>
          <span class="text-xs tabular-nums text-zinc-500 dark:text-[#A1A1AA]">{{ users.length }} users</span>
        </div>
        <label class="relative mt-4 block">
          <span class="sr-only">Search users by name or email</span>
          <svg class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400 dark:text-[#71717A]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5" />
            <path d="m13 13 4 4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
          </svg>
          <input v-model="userQuery" class="min-h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] pl-9 pr-3 text-sm text-zinc-950 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#71717A] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]" placeholder="Search by name or email">
        </label>

        <div class="mt-4">
          <ul class="divide-y divide-zinc-200 dark:divide-[#26262A] sm:hidden">
            <li v-for="user in filteredUsers" :key="`mobile-${user.id}`" class="space-y-2.5 py-3">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]" :title="user.name">{{ user.name }}</p>
                  <p class="mt-0.5 truncate text-xs text-zinc-600 dark:text-[#A1A1AA]" :title="`${user.email}${user.is_admin ? ' · Admin' : ''}`">{{ user.email }}{{ user.is_admin ? ' · Admin' : '' }}</p>
                </div>
                <span class="shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold" :class="user.is_banned ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300' : 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'">
                  {{ user.is_banned ? 'Banned' : 'Active' }}
                </span>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs tabular-nums" :class="user.report_count ? 'font-semibold text-amber-700 dark:text-amber-400' : 'text-zinc-500 dark:text-[#A1A1AA]'">
                  {{ user.report_count ? `${user.report_count} open reports` : 'No reports' }}
                </span>
                <button
                  class="min-h-8 whitespace-nowrap rounded-md border px-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  :class="user.is_banned ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40' : 'border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40'"
                  type="button"
                  :disabled="user.id === auth.user.value?.id"
                  @click="toggleBan(user)"
                >
                  {{ user.is_banned ? 'Unban' : 'Ban user' }}
                </button>
              </div>
            </li>
          </ul>
          <table class="hidden w-full table-fixed text-left text-xs sm:table">
            <thead class="border-b border-zinc-200 dark:border-[#26262A] text-[10px] uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]">
              <tr>
                <th class="pb-2 pr-3 font-semibold">User</th>
                <th class="w-16 pb-2 pr-2 font-semibold">Reports</th>
                <th class="w-16 pb-2 pr-2 font-semibold">Status</th>
                <th class="w-24 pb-2 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-200 dark:divide-[#26262A]">
              <tr v-for="user in filteredUsers" :key="user.id" class="transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B]">
                <td class="min-w-0 py-3 pr-3">
                  <p class="truncate font-semibold text-zinc-950 dark:text-[#FAFAFA]" :title="user.name">{{ user.name }}</p>
                  <p class="mt-0.5 truncate text-zinc-600 dark:text-[#A1A1AA]" :title="`${user.email}${user.is_admin ? ' · Admin' : ''}`">{{ user.email }}{{ user.is_admin ? ' · Admin' : '' }}</p>
                </td>
                <td class="py-3 pr-2 tabular-nums" :class="user.report_count ? 'font-semibold text-amber-700 dark:text-amber-400' : 'text-zinc-500 dark:text-[#A1A1AA]'">{{ user.report_count ? `${user.report_count} open` : 'None' }}</td>
                <td class="py-3 pr-2">
                  <span class="rounded-md border px-2 py-0.5 text-[10px] font-semibold" :class="user.is_banned ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300' : 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'">
                    {{ user.is_banned ? 'Banned' : 'Active' }}
                  </span>
                </td>
                <td class="py-3 text-right">
                  <button
                    class="min-h-8 whitespace-nowrap rounded-md border px-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                    :class="user.is_banned ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40' : 'border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40'"
                    type="button"
                    :disabled="user.id === auth.user.value?.id"
                    @click="toggleBan(user)"
                  >
                    {{ user.is_banned ? 'Unban' : 'Ban user' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
          <p v-if="!filteredUsers.length" class="py-8 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">No users match this search.</p>
        </div>
      </section>

      <section class="rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-4 sm:p-5" aria-labelledby="reports-heading">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <h2 id="reports-heading" class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Reports</h2>
            <span class="rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums" :class="openReportCount ? 'border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300' : 'border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] text-zinc-600 dark:text-[#A1A1AA]'">{{ openReportCount }} open</span>
          </div>
          <button class="text-xs font-medium text-zinc-700 dark:text-[#A1A1AA] hover:text-zinc-950 dark:hover:text-[#FAFAFA] hover:underline" type="button" @click="reportStatusFilter = 'all'; reportQuery = ''">
            View all →
          </button>
        </div>
        <div class="mt-4 flex flex-col gap-2 sm:flex-row">
          <label class="relative min-w-0 flex-1">
            <span class="sr-only">Search reports</span>
            <svg class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400 dark:text-[#71717A]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5" />
              <path d="m13 13 4 4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
            </svg>
            <input v-model="reportQuery" class="min-h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] pl-9 pr-3 text-sm text-zinc-950 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#71717A] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]" placeholder="Search reports">
          </label>
          <label>
            <span class="sr-only">Filter reports by status</span>
            <select v-model="reportStatusFilter" class="min-h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-sm text-zinc-900 dark:text-[#FAFAFA] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] sm:w-auto">
              <option value="all">All statuses</option>
              <option value="new">New</option>
              <option value="in_review">In review</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>
        </div>

        <p v-if="!filteredReports.length" class="py-10 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">No reports match this filter.</p>
        <ul v-else class="mt-3 divide-y divide-zinc-200 dark:divide-[#26262A] border-t border-zinc-200 dark:border-[#26262A]">
          <li v-for="report in filteredReports" :key="report.id" class="px-1 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B]">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">{{ report.reason }}</p>
                <p class="mt-0.5 truncate text-xs text-zinc-600 dark:text-[#A1A1AA]">
                  {{ report.reporter_name }} · {{ report.content_type }} · {{ report.content_title }} · <span class="tabular-nums">{{ reportReference(report.id) }}</span>
                </p>
              </div>
              <span class="shrink-0 text-[11px] tabular-nums text-zinc-500 dark:text-[#A1A1AA]">{{ formatDate(report.created_at) }}</span>
            </div>
            <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
              <label>
                <span class="sr-only">Update report status</span>
                <select
                  class="min-h-7 rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-2 text-[11px] font-semibold text-zinc-900 dark:text-[#FAFAFA] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA]"
                  :value="report.status"
                  @change="changeReportStatus(report, $event)"
                >
                  <option value="new">New</option>
                  <option value="in_review">In review</option>
                  <option value="resolved">Resolved</option>
                </select>
              </label>
              <button class="min-h-8 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-2.5 text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" @click="activeReport = report">
                {{ report.status === 'resolved' ? 'View details' : 'Review report' }}
              </button>
            </div>
          </li>
        </ul>
      </section>
    </div>

    <div v-if="editorKind" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" @click.self="closeEditor">
      <section class="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5 shadow-lg sm:p-6" role="dialog" aria-modal="true" :aria-labelledby="editorKind === 'workout' ? 'workout-editor-title' : 'exercise-editor-title'">
        <template v-if="editorKind === 'workout'">
          <h2 id="workout-editor-title" class="text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">{{ editingWorkoutId ? 'Edit official workout' : 'Add official workout' }}</h2>
          <form class="mt-5 space-y-4" @submit.prevent="saveWorkout">
            <label class="block text-sm font-medium text-zinc-700 dark:text-[#A1A1AA]">
              Workout name
              <input v-model="workoutForm.name" required maxlength="120" class="mt-1 min-h-10 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]">
            </label>
            <label class="block text-sm font-medium text-zinc-700 dark:text-[#A1A1AA]">
              Description
              <textarea v-model="workoutForm.description" rows="2" maxlength="500" class="mt-1 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 py-2 text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]" />
            </label>
            <fieldset>
              <legend class="text-sm font-medium text-zinc-700 dark:text-[#A1A1AA]">Exercises</legend>
              <p v-if="!exerciseLibrary.length" class="mt-2 text-xs text-zinc-600 dark:text-[#A1A1AA]">Add exercises to the library first.</p>
              <template v-else>
                <input v-model="workoutExerciseQuery" class="mt-2 min-h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-sm text-zinc-950 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#71717A] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]" placeholder="Search exercises" aria-label="Search exercises to add">
                <p v-if="!filteredWorkoutExerciseOptions.length" class="mt-2 text-xs text-zinc-600 dark:text-[#A1A1AA]">No exercises match this search.</p>
                <div v-else class="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#0A0A0B] p-1.5">
                  <label v-for="exercise in filteredWorkoutExerciseOptions" :key="exercise.id" class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-zinc-800 dark:text-[#FAFAFA] hover:bg-zinc-200/70 dark:hover:bg-[#18181B]">
                    <input v-model="selectedExerciseIds" type="checkbox" :value="exercise.id" class="rounded border-zinc-300 dark:border-[#26262A] accent-zinc-950 dark:accent-[#FAFAFA]">
                    {{ exercise.name }}
                  </label>
                </div>
              </template>
            </fieldset>
            <div class="flex justify-end gap-2 pt-2">
              <button class="min-h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" :disabled="isSaving" @click="closeEditor">Cancel</button>
              <button class="min-h-9 rounded-md bg-zinc-950 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7] disabled:opacity-50" type="submit" :disabled="isSaving || !workoutForm.name.trim()">
                {{ isSaving ? 'Saving…' : editingWorkoutId ? 'Save changes' : 'Create and publish' }}
              </button>
            </div>
          </form>
        </template>

        <template v-else>
          <h2 id="exercise-editor-title" class="text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">{{ editingExerciseId ? 'Edit exercise' : 'Add official exercise' }}</h2>
          <form class="mt-5 space-y-4" @submit.prevent="saveExercise">
            <label class="block text-sm font-medium text-zinc-700 dark:text-[#A1A1AA]">
              Exercise name
              <input v-model="exerciseForm.name" required maxlength="120" class="mt-1 min-h-10 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]">
            </label>
            <label class="block text-sm font-medium text-zinc-700 dark:text-[#A1A1AA]">
              Description
              <textarea v-model="exerciseForm.description" rows="2" class="mt-1 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 py-2 text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]" />
            </label>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block text-sm font-medium text-zinc-700 dark:text-[#A1A1AA]">
                Muscle group
                <input v-model="exerciseForm.muscleGroup" class="mt-1 min-h-10 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]">
              </label>
              <label class="block text-sm font-medium text-zinc-700 dark:text-[#A1A1AA]">
                Equipment
                <input v-model="exerciseForm.equipment" class="mt-1 min-h-10 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]">
              </label>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button class="min-h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" :disabled="isSaving" @click="closeEditor">Cancel</button>
              <button class="min-h-9 rounded-md bg-zinc-950 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7] disabled:opacity-50" type="submit" :disabled="isSaving || !exerciseForm.name.trim()">
                {{ isSaving ? 'Saving…' : editingExerciseId ? 'Save changes' : 'Add exercise' }}
              </button>
            </div>
          </form>
        </template>
      </section>
    </div>

    <div v-if="activeReport" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" @click.self="activeReport = null">
      <section class="w-full max-w-lg rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5 shadow-lg sm:p-6" role="dialog" aria-modal="true" aria-labelledby="report-details-title">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2 id="report-details-title" class="text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">Report details</h2>
            <p class="mt-0.5 text-xs text-zinc-600 dark:text-[#A1A1AA]"><span class="tabular-nums">{{ reportReference(activeReport.id) }}</span> · {{ activeReport.content_type }}</p>
          </div>
          <button class="grid size-8 place-items-center rounded-md text-zinc-500 dark:text-[#A1A1AA] hover:bg-zinc-100 dark:hover:bg-[#18181B] hover:text-zinc-950 dark:hover:text-[#FAFAFA]" type="button" aria-label="Close report details" @click="activeReport = null">×</button>
        </div>
        <dl class="mt-5 space-y-4">
          <div>
            <dt class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]">Reported content</dt>
            <dd class="mt-1 text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">{{ activeReport.content_title }}</dd>
          </div>
          <div>
            <dt class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]">Reported by</dt>
            <dd class="mt-1 text-sm text-zinc-800 dark:text-[#FAFAFA]">{{ activeReport.reporter_name }}</dd>
          </div>
          <div>
            <dt class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]">Reason</dt>
            <dd class="mt-1 whitespace-pre-wrap text-sm text-zinc-700 dark:text-[#A1A1AA]">{{ activeReport.reason }}</dd>
          </div>
          <div>
            <dt class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]">Submitted</dt>
            <dd class="mt-1 text-sm tabular-nums text-zinc-700 dark:text-[#A1A1AA]">{{ formatDate(activeReport.created_at) }}</dd>
          </div>
          <div>
            <label class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]" for="report-detail-status">Status</label>
            <select id="report-detail-status" class="mt-1 min-h-10 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-sm text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA]" :value="activeReport.status" @change="changeReportStatus(activeReport, $event)">
              <option value="new">New</option>
              <option value="in_review">In review</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        </dl>
        <div class="mt-6 flex justify-end">
          <button class="min-h-9 rounded-md bg-zinc-950 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]" type="button" @click="activeReport = null">Done</button>
        </div>
      </section>
    </div>

    <div v-if="banTarget" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" @click.self="banTarget = null">
      <section class="w-full max-w-lg rounded-lg border border-rose-200 dark:border-rose-900/50 bg-white dark:bg-[#121214] p-5 shadow-lg sm:p-6" role="dialog" aria-modal="true" aria-labelledby="ban-user-title">
        <h2 id="ban-user-title" class="text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">Ban {{ banTarget.name }}?</h2>
        <p class="mt-2 text-sm text-zinc-600 dark:text-[#A1A1AA]">Banning removes account access. Review the user’s history and provide a reason before confirming.</p>
        <label class="mt-4 block text-sm font-medium text-zinc-700 dark:text-[#A1A1AA]">
          Ban reason
          <textarea v-model="banReason" required rows="3" maxlength="500" class="mt-1 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 py-2 text-zinc-950 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#71717A] outline-none focus:border-zinc-950 dark:focus:border-[#FAFAFA] focus:ring-1 focus:ring-zinc-950 dark:focus:ring-[#FAFAFA]" placeholder="Describe the reason for this action." />
        </label>
        <div class="mt-5 flex justify-end gap-2">
          <button class="min-h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" @click="banTarget = null">Cancel</button>
          <button class="min-h-9 rounded-md bg-rose-600 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 dark:bg-rose-700 dark:hover:bg-rose-600 disabled:opacity-50" type="button" :disabled="!banReason.trim()" @click="confirmBanUser">
            Confirm ban
          </button>
        </div>
      </section>
    </div>

    <div v-if="deleteTarget" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" @click.self="deleteTarget = null">
      <section class="w-full max-w-md rounded-lg border border-rose-200 dark:border-rose-900/50 bg-white dark:bg-[#121214] p-5 shadow-lg sm:p-6" role="dialog" aria-modal="true" aria-labelledby="delete-content-title">
        <h2 id="delete-content-title" class="text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">
          Delete {{ deleteTarget.kind }}?
        </h2>
        <p class="mt-2 text-sm text-zinc-600 dark:text-[#A1A1AA]">
          <strong class="text-zinc-950 dark:text-[#FAFAFA]">{{ deleteTarget.name }}</strong> will be permanently removed.
          <span v-if="deleteTarget.kind === 'exercise'"> Workout plan links and matching session log entries will also be removed.</span>
          <span v-else> Existing session logs will be kept and unlinked from this workout.</span>
        </p>
        <div class="mt-5 flex justify-end gap-2">
          <button class="min-h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B]" type="button" :disabled="isModerating" @click="deleteTarget = null">Cancel</button>
          <button class="min-h-9 rounded-md bg-rose-600 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 dark:bg-rose-700 dark:hover:bg-rose-600 disabled:opacity-50" type="button" :disabled="isModerating" @click="confirmDelete">
            {{ isModerating ? 'Deleting…' : 'Delete permanently' }}
          </button>
        </div>
      </section>
    </div>
    <Teleport to="body">
      <div
        v-if="previewWorkout"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        @click.self="closePreviewWorkout"
      >
        <section
          class="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5 shadow-lg sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-workout-title"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h2 id="preview-workout-title" class="truncate text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">
                  {{ previewWorkout.name }}
                </h2>
                <span class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-100 dark:bg-[#161618] px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:text-[#A1A1AA]">
                  Published
                </span>
                <span
                  v-if="previewWorkout.is_flagged"
                  class="rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300"
                >
                  Flagged
                </span>
              </div>
              <p v-if="previewWorkout.description" class="mt-1.5 text-sm text-zinc-600 dark:text-[#A1A1AA]">
                {{ previewWorkout.description }}
              </p>
            </div>
            <button
              type="button"
              class="grid size-8 shrink-0 place-items-center rounded-md text-zinc-500 dark:text-[#A1A1AA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B] hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
              aria-label="Close preview"
              @click="closePreviewWorkout"
            >
              <svg class="size-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>

          <div class="mt-5 border-t border-zinc-200 dark:border-[#26262A] pt-4">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]">
                Exercises
              </h3>
              <span class="text-xs tabular-nums text-zinc-500 dark:text-[#A1A1AA]">
                {{ previewWorkoutExercises.length }}
              </span>
            </div>
            <p v-if="!previewWorkoutExercises.length" class="mt-3 rounded-md border border-dashed border-zinc-200 dark:border-[#26262A] px-3 py-4 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
              No exercises in this workout.
            </p>
            <ul v-else class="mt-2 divide-y divide-zinc-200 dark:divide-[#26262A]">
              <li
                v-for="(exercise, index) in previewWorkoutExercises"
                :key="exercise.id"
                class="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <span class="w-5 shrink-0 text-xs tabular-nums text-zinc-400 dark:text-[#71717A]">
                    {{ index + 1 }}.
                  </span>
                  <span class="truncate font-medium text-zinc-950 dark:text-[#FAFAFA]">
                    {{ exercise.name }}
                  </span>
                </div>
                <span
                  v-if="exercise.muscle_group || exercise.equipment"
                  class="shrink-0 text-xs text-zinc-500 dark:text-[#A1A1AA]"
                >
                  {{ [exercise.muscle_group, exercise.equipment].filter(Boolean).join(' · ') }}
                </span>
              </li>
            </ul>
          </div>

          <div class="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 dark:border-[#26262A] pt-4">
            <button
              type="button"
              class="min-h-9 rounded-md border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition-colors hover:bg-emerald-100 dark:hover:bg-emerald-900/40 disabled:opacity-50"
              :disabled="isModerating"
              @click="promoteWorkout(previewWorkout); closePreviewWorkout()"
            >
              Promote
            </button>
            <button
              type="button"
              class="min-h-9 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-3 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50"
              :disabled="isModerating"
              @click="askDeleteWorkout(previewWorkout); closePreviewWorkout()"
            >
              Delete
            </button>
            <button
              type="button"
              class="min-h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B]"
              @click="closePreviewWorkout"
            >
              Close
            </button>
          </div>
        </section>
      </div>
    </Teleport>
  </main>
</template>
