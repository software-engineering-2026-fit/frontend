<script setup lang="ts">
import type { WorkoutLog } from '../composables/useWorkouts'

type TimeRange = '30d' | '90d' | '6m' | '1y' | 'all'
type ProgressionMetric = 'maxWeight' | 'totalVolume' | 'est1rm' | 'avgEffort'
type SortColumn = 'date' | 'workout' | 'weight' | 'reps' | 'volume' | 'effort'
type SortDirection = 'asc' | 'desc'

interface SetRecord {
  key: string
  sessionId: string
  workoutId: string | null
  workoutName: string
  isDeletedWorkout: boolean
  date: string
  exerciseId: string
  exerciseName: string
  weight: number | null
  reps: number | null
  volume: number | null
  effort: number | null
  est1rm: number | null
}

interface SessionPoint {
  sessionId: string
  workoutId: string | null
  workoutName: string
  isDeletedWorkout: boolean
  date: string
  value: number
  sets: SetRecord[]
  totalSets: number
  totalReps: number
  breakdown: string
}

interface WeeklyBucket {
  key: string
  label: string
  shortLabel: string
  sessions: number
  volume: number
  startDate: string
}

interface ExerciseSummary {
  id: string
  name: string
  sessionCount: number
  setCount: number
  lastDate: string
}

const workoutData = useWorkouts()
useHead({ title: 'Training data | L.O.G.' })

const timeRanges: { value: TimeRange, label: string, days: number | null }[] = [
  { value: '30d', label: '30d', days: 30 },
  { value: '90d', label: '90d', days: 90 },
  { value: '6m', label: '6m', days: 183 },
  { value: '1y', label: '1y', days: 365 },
  { value: 'all', label: 'All', days: null }
]

const metricOptions: { value: ProgressionMetric, label: string, shortLabel: string, unit: string }[] = [
  { value: 'maxWeight', label: 'Max Weight', shortLabel: 'Max weight', unit: 'kg' },
  { value: 'totalVolume', label: 'Total Volume', shortLabel: 'Volume', unit: 'kg' },
  { value: 'est1rm', label: 'Est. 1RM', shortLabel: 'Est. 1RM', unit: 'kg' },
  { value: 'avgEffort', label: 'Avg Effort', shortLabel: 'Effort', unit: '/5' }
]

const selectedRange = ref<TimeRange>('all')
const selectedMetric = ref<ProgressionMetric>('maxWeight')
const selectedExerciseId = ref<string>('')
const historySearch = ref('')
const sortColumn = ref<SortColumn>('date')
const sortDirection = ref<SortDirection>('desc')
const activePointIndex = ref<number | null>(null)
const activeWeekIndex = ref<number | null>(null)
const exportNotice = ref<string | null>(null)

let exportNoticeTimer: ReturnType<typeof setTimeout> | null = null

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number)
  return new Date(y || 1970, (m || 1) - 1, d || 1)
}

function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function estimateOneRepMax(weight: number | null, reps: number | null): number | null {
  if (weight === null || reps === null || weight <= 0 || reps <= 0) return null
  if (reps === 1) return weight
  return weight * (1 + reps / 30)
}

function setVolume(weight: number | null, reps: number | null): number | null {
  if (weight === null || reps === null || weight < 0 || reps < 0) return null
  return weight * reps
}

function formatNumber(value: number, maxDecimals = 1): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: maxDecimals
  }).format(value)
}

function formatWeight(value: number | null): string {
  if (value === null) return '—'
  return `${formatNumber(value, value % 1 === 0 ? 0 : 1)} kg`
}

function formatVolumeCompact(value: number): string {
  if (value >= 1_000_000) return `${formatNumber(value / 1_000_000, 2)}M kg`
  if (value >= 10_000) return `${formatNumber(value / 1000, 1)}k kg`
  return `${formatNumber(value, 0)} kg`
}

function formatShortDate(dateStr: string): string {
  const date = parseLocalDate(dateStr)
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short'
  }).format(date)
}

function formatFullDate(dateStr: string): string {
  const date = parseLocalDate(dateStr)
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(date)
}

function formatMetricValue(value: number, metric: ProgressionMetric): string {
  if (metric === 'avgEffort') return `${formatNumber(value, 1)} / 5`
  if (metric === 'totalVolume') return `${formatNumber(value, 0)} kg`
  return `${formatNumber(value, value % 1 === 0 ? 0 : 1)} kg`
}

function rangeCutoffDate(range: TimeRange): string | null {
  const config = timeRanges.find(item => item.value === range)
  if (!config || config.days === null) return null
  const cutoff = new Date()
  cutoff.setHours(0, 0, 0, 0)
  cutoff.setDate(cutoff.getDate() - config.days)
  return toIsoDate(cutoff)
}

const allLogs = computed<WorkoutLog[]>(() => {
  return [...workoutData.workoutLogs.value].sort((a, b) => a.date.localeCompare(b.date))
})

const filteredLogs = computed<WorkoutLog[]>(() => {
  const cutoff = rangeCutoffDate(selectedRange.value)
  if (!cutoff) return allLogs.value
  return allLogs.value.filter(log => log.date.slice(0, 10) >= cutoff)
})

const exerciseSummaries = computed<ExerciseSummary[]>(() => {
  const byId = new Map<string, { name: string, sessions: Set<string>, sets: number, lastDate: string }>()
  for (const log of allLogs.value) {
    for (const entry of log.exercises) {
      const existing = byId.get(entry.exerciseId)
      if (existing) {
        existing.sessions.add(log.id)
        existing.sets += 1
        if (log.date > existing.lastDate) existing.lastDate = log.date
        if (entry.exerciseName) existing.name = entry.exerciseName
      } else {
        byId.set(entry.exerciseId, {
          name: entry.exerciseName || 'Exercise',
          sessions: new Set([log.id]),
          sets: 1,
          lastDate: log.date
        })
      }
    }
  }
  return Array.from(byId.entries())
    .map(([id, data]) => ({
      id,
      name: data.name,
      sessionCount: data.sessions.size,
      setCount: data.sets,
      lastDate: data.lastDate
    }))
    .sort((a, b) => b.sessionCount - a.sessionCount || b.setCount - a.setCount || a.name.localeCompare(b.name))
})

const topExercises = computed(() => exerciseSummaries.value.slice(0, 8))

const selectedExercise = computed(() =>
  exerciseSummaries.value.find(item => item.id === selectedExerciseId.value) ?? null
)

watch(exerciseSummaries, (list) => {
  if (list.length === 0) {
    selectedExerciseId.value = ''
    return
  }
  if (!selectedExerciseId.value || !list.some(item => item.id === selectedExerciseId.value)) {
    selectedExerciseId.value = list[0]!.id
  }
}, { immediate: true })

watch([selectedExerciseId, selectedRange, selectedMetric], () => {
  activePointIndex.value = null
})

watch(selectedRange, () => {
  activeWeekIndex.value = null
})

// Flatten helper
function flattenLogs(logs: WorkoutLog[], exerciseId?: string): SetRecord[] {
  const rows: SetRecord[] = []
  for (const log of logs) {
    const isDeletedWorkout = log.workoutId === null
    const workoutName = log.name || (isDeletedWorkout ? 'Deleted workout' : 'Workout')
    log.exercises.forEach((entry, index) => {
      if (exerciseId && entry.exerciseId !== exerciseId) return
      rows.push({
        key: `${log.id}-${entry.exerciseId}-${index}`,
        sessionId: log.id,
        workoutId: log.workoutId,
        workoutName,
        isDeletedWorkout,
        date: log.date.slice(0, 10),
        exerciseId: entry.exerciseId,
        exerciseName: entry.exerciseName || 'Exercise',
        weight: entry.weight,
        reps: entry.reps,
        volume: setVolume(entry.weight, entry.reps),
        effort: entry.exhaustionLevel,
        est1rm: estimateOneRepMax(entry.weight, entry.reps)
      })
    })
  }
  return rows
}

// --- Overview stats (in selected time range) ---
const overviewStats = computed(() => {
  const logs = filteredLogs.value
  let totalSets = 0
  let totalVolume = 0
  let totalReps = 0
  const weekSet = new Set<string>()
  const uniqueExercises = new Set<string>()

  for (const log of logs) {
    const monday = startOfWeek(parseLocalDate(log.date))
    weekSet.add(toIsoDate(monday))
    for (const entry of log.exercises) {
      totalSets += 1
      uniqueExercises.add(entry.exerciseId)
      if (entry.reps !== null && entry.reps > 0) totalReps += entry.reps
      const vol = setVolume(entry.weight, entry.reps)
      if (vol !== null) totalVolume += vol
    }
  }

  const activeWeeks = weekSet.size
  const avgSessionsPerWeek = activeWeeks > 0 ? logs.length / activeWeeks : 0

  return {
    totalSessions: logs.length,
    totalSets,
    totalReps,
    totalVolume,
    uniqueExercises: uniqueExercises.size,
    activeWeeks,
    avgSessionsPerWeek
  }
})

function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const day = (d.getDay() + 6) % 7 // Monday = 0
  d.setDate(d.getDate() - day)
  return d
}

const weeklyBuckets = computed<WeeklyBucket[]>(() => {
  const logs = filteredLogs.value
  if (logs.length === 0) return []

  const weekMap = new Map<string, { sessions: number, volume: number }>()
  for (const log of logs) {
    const key = toIsoDate(startOfWeek(parseLocalDate(log.date)))
    const entry = weekMap.get(key) ?? { sessions: 0, volume: 0 }
    entry.sessions += 1
    for (const ex of log.exercises) {
      const vol = setVolume(ex.weight, ex.reps)
      if (vol !== null) entry.volume += vol
    }
    weekMap.set(key, entry)
  }

  const maxWeeks = selectedRange.value === '30d' ? 6 : 12
  const endMonday = startOfWeek(new Date())
  const buckets: WeeklyBucket[] = []

  // For 'all' or longer ranges with older history, anchor to the latest logged week if today has no recent logs
  const sortedKeys = Array.from(weekMap.keys()).sort()
  const latestKey = sortedKeys[sortedKeys.length - 1]!
  const latestMonday = parseLocalDate(latestKey)
  const anchorMonday = latestMonday > endMonday ? latestMonday : endMonday

  const firstKeyDate = parseLocalDate(sortedKeys[0]!)
  const diffWeeks = Math.round((anchorMonday.getTime() - firstKeyDate.getTime()) / (7 * 86_400_000)) + 1
  const count = Math.min(maxWeeks, Math.max(4, diffWeeks))

  for (let i = count - 1; i >= 0; i -= 1) {
    const weekStart = new Date(anchorMonday.getFullYear(), anchorMonday.getMonth(), anchorMonday.getDate() - i * 7)
    const key = toIsoDate(weekStart)
    const data = weekMap.get(key) ?? { sessions: 0, volume: 0 }
    const shortLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(weekStart)
    buckets.push({
      key,
      label: `Week of ${shortLabel}`,
      shortLabel,
      sessions: data.sessions,
      volume: data.volume,
      startDate: key
    })
  }
  return buckets
})

const maxWeeklySessions = computed(() =>
  Math.max(1, ...weeklyBuckets.value.map(bucket => bucket.sessions))
)

// --- Selected exercise data (all-time for PRs, filtered for chart/table) ---
const selectedExerciseAllSets = computed<SetRecord[]>(() => {
  if (!selectedExerciseId.value) return []
  return flattenLogs(allLogs.value, selectedExerciseId.value)
})

const selectedExerciseRangeSets = computed<SetRecord[]>(() => {
  if (!selectedExerciseId.value) return []
  return flattenLogs(filteredLogs.value, selectedExerciseId.value)
})

const personalRecords = computed(() => {
  const allSets = selectedExerciseAllSets.value
  let bestWeight: number | null = null
  let bestWeightDate: string | null = null
  let bestEst1rm: number | null = null
  let bestEst1rmDate: string | null = null

  const volumeBySession = new Map<string, { volume: number, date: string }>()
  for (const s of allSets) {
    if (s.weight !== null && (bestWeight === null || s.weight > bestWeight)) {
      bestWeight = s.weight
      bestWeightDate = s.date
    }
    if (s.est1rm !== null && (bestEst1rm === null || s.est1rm > bestEst1rm)) {
      bestEst1rm = s.est1rm
      bestEst1rmDate = s.date
    }
    if (s.volume !== null) {
      const current = volumeBySession.get(s.sessionId)
      if (current) {
        current.volume += s.volume
      } else {
        volumeBySession.set(s.sessionId, { volume: s.volume, date: s.date })
      }
    }
  }

  let bestSessionVolume: number | null = null
  let bestSessionVolumeDate: string | null = null
  for (const entry of volumeBySession.values()) {
    if (bestSessionVolume === null || entry.volume > bestSessionVolume) {
      bestSessionVolume = entry.volume
      bestSessionVolumeDate = entry.date
    }
  }

  const rangeSets = selectedExerciseRangeSets.value
  const totalReps = rangeSets.reduce((sum, s) => sum + (s.reps ?? 0), 0)

  return {
    bestWeight,
    bestWeightDate,
    bestEst1rm,
    bestEst1rmDate,
    bestSessionVolume,
    bestSessionVolumeDate,
    totalSets: rangeSets.length,
    totalReps
  }
})

function buildSetBreakdown(sets: SetRecord[]): string {
  const groups = new Map<string, number>()
  for (const s of sets) {
    const label = s.weight !== null && s.reps !== null
      ? `${s.reps}×${formatNumber(s.weight, s.weight % 1 === 0 ? 0 : 1)}kg`
      : s.reps !== null
        ? `${s.reps} reps`
        : s.weight !== null
          ? `${formatNumber(s.weight, s.weight % 1 === 0 ? 0 : 1)}kg`
          : 'logged'
    groups.set(label, (groups.get(label) ?? 0) + 1)
  }
  return Array.from(groups.entries())
    .map(([label, count]) => (count > 1 ? `${count}×(${label})` : label))
    .join(', ')
}

const progressionPoints = computed<SessionPoint[]>(() => {
  if (!selectedExerciseId.value) return []
  const bySession = new Map<string, { log: WorkoutLog, sets: SetRecord[] }>()

  for (const log of filteredLogs.value) {
    const sets = flattenLogs([log], selectedExerciseId.value)
    if (sets.length === 0) continue
    bySession.set(log.id, { log, sets })
  }

  const metric = selectedMetric.value
  const points: SessionPoint[] = []

  for (const { log, sets } of bySession.values()) {
    let value: number | null = null
    if (metric === 'maxWeight') {
      const weights = sets.map(s => s.weight).filter((v): v is number => v !== null)
      value = weights.length ? Math.max(...weights) : null
    } else if (metric === 'totalVolume') {
      const volumes = sets.map(s => s.volume).filter((v): v is number => v !== null)
      value = volumes.length ? volumes.reduce((sum, v) => sum + v, 0) : null
    } else if (metric === 'est1rm') {
      const e1rms = sets.map(s => s.est1rm).filter((v): v is number => v !== null)
      value = e1rms.length ? Math.max(...e1rms) : null
    } else {
      const efforts = sets.map(s => s.effort).filter((v): v is number => v !== null)
      value = efforts.length ? efforts.reduce((sum, v) => sum + v, 0) / efforts.length : null
    }

    if (value === null) continue

    const isDeletedWorkout = log.workoutId === null
    points.push({
      sessionId: log.id,
      workoutId: log.workoutId,
      workoutName: log.name || (isDeletedWorkout ? 'Deleted workout' : 'Workout'),
      isDeletedWorkout,
      date: log.date.slice(0, 10),
      value,
      sets,
      totalSets: sets.length,
      totalReps: sets.reduce((sum, s) => sum + (s.reps ?? 0), 0),
      breakdown: buildSetBreakdown(sets)
    })
  }

  return points.sort((a, b) => a.date.localeCompare(b.date))
})

const rangeDelta = computed(() => {
  const pts = progressionPoints.value
  if (pts.length < 2) return null
  const first = pts[0]!.value
  const last = pts[pts.length - 1]!.value
  const diff = last - first
  const pct = first !== 0 ? (diff / first) * 100 : null
  return { first, last, diff, pct }
})

// --- SVG Line/Area chart geometry ---
const chartWidth = 760
const chartHeight = 290
const chartPad = { top: 20, right: 24, bottom: 40, left: 56 }
const plotWidth = chartWidth - chartPad.left - chartPad.right
const plotHeight = chartHeight - chartPad.top - chartPad.bottom

const chartScale = computed(() => {
  const pts = progressionPoints.value
  if (pts.length === 0) {
    return { min: 0, max: 100, ticks: [0, 25, 50, 75, 100] }
  }

  if (selectedMetric.value === 'avgEffort') {
    return { min: 1, max: 5, ticks: [1, 2, 3, 4, 5] }
  }

  const values = pts.map(p => p.value)
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)

  if (rawMin === rawMax) {
    const pad = Math.max(1, rawMax * 0.15)
    const min = Math.max(0, Math.floor((rawMin - pad) / 5) * 5)
    const max = Math.ceil((rawMax + pad) / 5) * 5
    const step = (max - min) / 4
    return {
      min,
      max,
      ticks: Array.from({ length: 5 }, (_, i) => min + step * i)
    }
  }

  const range = rawMax - rawMin
  const min = Math.max(0, rawMin - range * 0.15)
  const max = rawMax + range * 0.15
  const rawStep = (max - min) / 4
  const magnitude = 10 ** Math.floor(Math.log10(rawStep || 1))
  const niceStep = Math.ceil(rawStep / magnitude) * magnitude
  const niceMin = Math.max(0, Math.floor(min / niceStep) * niceStep)
  const niceMax = Math.ceil(max / niceStep) * niceStep
  const ticks: number[] = []
  for (let v = niceMin; v <= niceMax + niceStep * 0.001; v += niceStep) {
    ticks.push(Math.round(v * 100) / 100)
  }
  return { min: niceMin, max: niceMax, ticks }
})

const chartPoints = computed(() => {
  const pts = progressionPoints.value
  const { min, max } = chartScale.value
  const span = max - min || 1

  return pts.map((point, index) => {
    const x = pts.length === 1
      ? chartPad.left + plotWidth / 2
      : chartPad.left + (index / (pts.length - 1)) * plotWidth
    const y = chartPad.top + plotHeight - ((point.value - min) / span) * plotHeight
    return { ...point, index, x, y }
  })
})

const linePath = computed(() => {
  const pts = chartPoints.value
  if (pts.length < 2) return ''
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
})

const areaPath = computed(() => {
  const pts = chartPoints.value
  if (pts.length < 2) return ''
  const baseY = chartPad.top + plotHeight
  return [
    `M ${pts[0]!.x.toFixed(1)} ${baseY.toFixed(1)}`,
    ...pts.map(p => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`),
    `L ${pts[pts.length - 1]!.x.toFixed(1)} ${baseY.toFixed(1)}`,
    'Z'
  ].join(' ')
})

const yTicks = computed(() => {
  const { min, max, ticks } = chartScale.value
  const span = max - min || 1
  return ticks.map(value => ({
    value,
    y: chartPad.top + plotHeight - ((value - min) / span) * plotHeight,
    label: selectedMetric.value === 'avgEffort'
      ? formatNumber(value, 0)
      : formatNumber(value, value >= 1000 ? 0 : 1)
  }))
})

const xTicks = computed(() => {
  const pts = chartPoints.value
  if (pts.length === 0) return []
  if (pts.length <= 6) {
    return pts.map(p => ({ x: p.x, label: formatShortDate(p.date) }))
  }
  const step = Math.ceil((pts.length - 1) / 5)
  const ticks: { x: number, label: string }[] = []
  for (let i = 0; i < pts.length; i += step) {
    ticks.push({ x: pts[i]!.x, label: formatShortDate(pts[i]!.date) })
  }
  const last = pts[pts.length - 1]!
  if (ticks[ticks.length - 1]?.x !== last.x) {
    ticks.push({ x: last.x, label: formatShortDate(last.date) })
  }
  return ticks
})

const activeChartPoint = computed(() => {
  if (activePointIndex.value === null) return null
  return chartPoints.value[activePointIndex.value] ?? null
})

const activeTooltipStyle = computed(() => {
  const pt = activeChartPoint.value
  if (!pt) return {}
  const leftPct = (pt.x / chartWidth) * 100
  const topPct = (pt.y / chartHeight) * 100
  const translateX = leftPct < 24 ? '0%' : leftPct > 76 ? '-100%' : '-50%'
  const translateY = topPct < 36 ? '16px' : 'calc(-100% - 14px)'
  return {
    left: `${leftPct}%`,
    top: `${topPct}%`,
    transform: `translate(${translateX}, ${translateY})`
  }
})

// --- Detailed set-level history table ---
function toggleSort(column: SortColumn) {
  if (sortColumn.value === column) {
    sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortColumn.value = column
    sortDirection.value = column === 'workout' ? 'asc' : 'desc'
  }
}

const filteredHistoryRows = computed(() => {
  const query = historySearch.value.trim().toLocaleLowerCase()
  const rows = selectedExerciseRangeSets.value.filter((row) => {
    if (!query) return true
    return (
      row.workoutName.toLocaleLowerCase().includes(query)
      || row.date.includes(query)
      || formatFullDate(row.date).toLocaleLowerCase().includes(query)
      || (row.isDeletedWorkout && 'deleted workout'.includes(query))
    )
  })

  const dir = sortDirection.value === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    switch (sortColumn.value) {
      case 'date':
        return a.date.localeCompare(b.date) * dir || a.key.localeCompare(b.key) * dir
      case 'workout':
        return a.workoutName.localeCompare(b.workoutName) * dir
      case 'weight':
        return compareNullableNumber(a.weight, b.weight, dir)
      case 'reps':
        return compareNullableNumber(a.reps, b.reps, dir)
      case 'volume':
        return compareNullableNumber(a.volume, b.volume, dir)
      case 'effort':
        return compareNullableNumber(a.effort, b.effort, dir)
    }
  })
})

function compareNullableNumber(a: number | null, b: number | null, dir: number): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return (a - b) * dir
}

// --- CSV Export ---
function csvEscape(value: string | number | boolean | null): string {
  if (value === null || value === undefined) return ''
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function downloadCsv(filename: string, rows: SetRecord[]) {
  const headers = [
    'date',
    'workout_name',
    'workout_deleted',
    'exercise_name',
    'weight_kg',
    'reps',
    'volume_kg',
    'est_1rm_kg',
    'effort_1_5'
  ]
  const lines = [
    headers.join(','),
    ...rows.map(row => [
      csvEscape(row.date),
      csvEscape(row.workoutName),
      csvEscape(row.isDeletedWorkout),
      csvEscape(row.exerciseName),
      csvEscape(row.weight),
      csvEscape(row.reps),
      csvEscape(row.volume !== null ? Math.round(row.volume * 100) / 100 : null),
      csvEscape(row.est1rm !== null ? Math.round(row.est1rm * 100) / 100 : null),
      csvEscape(row.effort)
    ].join(','))
  ]

  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)

  exportNotice.value = `Exported ${rows.length} ${rows.length === 1 ? 'set' : 'sets'} to ${filename}`
  if (exportNoticeTimer) clearTimeout(exportNoticeTimer)
  exportNoticeTimer = setTimeout(() => {
    exportNotice.value = null
  }, 4000)
}

function exportSelectedExerciseCsv() {
  if (!selectedExercise.value) return
  const slug = selectedExercise.value.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'exercise'
  downloadCsv(`${slug}-logs-${toIsoDate(new Date())}.csv`, selectedExerciseAllSets.value)
}

function exportAllLogsCsv() {
  downloadCsv(`all-workout-logs-${toIsoDate(new Date())}.csv`, flattenLogs(allLogs.value))
}

onMounted(() => {
  void workoutData.loadWorkoutLogs()
})

onBeforeUnmount(() => {
  if (exportNoticeTimer) clearTimeout(exportNoticeTimer)
})
</script>

<template>
  <main class="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
    <!-- Page header -->
    <header class="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50 sm:text-4xl">Training data</h1>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Track how your strength, volume, and effort evolve across sessions.
        </p>
      </div>

      <div v-if="allLogs.length > 0" class="flex flex-wrap items-center gap-2">
        <button
          v-if="selectedExercise"
          class="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition hover:bg-slate-50 dark:hover:bg-slate-700"
          type="button"
          @click="exportSelectedExerciseCsv"
        >
          <svg class="size-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M3.5 14v1.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V14" />
          </svg>
          Export exercise CSV
        </button>
        <button
          class="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition hover:bg-slate-50 dark:hover:bg-slate-700"
          type="button"
          @click="exportAllLogsCsv"
        >
          <svg class="size-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M3.5 14v1.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V14" />
          </svg>
          Export all CSV
        </button>
      </div>
    </header>

    <div
      v-if="exportNotice"
      class="mb-4 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:text-emerald-200"
      role="status"
    >
      {{ exportNotice }}
    </div>

    <div
      v-if="workoutData.errorMessage.value"
      class="mb-4 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-sm font-medium text-amber-900 dark:text-amber-200"
      role="status"
    >
      {{ workoutData.errorMessage.value }}
    </div>

    <!-- Loading state -->
    <div
      v-if="workoutData.isLoadingLogs.value && allLogs.length === 0"
      class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400"
    >
      Loading training logs…
    </div>

    <!-- Empty state -->
    <section
      v-else-if="allLogs.length === 0"
      class="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-10 text-center"
    >
      <div class="mx-auto mb-3 grid size-12 place-items-center rounded-xl bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300">
        <svg class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 19h16M7 16V9m5 7V5m5 11v-4" />
        </svg>
      </div>
      <h2 class="text-lg font-semibold text-slate-950 dark:text-slate-50">No training data yet</h2>
      <p class="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
        Complete and log your first workout session to unlock weight progression charts, personal records, and volume analytics.
      </p>
      <NuxtLink
        class="mt-5 inline-flex min-h-10 items-center justify-center rounded-xl bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800"
        to="/workouts"
      >
        Go to workouts
      </NuxtLink>
    </section>

    <!-- Main dashboard content -->
    <div v-else class="space-y-8">
      <!-- Time range filter bar -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div
          class="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-1"
          role="group"
          aria-label="Time range filter"
        >
          <button
            v-for="range in timeRanges"
            :key="range.value"
            class="min-w-11 rounded-lg px-3 py-1.5 text-xs font-semibold transition"
            :class="selectedRange === range.value
              ? 'bg-violet-700 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/60 hover:text-slate-950 dark:hover:text-slate-50'"
            type="button"
            :aria-pressed="selectedRange === range.value"
            @click="selectedRange = range.value"
          >
            {{ range.label }}
          </button>
        </div>
        <p class="text-xs font-medium text-slate-500 dark:text-slate-400">
          Showing {{ overviewStats.totalSessions }} {{ overviewStats.totalSessions === 1 ? 'session' : 'sessions' }}
          <span v-if="selectedRange !== 'all'">in the last {{ timeRanges.find(r => r.value === selectedRange)?.label }}</span>
          <span v-else>all-time</span>
        </p>
      </div>

      <!-- Overall training overview -->
      <section aria-labelledby="overview-heading" class="space-y-4">
        <h2 id="overview-heading" class="text-lg font-bold tracking-tight text-slate-950 dark:text-slate-50">
          Training overview
        </h2>

        <div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Sessions</p>
            <p class="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {{ formatNumber(overviewStats.totalSessions, 0) }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {{ formatNumber(overviewStats.avgSessionsPerWeek, 1) }} / active week
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Total volume</p>
            <p class="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {{ formatVolumeCompact(overviewStats.totalVolume) }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
              weight × reps lifted
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Sets logged</p>
            <p class="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {{ formatNumber(overviewStats.totalSets, 0) }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {{ formatNumber(overviewStats.totalReps, 0) }} total reps
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Exercises trained</p>
            <p class="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {{ formatNumber(overviewStats.uniqueExercises, 0) }}
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {{ overviewStats.activeWeeks }} active {{ overviewStats.activeWeeks === 1 ? 'week' : 'weeks' }}
            </p>
          </div>
        </div>

        <div class="grid gap-4 lg:grid-cols-3">
          <!-- Weekly sessions bar chart -->
          <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 lg:col-span-2">
            <div class="mb-3 flex items-center justify-between gap-2">
              <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Weekly sessions</h3>
              <span
                v-if="activeWeekIndex !== null && weeklyBuckets[activeWeekIndex]"
                class="text-xs font-medium text-violet-700 dark:text-violet-300"
              >
                {{ weeklyBuckets[activeWeekIndex]!.label }}:
                {{ weeklyBuckets[activeWeekIndex]!.sessions }} {{ weeklyBuckets[activeWeekIndex]!.sessions === 1 ? 'session' : 'sessions' }}
                ({{ formatVolumeCompact(weeklyBuckets[activeWeekIndex]!.volume) }})
              </span>
              <span v-else class="text-xs text-slate-500 dark:text-slate-400">
                Hover a bar for details
              </span>
            </div>

            <div v-if="weeklyBuckets.length === 0" class="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No sessions recorded in this time range.
            </div>
            <div v-else class="w-full overflow-x-auto">
              <svg
                class="h-44 w-full min-w-[320px]"
                viewBox="0 0 600 170"
                role="img"
                aria-label="Weekly workout sessions bar chart"
              >
                <line x1="24" y1="138" x2="588" y2="138" class="stroke-slate-200 dark:stroke-slate-700" stroke-width="1" />
                <line x1="24" y1="78" x2="588" y2="78" class="stroke-slate-100 dark:stroke-slate-800" stroke-width="1" stroke-dasharray="4 4" />
                <line x1="24" y1="18" x2="588" y2="18" class="stroke-slate-100 dark:stroke-slate-800" stroke-width="1" stroke-dasharray="4 4" />

                <text x="16" y="142" text-anchor="end" class="fill-slate-400 dark:fill-slate-500 text-[10px]">0</text>
                <text x="16" y="22" text-anchor="end" class="fill-slate-400 dark:fill-slate-500 text-[10px]">{{ maxWeeklySessions }}</text>

                <g
                  v-for="(bucket, idx) in weeklyBuckets"
                  :key="bucket.key"
                  class="cursor-pointer outline-none"
                  tabindex="0"
                  :aria-label="`${bucket.label}: ${bucket.sessions} sessions, ${formatVolumeCompact(bucket.volume)}`"
                  @mouseenter="activeWeekIndex = idx"
                  @mouseleave="activeWeekIndex = null"
                  @focus="activeWeekIndex = idx"
                  @blur="activeWeekIndex = null"
                >
                  <rect
                    :x="24 + (idx * (564 / weeklyBuckets.length)) + 2"
                    y="12"
                    :width="Math.max(10, (564 / weeklyBuckets.length) - 4)"
                    height="128"
                    fill="transparent"
                  />
                  <rect
                    :x="24 + (idx * (564 / weeklyBuckets.length)) + Math.max(4, (564 / weeklyBuckets.length) * 0.16)"
                    :y="bucket.sessions > 0 ? 138 - Math.max(8, (bucket.sessions / maxWeeklySessions) * 116) : 135"
                    :width="Math.max(8, (564 / weeklyBuckets.length) * 0.68)"
                    :height="bucket.sessions > 0 ? Math.max(8, (bucket.sessions / maxWeeklySessions) * 116) : 3"
                    rx="4"
                    :class="bucket.sessions === 0
                      ? 'fill-slate-200 dark:fill-slate-700'
                      : activeWeekIndex === idx
                        ? 'fill-violet-600 dark:fill-violet-400'
                        : 'fill-violet-500/85 dark:fill-violet-500/80'"
                    class="transition-colors"
                  />
                  <text
                    v-if="weeklyBuckets.length <= 8 || idx % 2 === 0 || idx === weeklyBuckets.length - 1"
                    :x="24 + (idx + 0.5) * (564 / weeklyBuckets.length)"
                    y="157"
                    text-anchor="middle"
                    class="fill-slate-500 dark:fill-slate-400 text-[10px]"
                  >
                    {{ bucket.shortLabel }}
                  </text>
                </g>
              </svg>
            </div>
          </div>

          <!-- Most-trained exercises quick-pick chips -->
          <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <h3 class="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">Most trained</h3>
            <div v-if="topExercises.length === 0" class="text-sm text-slate-500 dark:text-slate-400">
              No exercises logged yet.
            </div>
            <div v-else class="flex flex-wrap gap-2">
              <button
                v-for="exercise in topExercises"
                :key="exercise.id"
                class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition"
                :class="selectedExerciseId === exercise.id
                  ? 'border-violet-600 bg-violet-700 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-violet-300 dark:hover:border-violet-600 hover:bg-violet-50 dark:hover:bg-violet-950/40'"
                type="button"
                @click="selectedExerciseId = exercise.id"
              >
                <span class="max-w-[160px] truncate">{{ exercise.name }}</span>
                <span
                  class="rounded-full px-1.5 py-0.5 text-[10px]"
                  :class="selectedExerciseId === exercise.id
                    ? 'bg-violet-600 text-violet-100'
                    : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'"
                >
                  {{ exercise.sessionCount }}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Exercise progression section -->
      <section aria-labelledby="progression-heading" class="space-y-4">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="progression-heading" class="text-lg font-bold tracking-tight text-slate-950 dark:text-slate-50">
              Exercise progression
            </h2>
            <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Compare max weight, session volume, estimated 1RM (Epley), and effort over time.
            </p>
          </div>

          <div class="w-full sm:w-72">
            <label for="exercise-select" class="sr-only">Select exercise</label>
            <select
              id="exercise-select"
              v-model="selectedExerciseId"
              class="h-10 w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
            >
              <option v-for="exercise in exerciseSummaries" :key="exercise.id" :value="exercise.id">
                {{ exercise.name }} ({{ exercise.sessionCount }} {{ exercise.sessionCount === 1 ? 'session' : 'sessions' }})
              </option>
            </select>
          </div>
        </div>

        <!-- Personal Records & summary cards -->
        <div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
          <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Best weight</p>
            <p class="mt-1 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {{ personalRecords.bestWeight !== null ? formatWeight(personalRecords.bestWeight) : '—' }}
            </p>
            <p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {{ personalRecords.bestWeightDate ? `All-time · ${formatShortDate(personalRecords.bestWeightDate)}` : 'No weight logged' }}
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Best est. 1RM</p>
            <p class="mt-1 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {{ personalRecords.bestEst1rm !== null ? formatWeight(personalRecords.bestEst1rm) : '—' }}
            </p>
            <p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {{ personalRecords.bestEst1rmDate ? `All-time · ${formatShortDate(personalRecords.bestEst1rmDate)}` : 'Needs weight + reps' }}
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Peak session vol.</p>
            <p class="mt-1 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {{ personalRecords.bestSessionVolume !== null ? formatVolumeCompact(personalRecords.bestSessionVolume) : '—' }}
            </p>
            <p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {{ personalRecords.bestSessionVolumeDate ? `All-time · ${formatShortDate(personalRecords.bestSessionVolumeDate)}` : 'Needs weight + reps' }}
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Sets / reps</p>
            <p class="mt-1 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {{ personalRecords.totalSets }} / {{ personalRecords.totalReps }}
            </p>
            <p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              In selected range
            </p>
          </div>
          <div class="col-span-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 lg:col-span-1">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Range change</p>
            <template v-if="rangeDelta">
              <p
                class="mt-1 text-xl font-bold tracking-tight"
                :class="rangeDelta.diff > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : rangeDelta.diff < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-950 dark:text-slate-50'"
              >
                {{ rangeDelta.diff > 0 ? '+' : '' }}{{ formatNumber(rangeDelta.diff, selectedMetric === 'avgEffort' ? 1 : rangeDelta.diff % 1 === 0 ? 0 : 1) }}
                <span class="text-xs font-semibold">
                  {{ selectedMetric === 'avgEffort' ? 'pts' : 'kg' }}
                </span>
              </p>
              <p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span v-if="rangeDelta.pct !== null">
                  {{ rangeDelta.pct > 0 ? '+' : '' }}{{ formatNumber(rangeDelta.pct, 1) }}% vs first session
                </span>
                <span v-else>vs first session in range</span>
              </p>
            </template>
            <template v-else>
              <p class="mt-1 text-xl font-bold tracking-tight text-slate-400 dark:text-slate-500">—</p>
              <p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Need 2+ sessions</p>
            </template>
          </div>
        </div>

        <!-- Interactive SVG progression chart card -->
        <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-6">
          <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h3 class="text-base font-bold text-slate-950 dark:text-slate-50">
              {{ selectedExercise?.name ?? 'Exercise' }} — {{ metricOptions.find(m => m.value === selectedMetric)?.label }}
            </h3>
            <div
              class="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-1"
              role="group"
              aria-label="Chart metric"
            >
              <button
                v-for="option in metricOptions"
                :key="option.value"
                class="rounded-lg px-2.5 py-1.5 text-xs font-semibold transition"
                :class="selectedMetric === option.value
                  ? 'bg-violet-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/60 hover:text-slate-950 dark:hover:text-slate-50'"
                type="button"
                :aria-pressed="selectedMetric === option.value"
                @click="selectedMetric = option.value"
              >
                {{ option.label }}
              </button>
            </div>
          </div>

          <div
            v-if="chartPoints.length === 0"
            class="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-12 text-center text-sm text-slate-500 dark:text-slate-400"
          >
            No {{ metricOptions.find(m => m.value === selectedMetric)?.shortLabel.toLowerCase() }} data recorded for this exercise in the selected time range.
          </div>

          <div v-else class="relative w-full">
            <svg
              class="h-64 w-full select-none sm:h-72"
              :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
              role="img"
              :aria-label="`${selectedExercise?.name} ${metricOptions.find(m => m.value === selectedMetric)?.label} progression chart`"
            >
              <defs>
                <linearGradient id="progressionAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#7c3aed" stop-opacity="0.28" />
                  <stop offset="100%" stop-color="#7c3aed" stop-opacity="0.02" />
                </linearGradient>
              </defs>

              <!-- Horizontal gridlines & Y labels -->
              <g v-for="tick in yTicks" :key="tick.value">
                <line
                  :x1="chartPad.left"
                  :y1="tick.y"
                  :x2="chartWidth - chartPad.right"
                  :y2="tick.y"
                  class="stroke-slate-200 dark:stroke-slate-700/80"
                  stroke-width="1"
                  stroke-dasharray="4 4"
                />
                <text
                  :x="chartPad.left - 10"
                  :y="tick.y + 4"
                  text-anchor="end"
                  class="fill-slate-500 dark:fill-slate-400 text-[11px]"
                >
                  {{ tick.label }}
                </text>
              </g>

              <!-- X axis labels -->
              <text
                v-for="(tick, idx) in xTicks"
                :key="`${tick.label}-${idx}`"
                :x="tick.x"
                :y="chartHeight - 12"
                text-anchor="middle"
                class="fill-slate-500 dark:fill-slate-400 text-[11px]"
              >
                {{ tick.label }}
              </text>

              <!-- Area fill -->
              <path
                v-if="areaPath"
                :d="areaPath"
                fill="url(#progressionAreaGrad)"
              />

              <!-- Progression line -->
              <path
                v-if="linePath"
                :d="linePath"
                fill="none"
                class="stroke-violet-600 dark:stroke-violet-400"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />

              <!-- Active crosshair -->
              <line
                v-if="activeChartPoint"
                :x1="activeChartPoint.x"
                :y1="chartPad.top"
                :x2="activeChartPoint.x"
                :y2="chartPad.top + plotHeight"
                class="stroke-violet-400/60 dark:stroke-violet-500/60"
                stroke-width="1"
                stroke-dasharray="3 3"
              />

              <!-- Data points with large accessible hit target -->
              <g
                v-for="pt in chartPoints"
                :key="pt.sessionId"
                class="cursor-pointer outline-none"
                tabindex="0"
                :aria-label="`${formatFullDate(pt.date)}: ${formatMetricValue(pt.value, selectedMetric)}, ${pt.workoutName}`"
                @mouseenter="activePointIndex = pt.index"
                @mouseleave="activePointIndex = null"
                @focus="activePointIndex = pt.index"
                @blur="activePointIndex = null"
              >
                <circle :cx="pt.x" :cy="pt.y" r="14" fill="transparent" />
                <circle
                  v-if="activePointIndex === pt.index"
                  :cx="pt.x"
                  :cy="pt.y"
                  r="8"
                  class="fill-violet-500/20 dark:fill-violet-400/25"
                />
                <circle
                  :cx="pt.x"
                  :cy="pt.y"
                  :r="activePointIndex === pt.index ? 5.5 : 4"
                  class="fill-white dark:fill-slate-900 stroke-violet-600 dark:stroke-violet-400 transition-all"
                  stroke-width="2.2"
                />
              </g>
            </svg>

            <!-- Floating HTML tooltip -->
            <div
              v-if="activeChartPoint"
              class="pointer-events-none absolute z-20 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 shadow-lg"
              :style="activeTooltipStyle"
              role="tooltip"
            >
              <div class="flex items-start justify-between gap-2">
                <p class="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {{ formatFullDate(activeChartPoint.date) }}
                </p>
                <span class="text-xs font-bold text-violet-700 dark:text-violet-300">
                  {{ formatMetricValue(activeChartPoint.value, selectedMetric) }}
                </span>
              </div>
              <div class="mt-1 flex flex-wrap items-center gap-1.5">
                <p class="truncate text-xs font-medium text-slate-600 dark:text-slate-300">
                  {{ activeChartPoint.workoutName }}
                </p>
                <span
                  v-if="activeChartPoint.isDeletedWorkout"
                  class="rounded-full border border-slate-200 dark:border-slate-600 bg-slate-100 dark:bg-slate-700/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-300"
                >
                  Deleted workout
                </span>
              </div>
              <p class="mt-1.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                {{ activeChartPoint.totalSets }} {{ activeChartPoint.totalSets === 1 ? 'set' : 'sets' }} · {{ activeChartPoint.breakdown }}
              </p>
            </div>
          </div>

          <p
            v-if="chartPoints.length === 1"
            class="mt-3 text-center text-xs text-slate-500 dark:text-slate-400"
          >
            Only one session logged in this range. Log another session to see the trend line.
          </p>
        </div>
      </section>

      <!-- Detailed set-level history table -->
      <section aria-labelledby="history-heading" class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
        <div class="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-700 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 id="history-heading" class="text-base font-bold text-slate-950 dark:text-slate-50">
              Set history
            </h2>
            <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {{ filteredHistoryRows.length }} {{ filteredHistoryRows.length === 1 ? 'set' : 'sets' }} for {{ selectedExercise?.name ?? 'exercise' }}
            </p>
          </div>
          <div class="relative w-full sm:w-64">
            <label for="history-search" class="sr-only">Filter by workout name or date</label>
            <input
              id="history-search"
              v-model="historySearch"
              type="search"
              placeholder="Filter workout or date…"
              class="h-9 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
            >
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th class="px-4 py-3 sm:px-5">
                  <button class="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-slate-50" type="button" @click="toggleSort('date')">
                    <span>Date</span>
                    <span v-if="sortColumn === 'date'" class="text-violet-600 dark:text-violet-400">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="px-4 py-3">
                  <button class="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-slate-50" type="button" @click="toggleSort('workout')">
                    <span>Workout</span>
                    <span v-if="sortColumn === 'workout'" class="text-violet-600 dark:text-violet-400">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="px-4 py-3 text-right">
                  <button class="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-slate-50" type="button" @click="toggleSort('weight')">
                    <span>Weight</span>
                    <span v-if="sortColumn === 'weight'" class="text-violet-600 dark:text-violet-400">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="px-4 py-3 text-right">
                  <button class="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-slate-50" type="button" @click="toggleSort('reps')">
                    <span>Reps</span>
                    <span v-if="sortColumn === 'reps'" class="text-violet-600 dark:text-violet-400">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="px-4 py-3 text-right">
                  <button class="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-slate-50" type="button" @click="toggleSort('volume')">
                    <span>Volume</span>
                    <span v-if="sortColumn === 'volume'" class="text-violet-600 dark:text-violet-400">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="px-4 py-3 pr-4 text-right sm:pr-5">
                  <button class="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-slate-50" type="button" @click="toggleSort('effort')">
                    <span>Effort</span>
                    <span v-if="sortColumn === 'effort'" class="text-violet-600 dark:text-violet-400">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              <tr v-if="filteredHistoryRows.length === 0">
                <td colspan="6" class="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No matching sets found.
                </td>
              </tr>
              <tr
                v-for="row in filteredHistoryRows"
                :key="row.key"
                class="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
              >
                <td class="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-300 sm:px-5">
                  {{ formatFullDate(row.date) }}
                </td>
                <td class="px-4 py-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {{ row.workoutName }}
                    </span>
                    <span
                      v-if="row.isDeletedWorkout"
                      class="rounded-full border border-slate-200 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400"
                    >
                      Deleted workout
                    </span>
                  </div>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-right text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {{ formatWeight(row.weight) }}
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums text-slate-700 dark:text-slate-300">
                  {{ row.reps !== null ? row.reps : '—' }}
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-right text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {{ row.volume !== null ? `${formatNumber(row.volume, 0)} kg` : '—' }}
                </td>
                <td class="whitespace-nowrap px-4 py-3 pr-4 text-right text-xs tabular-nums text-slate-700 dark:text-slate-300 sm:pr-5">
                  <span v-if="row.effort !== null">{{ row.effort }}/5</span>
                  <span v-else>—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </main>
</template>
