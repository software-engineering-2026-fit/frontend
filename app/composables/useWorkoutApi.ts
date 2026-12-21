import { ApiRequestError, useAuth } from './useAuth'
import { isOfflineNetworkError, isTempId, makeTempId, useOfflineQueue } from './useOfflineQueue'
import type { Workout } from './useWorkouts'

export interface Exercise {
  id: string
  name: string
  description: string | null
  muscle_group: string | null
  equipment: string | null
  created_by_id?: string | null
  is_official?: boolean
  is_flagged?: boolean
}

export interface WorkoutExercise {
  exercise: Exercise
  description: string | null
}

export interface WorkoutSessionLogInput {
  exercise_id: string
  weight: number | null
  reps: number | null
  exhaustion_level: number | null
}

export interface WorkoutSessionLog {
  id: string
  workout_session_id: string
  exercise_id: string
  exercise_name: string
  weight: number | null
  reps: number | null
  exhaustion_level: number | null
  timestamp: string
}

export interface WorkoutSession {
  id: string
  user_workout_id: string
  workout_id: string | null
  workout_name: string
  date: string
  ended_at: string | null
  logs: WorkoutSessionLog[]
}

export interface WorkoutMember {
  user_id: string
  name: string
  owner: boolean
}

export interface WorkoutShareStatus {
  enabled: boolean
  share_code: string | null
}

export interface UserProfileRating {
  workout_id: string
  workout_name: string
  rating: number
  creator_name: string | null
}

export interface UserProfile {
  id: string
  name: string
  published_workouts: Workout[]
  ratings: UserProfileRating[]
}

export type AdminReportStatus = 'new' | 'in_review' | 'resolved'

export interface AdminReport {
  id: string
  reporter_id: string
  reporter_name: string
  content_type: string
  content_id: string
  content_title: string
  reason: string
  status: AdminReportStatus
  created_at: string
}

export interface AdminUser {
  id: string
  name: string
  email: string
  is_admin: boolean
  is_banned: boolean
  ban_reason: string | null
  report_count: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isNullableString(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === 'string'
}

function normalizeExercise(value: unknown): Exercise | null {
  if (
    !isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.name !== 'string'
    || !isNullableString(value.description)
    || !isNullableString(value.muscle_group)
    || !isNullableString(value.equipment)
  ) {
    return null
  }

  return {
    id: value.id,
    name: value.name,
    description: value.description ?? null,
    muscle_group: value.muscle_group ?? null,
    equipment: value.equipment ?? null,
    created_by_id: typeof value.created_by_id === 'string' ? value.created_by_id : null,
    is_official: value.is_official === true,
    is_flagged: value.is_flagged === true
  }
}

function normalizeWorkout(value: unknown): Workout | null {
  if (
    !isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.name !== 'string'
    || !isNullableString(value.description)
    || (value.public !== undefined && typeof value.public !== 'boolean')
    || (value.published_at !== undefined
      && value.published_at !== null
      && (typeof value.published_at !== 'string' || Number.isNaN(Date.parse(value.published_at))))
  ) {
    return null
  }

  return {
    id: value.id,
    name: value.name,
    description: value.description ?? null,
    public: value.public === true || value.is_published === true,
    created_by_id: typeof value.created_by_id === 'string' ? value.created_by_id : null,
    imported_from_id: typeof value.imported_from_id === 'string' ? value.imported_from_id : null,
    is_owner: typeof value.is_owner === 'boolean' ? value.is_owner : undefined,
    is_member: typeof value.is_member === 'boolean' ? value.is_member : undefined,
    creator_name: typeof value.creator_name === 'string' ? value.creator_name : null,
    exercise_names: Array.isArray(value.exercise_names)
      && value.exercise_names.every(name => typeof name === 'string')
      ? value.exercise_names
      : undefined,
    exercise_ids: Array.isArray(value.exercise_ids)
      && value.exercise_ids.every(id => typeof id === 'string')
      ? value.exercise_ids
      : undefined,
    is_published: value.is_published === true,
    is_official: value.is_official === true,
    is_flagged: value.is_flagged === true,
    share_enabled: typeof value.share_enabled === 'boolean'
      ? value.share_enabled
      : typeof value.share_code === 'string',
    published_at: typeof value.published_at === 'string' ? value.published_at : null
  }
}

function normalizeWorkoutShareStatus(value: unknown): WorkoutShareStatus | null {
  if (
    !isRecord(value)
    || typeof value.enabled !== 'boolean'
    || (value.share_code !== null && typeof value.share_code !== 'string')
    || (value.enabled && (
      typeof value.share_code !== 'string'
      || !/^[A-Z0-9]{6}$/.test(value.share_code)
    ))
    || (!value.enabled && value.share_code !== null)
  ) {
    return null
  }
  return {
    enabled: value.enabled,
    share_code: value.share_code
  }
}

function isNullableMetric(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value))
}

function normalizeWorkoutExercise(value: unknown): WorkoutExercise | null {
  if (
    !isRecord(value)
    || (typeof value.description !== 'string' && value.description !== null)
  ) {
    return null
  }

  const exercise = normalizeExercise(value.exercise)
  if (!exercise) {
    return null
  }

  return {
    exercise,
    description: value.description
  }
}

function isWorkoutSessionLog(value: unknown): value is WorkoutSessionLog {
  return (
    isRecord(value)
    && typeof value.id === 'string'
    && typeof value.workout_session_id === 'string'
    && typeof value.exercise_id === 'string'
    && typeof value.exercise_name === 'string'
    && isNullableMetric(value.weight)
    && (value.reps === null || Number.isInteger(value.reps))
    && (value.exhaustion_level === null || Number.isInteger(value.exhaustion_level))
    && typeof value.timestamp === 'string'
    && !Number.isNaN(Date.parse(value.timestamp))
  )
}

function isWorkoutSession(value: unknown): value is WorkoutSession {
  return (
    isRecord(value)
    && typeof value.id === 'string'
    && typeof value.user_workout_id === 'string'
    && (value.workout_id === null || typeof value.workout_id === 'string')
    && typeof value.workout_name === 'string'
    && typeof value.date === 'string'
    && !Number.isNaN(Date.parse(value.date))
    && (value.ended_at === null || (
      typeof value.ended_at === 'string' && !Number.isNaN(Date.parse(value.ended_at))
    ))
    && Array.isArray(value.logs)
    && value.logs.every(isWorkoutSessionLog)
  )
}

export function useWorkoutApi() {
  const auth = useAuth()
  const offlineQueue = useOfflineQueue()

  async function request(path: string, init: RequestInit = {}): Promise<unknown> {
    return auth.authorizedRequest(path, init)
  }

  async function getWorkout(workoutId: string): Promise<Workout> {
    const result = normalizeWorkout(
      await request(`/workouts/${encodeURIComponent(workoutId)}`)
    )
    if (!result) {
      throw new Error('The API returned an invalid workout.')
    }
    return result
  }

  async function getWorkouts(): Promise<Workout[]> {
    const result = await request('/workouts/')
    if (!Array.isArray(result)) {
      throw new Error('The API returned an invalid workout list.')
    }

    const workouts: Workout[] = []
    for (const item of result) {
      const workout = normalizeWorkout(item)
      if (!workout) {
        throw new Error('The API returned an invalid workout list.')
      }
      workouts.push(workout)
    }
    return workouts
  }

  async function getWorkoutExercises(workoutId: string): Promise<WorkoutExercise[]> {
    const result = await request(`/workouts/${encodeURIComponent(workoutId)}/exercises`)
    if (!Array.isArray(result)) {
      throw new Error('The API returned an invalid workout exercise list.')
    }

    const workoutExercises: WorkoutExercise[] = []
    for (const item of result) {
      const workoutExercise = normalizeWorkoutExercise(item)
      if (!workoutExercise) {
        throw new Error('The API returned an invalid workout exercise list.')
      }
      workoutExercises.push(workoutExercise)
    }
    return workoutExercises
  }

  async function getWorkoutMembers(workoutId: string): Promise<WorkoutMember[]> {
    const result = await request(`/workouts/${encodeURIComponent(workoutId)}/users`)
    if (
      !Array.isArray(result)
      || !result.every(item => (
        isRecord(item)
        && typeof item.user_id === 'string'
        && typeof item.name === 'string'
        && typeof item.owner === 'boolean'
      ))
    ) {
      throw new Error('The API returned an invalid workout member list.')
    }
    return result as WorkoutMember[]
  }

  const EXERCISES_CACHE_PREFIX = 'fit-exercises-cache'

  // Custom exercises are private to their creator, so the cache is scoped per user.
  function exercisesCacheKey(): string | null {
    const userId = auth.user.value?.id
    return userId ? `${EXERCISES_CACHE_PREFIX}:${userId}` : null
  }

  function removeLegacyExercisesCache() {
    try {
      window.localStorage.removeItem(EXERCISES_CACHE_PREFIX)
    } catch {
      // Ignore unavailable storage.
    }
  }

  function readExercisesCache(): Exercise[] | null {
    if (!import.meta.client) return null
    removeLegacyExercisesCache()
    const key = exercisesCacheKey()
    if (!key) return null
    try {
      const raw = window.localStorage.getItem(key)
      if (!raw) return null
      const parsed = JSON.parse(raw) as unknown
      if (!Array.isArray(parsed)) return null
      const cached: Exercise[] = []
      for (const item of parsed) {
        const exercise = normalizeExercise(item)
        if (!exercise) return null
        cached.push(exercise)
      }
      return cached
    } catch {
      return null
    }
  }

  function writeExercisesCache(exercises: Exercise[]) {
    if (!import.meta.client) return
    removeLegacyExercisesCache()
    const key = exercisesCacheKey()
    if (!key) return
    try {
      window.localStorage.setItem(key, JSON.stringify(exercises))
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }
  }

  async function searchExercises(
    query = '',
    limit = 100,
    offset = 0
  ): Promise<Exercise[]> {
    let exercises: Exercise[] = []
    try {
      const result = await request('/exercises/')
      if (!Array.isArray(result)) {
        throw new Error('The API returned an invalid exercise list.')
      }

      for (const item of result) {
        const exercise = normalizeExercise(item)
        if (!exercise) {
          throw new Error('The API returned an invalid exercise list.')
        }
        exercises.push(exercise)
      }
      writeExercisesCache(exercises)
    } catch (error) {
      if (error instanceof ApiRequestError && error.statusCode === 401) {
        throw error
      }
      const cached = readExercisesCache()
      if (!cached) throw error
      exercises = cached
    }

    const normalizedQuery = query.trim().toLocaleLowerCase()
    return exercises
      .filter(exercise => !normalizedQuery || [
        exercise.name,
        exercise.description,
        exercise.muscle_group,
        exercise.equipment
      ].some(value => value?.toLocaleLowerCase().includes(normalizedQuery)))
      .slice(offset, offset + limit)
  }

  async function createExercise(exercise: Omit<Exercise, 'id'>): Promise<Exercise> {
    try {
      const result = normalizeExercise(await request('/exercises/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(exercise)
      }))
      if (!result) {
        throw new Error('The API returned an invalid exercise.')
      }
      return result
    } catch (error) {
      if (!isOfflineNetworkError(error)) throw error
      const tempId = makeTempId('exercise')
      const payload = {
        name: exercise.name.trim(),
        description: exercise.description ?? null,
        muscle_group: exercise.muscle_group ?? null,
        equipment: exercise.equipment ?? null
      }
      offlineQueue.enqueue({ type: 'create_exercise', tempId, data: payload })
      const synthetic: Exercise = {
        id: tempId,
        ...payload,
        created_by_id: auth.user.value?.id ?? null,
        is_official: false,
        is_flagged: false
      }
      const cached = readExercisesCache() ?? []
      writeExercisesCache([...cached, synthetic])
      return synthetic
    }
  }

  async function createWorkout(name: string): Promise<Workout> {
    try {
      const result = normalizeWorkout(await request('/workouts/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: null,
          public: false
        })
      }))
      if (!result) {
        throw new Error('The API returned an invalid workout.')
      }
      return result
    } catch (error) {
      if (!isOfflineNetworkError(error)) throw error
      const tempId = makeTempId('workout')
      offlineQueue.enqueue({ type: 'create_workout', tempId, name: name.trim() })
      return {
        id: tempId,
        name: name.trim(),
        description: null,
        public: false,
        created_by_id: auth.user.value?.id ?? null,
        is_owner: true,
        is_member: true,
        creator_name: auth.user.value?.name ?? null,
        exercise_names: [],
        is_published: false,
        is_official: false,
        share_enabled: false
      }
    }
  }

  async function updateWorkout(workoutId: string, name: string, description: string | null): Promise<Workout> {
    if (!isTempId(workoutId)) {
      try {
        const result = normalizeWorkout(await request(`/workouts/${encodeURIComponent(workoutId)}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: name.trim(), description })
        }))
        if (!result) {
          throw new Error('The API returned an invalid workout.')
        }
        return result
      } catch (error) {
        if (!isOfflineNetworkError(error)) throw error
      }
    }
    offlineQueue.enqueue({ type: 'update_workout', workoutId, name: name.trim(), description })
    return {
      id: workoutId,
      name: name.trim(),
      description,
      public: false,
      created_by_id: auth.user.value?.id ?? null,
      is_owner: true,
      is_member: true,
      creator_name: auth.user.value?.name ?? null
    }
  }

  async function deleteWorkout(workoutId: string): Promise<void> {
    if (!isTempId(workoutId)) {
      try {
        await request(`/workouts/${encodeURIComponent(workoutId)}`, { method: 'DELETE' })
        return
      } catch (error) {
        if (!isOfflineNetworkError(error)) throw error
      }
    }
    offlineQueue.enqueue({ type: 'delete_workout', workoutId })
  }

  async function addWorkoutExercise(
    workoutId: string,
    exerciseId: string,
    description: string | null
  ): Promise<void> {
    if (!isTempId(workoutId)) {
      try {
        const result = await request(
          `/workouts/${encodeURIComponent(workoutId)}/exercises`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              exercise_id: exerciseId,
              description
            })
          }
        )
        if (
          !Array.isArray(result)
          || !result.every(item => normalizeWorkoutExercise(item) !== null)
        ) {
          throw new Error('The API returned an invalid workout exercise list.')
        }
        return
      } catch (error) {
        if (!isOfflineNetworkError(error)) throw error
      }
    }
    offlineQueue.enqueue({ type: 'add_workout_exercise', workoutId, exerciseId, description })
  }

  async function deleteWorkoutExercise(workoutId: string, exerciseId: string): Promise<void> {
    if (!isTempId(workoutId)) {
      try {
        await request(
          `/workouts/${encodeURIComponent(workoutId)}/exercises/${encodeURIComponent(exerciseId)}`,
          { method: 'DELETE' }
        )
        return
      } catch (error) {
        if (!isOfflineNetworkError(error)) throw error
      }
    }
    offlineQueue.enqueue({ type: 'delete_workout_exercise', workoutId, exerciseId })
  }

  async function getWorkoutSessions(): Promise<WorkoutSession[]> {
    const result = await request('/workout-sessions/')
    if (!Array.isArray(result) || !result.every(isWorkoutSession)) {
      throw new Error('The API returned an invalid workout session list.')
    }
    return result
  }

  async function getWorkoutSession(sessionId: string): Promise<WorkoutSession> {
    const result = await request(`/workout-sessions/${encodeURIComponent(sessionId)}`)
    if (!isWorkoutSession(result)) {
      throw new Error('The API returned an invalid workout session.')
    }
    return result
  }

  async function createWorkoutSession(
    workoutId: string,
    date: string
  ): Promise<WorkoutSession> {
    if (!isTempId(workoutId)) {
      try {
        const result = await request('/workout-sessions/', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ workout_id: workoutId, date })
        })
        if (!isWorkoutSession(result)) {
          throw new Error('The API returned an invalid workout session.')
        }
        return result
      } catch (error) {
        if (!isOfflineNetworkError(error)) throw error
      }
    }
    const tempId = makeTempId('session')
    offlineQueue.enqueue({ type: 'create_session', tempId, workoutId, date })
    return {
      id: tempId,
      user_workout_id: tempId,
      workout_id: workoutId,
      workout_name: 'Offline workout',
      date,
      ended_at: null,
      logs: []
    }
  }

  async function addWorkoutSessionLog(
    sessionId: string,
    data: WorkoutSessionLogInput
  ): Promise<WorkoutSessionLog> {
    if (!isTempId(sessionId)) {
      try {
        const result = await request(
          `/workout-sessions/${encodeURIComponent(sessionId)}/logs`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(data)
          }
        )
        if (!isWorkoutSessionLog(result)) {
          throw new Error('The API returned an invalid workout session log.')
        }
        return result
      } catch (error) {
        if (!isOfflineNetworkError(error)) throw error
      }
    }
    const tempId = makeTempId('log')
    const cachedExercises = readExercisesCache()
    const match = cachedExercises?.find(item => item.id === data.exercise_id)
    offlineQueue.enqueue({ type: 'add_session_log', tempId, sessionId, data })
    return {
      id: tempId,
      workout_session_id: sessionId,
      exercise_id: data.exercise_id,
      exercise_name: match?.name ?? 'Exercise',
      weight: data.weight,
      reps: data.reps,
      exhaustion_level: data.exhaustion_level,
      timestamp: new Date().toISOString()
    }
  }

  async function updateWorkoutSessionLog(
    sessionId: string,
    logId: string,
    data: WorkoutSessionLogInput
  ): Promise<WorkoutSessionLog> {
    if (!isTempId(sessionId) && !isTempId(logId)) {
      try {
        const result = await request(
          `/workout-sessions/${encodeURIComponent(sessionId)}/logs/${encodeURIComponent(logId)}`,
          {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              weight: data.weight,
              reps: data.reps,
              exhaustion_level: data.exhaustion_level
            })
          }
        )
        if (!isWorkoutSessionLog(result)) {
          throw new Error('The API returned an invalid updated workout session log.')
        }
        return result
      } catch (error) {
        if (!isOfflineNetworkError(error)) throw error
      }
    }
    const cachedExercises = readExercisesCache()
    const match = cachedExercises?.find(item => item.id === data.exercise_id)
    offlineQueue.enqueue({ type: 'update_session_log', sessionId, logId, data })
    return {
      id: logId,
      workout_session_id: sessionId,
      exercise_id: data.exercise_id,
      exercise_name: match?.name ?? 'Exercise',
      weight: data.weight,
      reps: data.reps,
      exhaustion_level: data.exhaustion_level,
      timestamp: new Date().toISOString()
    }
  }

  async function deleteWorkoutSessionLog(sessionId: string, logId: string): Promise<void> {
    if (!isTempId(sessionId) && !isTempId(logId)) {
      try {
        await request(
          `/workout-sessions/${encodeURIComponent(sessionId)}/logs/${encodeURIComponent(logId)}`,
          { method: 'DELETE' }
        )
        return
      } catch (error) {
        if (!isOfflineNetworkError(error)) throw error
      }
    }
    offlineQueue.enqueue({ type: 'delete_session_log', sessionId, logId })
  }

  async function deleteWorkoutSession(sessionId: string): Promise<void> {
    if (!isTempId(sessionId)) {
      try {
        await request(`/workout-sessions/${encodeURIComponent(sessionId)}`, {
          method: 'DELETE'
        })
        return
      } catch (error) {
        if (!isOfflineNetworkError(error)) throw error
      }
    }
    offlineQueue.enqueue({ type: 'delete_session', sessionId })
  }

  async function endWorkoutSession(sessionId: string): Promise<WorkoutSession> {
    if (!isTempId(sessionId)) {
      try {
        const result = await request(
          `/workout-sessions/${encodeURIComponent(sessionId)}/end`,
          { method: 'POST' }
        )
        if (!isWorkoutSession(result)) {
          throw new Error('The API returned an invalid completed workout session.')
        }
        return result
      } catch (error) {
        if (!isOfflineNetworkError(error)) throw error
      }
    }
    offlineQueue.enqueue({ type: 'end_session', sessionId })
    return {
      id: sessionId,
      user_workout_id: sessionId,
      workout_id: sessionId,
      workout_name: 'Offline workout',
      date: new Date().toISOString(),
      ended_at: new Date().toISOString(),
      logs: []
    }
  }

  async function importWorkoutById(workoutId: string): Promise<Workout> {
    const result = normalizeWorkout(await request(
      `/workouts/${encodeURIComponent(workoutId)}/import`,
      { method: 'POST' }
    ))
    if (!result) {
      throw new Error('The API returned an invalid workout.')
    }
    return result
  }

  async function getWorkoutShareStatus(workoutId: string): Promise<WorkoutShareStatus> {
    const result = normalizeWorkoutShareStatus(
      await request(`/workouts/${encodeURIComponent(workoutId)}/share-code`)
    )
    if (!result) {
      throw new Error('The API returned an invalid workout sharing status.')
    }
    return result
  }

  async function setWorkoutShareStatus(
    workoutId: string,
    enabled: boolean
  ): Promise<WorkoutShareStatus> {
    const result = normalizeWorkoutShareStatus(
      await request(`/workouts/${encodeURIComponent(workoutId)}/share-code`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ enabled })
      })
    )
    if (!result) {
      throw new Error('The API returned an invalid workout sharing status.')
    }
    return result
  }

  async function importWorkoutCode(shareCode: string): Promise<Workout> {
    const workout = normalizeWorkout(await request('/workouts/import', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ share_code: shareCode })
    }))
    if (!workout) {
      throw new Error('The API returned an invalid imported workout.')
    }
    return workout
  }

  async function reportContent(contentType: 'exercise' | 'workout' | 'user', contentId: string, reason: string): Promise<void> {
    await request('/social/report', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content_type: contentType, content_id: contentId, reason })
    })
  }

  async function setExerciseAvailability(exerciseId: string, isAvailable: boolean): Promise<void> {
    await request(`/social/exercises/${encodeURIComponent(exerciseId)}/availability`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ is_available: isAvailable })
    })
  }

  async function getAdminReports(): Promise<AdminReport[]> {
    const result = await request('/social/admin/reports')
    if (!Array.isArray(result)) {
      throw new Error('The API returned invalid moderation reports.')
    }

    return result.map((item) => {
      if (
        !isRecord(item)
        || typeof item.id !== 'string'
        || typeof item.reporter_id !== 'string'
        || typeof item.reporter_name !== 'string'
        || typeof item.content_type !== 'string'
        || typeof item.content_id !== 'string'
        || typeof item.content_title !== 'string'
        || typeof item.reason !== 'string'
        || !['new', 'in_review', 'resolved'].includes(String(item.status))
        || typeof item.created_at !== 'string'
        || Number.isNaN(Date.parse(item.created_at))
      ) {
        throw new Error('The API returned an invalid moderation report.')
      }
      return {
        id: item.id,
        reporter_id: item.reporter_id,
        reporter_name: item.reporter_name,
        content_type: item.content_type,
        content_id: item.content_id,
        content_title: item.content_title,
        reason: item.reason,
        status: item.status as AdminReportStatus,
        created_at: item.created_at
      }
    })
  }

  async function setAdminReportStatus(
    reportId: string,
    reportStatus: AdminReportStatus
  ): Promise<void> {
    await request(`/social/admin/reports/${encodeURIComponent(reportId)}/status`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: reportStatus })
    })
  }

  async function getAdminUsers(): Promise<AdminUser[]> {
    const result = await request('/social/admin/users')
    if (!Array.isArray(result)) {
      throw new Error('The API returned an invalid admin user list.')
    }
    return result.map((item) => {
      if (
        !isRecord(item)
        || typeof item.id !== 'string'
        || typeof item.name !== 'string'
        || typeof item.email !== 'string'
        || typeof item.is_admin !== 'boolean'
        || typeof item.is_banned !== 'boolean'
        || (item.ban_reason !== null && typeof item.ban_reason !== 'string')
        || !Number.isInteger(item.report_count)
      ) {
        throw new Error('The API returned an invalid admin user.')
      }
      return {
        id: item.id,
        name: item.name,
        email: item.email,
        is_admin: item.is_admin,
        is_banned: item.is_banned,
        ban_reason: item.ban_reason,
        report_count: Number(item.report_count)
      }
    })
  }

  async function getAdminWorkouts(): Promise<Workout[]> {
    const result = await request('/social/admin/workouts')
    if (!Array.isArray(result)) {
      throw new Error('The API returned an invalid official workout list.')
    }
    return result.map((item) => {
      const workout = normalizeWorkout(item)
      if (!workout) {
        throw new Error('The API returned an invalid official workout.')
      }
      return workout
    })
  }

  async function createAdminWorkout(
    name: string,
    description: string | null,
    exerciseIds: string[]
  ): Promise<Workout> {
    const workout = normalizeWorkout(await request('/social/admin/workouts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        description,
        exercise_ids: exerciseIds
      })
    }))
    if (!workout) {
      throw new Error('The API returned an invalid official workout.')
    }
    return workout
  }

  async function updateAdminWorkout(
    workoutId: string,
    name: string,
    description: string | null,
    exerciseIds: string[]
  ): Promise<Workout> {
    const workout = normalizeWorkout(await request(
      `/social/admin/workouts/${encodeURIComponent(workoutId)}`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description,
          exercise_ids: exerciseIds
        })
      }
    ))
    if (!workout) {
      throw new Error('The API returned an invalid official workout.')
    }
    return workout
  }

  async function getAdminExercises(): Promise<Exercise[]> {
    const result = await request('/social/admin/exercises')
    if (!Array.isArray(result)) {
      throw new Error('The API returned an invalid official exercise list.')
    }
    return result.map((item) => {
      const exercise = normalizeExercise(item)
      if (!exercise) {
        throw new Error('The API returned an invalid official exercise.')
      }
      return exercise
    })
  }

  async function createAdminExercise(
    exercise: Omit<Exercise, 'id' | 'created_by_id' | 'is_official' | 'is_flagged'>
  ): Promise<Exercise> {
    const result = normalizeExercise(await request('/social/admin/exercises', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(exercise)
    }))
    if (!result) {
      throw new Error('The API returned an invalid official exercise.')
    }
    return result
  }

  async function updateAdminExercise(
    exerciseId: string,
    exercise: Omit<Exercise, 'id' | 'created_by_id' | 'is_official' | 'is_flagged'>
  ): Promise<Exercise> {
    const result = normalizeExercise(await request(
      `/social/admin/exercises/${encodeURIComponent(exerciseId)}`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(exercise)
      }
    ))
    if (!result) {
      throw new Error('The API returned an invalid official exercise.')
    }
    return result
  }

  async function promoteExercise(exerciseId: string): Promise<void> {
    await request(`/social/admin/exercises/${encodeURIComponent(exerciseId)}/official`, { method: 'POST' })
  }

  async function promoteWorkout(workoutId: string): Promise<void> {
    await request(`/social/admin/workouts/${encodeURIComponent(workoutId)}/official`, { method: 'POST' })
  }

  async function deleteAdminWorkout(workoutId: string): Promise<void> {
    await request(`/social/admin/workouts/${encodeURIComponent(workoutId)}`, { method: 'DELETE' })
  }

  async function deleteAdminExercise(exerciseId: string): Promise<void> {
    await request(`/social/admin/exercises/${encodeURIComponent(exerciseId)}`, { method: 'DELETE' })
  }

  async function banUser(userId: string, banned: boolean, reason?: string): Promise<void> {
    await request(`/social/admin/users/${encodeURIComponent(userId)}/ban`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ banned, reason })
    })
  }

  async function getPublishedWorkouts(): Promise<Workout[]> {
    const result = await request('/workouts/published')
    if (!Array.isArray(result)) {
      throw new Error('The API returned an invalid published workout list.')
    }
    const workouts: Workout[] = []
    for (const item of result) {
      const workout = normalizeWorkout(item)
      if (!workout) {
        throw new Error('The API returned an invalid published workout list.')
      }
      workouts.push(workout)
    }
    return workouts
  }

  async function followUser(userId: string): Promise<void> {
    await request(`/social/follow/${encodeURIComponent(userId)}`, { method: 'POST' })
  }

  async function unfollowUser(userId: string): Promise<void> {
    await request(`/social/follow/${encodeURIComponent(userId)}`, { method: 'DELETE' })
  }

  async function rateWorkout(workoutId: string, rating: number): Promise<void> {
    await request(`/social/workouts/${encodeURIComponent(workoutId)}/rate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rating })
    })
  }

  async function getUsers(): Promise<Array<{ id: string, name: string }>> {
    const result = await request('/users/')
    if (!Array.isArray(result)) {
      throw new Error('The API returned an invalid user list.')
    }
    return result
      .filter(item => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string')
      .map(item => ({
        id: String(item.id),
        name: String(item.name)
      }))
  }

  async function getUserProfile(userId: string): Promise<UserProfile> {
    const result = await request(`/users/${encodeURIComponent(userId)}/profile`)
    if (
      !isRecord(result)
      || typeof result.id !== 'string'
      || typeof result.name !== 'string'
      || !Array.isArray(result.published_workouts)
      || !Array.isArray(result.ratings)
    ) {
      throw new Error('The API returned an invalid user profile.')
    }

    const publishedWorkouts: Workout[] = []
    for (const item of result.published_workouts) {
      const workout = normalizeWorkout(item)
      if (!workout) {
        throw new Error('The API returned an invalid user profile.')
      }
      publishedWorkouts.push(workout)
    }

    const ratings: UserProfileRating[] = []
    for (const item of result.ratings) {
      if (
        !isRecord(item)
        || typeof item.workout_id !== 'string'
        || typeof item.workout_name !== 'string'
        || !Number.isInteger(item.rating)
        || item.rating < 1
        || item.rating > 5
        || (item.creator_name !== null && typeof item.creator_name !== 'string')
      ) {
        throw new Error('The API returned an invalid user profile.')
      }
      ratings.push({
        workout_id: item.workout_id,
        workout_name: item.workout_name,
        rating: item.rating,
        creator_name: item.creator_name
      })
    }

    return {
      id: result.id,
      name: result.name,
      published_workouts: publishedWorkouts,
      ratings
    }
  }

  return {
    getWorkouts,
    getWorkout,
    getWorkoutExercises,
    getWorkoutMembers,
    searchExercises,
    createExercise,
    createWorkout,
    updateWorkout,
    deleteWorkout,
    addWorkoutExercise,
    deleteWorkoutExercise,
    getWorkoutSessions,
    getWorkoutSession,
    createWorkoutSession,
    addWorkoutSessionLog,
    updateWorkoutSessionLog,
    deleteWorkoutSessionLog,
    deleteWorkoutSession,
    endWorkoutSession,
    importWorkoutById,
    getWorkoutShareStatus,
    setWorkoutShareStatus,
    importWorkoutCode,
    reportContent,
    setExerciseAvailability,
    getAdminReports,
    setAdminReportStatus,
    getAdminUsers,
    getAdminWorkouts,
    createAdminWorkout,
    updateAdminWorkout,
    getAdminExercises,
    createAdminExercise,
    updateAdminExercise,
    promoteExercise,
    promoteWorkout,
    deleteAdminWorkout,
    deleteAdminExercise,
    banUser,
    getPublishedWorkouts,
    followUser,
    unfollowUser,
    rateWorkout,
    getUsers,
    getUserProfile
  }
}
