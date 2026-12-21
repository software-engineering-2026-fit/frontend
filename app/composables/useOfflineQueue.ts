import { ApiRequestError, messageFrom, useAuth } from './useAuth'
import type { WorkoutSessionLogInput } from './useWorkoutApi'

const QUEUE_STORAGE_PREFIX = 'fit-offline-queue'
const TEMP_ID_PREFIX = 'local-'

export type OfflineOperation =
  | {
    id: string
    type: 'create_exercise'
    tempId: string
    data: {
      name: string
      description: string | null
      muscle_group: string | null
      equipment: string | null
    }
  }
  | { id: string, type: 'create_workout', tempId: string, name: string }
  | { id: string, type: 'update_workout', workoutId: string, name: string, description: string | null }
  | { id: string, type: 'delete_workout', workoutId: string }
  | { id: string, type: 'add_workout_exercise', workoutId: string, exerciseId: string, description: string | null }
  | { id: string, type: 'delete_workout_exercise', workoutId: string, exerciseId: string }
  | { id: string, type: 'create_session', tempId: string, workoutId: string, date: string }
  | { id: string, type: 'add_session_log', tempId: string, sessionId: string, data: WorkoutSessionLogInput }
  | { id: string, type: 'update_session_log', sessionId: string, logId: string, data: WorkoutSessionLogInput }
  | { id: string, type: 'delete_session_log', sessionId: string, logId: string }
  | { id: string, type: 'end_session', sessionId: string }
  | { id: string, type: 'delete_session', sessionId: string }

interface StoredQueueState {
  ops: OfflineOperation[]
  idMap: Record<string, string>
}

export function isTempId(id: string): boolean {
  return id.startsWith(TEMP_ID_PREFIX)
}

export function makeTempId(kind: 'exercise' | 'workout' | 'session' | 'log'): string {
  const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return `${TEMP_ID_PREFIX}${kind}-${random}`
}

export function isOfflineNetworkError(error: unknown): boolean {
  if (!import.meta.client) {
    return false
  }
  if (!navigator.onLine) {
    return true
  }
  return !(error instanceof ApiRequestError)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function opId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function useOfflineQueue() {
  const auth = useAuth()
  const pendingOps = useState<OfflineOperation[]>('offline-queue-ops', () => [])
  const idMap = useState<Record<string, string>>('offline-queue-id-map', () => ({}))
  const isSyncing = useState<boolean>('offline-queue-syncing', () => false)
  const syncError = useState<string | null>('offline-queue-error', () => null)
  const lastSyncedCount = useState<number>('offline-queue-last-synced', () => 0)
  const loadedForUser = useState<string | null>('offline-queue-loaded-user', () => null)

  const pendingCount = computed(() => pendingOps.value.length)

  function storageKey(): string | null {
    const userId = auth.user.value?.id
    return userId ? `${QUEUE_STORAGE_PREFIX}:${userId}` : null
  }

  function persistState() {
    if (!import.meta.client) return
    const key = storageKey()
    if (!key) return
    try {
      if (pendingOps.value.length === 0) {
        window.localStorage.removeItem(key)
      } else {
        const payload: StoredQueueState = {
          ops: pendingOps.value,
          idMap: idMap.value
        }
        window.localStorage.setItem(key, JSON.stringify(payload))
      }
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }
  }

  function loadQueue(force = false) {
    if (!import.meta.client) return
    const userId = auth.user.value?.id ?? null
    if (!userId) {
      pendingOps.value = []
      idMap.value = {}
      loadedForUser.value = null
      return
    }
    if (!force && loadedForUser.value === userId) {
      return
    }
    const key = `${QUEUE_STORAGE_PREFIX}:${userId}`
    try {
      const raw = window.localStorage.getItem(key)
      if (!raw) {
        pendingOps.value = []
        idMap.value = {}
      } else {
        const parsed = JSON.parse(raw) as unknown
        if (isRecord(parsed) && Array.isArray(parsed.ops)) {
          pendingOps.value = parsed.ops as OfflineOperation[]
          idMap.value = isRecord(parsed.idMap)
            ? Object.fromEntries(
              Object.entries(parsed.idMap).filter(
                (entry): entry is [string, string] => typeof entry[1] === 'string'
              )
            )
            : {}
        } else {
          pendingOps.value = []
          idMap.value = {}
        }
      }
    } catch {
      pendingOps.value = []
      idMap.value = {}
    }
    loadedForUser.value = userId
  }

  function enqueue(op: Omit<OfflineOperation, 'id'>) {
    loadQueue()
    const fullOp = { ...op, id: opId() } as OfflineOperation
    pendingOps.value = [...pendingOps.value, fullOp]
    persistState()
  }

  function resolveId(id: string): string {
    return idMap.value[id] ?? id
  }

  async function replayOp(op: OfflineOperation): Promise<void> {
    switch (op.type) {
      case 'create_exercise': {
        const result = await auth.authorizedRequest('/exercises/', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(op.data)
        })
        if (isRecord(result) && typeof result.id === 'string') {
          idMap.value = { ...idMap.value, [op.tempId]: result.id }
        }
        return
      }
      case 'create_workout': {
        const result = await auth.authorizedRequest('/workouts/', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: op.name.trim(), description: null, public: false })
        })
        if (isRecord(result) && typeof result.id === 'string') {
          idMap.value = { ...idMap.value, [op.tempId]: result.id }
        }
        return
      }
      case 'update_workout': {
        const workoutId = resolveId(op.workoutId)
        await auth.authorizedRequest(`/workouts/${encodeURIComponent(workoutId)}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: op.name.trim(), description: op.description })
        })
        return
      }
      case 'delete_workout': {
        const workoutId = resolveId(op.workoutId)
        if (isTempId(workoutId)) return
        await auth.authorizedRequest(`/workouts/${encodeURIComponent(workoutId)}`, {
          method: 'DELETE'
        })
        return
      }
      case 'add_workout_exercise': {
        const workoutId = resolveId(op.workoutId)
        await auth.authorizedRequest(`/workouts/${encodeURIComponent(workoutId)}/exercises`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            exercise_id: resolveId(op.exerciseId),
            description: op.description
          })
        })
        return
      }
      case 'delete_workout_exercise': {
        const workoutId = resolveId(op.workoutId)
        await auth.authorizedRequest(
          `/workouts/${encodeURIComponent(workoutId)}/exercises/${encodeURIComponent(resolveId(op.exerciseId))}`,
          { method: 'DELETE' }
        )
        return
      }
      case 'create_session': {
        const workoutId = resolveId(op.workoutId)
        const result = await auth.authorizedRequest('/workout-sessions/', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ workout_id: workoutId, date: op.date })
        })
        if (isRecord(result) && typeof result.id === 'string') {
          idMap.value = { ...idMap.value, [op.tempId]: result.id }
        }
        return
      }
      case 'add_session_log': {
        const sessionId = resolveId(op.sessionId)
        const result = await auth.authorizedRequest(
          `/workout-sessions/${encodeURIComponent(sessionId)}/logs`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...op.data,
              exercise_id: resolveId(op.data.exercise_id)
            })
          }
        )
        if (isRecord(result) && typeof result.id === 'string') {
          idMap.value = { ...idMap.value, [op.tempId]: result.id }
        }
        return
      }
      case 'update_session_log': {
        const sessionId = resolveId(op.sessionId)
        const logId = resolveId(op.logId)
        if (isTempId(sessionId) || isTempId(logId)) return
        await auth.authorizedRequest(
          `/workout-sessions/${encodeURIComponent(sessionId)}/logs/${encodeURIComponent(logId)}`,
          {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              weight: op.data.weight,
              reps: op.data.reps,
              exhaustion_level: op.data.exhaustion_level
            })
          }
        )
        return
      }
      case 'delete_session_log': {
        const sessionId = resolveId(op.sessionId)
        const logId = resolveId(op.logId)
        if (isTempId(sessionId) || isTempId(logId)) return
        await auth.authorizedRequest(
          `/workout-sessions/${encodeURIComponent(sessionId)}/logs/${encodeURIComponent(logId)}`,
          { method: 'DELETE' }
        )
        return
      }
      case 'end_session': {
        const sessionId = resolveId(op.sessionId)
        if (isTempId(sessionId)) return
        await auth.authorizedRequest(
          `/workout-sessions/${encodeURIComponent(sessionId)}/end`,
          { method: 'POST' }
        )
        return
      }
      case 'delete_session': {
        const sessionId = resolveId(op.sessionId)
        if (isTempId(sessionId)) return
        await auth.authorizedRequest(
          `/workout-sessions/${encodeURIComponent(sessionId)}`,
          { method: 'DELETE' }
        )
        return
      }
    }
  }

  async function syncPending(): Promise<number> {
    if (!import.meta.client || isSyncing.value || !auth.user.value) {
      return 0
    }
    loadQueue()
    if (pendingOps.value.length === 0 || !navigator.onLine) {
      return 0
    }

    isSyncing.value = true
    syncError.value = null
    let synced = 0

    try {
      while (pendingOps.value.length > 0) {
        const current = pendingOps.value[0]
        if (!current) break

        try {
          await replayOp(current)
          pendingOps.value = pendingOps.value.slice(1)
          synced += 1
          if (pendingOps.value.length === 0) {
            idMap.value = {}
          }
          persistState()
        } catch (error) {
          if (isOfflineNetworkError(error)) {
            break
          }
          if (error instanceof ApiRequestError && error.statusCode === 401) {
            break
          }
          syncError.value = messageFrom(error)
          break
        }
      }
    } finally {
      isSyncing.value = false
      if (synced > 0) {
        lastSyncedCount.value = synced
      }
    }

    return synced
  }

  function discardNextFailed() {
    if (pendingOps.value.length === 0) return
    pendingOps.value = pendingOps.value.slice(1)
    syncError.value = null
    if (pendingOps.value.length === 0) {
      idMap.value = {}
    }
    persistState()
  }

  return {
    pendingOps,
    pendingCount,
    isSyncing,
    syncError,
    lastSyncedCount,
    loadQueue,
    enqueue,
    syncPending,
    discardNextFailed
  }
}
