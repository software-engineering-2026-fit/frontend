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
const communityWorkouts = computed(() => adminWorkouts.value.filter(workout => !workout.is_official))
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
  if (!auth.user.value?.is_admin) {
    await navigateTo('/')
    return
  }
  await loadDashboard()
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
      <p class="text-sm font-semibold uppercase tracking-[0.18em] text-fuchsia-800 dark:text-fuchsia-300">L.O.G. management</p>
      <h1 class="mt-1 text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50">Admin dashboard</h1>
      <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">Manage official training content, user access, and community reports.</p>
    </header>

    <p v-if="errorMessage" class="mb-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-300" role="alert">
      {{ errorMessage }}
    </p>
    <p v-if="successMessage" class="mb-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300" role="status">
      {{ successMessage }}
    </p>

    <div v-if="isLoading" class="rounded-2xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 px-5 py-16 text-center text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
      Loading admin dashboard…
    </div>

    <div v-else class="grid gap-5 lg:grid-cols-2">
      <section class="rounded-2xl border border-fuchsia-200 dark:border-fuchsia-800/60 bg-fuchsia-50 dark:bg-fuchsia-950/30 p-4 sm:p-5" aria-labelledby="official-workouts-heading">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="grid size-8 place-items-center rounded-lg bg-white dark:bg-slate-900 text-fuchsia-800 dark:text-fuchsia-300" aria-hidden="true">✦</span>
              <h2 id="official-workouts-heading" class="text-lg font-bold text-slate-900 dark:text-slate-100">Official workouts</h2>
              <span class="text-xs font-medium text-slate-500 dark:text-slate-400">{{ officialWorkouts.length }}</span>
            </div>
            <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">Create and publish app-approved workout plans.</p>
          </div>
          <button class="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-fuchsia-800 px-3 text-xs font-semibold text-white transition hover:bg-fuchsia-900" type="button" @click="openCreateWorkout">
            <span aria-hidden="true">+</span> Add official workout
          </button>
        </div>

        <p v-if="!officialWorkouts.length" class="mt-4 rounded-xl border border-fuchsia-100 dark:border-fuchsia-900/60 bg-white/80 dark:bg-slate-900/80 px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
          No official workouts yet.
        </p>
        <ul v-else class="mt-4 space-y-2">
          <li v-for="workout in officialWorkouts" :key="workout.id" class="flex items-center justify-between gap-3 rounded-xl border border-fuchsia-100 dark:border-fuchsia-900/60 bg-white dark:bg-slate-900 px-3 py-3">
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{{ workout.name }}</p>
              <p class="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {{ exerciseCount(workout) }} {{ exerciseCount(workout) === 1 ? 'exercise' : 'exercises' }}
                <span v-if="workout.description"> · {{ workout.description }}</span>
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <span class="rounded-full bg-fuchsia-100 dark:bg-fuchsia-900/50 px-2.5 py-1 text-[11px] font-semibold text-fuchsia-800 dark:text-fuchsia-300">
                {{ workout.is_published ? 'Published' : 'Draft' }}
              </span>
              <button class="min-h-8 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 transition hover:bg-slate-50 dark:hover:bg-slate-800/70" type="button" @click="openEditWorkout(workout)">
                Edit
              </button>
              <button class="min-h-8 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3 text-xs font-semibold text-rose-800 dark:text-rose-300 transition hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-50" type="button" :disabled="isModerating" @click="askDeleteWorkout(workout)">
                Delete
              </button>
            </div>
          </li>
        </ul>
      </section>

      <section v-if="communityWorkouts.length" class="rounded-2xl border border-amber-100 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-4 sm:p-5" aria-labelledby="community-workouts-heading">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="grid size-8 place-items-center rounded-lg bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300" aria-hidden="true">⚑</span>
              <h2 id="community-workouts-heading" class="text-lg font-bold text-slate-900 dark:text-slate-100">Community workouts</h2>
              <span class="text-xs font-medium text-slate-500 dark:text-slate-400">{{ communityWorkouts.length }}</span>
            </div>
            <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">Review flagged plans, promote trusted ones, or remove inappropriate content.</p>
          </div>
        </div>

        <ul class="mt-4 space-y-2">
          <li v-for="workout in communityWorkouts" :key="workout.id" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-100 dark:border-amber-900/60 bg-white dark:bg-slate-900 px-3 py-3">
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {{ workout.name }}
                <span v-if="workout.is_flagged" class="ml-1 rounded-full bg-rose-100 dark:bg-rose-900/50 px-2 py-0.5 text-[10px] font-semibold text-rose-800 dark:text-rose-300">Flagged</span>
              </p>
              <p class="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {{ exerciseCount(workout) }} {{ exerciseCount(workout) === 1 ? 'exercise' : 'exercises' }}
                <span v-if="workout.description"> · {{ workout.description }}</span>
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <button class="min-h-8 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50" type="button" :disabled="isModerating" @click="promoteWorkout(workout)">
                Promote
              </button>
              <button class="min-h-8 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3 text-xs font-semibold text-rose-800 dark:text-rose-300 transition hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-50" type="button" :disabled="isModerating" @click="askDeleteWorkout(workout)">
                Delete
              </button>
            </div>
          </li>
        </ul>
      </section>

      <section class="rounded-2xl border border-fuchsia-200 dark:border-fuchsia-800/60 bg-fuchsia-50 dark:bg-fuchsia-950/30 p-4 sm:p-5" aria-labelledby="exercise-library-heading">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="grid size-8 place-items-center rounded-lg bg-white dark:bg-slate-900 text-fuchsia-800 dark:text-fuchsia-300" aria-hidden="true">☷</span>
              <h2 id="exercise-library-heading" class="text-lg font-bold text-slate-900 dark:text-slate-100">Exercise library</h2>
              <span class="text-xs font-medium text-slate-500 dark:text-slate-400">{{ exerciseLibrary.length }}</span>
            </div>
            <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">Build the exercise collection used in workout plans.</p>
          </div>
          <button class="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-fuchsia-800 px-3 text-xs font-semibold text-white transition hover:bg-fuchsia-900" type="button" @click="openCreateExercise">
            <span aria-hidden="true">+</span> Add new exercise
          </button>
        </div>

        <div v-if="exerciseLibrary.length" class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <label class="relative block min-w-0 flex-1">
            <span class="sr-only">Search exercises</span>
            <svg class="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5" />
              <path d="m13 13 4 4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
            </svg>
            <input v-model="exerciseQuery" class="min-h-10 w-full rounded-lg border border-fuchsia-200 dark:border-fuchsia-800/60 bg-white dark:bg-slate-900 pl-9 pr-3 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60" placeholder="Search exercises">
          </label>
          <div class="inline-flex shrink-0 self-start rounded-lg border border-fuchsia-200 dark:border-fuchsia-800/60 bg-fuchsia-100/60 dark:bg-fuchsia-900/40 p-1 sm:self-auto" role="group" aria-label="Filter exercises by type">
            <button
              v-for="option in exerciseScopeOptions"
              :key="option.value"
              class="min-h-8 rounded-md px-2.5 text-xs font-semibold transition"
              :class="exerciseScope === option.value ? 'bg-white dark:bg-slate-900 text-fuchsia-900 dark:text-fuchsia-200 shadow-sm' : 'text-fuchsia-800 dark:text-fuchsia-300 hover:text-fuchsia-950'"
              type="button"
              :aria-pressed="exerciseScope === option.value"
              @click="exerciseScope = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <p v-if="!exerciseLibrary.length" class="mt-4 rounded-xl border border-fuchsia-100 dark:border-fuchsia-900/60 bg-white/80 dark:bg-slate-900/80 px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
          No exercises yet.
        </p>
        <p v-else-if="!filteredExerciseLibrary.length" class="mt-4 rounded-xl border border-fuchsia-100 dark:border-fuchsia-900/60 bg-white/80 dark:bg-slate-900/80 px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {{ exerciseQuery.trim() ? 'No exercises match this search.' : 'No exercises in this category.' }}
        </p>
        <ul v-else class="mt-4 max-h-[22rem] space-y-2 overflow-y-auto pr-1">
          <li v-for="exercise in filteredExerciseLibrary" :key="exercise.id" class="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-fuchsia-100 dark:border-fuchsia-900/60 bg-white dark:bg-slate-900 px-3 py-2">
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{{ exercise.name }}</p>
              <p class="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {{ [exercise.muscle_group, exercise.equipment].filter(Boolean).join(' · ') || exercise.description || 'Exercise' }}
              </p>
            </div>
            <div class="flex shrink-0 flex-wrap items-center gap-2">
              <span class="rounded-full bg-fuchsia-100 dark:bg-fuchsia-900/50 px-2.5 py-1 text-[11px] font-semibold text-fuchsia-800 dark:text-fuchsia-300">
                {{ exercise.is_official ? 'Official' : 'Community' }}
              </span>
              <span v-if="exercise.is_flagged" class="rounded-full bg-rose-100 dark:bg-rose-900/50 px-2.5 py-1 text-[11px] font-semibold text-rose-800 dark:text-rose-300">
                Flagged
              </span>
              <button v-if="!exercise.is_official" class="min-h-8 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50" type="button" :disabled="isModerating" @click="promoteExercise(exercise)">
                Promote
              </button>
              <button class="min-h-8 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 transition hover:bg-slate-50 dark:hover:bg-slate-800/70" type="button" @click="openEditExercise(exercise)">
                Edit
              </button>
              <button class="min-h-8 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3 text-xs font-semibold text-rose-800 dark:text-rose-300 transition hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-50" type="button" :disabled="isModerating" @click="askDeleteExercise(exercise)">
                Delete
              </button>
            </div>
          </li>
        </ul>
      </section>

      <section class="rounded-2xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 p-4 shadow-sm sm:p-5" aria-labelledby="user-management-heading">
        <div class="flex items-baseline justify-between gap-3">
          <h2 id="user-management-heading" class="text-lg font-bold text-slate-900 dark:text-slate-100">User management</h2>
          <span class="text-xs text-slate-500 dark:text-slate-400">{{ users.length }} users</span>
        </div>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">Find accounts, check reports and manage access.</p>
        <label class="relative mt-4 block">
          <span class="sr-only">Search users by name or email</span>
          <svg class="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5" />
            <path d="m13 13 4 4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
          </svg>
          <input v-model="userQuery" class="min-h-10 w-full rounded-lg border border-violet-200 dark:border-violet-800/60 bg-white dark:bg-slate-900 pl-9 pr-3 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60" placeholder="Search by name or email">
        </label>

        <div class="mt-4 overflow-x-auto">
          <table class="w-full min-w-[560px] text-left text-xs">
            <thead class="border-b border-slate-200 dark:border-slate-700 text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <tr>
                <th class="pb-2 pr-3 font-semibold">User</th>
                <th class="pb-2 pr-3 font-semibold">Reports</th>
                <th class="pb-2 pr-3 font-semibold">Status</th>
                <th class="pb-2 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              <tr v-for="user in filteredUsers" :key="user.id">
                <td class="py-3 pr-3">
                  <p class="font-semibold text-slate-900 dark:text-slate-100">{{ user.name }}</p>
                  <p class="mt-0.5 text-slate-500 dark:text-slate-400">{{ user.email }}{{ user.is_admin ? ' · Admin' : '' }}</p>
                </td>
                <td class="py-3 pr-3 text-fuchsia-800 dark:text-fuchsia-300">{{ user.report_count ? `${user.report_count} open` : 'None' }}</td>
                <td class="py-3 pr-3">
                  <span class="rounded-full px-2 py-1 text-[10px] font-semibold" :class="user.is_banned ? 'bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-300' : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'">
                    {{ user.is_banned ? 'Banned' : 'Active' }}
                  </span>
                </td>
                <td class="py-3 text-right">
                  <button
                    class="min-h-8 rounded-lg border px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50"
                    :class="user.is_banned ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50' : 'border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50'"
                    type="button"
                    :disabled="user.id === auth.user.value?.id"
                    @click="toggleBan(user)"
                  >
                    {{ user.is_banned ? 'Unban user' : 'Ban user' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
          <p v-if="!filteredUsers.length" class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">No users match this search.</p>
        </div>
        <p class="mt-3 text-xs text-slate-500 dark:text-slate-400">Banning removes account access. Review reports before changing access.</p>
      </section>

      <section class="rounded-2xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 p-4 shadow-sm sm:p-5" aria-labelledby="reports-heading">
        <div class="flex items-baseline justify-between gap-3">
          <div class="flex items-center gap-2">
            <h2 id="reports-heading" class="text-lg font-bold text-slate-900 dark:text-slate-100">Reports</h2>
            <span class="rounded-full bg-fuchsia-100 dark:bg-fuchsia-900/50 px-2.5 py-1 text-[10px] font-semibold text-fuchsia-800 dark:text-fuchsia-300">{{ openReportCount }} open</span>
          </div>
          <button class="text-xs font-semibold text-fuchsia-800 dark:text-fuchsia-300 hover:text-fuchsia-950 hover:underline" type="button" @click="reportStatusFilter = 'all'; reportQuery = ''">
            View all →
          </button>
        </div>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">Review community flags and update their status.</p>
        <div class="mt-4 flex flex-col gap-2 sm:flex-row">
          <label class="relative min-w-0 flex-1">
            <span class="sr-only">Search reports</span>
            <svg class="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5" />
              <path d="m13 13 4 4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
            </svg>
            <input v-model="reportQuery" class="min-h-10 w-full rounded-lg border border-violet-200 dark:border-violet-800/60 bg-white dark:bg-slate-900 pl-9 pr-3 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60" placeholder="Search reports">
          </label>
          <label>
            <span class="sr-only">Filter reports by status</span>
            <select v-model="reportStatusFilter" class="min-h-10 w-full rounded-lg border border-violet-200 dark:border-violet-800/60 bg-white dark:bg-slate-900 px-3 text-sm text-slate-700 dark:text-slate-300 outline-none focus:border-violet-500 sm:w-auto">
              <option value="all">All statuses</option>
              <option value="new">New</option>
              <option value="in_review">In review</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>
        </div>

        <p v-if="!filteredReports.length" class="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No reports match this filter.</p>
        <ul v-else class="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          <li v-for="report in filteredReports" :key="report.id" class="py-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{{ report.reason }}</p>
                <p class="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                  {{ report.reporter_name }} · {{ report.content_type }} · {{ report.content_title }} · {{ reportReference(report.id) }}
                </p>
              </div>
              <span class="shrink-0 text-[10px] text-slate-400 dark:text-slate-500">{{ formatDate(report.created_at) }}</span>
            </div>
            <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
              <label>
                <span class="sr-only">Update report status</span>
                <select
                  class="min-h-7 rounded-full border border-fuchsia-100 dark:border-fuchsia-900/60 bg-fuchsia-50 dark:bg-fuchsia-950/30 px-2 text-[10px] font-semibold text-fuchsia-800 dark:text-fuchsia-300 outline-none focus:ring-2 focus:ring-fuchsia-100"
                  :value="report.status"
                  @change="changeReportStatus(report, $event)"
                >
                  <option value="new">New</option>
                  <option value="in_review">In review</option>
                  <option value="resolved">Resolved</option>
                </select>
              </label>
              <button class="min-h-8 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 transition hover:bg-slate-50 dark:hover:bg-slate-800/70" type="button" @click="activeReport = report">
                {{ report.status === 'resolved' ? 'View details' : 'Review report' }}
              </button>
            </div>
          </li>
        </ul>
      </section>
    </div>

    <div v-if="editorKind" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" @click.self="closeEditor">
      <section class="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 p-5 shadow-2xl sm:p-6" role="dialog" aria-modal="true" :aria-labelledby="editorKind === 'workout' ? 'workout-editor-title' : 'exercise-editor-title'">
        <template v-if="editorKind === 'workout'">
          <h2 id="workout-editor-title" class="text-xl font-bold text-slate-900 dark:text-slate-100">{{ editingWorkoutId ? 'Edit official workout' : 'Add official workout' }}</h2>
          <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">Official plans are published to the workout library.</p>
          <form class="mt-5 space-y-4" @submit.prevent="saveWorkout">
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Workout name
              <input v-model="workoutForm.name" required maxlength="120" class="mt-1 min-h-10 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60">
            </label>
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Description
              <textarea v-model="workoutForm.description" rows="2" maxlength="500" class="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60" />
            </label>
            <fieldset>
              <legend class="text-sm font-medium text-slate-700 dark:text-slate-300">Exercises</legend>
              <p v-if="!exerciseLibrary.length" class="mt-2 text-xs text-slate-500 dark:text-slate-400">Add exercises to the library first.</p>
              <template v-else>
                <input v-model="workoutExerciseQuery" class="mt-2 min-h-9 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60" placeholder="Search exercises" aria-label="Search exercises to add">
                <p v-if="!filteredWorkoutExerciseOptions.length" class="mt-2 text-xs text-slate-500 dark:text-slate-400">No exercises match this search.</p>
                <div v-else class="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 p-2">
                  <label v-for="exercise in filteredWorkoutExerciseOptions" :key="exercise.id" class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-violet-950/40">
                    <input v-model="selectedExerciseIds" type="checkbox" :value="exercise.id" class="rounded border-slate-300 dark:border-slate-600 text-violet-800 dark:text-violet-300 focus:ring-violet-500">
                    {{ exercise.name }}
                  </label>
                </div>
              </template>
            </fieldset>
            <div class="flex justify-end gap-2 pt-2">
              <button class="min-h-10 rounded-lg border border-slate-300 dark:border-slate-600 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300" type="button" :disabled="isSaving" @click="closeEditor">Cancel</button>
              <button class="min-h-10 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50" type="submit" :disabled="isSaving || !workoutForm.name.trim()">
                {{ isSaving ? 'Saving…' : editingWorkoutId ? 'Save changes' : 'Create and publish' }}
              </button>
            </div>
          </form>
        </template>

        <template v-else>
          <h2 id="exercise-editor-title" class="text-xl font-bold text-slate-900 dark:text-slate-100">{{ editingExerciseId ? 'Edit exercise' : 'Add official exercise' }}</h2>
          <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">Add an exercise directly to the shared library.</p>
          <form class="mt-5 space-y-4" @submit.prevent="saveExercise">
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Exercise name
              <input v-model="exerciseForm.name" required maxlength="120" class="mt-1 min-h-10 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60">
            </label>
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Description
              <textarea v-model="exerciseForm.description" rows="2" class="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60" />
            </label>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Muscle group
                <input v-model="exerciseForm.muscleGroup" class="mt-1 min-h-10 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60">
              </label>
              <label class="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Equipment
                <input v-model="exerciseForm.equipment" class="mt-1 min-h-10 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60">
              </label>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button class="min-h-10 rounded-lg border border-slate-300 dark:border-slate-600 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300" type="button" :disabled="isSaving" @click="closeEditor">Cancel</button>
              <button class="min-h-10 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50" type="submit" :disabled="isSaving || !exerciseForm.name.trim()">
                {{ isSaving ? 'Saving…' : editingExerciseId ? 'Save changes' : 'Add exercise' }}
              </button>
            </div>
          </form>
        </template>
      </section>
    </div>

    <div v-if="activeReport" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" @click.self="activeReport = null">
      <section class="w-full max-w-lg rounded-2xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 p-5 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="report-details-title">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2 id="report-details-title" class="text-xl font-bold text-slate-900 dark:text-slate-100">Report details</h2>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">{{ reportReference(activeReport.id) }} · {{ activeReport.content_type }}</p>
          </div>
          <button class="grid size-8 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" type="button" aria-label="Close report details" @click="activeReport = null">×</button>
        </div>
        <dl class="mt-5 space-y-4">
          <div>
            <dt class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Reported content</dt>
            <dd class="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{{ activeReport.content_title }}</dd>
          </div>
          <div>
            <dt class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Reported by</dt>
            <dd class="mt-1 text-sm text-slate-800 dark:text-slate-200">{{ activeReport.reporter_name }}</dd>
          </div>
          <div>
            <dt class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Reason</dt>
            <dd class="mt-1 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">{{ activeReport.reason }}</dd>
          </div>
          <div>
            <dt class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Submitted</dt>
            <dd class="mt-1 text-sm text-slate-700 dark:text-slate-300">{{ formatDate(activeReport.created_at) }}</dd>
          </div>
          <div>
            <label class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400" for="report-detail-status">Status</label>
            <select id="report-detail-status" class="mt-1 min-h-10 w-full rounded-lg border border-violet-200 dark:border-violet-800/60 bg-white dark:bg-slate-900 px-3 text-sm text-slate-700 dark:text-slate-300" :value="activeReport.status" @change="changeReportStatus(activeReport, $event)">
              <option value="new">New</option>
              <option value="in_review">In review</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        </dl>
        <div class="mt-6 flex justify-end">
          <button class="min-h-10 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800" type="button" @click="activeReport = null">Done</button>
        </div>
      </section>
    </div>

    <div v-if="banTarget" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" @click.self="banTarget = null">
      <section class="w-full max-w-lg rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-5 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="ban-user-title">
        <h2 id="ban-user-title" class="text-xl font-bold text-slate-900 dark:text-slate-100">Ban {{ banTarget.name }}?</h2>
        <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">Banning removes account access. Review the user’s history and provide a reason before confirming.</p>
        <label class="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-300">
          Ban reason
          <textarea v-model="banReason" required rows="3" maxlength="500" class="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60" placeholder="Describe the reason for this action." />
        </label>
        <div class="mt-5 flex justify-end gap-2">
          <button class="min-h-10 rounded-lg border border-slate-300 dark:border-slate-600 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300" type="button" @click="banTarget = null">Cancel</button>
          <button class="min-h-10 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50" type="button" :disabled="!banReason.trim()" @click="confirmBanUser">
            Confirm ban
          </button>
        </div>
      </section>
    </div>

    <div v-if="deleteTarget" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" @click.self="deleteTarget = null">
      <section class="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-5 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="delete-content-title">
        <h2 id="delete-content-title" class="text-xl font-bold text-slate-900 dark:text-slate-100">
          Delete {{ deleteTarget.kind }}?
        </h2>
        <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">
          <strong>{{ deleteTarget.name }}</strong> will be permanently removed.
          <span v-if="deleteTarget.kind === 'exercise'"> Workout plan links and matching session log entries will also be removed.</span>
          <span v-else> Its exercises, memberships, sessions, and logs will also be removed.</span>
        </p>
        <div class="mt-5 flex justify-end gap-2">
          <button class="min-h-10 rounded-lg border border-slate-300 dark:border-slate-600 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300" type="button" :disabled="isModerating" @click="deleteTarget = null">Cancel</button>
          <button class="min-h-10 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50" type="button" :disabled="isModerating" @click="confirmDelete">
            {{ isModerating ? 'Deleting…' : 'Delete permanently' }}
          </button>
        </div>
      </section>
    </div>
  </main>
</template>
