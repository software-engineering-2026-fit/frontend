<script setup lang="ts">
import type { WorkoutLog } from '../composables/useWorkouts'

const workoutData = useWorkouts()
const visibleMonth = ref(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
const selectedLog = ref<WorkoutLog | null>(null)
const expandedDayKey = ref<string | null>(null)
const expandedExerciseIds = ref<string[]>([])
const modalCloseButton = ref<HTMLButtonElement | null>(null)

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

useHead({ title: 'Workout history | L.O.G.' })

function dateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function shiftMonth(amount: number) {
  selectedLog.value = null
  expandedDayKey.value = null
  visibleMonth.value = new Date(
    visibleMonth.value.getFullYear(),
    visibleMonth.value.getMonth() + amount,
    1
  )
}

function goToToday() {
  const today = new Date()
  visibleMonth.value = new Date(today.getFullYear(), today.getMonth(), 1)
}

function selectDate(date: Date) {
  const selectedDate = dateKey(date)
  workoutData.logDate.value = selectedDate
  workoutData.pendingLogDate.value = selectedDate
  navigateTo('/workouts')
}

function openLog(log: WorkoutLog) {
  expandedDayKey.value = null
  expandedExerciseIds.value = []
  selectedLog.value = log
  nextTick(() => {
    modalCloseButton.value?.focus()
  })
}

function closeLog() {
  selectedLog.value = null
  expandedExerciseIds.value = []
}

function toggleExercise(exerciseId: string) {
  if (expandedExerciseIds.value.includes(exerciseId)) {
    expandedExerciseIds.value = expandedExerciseIds.value.filter(id => id !== exerciseId)
  } else {
    expandedExerciseIds.value = [...expandedExerciseIds.value, exerciseId]
  }
}

const groupedSelectedExercises = computed(() => {
  const log = selectedLog.value
  if (!log) return []
  const groups = new Map<string, {
    exerciseId: string
    exerciseName: string
    sets: WorkoutLog['exercises']
    topWeight: number | null
  }>()
  for (const entry of log.exercises) {
    let group = groups.get(entry.exerciseId)
    if (!group) {
      group = {
        exerciseId: entry.exerciseId,
        exerciseName: entry.exerciseName,
        sets: [],
        topWeight: null
      }
      groups.set(entry.exerciseId, group)
    }
    group.sets.push(entry)
    if (entry.weight !== null && (group.topWeight === null || entry.weight > group.topWeight)) {
      group.topWeight = entry.weight
    }
  }
  return Array.from(groups.values())
})

function onWindowKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (selectedLog.value) {
      closeLog()
    } else if (expandedDayKey.value) {
      expandedDayKey.value = null
    }
  }
}

const monthTitle = computed(() => new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric'
}).format(visibleMonth.value))

const currentMonthKey = computed(() => {
  const year = visibleMonth.value.getFullYear()
  const month = String(visibleMonth.value.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
})

const currentMonthCount = computed(() => workoutData.workoutLogs.value
  .filter(log => log.date.startsWith(currentMonthKey.value))
  .length)

const calendarDays = computed(() => {
  const year = visibleMonth.value.getFullYear()
  const month = visibleMonth.value.getMonth()
  const firstDay = new Date(year, month, 1)
  const mondayOffset = (firstDay.getDay() + 6) % 7
  const totalDays = new Date(year, month + 1, 0).getDate()
  const slotCount = Math.ceil((mondayOffset + totalDays) / 7) * 7
  const today = dateKey(new Date())

  return Array.from({ length: slotCount }, (_, index) => {
    const date = new Date(year, month, index - mondayOffset + 1)
    const key = dateKey(date)

    return {
      date,
      key,
      dayNumber: date.getDate(),
      columnIndex: index % 7,
      isCurrentMonth: date.getMonth() === month,
      isToday: key === today,
      logs: workoutData.workoutLogs.value.filter(log => log.date === key)
    }
  })
})

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown)
  void workoutData.loadWorkoutLogs()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKeydown)
})
</script>

<template>
  <main class="mx-auto w-full max-w-6xl px-4 pb-14 pt-6 sm:px-6 sm:pt-8 lg:px-8">
    <header class="mb-6 flex flex-col gap-3 sm:mb-7 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-[#FAFAFA] sm:text-3xl">Workout history</h1>
      </div>
      <div class="inline-flex w-fit items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs dark:border-[#26262A] dark:bg-[#121214]">
        <span class="size-1.5 rounded-full bg-zinc-950 dark:bg-[#FAFAFA]" aria-hidden="true" />
        <span class="font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]">{{ currentMonthCount }}</span>
        <span class="text-zinc-600 dark:text-[#A1A1AA]">workouts this month</span>
      </div>
    </header>

    <section class="overflow-visible rounded-lg border border-zinc-200 bg-white dark:border-[#26262A] dark:bg-[#121214]" aria-label="Workout history calendar">
      <div class="flex flex-col gap-3 border-b border-zinc-200 px-4 py-3.5 dark:border-[#26262A] sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 class="text-base font-semibold tracking-tight text-zinc-950 dark:text-[#FAFAFA]">{{ monthTitle }}</h2>
          <p class="mt-0.5 text-xs text-zinc-600 dark:text-[#A1A1AA]">Select a day to log a workout</p>
        </div>
        <div class="flex items-center gap-1.5">
          <button
            class="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 transition hover:bg-zinc-100 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:hover:bg-[#18181B]"
            type="button"
            @click="goToToday"
          >
            Today
          </button>
          <button
            class="grid size-8 place-items-center rounded-md border border-zinc-200 bg-white text-zinc-900 transition hover:bg-zinc-100 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:hover:bg-[#18181B]"
            type="button"
            aria-label="Previous month"
            @click="shiftMonth(-1)"
          >
            <svg class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="m12 4-6 6 6 6" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" />
            </svg>
          </button>
          <button
            class="grid size-8 place-items-center rounded-md border border-zinc-200 bg-white text-zinc-900 transition hover:bg-zinc-100 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:hover:bg-[#18181B]"
            type="button"
            aria-label="Next month"
            @click="shiftMonth(1)"
          >
            <svg class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="m8 4 6 6-6 6" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" />
            </svg>
          </button>
        </div>
      </div>

      <div class="grid grid-cols-7 border-b border-zinc-200 bg-zinc-50 dark:border-[#26262A] dark:bg-[#0A0A0B]/60">
        <div
          v-for="weekday in weekdays"
          :key="weekday"
          class="px-1 py-2 text-center text-[10px] font-medium uppercase tracking-wider text-zinc-600 dark:text-[#A1A1AA] sm:px-3 sm:py-2.5 sm:text-[11px]"
        >
          <span class="sm:hidden">{{ weekday.slice(0, 3) }}</span>
          <span class="hidden sm:inline">{{ weekday }}</span>
        </div>
      </div>

      <div class="grid grid-cols-7 overflow-visible">
        <div
          v-for="day in calendarDays"
          :key="day.key"
          class="group relative flex min-h-20 min-w-0 flex-col items-stretch gap-1 border-b border-r border-zinc-200 p-1.5 dark:border-[#26262A] sm:min-h-28 sm:gap-1.5 sm:p-2 [&:nth-child(7n)]:border-r-0"
          :class="[
            day.isCurrentMonth ? 'bg-white dark:bg-[#121214]' : 'bg-zinc-50 text-zinc-400 dark:bg-[#0A0A0B] dark:text-zinc-600',
            day.isToday ? 'ring-1 ring-inset ring-zinc-950 dark:ring-[#FAFAFA]' : '',
            day.logs.length > 3 ? 'hover:z-30 focus-within:z-30' : '',
            expandedDayKey === day.key ? 'z-30' : ''
          ]"
          @mouseleave="expandedDayKey === day.key && (expandedDayKey = null)"
        >
          <button
            class="grid size-6 shrink-0 place-items-center self-start rounded-md text-[11px] font-medium tabular-nums transition hover:bg-zinc-100 dark:hover:bg-[#18181B] sm:size-6 sm:text-xs"
            :class="day.isToday ? 'bg-zinc-950 font-semibold text-white hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]' : day.isCurrentMonth ? 'text-zinc-900 dark:text-[#FAFAFA]' : 'text-zinc-400 dark:text-zinc-600'"
            type="button"
            :aria-label="`Log a workout on ${day.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`"
            @click="selectDate(day.date)"
          >
            {{ day.dayNumber }}
          </button>
          <button
            v-for="log in day.logs.slice(0, 3)"
            :key="log.id"
            class="block w-full truncate rounded border border-zinc-200 bg-zinc-100 px-1.5 py-1 text-left text-[9px] font-medium leading-tight text-zinc-900 transition hover:bg-zinc-200 dark:border-[#26262A] dark:bg-[#18181B] dark:text-[#FAFAFA] dark:hover:bg-[#26262A] sm:px-2 sm:text-[11px]"
            :class="[
              day.isCurrentMonth ? '' : 'opacity-50',
              selectedLog?.id === log.id ? 'border-zinc-950 bg-zinc-950 text-white hover:bg-zinc-800 dark:border-[#FAFAFA] dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]' : ''
            ]"
            type="button"
            :title="`View logged details for ${log.name}`"
            :aria-label="`View logged details for ${log.name}`"
            @click="openLog(log)"
          >
            {{ log.name }}
          </button>
          <button
            v-if="day.logs.length > 3"
            class="self-start rounded px-1 py-0.5 text-[9px] font-medium tabular-nums text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA] sm:text-[10px]"
            type="button"
            :aria-label="`Show all ${day.logs.length} workouts for ${day.date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`"
            @click="expandedDayKey = expandedDayKey === day.key ? null : day.key"
          >
            +{{ day.logs.length - 3 }} more
          </button>

          <div
            v-if="day.logs.length > 3"
            class="absolute top-0 z-40 min-w-full flex-col gap-1 rounded-lg border border-zinc-300 bg-white p-1.5 shadow-xl dark:border-[#3A3A40] dark:bg-[#121214] sm:min-w-[11.5rem] sm:gap-1.5 sm:p-2"
            :class="[
              day.columnIndex >= 5 ? 'right-0' : 'left-0',
              expandedDayKey === day.key ? 'flex' : 'hidden group-hover:flex group-focus-within:flex'
            ]"
          >
            <div class="flex items-center justify-between gap-2">
              <button
                class="grid size-6 shrink-0 place-items-center rounded-md text-[11px] font-medium tabular-nums transition hover:bg-zinc-100 dark:hover:bg-[#18181B] sm:size-6 sm:text-xs"
                :class="day.isToday ? 'bg-zinc-950 font-semibold text-white hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]' : day.isCurrentMonth ? 'text-zinc-900 dark:text-[#FAFAFA]' : 'text-zinc-400 dark:text-zinc-600'"
                type="button"
                :aria-label="`Log a workout on ${day.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`"
                @click="selectDate(day.date)"
              >
                {{ day.dayNumber }}
              </button>
              <span class="text-[9px] font-medium tabular-nums text-zinc-600 dark:text-[#A1A1AA] sm:text-[10px]">
                {{ day.logs.length }} sessions
              </span>
            </div>
            <div class="flex max-h-72 flex-col gap-1 overflow-y-auto sm:gap-1.5">
              <button
                v-for="log in day.logs"
                :key="`expanded-${log.id}`"
                class="block w-full truncate rounded border border-zinc-200 bg-zinc-100 px-1.5 py-1 text-left text-[9px] font-medium leading-tight text-zinc-900 transition hover:bg-zinc-200 dark:border-[#26262A] dark:bg-[#18181B] dark:text-[#FAFAFA] dark:hover:bg-[#26262A] sm:px-2 sm:text-[11px]"
                :class="[
                  day.isCurrentMonth ? '' : 'opacity-50',
                  selectedLog?.id === log.id ? 'border-zinc-950 bg-zinc-950 text-white hover:bg-zinc-800 dark:border-[#FAFAFA] dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]' : ''
                ]"
                type="button"
                :title="`View logged details for ${log.name}`"
                :aria-label="`View logged details for ${log.name}`"
                @click="openLog(log)"
              >
                {{ log.name }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <footer class="flex flex-col gap-2 bg-zinc-50 px-4 py-2.5 text-[11px] text-zinc-600 dark:bg-[#0A0A0B]/60 dark:text-[#A1A1AA] sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <span class="inline-flex items-center gap-2">
          <span class="size-1.5 rounded-full bg-zinc-950 dark:bg-[#FAFAFA]" aria-hidden="true" />
          Logged workout
        </span>
        <span>Select a date to log or a workout to view details</span>
      </footer>
    </section>

    <Teleport to="body">
      <div
        v-if="selectedLog"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        @click.self="closeLog"
      >
        <div
          class="w-full max-w-2xl overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-2xl dark:border-[#26262A] dark:bg-[#121214]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logged-workout-title"
        >
          <header class="flex items-start justify-between gap-4 border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-[#26262A] dark:bg-[#161618] sm:px-5">
            <div class="min-w-0">
              <h2 id="logged-workout-title" class="truncate text-base font-semibold text-zinc-950 dark:text-[#FAFAFA] sm:text-lg">{{ selectedLog.name }}</h2>
              <p class="mt-0.5 text-xs tabular-nums text-zinc-600 dark:text-[#A1A1AA]">Logged {{ workoutData.formatDate(selectedLog.date) }}</p>
            </div>
            <button
              ref="modalCloseButton"
              class="grid size-8 shrink-0 place-items-center rounded-md text-zinc-600 transition hover:bg-zinc-200 hover:text-zinc-950 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:text-[#A1A1AA] dark:hover:bg-[#26262A] dark:hover:text-[#FAFAFA] dark:focus:ring-zinc-500"
              type="button"
              aria-label="Close workout details"
              @click="closeLog"
            >
              <svg class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M5 5l10 10M15 5 5 15" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" />
              </svg>
            </button>
          </header>
          <div class="max-h-[70vh] overflow-auto">
            <ul v-if="groupedSelectedExercises.length" class="divide-y divide-zinc-200 dark:divide-[#26262A]">
              <li v-for="group in groupedSelectedExercises" :key="group.exerciseId">
                <button
                  class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-zinc-50 focus:outline-none focus-visible:bg-zinc-50 dark:hover:bg-[#18181B] dark:focus-visible:bg-[#18181B] sm:px-5"
                  type="button"
                  :aria-expanded="expandedExerciseIds.includes(group.exerciseId)"
                  @click="toggleExercise(group.exerciseId)"
                >
                  <div class="min-w-0">
                    <p class="truncate text-sm font-medium text-zinc-950 dark:text-[#FAFAFA]">{{ group.exerciseName }}</p>
                    <p class="mt-0.5 text-xs tabular-nums text-zinc-600 dark:text-[#A1A1AA]">
                      {{ group.sets.length }} {{ group.sets.length === 1 ? 'set' : 'sets' }}<template v-if="group.topWeight !== null"> · Top {{ group.topWeight }} kg</template>
                    </p>
                  </div>
                  <svg
                    class="size-4 shrink-0 text-zinc-500 transition-transform dark:text-[#A1A1AA]"
                    :class="{ 'rotate-180': expandedExerciseIds.includes(group.exerciseId) }"
                    viewBox="0 0 20 20"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path d="m5 7.5 5 5 5-5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" />
                  </svg>
                </button>
                <div
                  v-if="expandedExerciseIds.includes(group.exerciseId)"
                  class="border-t border-zinc-100 bg-zinc-50/70 dark:border-[#26262A] dark:bg-[#0A0A0B]/50"
                >
                  <table class="w-full text-left text-xs">
                    <thead class="border-b border-zinc-200 text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:border-[#26262A] dark:text-[#A1A1AA]">
                      <tr>
                        <th class="py-2 pl-4 pr-2 sm:pl-5">Set</th>
                        <th class="px-2 py-2">Weight</th>
                        <th class="px-2 py-2">Reps</th>
                        <th class="py-2 pl-2 pr-4 text-right sm:pr-5">Effort</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-zinc-200/70 dark:divide-[#26262A]/70">
                      <tr v-for="(set, setIndex) in group.sets" :key="`${group.exerciseId}-${setIndex}`">
                        <td class="py-2 pl-4 pr-2 tabular-nums text-zinc-500 dark:text-[#A1A1AA] sm:pl-5">{{ setIndex + 1 }}</td>
                        <td class="px-2 py-2 tabular-nums text-zinc-800 dark:text-[#E4E4E7]">{{ set.weight === null ? '—' : `${set.weight} kg` }}</td>
                        <td class="px-2 py-2 tabular-nums text-zinc-800 dark:text-[#E4E4E7]">{{ set.reps ?? '—' }}</td>
                        <td class="py-2 pl-2 pr-4 text-right tabular-nums text-zinc-800 dark:text-[#E4E4E7] sm:pr-5">{{ set.exhaustionLevel ?? '—' }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </li>
            </ul>
            <p v-else class="px-4 py-6 text-sm text-zinc-600 dark:text-[#A1A1AA] sm:px-5">No exercise entries were recorded.</p>
          </div>
          <footer class="flex justify-end border-t border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-[#26262A] dark:bg-[#161618] sm:px-5">
            <button
              class="rounded-md border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-900 transition hover:bg-zinc-100 dark:border-[#26262A] dark:bg-[#121214] dark:text-[#FAFAFA] dark:hover:bg-[#18181B]"
              type="button"
              @click="closeLog"
            >
              Close
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <p v-if="workoutData.errorMessage.value" class="mt-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300" role="alert">
      {{ workoutData.errorMessage.value }}
    </p>
    <p v-if="!workoutData.workoutLogs.value.length" class="mt-4 text-center text-xs text-zinc-600 dark:text-[#A1A1AA]">
      No workouts logged.
    </p>
  </main>
</template>
