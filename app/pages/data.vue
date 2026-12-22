<script setup lang="ts">
import type { WorkoutLog } from '../composables/useWorkouts'

type TimeRange = '30d' | '90d' | '6m' | '1y' | 'all'
type ProgressionMetric = 'maxWeight' | 'totalVolume' | 'est1rm' | 'avgEffort'
type SortColumn = 'date' | 'workout' | 'weight' | 'reps' | 'volume' | 'effort'
type SortDirection = 'asc' | 'desc'

interface SetRecord {
  key: string
  sessionId: string
  logId: string | null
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

interface ExerciseSummary {
  id: string
  name: string
  sessionCount: number
  setCount: number
  lastDate: string
}

const workoutData = useWorkouts()
useHead({ title: 'Data | L.O.G.' })

const timeRanges: { value: TimeRange, label: string, days: number | null }[] = [
  { value: '30d', label: '30d', days: 30 },
  { value: '90d', label: '90d', days: 90 },
  { value: '6m', label: '6m', days: 183 },
  { value: '1y', label: '1y', days: 365 },
  { value: 'all', label: 'All', days: null }
]

const metricOptions: { value: ProgressionMetric, label: string, shortLabel: string, unit: string }[] = [
  { value: 'maxWeight', label: 'Weight', shortLabel: 'weight', unit: 'kg' },
  { value: 'totalVolume', label: 'Volume', shortLabel: 'volume', unit: 'kg' },
  { value: 'est1rm', label: '1RM', shortLabel: 'estimated 1RM', unit: 'kg' },
  { value: 'avgEffort', label: 'Effort', shortLabel: 'effort', unit: '/5' }
]

const selectedRange = ref<TimeRange>('all')
const selectedMetric = ref<ProgressionMetric>('maxWeight')
const selectedExerciseId = ref<string>('')
const historySearch = ref('')
const sortColumn = ref<SortColumn>('date')
const sortDirection = ref<SortDirection>('desc')
const activePointIndex = ref<number | null>(null)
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

function flattenLogs(logs: WorkoutLog[], exerciseId?: string): SetRecord[] {
  const rows: SetRecord[] = []
  for (const log of logs) {
    const isDeletedWorkout = log.workoutId === null
    const workoutName = log.name || (isDeletedWorkout ? 'Deleted workout' : 'Workout')
    log.exercises.forEach((entry, index) => {
      if (exerciseId && entry.exerciseId !== exerciseId) return
      rows.push({
        key: `${log.id}-${entry.id ?? `${entry.exerciseId}-${index}`}`,
        sessionId: log.id,
        logId: entry.id ?? null,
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

const selectedExerciseAllSets = computed<SetRecord[]>(() => {
  if (!selectedExerciseId.value) return []
  return flattenLogs(allLogs.value, selectedExerciseId.value)
})

const selectedExerciseRangeSets = computed<SetRecord[]>(() => {
  if (!selectedExerciseId.value) return []
  return flattenLogs(filteredLogs.value, selectedExerciseId.value)
})

const summaryStats = computed(() => {
  const allSets = selectedExerciseAllSets.value
  let bestWeight: number | null = null
  const volumeBySession = new Map<string, number>()

  for (const s of allSets) {
    if (s.weight !== null && (bestWeight === null || s.weight > bestWeight)) {
      bestWeight = s.weight
    }
    if (s.volume !== null) {
      volumeBySession.set(s.sessionId, (volumeBySession.get(s.sessionId) ?? 0) + s.volume)
    }
  }

  let peakVolume: number | null = null
  for (const vol of volumeBySession.values()) {
    if (peakVolume === null || vol > peakVolume) {
      peakVolume = vol
    }
  }

  return {
    bestWeight,
    peakVolume,
    totalSets: selectedExerciseRangeSets.value.length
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

function compareNullableNumber(a: number | null, b: number | null, dir: number): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return (a - b) * dir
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

const HISTORY_PAGE_SIZE = 20
const historyPage = ref(1)
const deleteTargetRow = ref<SetRecord | null>(null)
const isDeletingRow = ref(false)
const deleteError = ref<string | null>(null)

const historyTotalPages = computed(() =>
  Math.max(1, Math.ceil(filteredHistoryRows.value.length / HISTORY_PAGE_SIZE))
)

const paginatedHistoryRows = computed(() => {
  const safePage = Math.min(Math.max(1, historyPage.value), historyTotalPages.value)
  const start = (safePage - 1) * HISTORY_PAGE_SIZE
  return filteredHistoryRows.value.slice(start, start + HISTORY_PAGE_SIZE)
})

watch([selectedExerciseId, selectedRange, historySearch, sortColumn, sortDirection], () => {
  historyPage.value = 1
})

watch(historyTotalPages, (pages) => {
  if (historyPage.value > pages) {
    historyPage.value = pages
  }
})

function askDeleteRow(row: SetRecord) {
  if (!row.logId) return
  deleteError.value = null
  deleteTargetRow.value = row
}

async function confirmDeleteRow() {
  const row = deleteTargetRow.value
  if (!row || !row.logId || isDeletingRow.value) return
  isDeletingRow.value = true
  deleteError.value = null
  try {
    await workoutData.deleteWorkoutSessionLog(row.sessionId, row.logId)
    deleteTargetRow.value = null
  } catch (error) {
    deleteError.value = error instanceof Error ? error.message : 'Could not delete set log.'
  } finally {
    isDeletingRow.value = false
  }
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

onMounted(() => {
  void workoutData.loadWorkoutLogs()
})

onBeforeUnmount(() => {
  if (exportNoticeTimer) clearTimeout(exportNoticeTimer)
})
</script>

<template>
  <main class="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
    <!-- Minimal header -->
    <header class="mb-6 flex items-center justify-between gap-4">
      <h1 class="text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#FAFAFA]">Data</h1>

      <button
        v-if="allLogs.length > 0 && selectedExercise"
        class="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
        type="button"
        @click="exportSelectedExerciseCsv"
      >
        <svg class="size-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M3.5 14v1.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V14" />
        </svg>
        Export CSV
      </button>
    </header>

    <div
      v-if="exportNotice"
      class="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200"
      role="status"
    >
      {{ exportNotice }}
    </div>

    <div
      v-if="workoutData.errorMessage.value"
      class="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
      role="status"
    >
      {{ workoutData.errorMessage.value }}
    </div>

    <!-- Loading state -->
    <div
      v-if="workoutData.isLoadingLogs.value && allLogs.length === 0"
      class="py-12 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]"
    >
      Loading training logs…
    </div>

    <!-- Empty state -->
    <section
      v-else-if="allLogs.length === 0"
      class="rounded-lg border border-dashed border-zinc-300 bg-white px-6 py-12 text-center dark:border-[#26262A] dark:bg-[#121214]"
    >
      <h2 class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">No training data yet</h2>
      <p class="mx-auto mt-1 max-w-sm text-sm text-zinc-600 dark:text-[#A1A1AA]">
        Log your first workout session to see progression charts and set history.
      </p>
      <NuxtLink
        class="mt-5 inline-flex min-h-9 items-center justify-center rounded-md bg-zinc-950 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
        to="/workouts"
      >
        Go to workouts
      </NuxtLink>
    </section>

    <!-- Main content directly on canvas -->
    <div v-else class="space-y-6">
      <!-- Single toolbar -->
      <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div class="w-full md:w-64">
          <label for="exercise-select" class="sr-only">Select exercise</label>
          <select
            id="exercise-select"
            v-model="selectedExerciseId"
            class="h-9 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:focus:border-[#FAFAFA]"
          >
            <option v-for="exercise in exerciseSummaries" :key="exercise.id" :value="exercise.id">
              {{ exercise.name }} ({{ exercise.sessionCount }} {{ exercise.sessionCount === 1 ? 'session' : 'sessions' }})
            </option>
          </select>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div
            class="inline-flex rounded-md border border-zinc-200 bg-zinc-100 p-0.5 dark:border-[#26262A] dark:bg-[#161618]"
            role="group"
            aria-label="Time range"
          >
            <button
              v-for="range in timeRanges"
              :key="range.value"
              class="min-w-10 rounded-[4px] px-2.5 py-1 text-xs font-medium transition"
              :class="selectedRange === range.value
                ? 'bg-zinc-950 text-white dark:bg-[#FAFAFA] dark:text-[#0A0A0B]'
                : 'text-zinc-600 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'"
              type="button"
              :aria-pressed="selectedRange === range.value"
              @click="selectedRange = range.value"
            >
              {{ range.label }}
            </button>
          </div>

          <div
            class="inline-flex rounded-md border border-zinc-200 bg-zinc-100 p-0.5 dark:border-[#26262A] dark:bg-[#161618]"
            role="group"
            aria-label="Metric"
          >
            <button
              v-for="option in metricOptions"
              :key="option.value"
              class="rounded-[4px] px-2.5 py-1 text-xs font-medium transition"
              :class="selectedMetric === option.value
                ? 'bg-zinc-950 text-white dark:bg-[#FAFAFA] dark:text-[#0A0A0B]'
                : 'text-zinc-600 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'"
              type="button"
              :aria-pressed="selectedMetric === option.value"
              @click="selectedMetric = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Compact inline stat strip -->
      <div class="grid grid-cols-2 divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-[#26262A] dark:border-[#26262A] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div class="py-3 pr-4 sm:px-5 sm:first:pl-0">
          <p class="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]">Best weight</p>
          <p class="mt-0.5 text-lg font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
            {{ summaryStats.bestWeight !== null ? formatWeight(summaryStats.bestWeight) : '—' }}
          </p>
        </div>
        <div class="py-3 pl-4 sm:px-5">
          <p class="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]">Peak volume</p>
          <p class="mt-0.5 text-lg font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
            {{ summaryStats.peakVolume !== null ? formatVolumeCompact(summaryStats.peakVolume) : '—' }}
          </p>
        </div>
        <div class="py-3 pr-4 sm:px-5">
          <p class="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]">Sets logged</p>
          <p class="mt-0.5 text-lg font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
            {{ summaryStats.totalSets }}
          </p>
        </div>
        <div class="py-3 pl-4 sm:px-5 sm:last:pr-0">
          <p class="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-[#A1A1AA]">Change</p>
          <p
            v-if="rangeDelta"
            class="mt-0.5 text-lg font-semibold tabular-nums"
            :class="rangeDelta.diff > 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : rangeDelta.diff < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-zinc-950 dark:text-[#FAFAFA]'"
          >
            {{ rangeDelta.diff > 0 ? '+' : '' }}{{ formatNumber(rangeDelta.diff, selectedMetric === 'avgEffort' ? 1 : rangeDelta.diff % 1 === 0 ? 0 : 1) }}
            <span class="text-xs font-medium">{{ selectedMetric === 'avgEffort' ? 'pts' : 'kg' }}</span>
          </p>
          <p v-else class="mt-0.5 text-lg font-semibold tabular-nums text-zinc-400 dark:text-zinc-600">—</p>
        </div>
      </div>

      <!-- Progression chart -->
      <section class="rounded-lg border border-zinc-200 bg-white p-4 dark:border-[#26262A] dark:bg-[#121214] sm:p-5" aria-label="Progression chart">
        <div
          v-if="chartPoints.length === 0"
          class="py-12 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]"
        >
          No {{ metricOptions.find(m => m.value === selectedMetric)?.shortLabel }} data recorded in this range.
        </div>

        <div v-else class="relative w-full">
          <svg
            class="h-64 w-full select-none text-zinc-950 dark:text-[#FAFAFA] sm:h-72"
            :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
            role="img"
            :aria-label="`${selectedExercise?.name} ${metricOptions.find(m => m.value === selectedMetric)?.label} progression chart`"
          >
            <defs>
              <linearGradient id="progressionAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="currentColor" stop-opacity="0.12" />
                <stop offset="100%" stop-color="currentColor" stop-opacity="0.0" />
              </linearGradient>
            </defs>

            <g v-for="tick in yTicks" :key="tick.value">
              <line
                :x1="chartPad.left"
                :y1="tick.y"
                :x2="chartWidth - chartPad.right"
                :y2="tick.y"
                class="stroke-zinc-200 dark:stroke-[#26262A]"
                stroke-width="1"
                stroke-dasharray="4 4"
              />
              <text
                :x="chartPad.left - 10"
                :y="tick.y + 4"
                text-anchor="end"
                class="fill-zinc-500 text-[11px] tabular-nums dark:fill-[#A1A1AA]"
              >
                {{ tick.label }}
              </text>
            </g>

            <text
              v-for="(tick, idx) in xTicks"
              :key="`${tick.label}-${idx}`"
              :x="tick.x"
              :y="chartHeight - 12"
              text-anchor="middle"
              class="fill-zinc-500 text-[11px] tabular-nums dark:fill-[#A1A1AA]"
            >
              {{ tick.label }}
            </text>

            <path
              v-if="areaPath"
              :d="areaPath"
              fill="url(#progressionAreaGrad)"
            />

            <path
              v-if="linePath"
              :d="linePath"
              fill="none"
              class="stroke-zinc-950 dark:stroke-[#FAFAFA]"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />

            <line
              v-if="activeChartPoint"
              :x1="activeChartPoint.x"
              :y1="chartPad.top"
              :x2="activeChartPoint.x"
              :y2="chartPad.top + plotHeight"
              class="stroke-zinc-400 dark:stroke-zinc-600"
              stroke-width="1"
              stroke-dasharray="3 3"
            />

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
                class="fill-zinc-950/10 dark:fill-[#FAFAFA]/15"
              />
              <circle
                :cx="pt.x"
                :cy="pt.y"
                :r="activePointIndex === pt.index ? 5 : 3.5"
                class="fill-white stroke-zinc-950 transition-all dark:fill-[#121214] dark:stroke-[#FAFAFA]"
                stroke-width="2"
              />
            </g>
          </svg>

          <!-- Floating tooltip -->
          <div
            v-if="activeChartPoint"
            class="pointer-events-none absolute z-20 w-60 rounded-md border border-zinc-200 bg-white p-3 shadow-xl dark:border-[#26262A] dark:bg-[#161618]"
            :style="activeTooltipStyle"
            role="tooltip"
          >
            <div class="flex items-start justify-between gap-2">
              <p class="text-xs font-medium tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
                {{ formatFullDate(activeChartPoint.date) }}
              </p>
              <span class="text-xs font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
                {{ formatMetricValue(activeChartPoint.value, selectedMetric) }}
              </span>
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-1.5">
              <p class="truncate text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">
                {{ activeChartPoint.workoutName }}
              </p>
              <span
                v-if="activeChartPoint.isDeletedWorkout"
                class="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-[#26262A] dark:bg-[#18181B] dark:text-[#A1A1AA]"
              >
                Deleted workout
              </span>
            </div>
            <p class="mt-1.5 text-[11px] leading-snug tabular-nums text-zinc-600 dark:text-[#A1A1AA]">
              {{ activeChartPoint.totalSets }} {{ activeChartPoint.totalSets === 1 ? 'set' : 'sets' }} · {{ activeChartPoint.breakdown }}
            </p>
          </div>
        </div>

        <p
          v-if="chartPoints.length === 1"
          class="mt-3 text-center text-xs text-zinc-600 dark:text-[#A1A1AA]"
        >
          Only one session logged in this range. Log another session to see the trend line.
        </p>
      </section>

      <!-- Set history table directly on canvas -->
      <section aria-labelledby="history-heading" class="pt-2">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="history-heading" class="text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">
            Set history
            <span class="ml-1 font-normal tabular-nums text-zinc-500 dark:text-[#A1A1AA]">({{ filteredHistoryRows.length }})</span>
          </h2>
          <div class="w-full sm:w-52">
            <label for="history-search" class="sr-only">Filter by workout name or date</label>
            <input
              id="history-search"
              v-model="historySearch"
              type="search"
              placeholder="Filter…"
              class="h-8 w-full rounded-md border border-zinc-200 bg-white px-2.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:placeholder:text-zinc-500 dark:focus:border-[#FAFAFA]"
            >
          </div>
        </div>

        <div class="overflow-x-auto border-t border-zinc-200 dark:border-[#26262A]">
          <table class="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr class="border-b border-zinc-200 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:border-[#26262A] dark:text-[#A1A1AA]">
                <th class="py-2.5 pr-4">
                  <button class="inline-flex items-center gap-1 uppercase hover:text-zinc-950 dark:hover:text-[#FAFAFA]" type="button" @click="toggleSort('date')">
                    <span>Date</span>
                    <span v-if="sortColumn === 'date'" class="text-zinc-950 dark:text-[#FAFAFA]">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="px-3 py-2.5">
                  <button class="inline-flex items-center gap-1 uppercase hover:text-zinc-950 dark:hover:text-[#FAFAFA]" type="button" @click="toggleSort('workout')">
                    <span>Workout</span>
                    <span v-if="sortColumn === 'workout'" class="text-zinc-950 dark:text-[#FAFAFA]">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="px-3 py-2.5 text-right">
                  <button class="inline-flex items-center gap-1 uppercase hover:text-zinc-950 dark:hover:text-[#FAFAFA]" type="button" @click="toggleSort('weight')">
                    <span>Weight</span>
                    <span v-if="sortColumn === 'weight'" class="text-zinc-950 dark:text-[#FAFAFA]">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="px-3 py-2.5 text-right">
                  <button class="inline-flex items-center gap-1 uppercase hover:text-zinc-950 dark:hover:text-[#FAFAFA]" type="button" @click="toggleSort('reps')">
                    <span>Reps</span>
                    <span v-if="sortColumn === 'reps'" class="text-zinc-950 dark:text-[#FAFAFA]">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="px-3 py-2.5 text-right">
                  <button class="inline-flex items-center gap-1 uppercase hover:text-zinc-950 dark:hover:text-[#FAFAFA]" type="button" @click="toggleSort('volume')">
                    <span>Volume</span>
                    <span v-if="sortColumn === 'volume'" class="text-zinc-950 dark:text-[#FAFAFA]">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="py-2.5 pl-3 text-right">
                  <button class="inline-flex items-center gap-1 uppercase hover:text-zinc-950 dark:hover:text-[#FAFAFA]" type="button" @click="toggleSort('effort')">
                    <span>Effort</span>
                    <span v-if="sortColumn === 'effort'" class="text-zinc-950 dark:text-[#FAFAFA]">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
                  </button>
                </th>
                <th class="w-10 py-2.5 pl-2 text-right">
                  <span class="sr-only">Delete</span>
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-200 dark:divide-[#26262A]">
              <tr v-if="filteredHistoryRows.length === 0">
                <td colspan="7" class="py-8 text-center text-sm text-zinc-600 dark:text-[#A1A1AA]">
                  No matching sets found.
                </td>
              </tr>
              <tr
                v-for="row in paginatedHistoryRows"
                :key="row.key"
                class="transition hover:bg-zinc-50 dark:hover:bg-[#121214]"
              >
                <td class="whitespace-nowrap py-2.5 pr-4 text-xs font-medium tabular-nums text-zinc-700 dark:text-[#E4E4E7]">
                  {{ formatFullDate(row.date) }}
                </td>
                <td class="px-3 py-2.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-medium text-zinc-950 dark:text-[#FAFAFA]">
                      {{ row.workoutName }}
                    </span>
                    <span
                      v-if="row.isDeletedWorkout"
                      class="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-[#26262A] dark:bg-[#18181B] dark:text-[#A1A1AA]"
                    >
                      Deleted workout
                    </span>
                  </div>
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right text-xs font-medium tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
                  {{ formatWeight(row.weight) }}
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right text-xs tabular-nums text-zinc-700 dark:text-[#E4E4E7]">
                  {{ row.reps !== null ? row.reps : '—' }}
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right text-xs font-medium tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
                  {{ row.volume !== null ? `${formatNumber(row.volume, 0)} kg` : '—' }}
                </td>
                <td class="whitespace-nowrap py-2.5 pl-3 text-right text-xs tabular-nums text-zinc-700 dark:text-[#E4E4E7]">
                  <span v-if="row.effort !== null">{{ row.effort }}/5</span>
                  <span v-else>—</span>
                </td>
                <td class="whitespace-nowrap py-2.5 pl-2 text-right">
                  <button
                    v-if="row.logId"
                    type="button"
                    class="inline-flex size-7 items-center justify-center rounded-md text-zinc-400 transition hover:bg-rose-50 hover:text-rose-700 dark:text-[#71717A] dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                    :aria-label="`Delete set from ${formatFullDate(row.date)}`"
                    title="Delete set log"
                    @click="askDeleteRow(row)"
                  >
                    <svg class="size-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10" />
                    </svg>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div
          v-if="historyTotalPages > 1"
          class="mt-3 flex items-center justify-between border-t border-zinc-200 pt-3 text-xs text-zinc-600 dark:border-[#26262A] dark:text-[#A1A1AA]"
        >
          <span class="tabular-nums">Page {{ historyPage }} of {{ historyTotalPages }}</span>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="min-h-8 rounded-md border border-zinc-200 bg-white px-2.5 font-medium text-zinc-900 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:hover:bg-[#18181B]"
              :disabled="historyPage <= 1"
              @click="historyPage -= 1"
            >
              Previous
            </button>
            <button
              type="button"
              class="min-h-8 rounded-md border border-zinc-200 bg-white px-2.5 font-medium text-zinc-900 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:hover:bg-[#18181B]"
              :disabled="historyPage >= historyTotalPages"
              @click="historyPage += 1"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      <Teleport to="body">
        <div
          v-if="deleteTargetRow"
          class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-set-title"
          @click.self="deleteTargetRow = null"
        >
          <section class="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-5 shadow-xl dark:border-[#26262A] dark:bg-[#121214]">
            <h3 id="delete-set-title" class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Delete set log?</h3>
            <p class="mt-1.5 text-sm text-zinc-600 dark:text-[#A1A1AA]">
              Remove
              <strong class="font-medium text-zinc-950 dark:text-[#FAFAFA]">{{ deleteTargetRow.exerciseName }}</strong>
              <span class="tabular-nums">
                ({{ formatWeight(deleteTargetRow.weight) }} × {{ deleteTargetRow.reps ?? '—' }})
              </span>
              from <span class="tabular-nums">{{ formatFullDate(deleteTargetRow.date) }}</span>?
            </p>
            <p v-if="deleteError" class="mt-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300" role="alert">
              {{ deleteError }}
            </p>
            <div class="mt-5 flex justify-end gap-2">
              <button
                type="button"
                class="h-9 rounded-md border border-zinc-200 bg-white px-3.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:hover:bg-[#18181B]"
                :disabled="isDeletingRow"
                @click="deleteTargetRow = null"
              >
                Cancel
              </button>
              <button
                type="button"
                class="h-9 rounded-md bg-rose-700 px-3.5 text-sm font-medium text-white transition hover:bg-rose-800 disabled:opacity-50"
                :disabled="isDeletingRow"
                @click="confirmDeleteRow"
              >
                {{ isDeletingRow ? 'Deleting…' : 'Delete' }}
              </button>
            </div>
          </section>
        </div>
      </Teleport>
    </div>
  </main>
</template>
