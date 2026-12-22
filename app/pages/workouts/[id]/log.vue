<script setup lang="ts">
import { messageFrom } from '../../../composables/useAuth'
import type { Workout } from '../../../composables/useWorkouts'
import type {
  WorkoutExercise,
  WorkoutSession,
  WorkoutSessionLogInput
} from '../../../composables/useWorkoutApi'

interface ExerciseLogRow {
  key: number
  logId: string | null
  weight: number | ''
  reps: number | ''
  exhaustionLevel: number | ''
}

interface SessionExercise {
  planned: WorkoutExercise
  rows: ExerciseLogRow[]
  previous: {
    weight: number | null
    reps: number | null
    exhaustionLevel: number | null
  } | undefined
  isExpanded: boolean
}

const route = useRoute()
const router = useRouter()
const api = useWorkoutApi()
const workoutData = useWorkouts()
const sessionId = computed(() => {
  const value = route.query.sessionId
  return typeof value === 'string' ? value : null
})
const workout = ref<Workout | null>(null)
const activeSession = ref<WorkoutSession | null>(null)
const exercises = ref<SessionExercise[]>([])
const isLoading = ref(true)
const isFinishing = ref(false)
const isCancelling = ref(false)
const cancelDialogOpen = ref(false)
const removingRowKey = ref<number | null>(null)
const errorMessage = ref<string | null>(null)
const autoSyncStatus = ref<'idle' | 'pending' | 'saving' | 'saved' | 'invalid' | 'error'>('idle')
const saved = ref(false)
let autoSyncTimer: ReturnType<typeof setTimeout> | undefined
let autoSyncRequested = false
let autoSyncTask: Promise<boolean> | null = null
let nextRowKey = 0

useHead({ title: 'Log workout | L.O.G.' })

onMounted(async () => {
  try {
    const workoutId = String(route.params.id)
    const workoutLogsPromise = workoutData.loadWorkoutLogs()
    const [workoutResult, planExercises] = await Promise.all([
      api.getWorkout(workoutId),
      api.getWorkoutExercises(workoutId)
    ])
    await workoutLogsPromise
    let session: WorkoutSession
    if (sessionId.value) {
      session = await api.getWorkoutSession(sessionId.value)
      if (session.ended_at !== null) {
        throw new Error('This workout session has already been completed.')
      }
      if (session.workout_id !== workoutId) {
        throw new Error('This session does not belong to the selected workout.')
      }
    } else {
      const currentDate = new Date()
      const today = [
        currentDate.getFullYear(),
        String(currentDate.getMonth() + 1).padStart(2, '0'),
        String(currentDate.getDate()).padStart(2, '0')
      ].join('-')
      const [year, month, day] = (workoutData.pendingLogDate.value ?? today).split('-').map(Number)
      const date = new Date(year, month - 1, day, 12).toISOString()
      session = await api.createWorkoutSession(workoutId, date)
      workoutData.pendingLogDate.value = null
      await router.replace({
        path: route.path,
        query: { ...route.query, sessionId: session.id }
      })
    }

    const date = new Date(session.date)
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    workoutData.logDate.value = localDate.toISOString().slice(0, 10)
    const existingLogs = new Map<string, typeof session.logs>()
    for (const log of session.logs) {
      const exerciseLogs = existingLogs.get(log.exercise_id) ?? []
      exerciseLogs.push(log)
      existingLogs.set(log.exercise_id, exerciseLogs)
    }

    activeSession.value = session
    workout.value = workoutResult
    exercises.value = planExercises.map(planned => {
      const logs = existingLogs.get(planned.exercise.id) ?? []
      const previous = workoutData.lastLogFor(workoutId)?.exercises
        .find(entry => entry.exerciseId === planned.exercise.id)
      return {
        planned,
        previous,
        isExpanded: false,
        rows: logs.map(log => ({
          key: nextRowKey++,
          logId: log.id,
          weight: log.weight ?? '',
          reps: log.reps ?? '',
          exhaustionLevel: log.exhaustion_level ?? ''
        }))
      }
    })
  } catch (error) {
    errorMessage.value = messageFrom(error)
  } finally {
    isLoading.value = false
  }
})

function hasEntry(item: ExerciseLogRow): boolean {
  return item.weight !== '' || item.reps !== '' || item.exhaustionLevel !== ''
}

function isValidEntry(item: ExerciseLogRow): boolean {
  return (
    (item.reps === '' || (Number.isInteger(item.reps) && item.reps > 0))
    && (item.weight === '' || (Number.isFinite(item.weight) && item.weight >= 0))
    && (
      item.exhaustionLevel === ''
      || (Number.isInteger(item.exhaustionLevel) && item.exhaustionLevel >= 1 && item.exhaustionLevel <= 5)
    )
  )
}

function scheduleAutoSync() {
  if (!activeSession.value || activeSession.value.ended_at || isLoading.value || isCancelling.value) {
    return
  }

  autoSyncStatus.value = 'pending'
  errorMessage.value = null
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer)
  }
  autoSyncTimer = setTimeout(() => {
    void flushAutoSync()
  }, 600)
}

watch(
  () => JSON.stringify(exercises.value.map(item => [
    item.planned.exercise.id,
    item.rows.map(row => [row.weight, row.reps, row.exhaustionLevel])
  ])),
  scheduleAutoSync
)

onBeforeUnmount(() => {
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer)
    autoSyncTimer = undefined
  }
})

function flushAutoSync(): Promise<boolean> {
  if (!activeSession.value || activeSession.value.ended_at) {
    return Promise.resolve(true)
  }

  autoSyncRequested = true
  if (autoSyncTask) {
    return autoSyncTask
  }

  autoSyncTask = (async () => {
    let succeeded = true
    let hasInvalidEntries = false
    autoSyncStatus.value = 'saving'

    while (autoSyncRequested && succeeded) {
      autoSyncRequested = false
      for (const exercise of exercises.value) {
        for (const row of exercise.rows) {
          const session = activeSession.value
          if (!session || session.ended_at) {
            break
          }
          if (!row.logId && !hasEntry(row)) {
            continue
          }
          if (!isValidEntry(row)) {
            hasInvalidEntries = true
            continue
          }

          const payload: WorkoutSessionLogInput = {
            exercise_id: exercise.planned.exercise.id,
            weight: row.weight === '' ? null : row.weight,
            reps: row.reps === '' ? null : row.reps,
            exhaustion_level: row.exhaustionLevel === '' ? null : row.exhaustionLevel
          }

          try {
            const currentLog = row.logId
              ? session.logs.find(log => log.id === row.logId)
              : undefined
            if (
              currentLog
              && currentLog.weight === payload.weight
              && currentLog.reps === payload.reps
              && currentLog.exhaustion_level === payload.exhaustion_level
            ) {
              continue
            }

            const updatedLog = row.logId
              ? await api.updateWorkoutSessionLog(session.id, row.logId, payload)
              : await api.addWorkoutSessionLog(session.id, payload)
            row.logId = updatedLog.id
            activeSession.value = {
              ...session,
              logs: [
                ...session.logs.filter(log => log.id !== updatedLog.id),
                updatedLog
              ].sort((a, b) => a.timestamp.localeCompare(b.timestamp))
            }
          } catch (error) {
            errorMessage.value = `Could not sync workout progress. ${messageFrom(error)}`
            autoSyncStatus.value = 'error'
            succeeded = false
            break
          }
        }
        if (!succeeded) {
          break
        }
      }
    }

    if (succeeded) {
      autoSyncStatus.value = hasInvalidEntries ? 'invalid' : 'saved'
    }
    return succeeded && !hasInvalidEntries
  })()

  const task = autoSyncTask
  void task.finally(() => {
    if (autoSyncTask === task) {
      autoSyncTask = null
    }
  })
  return task
}

function addLogRow(exercise: SessionExercise) {
  exercise.isExpanded = true
  exercise.rows.push({
    key: nextRowKey++,
    logId: null,
    weight: '',
    reps: '',
    exhaustionLevel: ''
  })
}

async function removeLogRow(exercise: SessionExercise, row: ExerciseLogRow) {
  const session = activeSession.value
  if (
    !session
    || session.ended_at
    || isFinishing.value
    || isCancelling.value
    || removingRowKey.value !== null
  ) {
    return
  }

  removingRowKey.value = row.key
  errorMessage.value = null
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer)
    autoSyncTimer = undefined
  }

  try {
    if (autoSyncTask) {
      await autoSyncTask
    }
    if (row.logId) {
      await api.deleteWorkoutSessionLog(session.id, row.logId)
    }

    const rowIndex = exercise.rows.findIndex(item => item.key === row.key)
    if (rowIndex >= 0) {
      exercise.rows.splice(rowIndex, 1)
    }
    const latestSession = activeSession.value
    if (latestSession) {
      activeSession.value = {
        ...latestSession,
        logs: latestSession.logs.filter(log => log.id !== row.logId)
      }
    }
  } catch (error) {
    scheduleAutoSync()
    errorMessage.value = `Could not remove this row. ${messageFrom(error)}`
  } finally {
    removingRowKey.value = null
  }
}

function toggleExerciseLogs(exercise: SessionExercise) {
  exercise.isExpanded = !exercise.isExpanded
}

function valuePlaceholder(value: number | null | undefined): string {
  return value == null ? 'Optional' : String(value)
}

function openCancelConfirmation() {
  errorMessage.value = null
  cancelDialogOpen.value = true
}

async function cancelSession() {
  const session = activeSession.value
  if (!session || session.ended_at || isFinishing.value || isCancelling.value) {
    return
  }

  isCancelling.value = true
  errorMessage.value = null
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer)
    autoSyncTimer = undefined
  }

  try {
    if (autoSyncTask) {
      await autoSyncTask
    }
    await workoutData.deleteWorkoutSession(session.id)
    cancelDialogOpen.value = false
    await navigateTo(`/workouts/${session.workout_id}`)
  } catch (error) {
    errorMessage.value = `Could not cancel this workout session. ${messageFrom(error)}`
  } finally {
    isCancelling.value = false
  }
}

async function finishSession() {
  if (!activeSession.value || activeSession.value.ended_at || isFinishing.value || isCancelling.value) {
    return
  }

  isFinishing.value = true
  errorMessage.value = null
  try {
    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer)
      autoSyncTimer = undefined
    }
    if (!await flushAutoSync()) {
      return
    }
    activeSession.value = await api.endWorkoutSession(activeSession.value.id)
    saved.value = true
    await workoutData.loadWorkoutLogs()
  } catch (error) {
    errorMessage.value = messageFrom(error)
  } finally {
    isFinishing.value = false
  }
}
</script>

<template>
  <main class="mx-auto w-full max-w-4xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
    <NuxtLink
      class="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 dark:text-[#A1A1AA] transition hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
      :to="workout ? `/workouts/${workout.id}` : '/workouts'"
    >
      <span aria-hidden="true">←</span> Workout details
    </NuxtLink>

    <div v-if="isLoading" class="mt-6 rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-5 py-14 text-center text-sm text-zinc-500 dark:text-[#A1A1AA]" aria-live="polite">
      Loading workout…
    </div>
    <section v-else-if="errorMessage && !workout" class="mt-6 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#121214] p-6" role="alert">
      <h1 class="text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">Could not load this workout</h1>
      <p class="mt-1.5 text-sm text-rose-700 dark:text-rose-400">{{ errorMessage }}</p>
      <NuxtLink class="mt-4 inline-flex h-9 items-center rounded-md bg-zinc-950 px-3.5 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]" to="/workouts">
        Back to workouts
      </NuxtLink>
    </section>
    <template v-else-if="workout">
      <header class="mt-6 border-b border-zinc-200 dark:border-[#26262A] pb-5">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h1 class="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-[#FAFAFA] sm:text-3xl">
            {{ activeSession ? 'Workout session' : 'Log workout' }}
          </h1>
          <span class="text-xs font-medium text-zinc-500 dark:text-[#A1A1AA] tabular-nums">
            {{ exercises.length }} {{ exercises.length === 1 ? 'exercise' : 'exercises' }}
          </span>
        </div>
        <p class="mt-1 text-sm text-zinc-600 dark:text-[#A1A1AA]">{{ workout.name }}</p>
      </header>

      <div class="mt-6 space-y-4">
        <section>
          <div class="mb-3 flex items-baseline justify-between gap-3">
            <div>
              <h2 class="text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">Exercise logs</h2>
              <p class="mt-0.5 text-xs text-zinc-500 dark:text-[#A1A1AA]">Add a row for each set or exercise entry.</p>
            </div>
          </div>

          <p v-if="!exercises.length" class="rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] py-9 text-center text-sm text-zinc-500 dark:text-[#A1A1AA]">
            This workout has no exercises.
          </p>
          <ol v-else class="space-y-2.5">
            <li v-for="(item, index) in exercises" :key="item.planned.exercise.id" class="rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-4">
              <div class="flex items-center justify-between gap-3">
                <button
                  class="flex min-w-0 flex-1 items-center gap-3 text-left"
                  type="button"
                  :aria-expanded="item.isExpanded"
                  :aria-controls="`exercise-logs-${item.planned.exercise.id}`"
                  @click="toggleExerciseLogs(item)"
                >
                  <span class="grid size-7 shrink-0 place-items-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] text-xs font-semibold text-zinc-600 dark:text-[#A1A1AA] tabular-nums">{{ index + 1 }}</span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">{{ item.planned.exercise.name }}</span>
                    <span v-if="item.planned.description" class="mt-0.5 block truncate text-xs text-zinc-500 dark:text-[#A1A1AA]">
                      {{ item.planned.description }}
                    </span>
                  </span>
                  <svg class="size-4 shrink-0 text-zinc-400 dark:text-zinc-500 transition-transform" :class="{ 'rotate-180': item.isExpanded }" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="m5 7.5 5 5 5-5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" />
                  </svg>
                </button>
                <span class="shrink-0 rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-2 py-0.5 text-xs font-medium text-zinc-600 dark:text-[#A1A1AA] tabular-nums">
                  {{ item.rows.length }} {{ item.rows.length === 1 ? 'set' : 'sets' }}
                </span>
              </div>
              <div v-if="item.isExpanded" :id="`exercise-logs-${item.planned.exercise.id}`" class="mt-3.5 border-t border-zinc-200 dark:border-[#26262A] pt-3.5">
                <p v-if="!item.rows.length" class="mb-3 rounded-md border border-dashed border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-3.5 py-2.5 text-xs text-zinc-500 dark:text-[#A1A1AA]">
                  No entries yet. Add a row to start logging.
                </p>
                <ol v-else class="space-y-2.5">
                  <li
                    v-for="(row, rowIndex) in item.rows"
                    :key="row.key"
                    class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] p-3"
                  >
                    <div class="mb-2.5 flex items-center justify-between gap-3">
                      <p class="text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-[#A1A1AA] tabular-nums">
                        Set {{ rowIndex + 1 }}
                      </p>
                      <button
                        v-if="!activeSession?.ended_at"
                        class="grid size-7 shrink-0 place-items-center rounded-md text-zinc-400 dark:text-zinc-500 transition hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-400 disabled:cursor-wait disabled:opacity-50"
                        type="button"
                        :aria-label="`Remove log ${rowIndex + 1} for ${item.planned.exercise.name}`"
                        title="Remove row"
                        :disabled="isFinishing || isCancelling || removingRowKey !== null"
                        @click="removeLogRow(item, row)"
                      >
                        <svg class="size-3.5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-linecap="round" stroke-width="1.7" />
                        </svg>
                      </button>
                    </div>
                    <div class="grid gap-2.5 sm:grid-cols-3">
                      <label class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">
                        Weight (kg)
                        <input
                          v-model="row.weight"
                          class="mt-1 h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-3 text-sm font-normal text-zinc-950 dark:text-[#FAFAFA] outline-none tabular-nums placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:border-zinc-400 dark:focus:border-zinc-500 disabled:opacity-50"
                          :disabled="isFinishing || isCancelling || removingRowKey !== null || Boolean(activeSession?.ended_at)"
                          :placeholder="valuePlaceholder(item.previous?.weight)"
                          min="0"
                          step="0.5"
                          type="number"
                        >
                      </label>
                      <label class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">
                        Reps completed
                        <input
                          v-model.number="row.reps"
                          class="mt-1 h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-3 text-sm font-normal text-zinc-950 dark:text-[#FAFAFA] outline-none tabular-nums placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:border-zinc-400 dark:focus:border-zinc-500 disabled:opacity-50"
                          :disabled="isFinishing || isCancelling || removingRowKey !== null || Boolean(activeSession?.ended_at)"
                          :placeholder="valuePlaceholder(item.previous?.reps)"
                          min="1"
                          step="1"
                          type="number"
                        >
                      </label>
                      <label class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">
                        Effort (1–5)
                        <input
                          v-model.number="row.exhaustionLevel"
                          class="mt-1 h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-3 text-sm font-normal text-zinc-950 dark:text-[#FAFAFA] outline-none tabular-nums placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:border-zinc-400 dark:focus:border-zinc-500 disabled:opacity-50"
                          :disabled="isFinishing || isCancelling || removingRowKey !== null || Boolean(activeSession?.ended_at)"
                          :placeholder="valuePlaceholder(item.previous?.exhaustionLevel)"
                          max="5"
                          min="1"
                          step="1"
                          type="number"
                        >
                      </label>
                    </div>
                  </li>
                </ol>
                <button
                  v-if="!activeSession?.ended_at"
                  class="mt-3 inline-flex h-8 items-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B] disabled:opacity-50"
                  type="button"
                  :disabled="isFinishing || isCancelling || removingRowKey !== null"
                  @click="addLogRow(item)"
                >
                  + Add row
                </button>
              </div>
            </li>
          </ol>
        </section>

        <p v-if="activeSession" class="text-xs text-zinc-500 dark:text-[#A1A1AA]" role="status" aria-live="polite">
          <template v-if="autoSyncStatus === 'saving'">Syncing changes…</template>
          <template v-else-if="autoSyncStatus === 'pending'">Changes waiting to sync…</template>
          <template v-else-if="autoSyncStatus === 'saved'">All changes synced.</template>
          <template v-else-if="autoSyncStatus === 'invalid'">Check invalid values; valid rows are synced automatically.</template>
          <template v-else-if="autoSyncStatus === 'error'">Changes could not be synced. Edit a value to retry.</template>
          <template v-else>Changes sync automatically.</template>
        </p>
        <p v-if="errorMessage" class="rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-300" role="alert">{{ errorMessage }}</p>
        <p v-if="saved" class="rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-sm font-medium text-emerald-800 dark:text-emerald-300 tabular-nums" role="status">
          Workout completed for {{ workoutData.formatDate(workoutData.logDate.value) }} and synced with the API.
        </p>

        <div class="flex flex-col-reverse gap-2 border-t border-zinc-200 dark:border-[#26262A] pt-4 sm:flex-row sm:items-center sm:justify-end">
          <NuxtLink
            class="inline-flex h-9 items-center justify-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-4 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B]"
            :to="`/`"
          >
            Back
          </NuxtLink>
          <button
            v-if="activeSession && !activeSession.ended_at"
            class="inline-flex h-9 items-center justify-center rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-4 text-sm font-medium text-rose-700 dark:text-rose-400 transition hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:cursor-not-allowed disabled:opacity-50"
            type="button"
            :disabled="isFinishing || isCancelling || removingRowKey !== null"
            @click="openCancelConfirmation"
          >
            Cancel session
          </button>
          <button
            v-if="activeSession && !activeSession.ended_at"
            class="inline-flex h-9 items-center justify-center rounded-md bg-zinc-950 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
            type="button"
            :disabled="isFinishing || isCancelling || removingRowKey !== null || autoSyncStatus === 'saving'"
            @click="finishSession"
          >
            {{ isFinishing ? 'Finishing workout…' : 'Finish workout' }}
          </button>
        </div>
      </div>

      <div
        v-if="cancelDialogOpen && activeSession && !activeSession.ended_at"
        class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-session-title"
      >
        <section class="w-full max-w-md rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5 shadow-xl">
          <h2 id="cancel-session-title" class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Cancel workout session?</h2>
          <p class="mt-1.5 text-sm text-zinc-600 dark:text-[#A1A1AA]">
            This will discard all recorded entries in this session.
          </p>
          <p v-if="errorMessage" class="mt-3 text-sm text-rose-700 dark:text-rose-400" role="alert">{{ errorMessage }}</p>
          <div class="mt-5 flex justify-end gap-2">
            <button
              class="h-9 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3.5 text-sm font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B]"
              type="button"
              :disabled="isCancelling"
              @click="cancelDialogOpen = false"
            >
              Keep session
            </button>
            <button
              class="h-9 rounded-md bg-rose-700 px-3.5 text-sm font-medium text-white transition hover:bg-rose-800 disabled:cursor-wait disabled:opacity-60"
              type="button"
              :disabled="isCancelling"
              @click="cancelSession"
            >
              {{ isCancelling ? 'Cancelling…' : 'Cancel session' }}
            </button>
          </div>
        </section>
      </div>
    </template>
  </main>
</template>
