import { messageFrom } from './useAuth'
import { useWorkoutApi } from './useWorkoutApi'
import type { WorkoutSession } from './useWorkoutApi'

export interface Workout {
  id: string
  name: string
  description: string | null
  public: boolean
  created_by_id?: string | null
  imported_from_id?: string | null
  is_imported?: boolean
  is_owner?: boolean
  is_member?: boolean
  creator_name?: string | null
  exercise_names?: string[]
  is_published?: boolean
  is_official?: boolean
  is_flagged?: boolean
  share_enabled?: boolean
  published_at?: string | null
  exercise_ids?: string[]
}

export interface WorkoutLogExercise {
  id?: string
  exerciseId: string
  exerciseName: string
  weight: number | null
  reps: number | null
  exhaustionLevel: number | null
}

export interface WorkoutLog {
  id: string
  workoutId: string | null
  name: string
  date: string
  exercises: WorkoutLogExercise[]
}

function todayAsInputValue(): string {
  const date = new Date()
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 10)
}

function dateForApi(value: string): string {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day, 12).toISOString()
}

function dateForInput(value: string): string {
  const date = new Date(value)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function toWorkoutLog(
  session: WorkoutSession
): WorkoutLog {
  return {
    id: session.id,
    workoutId: session.workout_id,
    name: session.workout_name,
    date: dateForInput(session.date),
    exercises: session.logs.map(log => ({
      id: log.id,
      exerciseId: log.exercise_id,
      exerciseName: log.exercise_name,
      weight: log.weight,
      reps: log.reps,
      exhaustionLevel: log.exhaustion_level
    }))
  }
}

export function useWorkouts() {
  const auth = useAuth()
  const api = useWorkoutApi()
  const workouts = useState<Workout[]>('workouts', () => [])
  const workoutLogs = useState<WorkoutLog[]>('workout-logs', () => [])
  const activeSessions = useState<WorkoutLog[]>('active-workout-sessions', () => [])
  const isLoading = useState('workouts-loading', () => false)
  const isLoadingLogs = useState('workout-logs-loading', () => false)
  const errorMessage = useState<string | null>('workouts-error', () => null)
  const successMessage = useState<string | null>('workouts-success', () => null)
  const logDate = useState('workout-log-date', todayAsInputValue)
  const pendingLogDate = useState<string | null>('pending-workout-log-date', () => null)

  function scopedCacheKey(prefix: string): string | null {
    const userId = auth.user.value?.id
    return userId ? `${prefix}:${userId}` : null
  }

  function readCache<T>(prefix: string, fallback: T): T {
    if (!import.meta.client) return fallback
    const key = scopedCacheKey(prefix)
    if (!key) return fallback
    try {
      const value = window.localStorage.getItem(key)
      return value ? JSON.parse(value) as T : fallback
    } catch {
      return fallback
    }
  }

  function writeCache<T>(prefix: string, value: T) {
    if (!import.meta.client) return
    const key = scopedCacheKey(prefix)
    if (!key) return
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }
  }

  const workoutCacheKey = 'fit-workouts-cache'
  const workoutLogsCacheKey = 'fit-workout-logs-cache'
  const activeSessionsCacheKey = 'fit-active-sessions-cache'

  if (auth.user.value) {
    if (workouts.value.length === 0) {
      workouts.value = readCache<Workout[]>(workoutCacheKey, [])
    }
    if (workoutLogs.value.length === 0) {
      workoutLogs.value = readCache<WorkoutLog[]>(workoutLogsCacheKey, [])
    }
    if (activeSessions.value.length === 0) {
      activeSessions.value = readCache<WorkoutLog[]>(activeSessionsCacheKey, [])
    }
  }

  async function loadWorkouts() {
    if (workouts.value.length === 0) {
      isLoading.value = true
    }
    errorMessage.value = null

    try {
      workouts.value = await api.getWorkouts()
      writeCache(workoutCacheKey, workouts.value)
    } catch (error) {
      if (workouts.value.length === 0) {
        workouts.value = readCache<Workout[]>(workoutCacheKey, [])
      }
      errorMessage.value = workouts.value.length
        ? 'Showing cached workout plans while the API is unavailable.'
        : messageFrom(error)
    } finally {
      isLoading.value = false
    }
  }

  async function loadWorkoutLogs() {
    if (workoutLogs.value.length === 0 && activeSessions.value.length === 0) {
      isLoadingLogs.value = true
    }
    errorMessage.value = null

    try {
      const sessions = await api.getWorkoutSessions()
      const completedSessions = sessions.filter(session => session.ended_at !== null)
      const inProgressSessions = sessions.filter(session => session.ended_at === null)
      const logs = completedSessions.map(toWorkoutLog)
      const active = inProgressSessions.map(toWorkoutLog)
      workoutLogs.value = logs.sort((a, b) => b.date.localeCompare(a.date))
      activeSessions.value = active.sort((a, b) => b.date.localeCompare(a.date))
      writeCache(workoutLogsCacheKey, workoutLogs.value)
      writeCache(activeSessionsCacheKey, activeSessions.value)
    } catch (error) {
      if (workoutLogs.value.length === 0) {
        workoutLogs.value = readCache<WorkoutLog[]>(workoutLogsCacheKey, [])
      }
      if (activeSessions.value.length === 0) {
        activeSessions.value = readCache<WorkoutLog[]>(activeSessionsCacheKey, [])
      }
      errorMessage.value = workoutLogs.value.length || activeSessions.value.length
        ? 'Showing cached workout history while the API is unavailable.'
        : messageFrom(error)
    } finally {
      isLoadingLogs.value = false
    }
  }

  async function deleteWorkoutSession(sessionId: string) {
    await api.deleteWorkoutSession(sessionId)
    workoutLogs.value = workoutLogs.value.filter(log => log.id !== sessionId)
    activeSessions.value = activeSessions.value.filter(log => log.id !== sessionId)
    writeCache(workoutLogsCacheKey, workoutLogs.value)
    writeCache(activeSessionsCacheKey, activeSessions.value)
  }

  async function deleteWorkoutSessionLog(sessionId: string, logId: string) {
    await api.deleteWorkoutSessionLog(sessionId, logId)
    workoutLogs.value = workoutLogs.value
      .map(log => log.id === sessionId
        ? { ...log, exercises: log.exercises.filter(entry => entry.id !== logId) }
        : log)
    activeSessions.value = activeSessions.value
      .map(log => log.id === sessionId
        ? { ...log, exercises: log.exercises.filter(entry => entry.id !== logId) }
        : log)
    writeCache(workoutLogsCacheKey, workoutLogs.value)
    writeCache(activeSessionsCacheKey, activeSessions.value)
  }

  function lastLogFor(workoutId: string): WorkoutLog | undefined {
    return workoutLogs.value
      .filter(log => log.workoutId === workoutId)
      .sort((a, b) => b.date.localeCompare(a.date))[0]
  }

  function formatDate(value: string): string {
    const date = new Date(`${value.slice(0, 10)}T00:00:00`)
    const parts = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'numeric',
      year: '2-digit'
    }).formatToParts(date)
    const part = (type: string) => parts.find(item => item.type === type)?.value ?? ''
    return `${part('day')}/${part('month')}-${part('year')}`
  }

  async function logWorkout(
    workout: Workout,
    exercises: WorkoutLogExercise[]
  ): Promise<boolean> {
    let sessionId: string | null = null
    try {
      const session = await api.createWorkoutSession(
        workout.id,
        dateForApi(logDate.value || todayAsInputValue())
      )
      sessionId = session.id

      for (const exercise of exercises) {
        await api.addWorkoutSessionLog(session.id, {
          exercise_id: exercise.exerciseId,
          weight: exercise.weight,
          reps: exercise.reps,
          exhaustion_level: exercise.exhaustionLevel
        })
      }

      const completedSession = await api.endWorkoutSession(session.id)
      const newLog = toWorkoutLog(completedSession)
      workoutLogs.value = [
        newLog,
        ...workoutLogs.value.filter(item => item.id !== newLog.id)
      ].sort((a, b) => b.date.localeCompare(a.date))
      successMessage.value = `${workout.name} logged for ${formatDate(newLog.date)}.`
      errorMessage.value = null
      return true
    } catch (error) {
      errorMessage.value = sessionId
        ? `The workout session was started but could not be fully saved or completed. ${messageFrom(error)}`
        : `Could not save this workout to the API. ${messageFrom(error)}`
      successMessage.value = null
      return false
    }
  }

  const sortedWorkouts = computed(() => {
    return [...workouts.value].sort((a, b) => {
      const aDate = lastLogFor(a.id)?.date ?? ''
      const bDate = lastLogFor(b.id)?.date ?? ''
      return bDate.localeCompare(aDate) || a.name.localeCompare(b.name)
    })
  })

  const workoutHistory = computed(() => workoutLogs.value.slice(0, 5))

  return {
    workouts,
    workoutLogs,
    activeSessions,
    isLoading,
    isLoadingLogs,
    errorMessage,
    successMessage,
    logDate,
    pendingLogDate,
    sortedWorkouts,
    workoutHistory,
    loadWorkouts,
    loadWorkoutLogs,
    deleteWorkoutSession,
    deleteWorkoutSessionLog,
    lastLogFor,
    formatDate,
    logWorkout
  }
}
