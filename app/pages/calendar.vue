<script setup lang="ts">
import type { WorkoutLog } from '../composables/useWorkouts'

const workoutData = useWorkouts()
const visibleMonth = ref(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
const selectedLog = ref<WorkoutLog | null>(null)
const expandedDayKey = ref<string | null>(null)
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
  selectedLog.value = log
  nextTick(() => {
    modalCloseButton.value?.focus()
  })
}

function closeLog() {
  selectedLog.value = null
}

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
  <main class="mx-auto w-full max-w-6xl px-4 pb-14 pt-8 sm:px-6 sm:pt-10 lg:px-8">
    <header class="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50 sm:text-4xl">Workout history</h1>
      </div>
      <div class="inline-flex w-fit items-center gap-2 rounded-full border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900 px-4 py-2 text-sm shadow-sm">
        <span class="size-2 rounded-full bg-fuchsia-500" aria-hidden="true" />
        <span class="font-semibold text-slate-900 dark:text-slate-100">{{ currentMonthCount }}</span>
        <span class="text-slate-500 dark:text-slate-400">workouts this month</span>
      </div>
    </header>

    <section class="overflow-visible bg-white dark:bg-slate-900" aria-label="Workout history calendar">
      <div class="flex flex-col gap-4 bg-gradient-to-r from-violet-50 dark:from-violet-950/50 via-fuchsia-50 dark:via-fuchsia-950/40 to-white dark:to-slate-900 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h2 class="text-lg font-bold text-slate-900 dark:text-slate-100">{{ monthTitle }}</h2>
          <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Select a day to log a workout</p>
        </div>
        <div class="flex items-center gap-2">
          <button
            class="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-sm transition hover:border-violet-200 dark:hover:border-violet-800/60 hover:bg-violet-50 dark:hover:bg-violet-950/40"
            type="button"
            @click="goToToday"
          >
            Today
          </button>
          <button
            class="grid size-9 place-items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 shadow-sm transition hover:border-violet-200 dark:hover:border-violet-800/60 hover:bg-violet-50 dark:hover:bg-violet-950/40"
            type="button"
            aria-label="Previous month"
            @click="shiftMonth(-1)"
          >
            <svg class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="m12 4-6 6 6 6" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" />
            </svg>
          </button>
          <button
            class="grid size-9 place-items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 shadow-sm transition hover:border-violet-200 dark:hover:border-violet-800/60 hover:bg-violet-50 dark:hover:bg-violet-950/40"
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

      <div class="grid grid-cols-7 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/80">
        <div
          v-for="weekday in weekdays"
          :key="weekday"
          class="px-1 py-2 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 sm:px-3 sm:py-3 sm:text-xs"
        >
          <span class="sm:hidden">{{ weekday.slice(0, 3) }}</span>
          <span class="hidden sm:inline">{{ weekday }}</span>
        </div>
      </div>

      <div class="grid grid-cols-7 overflow-visible">
        <div
          v-for="day in calendarDays"
          :key="day.key"
          class="group relative flex min-h-20 min-w-0 flex-col items-stretch gap-1 border-b border-r border-slate-100 dark:border-slate-800 p-1.5 sm:min-h-28 sm:gap-1.5 sm:p-2.5"
          :class="[
            day.isCurrentMonth ? 'bg-white dark:bg-slate-900' : 'bg-slate-50 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500',
            day.isToday ? 'ring-2 ring-inset ring-violet-400' : '',
            day.logs.length > 3 ? 'hover:z-30 focus-within:z-30' : '',
            expandedDayKey === day.key ? 'z-30' : ''
          ]"
          @mouseleave="expandedDayKey === day.key && (expandedDayKey = null)"
        >
          <button
            class="grid size-6 shrink-0 place-items-center self-start rounded-full text-[11px] font-medium hover:bg-violet-100 dark:hover:bg-violet-900/50 sm:size-7 sm:text-xs"
            :class="day.isToday ? 'bg-violet-700 font-bold text-white hover:bg-violet-800' : day.isCurrentMonth ? 'text-slate-700 dark:text-slate-300' : 'text-slate-400 dark:text-slate-500'"
            type="button"
            :aria-label="`Log a workout on ${day.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`"
            @click="selectDate(day.date)"
          >
            {{ day.dayNumber }}
          </button>
          <button
            v-for="log in day.logs.slice(0, 3)"
            :key="log.id"
            class="block w-full truncate rounded-sm bg-fuchsia-100 dark:bg-fuchsia-900/50 px-1.5 py-1 text-left text-[9px] font-medium leading-tight text-fuchsia-900 dark:text-fuchsia-200 hover:bg-fuchsia-200 dark:hover:bg-fuchsia-900/60 sm:px-2 sm:text-[11px]"
            :class="[
              day.isCurrentMonth ? '' : 'opacity-55',
              selectedLog?.id === log.id ? 'bg-violet-700 text-white hover:bg-violet-800' : ''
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
            class="self-start rounded px-1 py-0.5 text-[9px] font-medium text-violet-800 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 sm:text-[10px]"
            type="button"
            :aria-label="`Show all ${day.logs.length} workouts for ${day.date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`"
            @click="expandedDayKey = expandedDayKey === day.key ? null : day.key"
          >
            +{{ day.logs.length - 3 }} more
          </button>

          <div
            v-if="day.logs.length > 3"
            class="absolute top-0 z-40 min-w-full flex-col gap-1 rounded-lg border border-violet-200 dark:border-violet-800/70 bg-white dark:bg-slate-900 p-1.5 shadow-xl sm:min-w-[11.5rem] sm:gap-1.5 sm:p-2.5"
            :class="[
              day.columnIndex >= 5 ? 'right-0' : 'left-0',
              expandedDayKey === day.key ? 'flex' : 'hidden group-hover:flex group-focus-within:flex'
            ]"
          >
            <div class="flex items-center justify-between gap-2">
              <button
                class="grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-medium hover:bg-violet-100 dark:hover:bg-violet-900/50 sm:size-7 sm:text-xs"
                :class="day.isToday ? 'bg-violet-700 font-bold text-white hover:bg-violet-800' : day.isCurrentMonth ? 'text-slate-700 dark:text-slate-300' : 'text-slate-400 dark:text-slate-500'"
                type="button"
                :aria-label="`Log a workout on ${day.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`"
                @click="selectDate(day.date)"
              >
                {{ day.dayNumber }}
              </button>
              <span class="text-[9px] font-medium text-violet-700 dark:text-violet-300 sm:text-[10px]">
                {{ day.logs.length }} sessions
              </span>
            </div>
            <div class="flex max-h-72 flex-col gap-1 overflow-y-auto sm:gap-1.5">
              <button
                v-for="log in day.logs"
                :key="`expanded-${log.id}`"
                class="block w-full truncate rounded-sm bg-fuchsia-100 dark:bg-fuchsia-900/50 px-1.5 py-1 text-left text-[9px] font-medium leading-tight text-fuchsia-900 dark:text-fuchsia-200 hover:bg-fuchsia-200 dark:hover:bg-fuchsia-900/60 sm:px-2 sm:text-[11px]"
                :class="[
                  day.isCurrentMonth ? '' : 'opacity-55',
                  selectedLog?.id === log.id ? 'bg-violet-700 text-white hover:bg-violet-800' : ''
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

      <footer class="flex flex-col gap-2 bg-white dark:bg-slate-900 px-4 py-3 text-[11px] text-slate-500 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <span class="inline-flex items-center gap-2">
          <span class="size-2 rounded-full bg-fuchsia-500" aria-hidden="true" />
          Logged workout
        </span>
        <span>Select a date to log or a workout to view details</span>
      </footer>
    </section>

    <Teleport to="body">
      <div
        v-if="selectedLog"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
        @click.self="closeLog"
      >
        <div
          class="w-full max-w-2xl overflow-hidden rounded-xl border border-violet-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logged-workout-title"
        >
          <header class="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-700 bg-violet-50 dark:bg-violet-950/40 px-4 py-3 sm:px-5">
            <div class="min-w-0">
              <h2 id="logged-workout-title" class="truncate text-base font-semibold text-slate-950 dark:text-slate-50 sm:text-lg">{{ selectedLog.name }}</h2>
              <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Logged {{ workoutData.formatDate(selectedLog.date) }}</p>
            </div>
            <button
              ref="modalCloseButton"
              class="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 dark:text-slate-400 transition hover:bg-violet-100 dark:hover:bg-violet-900/50 hover:text-violet-900 dark:hover:text-violet-200 focus:outline-none focus:ring-2 focus:ring-violet-500"
              type="button"
              aria-label="Close workout details"
              @click="closeLog"
            >
              <svg class="size-5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M5 5l10 10M15 5 5 15" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" />
              </svg>
            </button>
          </header>
          <div class="max-h-[70vh] overflow-auto">
            <table v-if="selectedLog.exercises.length" class="w-full min-w-[32rem] text-left text-sm">
              <thead class="border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th class="px-4 py-2.5 sm:px-5">Exercise</th>
                  <th class="px-3 py-2.5">Weight</th>
                  <th class="px-3 py-2.5">Reps</th>
                  <th class="px-3 py-2.5">Effort (1–5)</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                <tr v-for="(exercise, index) in selectedLog.exercises" :key="`${exercise.exerciseId}-${index}`">
                  <th class="px-4 py-3 font-medium text-slate-900 dark:text-slate-100 sm:px-5">{{ exercise.exerciseName }}</th>
                  <td class="px-3 py-3 text-slate-700 dark:text-slate-300">{{ exercise.weight === null ? '—' : `${exercise.weight} kg` }}</td>
                  <td class="px-3 py-3 text-slate-700 dark:text-slate-300">{{ exercise.reps ?? '—' }}</td>
                  <td class="px-3 py-3 text-slate-700 dark:text-slate-300">{{ exercise.exhaustionLevel ?? '—' }}</td>
                </tr>
              </tbody>
            </table>
            <p v-else class="px-4 py-6 text-sm text-slate-500 dark:text-slate-400 sm:px-5">No exercise entries were recorded.</p>
          </div>
          <footer class="flex justify-end border-t border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900 px-4 py-3 sm:px-5">
            <button
              class="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-1.5 text-sm font-medium text-violet-800 dark:text-violet-300 shadow-sm transition hover:border-violet-300 dark:hover:border-violet-700 hover:bg-violet-50 dark:hover:bg-violet-950/40"
              type="button"
              @click="closeLog"
            >
              Close
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <p v-if="workoutData.errorMessage.value" class="mt-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-300" role="alert">
      {{ workoutData.errorMessage.value }}
    </p>
    <p v-if="!workoutData.workoutLogs.value.length" class="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
      No workouts logged.
    </p>
  </main>
</template>
