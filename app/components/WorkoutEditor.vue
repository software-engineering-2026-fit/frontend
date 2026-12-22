<script setup lang="ts">
import type { Exercise, WorkoutExercise } from '../composables/useWorkoutApi'
import { messageFrom } from '../composables/useAuth'

const props = defineProps<{ workoutId?: string }>()
const EXERCISES_PER_PAGE = 8

const api = useWorkoutApi()
const builder = useWorkoutBuilder()
const isEditing = computed(() => Boolean(props.workoutId))
const editName = ref('')
const editDescription = ref('')
const editExercises = ref<WorkoutExercise[]>([])
const originalExerciseIds = ref<string[]>([])
const isLoadingWorkout = ref(false)
const workoutName = computed({
  get: () => isEditing.value ? editName.value : builder.name.value,
  set: (value: string) => {
    if (isEditing.value) editName.value = value
    else builder.name.value = value
  }
})
const selectedExercises = computed({
  get: () => isEditing.value ? editExercises.value : builder.exercises.value,
  set: (value: WorkoutExercise[]) => {
    if (isEditing.value) editExercises.value = value
    else builder.exercises.value = value
  }
})
const exercises = ref<Exercise[]>([])
const page = ref(1)
const hasNextPage = ref(false)
const searchQuery = ref('')
const errorMessage = ref<string | null>(null)
const createError = ref<string | null>(null)
const isSearching = ref(false)
const isCreatingExercise = ref(false)
const isSaving = ref(false)
const createdWorkoutId = ref<string | null>(null)
const showExerciseForm = ref(false)
const exerciseFormError = ref<string | null>(null)
const newExercise = reactive({
  name: '',
  description: '',
  muscleGroup: '',
  equipment: ''
})

let searchVersion = 0

const firstVisibleExercise = computed(() => {
  return exercises.value.length ? (page.value - 1) * EXERCISES_PER_PAGE + 1 : 0
})
const lastVisibleExercise = computed(() => {
  return (page.value - 1) * EXERCISES_PER_PAGE + exercises.value.length
})

async function loadExercises(query = '', requestedPage = 1) {
  const version = ++searchVersion
  isSearching.value = true
  errorMessage.value = null
  try {
    const result = await api.searchExercises(
      query,
      EXERCISES_PER_PAGE + 1,
      (requestedPage - 1) * EXERCISES_PER_PAGE
    )
    if (version === searchVersion) {
      exercises.value = result.slice(0, EXERCISES_PER_PAGE)
      page.value = requestedPage
      hasNextPage.value = result.length > EXERCISES_PER_PAGE
    }
  } catch (error) {
    if (version === searchVersion) {
      errorMessage.value = messageFrom(error)
    }
  } finally {
    if (version === searchVersion) {
      isSearching.value = false
    }
  }
}

watch(searchQuery, (query, _, onCleanup) => {
  page.value = 1
  hasNextPage.value = false
  const timer = window.setTimeout(() => {
    void loadExercises(query, 1)
  }, 250)
  onCleanup(() => window.clearTimeout(timer))
})

onMounted(() => {
  void loadExercises()
  if (props.workoutId) {
    void loadWorkoutForEditing(props.workoutId)
  }
})

function isSelected(exerciseId: string): boolean {
  return selectedExercises.value.some(item => item.exercise.id === exerciseId)
}

function toggleExercise(exercise: Exercise) {
  if (!isEditing.value) {
    builder.toggleExercise(exercise)
    return
  }

  const index = editExercises.value.findIndex(item => item.exercise.id === exercise.id)
  if (index >= 0) {
    editExercises.value.splice(index, 1)
  } else {
    editExercises.value.push({ exercise, description: null })
  }
}

async function loadWorkoutForEditing(workoutId: string) {
  isLoadingWorkout.value = true
  createError.value = null
  try {
    const [workout, workoutExercises] = await Promise.all([
      api.getWorkout(workoutId),
      api.getWorkoutExercises(workoutId)
    ])
    editName.value = workout.name
    editDescription.value = workout.description ?? ''
    editExercises.value = workoutExercises
    originalExerciseIds.value = workoutExercises.map(item => item.exercise.id)
  } catch (error) {
    createError.value = messageFrom(error)
  } finally {
    isLoadingWorkout.value = false
  }
}

async function addCustomExercise() {
  exerciseFormError.value = null
  const name = newExercise.name.trim()
  if (!name) {
    exerciseFormError.value = 'Enter an exercise name.'
    return
  }

  isCreatingExercise.value = true
  try {
    const exercise = await api.createExercise({
      name,
      description: newExercise.description.trim() || null,
      muscle_group: newExercise.muscleGroup.trim() || null,
      equipment: newExercise.equipment.trim() || null
    })
    toggleExercise(exercise)
    if (searchQuery.value === exercise.name) {
      void loadExercises(exercise.name, 1)
    } else {
      searchQuery.value = exercise.name
    }
    newExercise.name = ''
    newExercise.description = ''
    newExercise.muscleGroup = ''
    newExercise.equipment = ''
    showExerciseForm.value = false
  } catch (error) {
    exerciseFormError.value = messageFrom(error)
  } finally {
    isCreatingExercise.value = false
  }
}

async function createWorkout() {
  if (!workoutName.value.trim() || !selectedExercises.value.length || isSaving.value || createdWorkoutId.value) {
    return
  }

  createError.value = null
  isSaving.value = true
  const selectedForSave = [...selectedExercises.value]
  let savedExerciseCount = 0

  try {
    const workout = await api.createWorkout(workoutName.value)
    createdWorkoutId.value = workout.id

    for (const item of selectedForSave) {
      try {
        await api.addWorkoutExercise(
          workout.id,
          item.exercise.id,
          item.description?.trim() || null
        )
        savedExerciseCount += 1
      } catch (error) {
        createError.value = `The plan "${workout.name}" was created, but only ${savedExerciseCount} of ${selectedForSave.length} exercises were added. ${messageFrom(error)}`
        return
      }
    }

    builder.clear()
    await navigateTo(`/workouts/${workout.id}`)
  } catch (error) {
    createError.value = createdWorkoutId.value
      ? `The plan was created, but the request could not be completed. ${messageFrom(error)}`
      : messageFrom(error)
  } finally {
    isSaving.value = false
  }
}

async function saveWorkoutChanges() {
  if (
    !props.workoutId
    || !workoutName.value.trim()
    || !selectedExercises.value.length
    || isLoadingWorkout.value
    || isSaving.value
  ) {
    return
  }

  createError.value = null
  isSaving.value = true
  try {
    await api.updateWorkout(
      props.workoutId,
      workoutName.value,
      editDescription.value.trim() || null
    )

    const selectedForSave = [...editExercises.value]
    for (const item of selectedForSave) {
      await api.addWorkoutExercise(
        props.workoutId,
        item.exercise.id,
        item.description?.trim() || null
      )
    }

    const selectedIds = new Set(selectedForSave.map(item => item.exercise.id))
    for (const exerciseId of originalExerciseIds.value) {
      if (!selectedIds.has(exerciseId)) {
        await api.deleteWorkoutExercise(props.workoutId, exerciseId)
      }
    }

    await navigateTo(`/workouts/${props.workoutId}`)
  } catch (error) {
    createError.value = `Could not save all workout changes. ${messageFrom(error)}`
  } finally {
    isSaving.value = false
  }
}

function save() {
  if (isEditing.value) {
    void saveWorkoutChanges()
  } else {
    void createWorkout()
  }
}
</script>

<template>
  <main class="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
    <NuxtLink
      class="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 dark:text-[#A1A1AA] transition hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
      :to="isEditing && props.workoutId ? `/workouts/${props.workoutId}` : '/workouts'"
    >
      <span aria-hidden="true">←</span> {{ isEditing ? 'Workout plan' : 'Workouts' }}
    </NuxtLink>

    <header class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-[#FAFAFA] sm:text-3xl">
          {{ isEditing ? 'Edit workout' : 'Create workout' }}
        </h1>
      </div>
    </header>

    <p v-if="isEditing && isLoadingWorkout" class="mt-6 rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-4 py-8 text-center text-sm text-zinc-500 dark:text-[#A1A1AA]" aria-live="polite">
      Loading workout…
    </p>

    <div v-if="!isEditing || !isLoadingWorkout" class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section class="rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5">
        <label for="workout-name" class="block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-[#A1A1AA]">Workout name</label>
        <input
          id="workout-name"
          v-model="workoutName"
          class="mt-1.5 h-10 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-sm text-zinc-950 dark:text-[#FAFAFA] outline-none transition placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-zinc-500"
          maxlength="100"
          placeholder="e.g. Upper body strength"
          required
        >

        <label v-if="isEditing" class="mt-4 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-[#A1A1AA]">
          Workout description
          <textarea
            v-model="editDescription"
            class="mt-1.5 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 py-2 text-sm font-normal normal-case tracking-normal text-zinc-950 dark:text-[#FAFAFA] outline-none transition focus:border-zinc-400 dark:focus:border-zinc-500"
            rows="3"
          />
        </label>

        <div class="mt-6 flex flex-col gap-3 border-t border-zinc-200 dark:border-[#26262A] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 class="text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">Choose exercises</h2>
            <p class="mt-0.5 text-xs text-zinc-500 dark:text-[#A1A1AA]">Select the movements to include in this plan.</p>
          </div>
          <label class="relative block sm:w-64">
            <span class="sr-only">Search exercises by name, muscle group, or equipment</span>
            <svg class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5" />
              <path d="m13 13 4 4" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" />
            </svg>
            <input
              v-model="searchQuery"
              class="h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] pl-9 pr-3 text-sm text-zinc-950 dark:text-[#FAFAFA] outline-none transition placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-zinc-500"
              placeholder="Name, muscle group, equipment"
              type="search"
            >
          </label>
        </div>

        <p v-if="errorMessage" class="mt-4 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-300" role="alert">
          {{ errorMessage }}
        </p>

        <div v-if="isSearching" class="mt-4 rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-4 py-8 text-center text-sm text-zinc-500 dark:text-[#A1A1AA]" aria-live="polite">
          Finding exercises…
        </div>
        <div
          v-else-if="!exercises.length && !errorMessage"
          class="mt-4 rounded-lg border border-dashed border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-4 py-8 text-center"
        >
          <p class="text-sm font-medium text-zinc-900 dark:text-[#FAFAFA]">No exercises found</p>
          <p class="mt-0.5 text-xs text-zinc-500 dark:text-[#A1A1AA]">No matching exercises.</p>
        </div>
        <ul v-else class="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Exercise catalog">
          <li v-for="exercise in exercises" :key="exercise.id">
            <button
              class="flex min-h-[60px] w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition"
              :class="isSelected(exercise.id)
                ? 'border-zinc-900 dark:border-[#FAFAFA] bg-zinc-50 dark:bg-[#18181B]'
                : 'border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] hover:bg-zinc-50 dark:hover:bg-[#18181B]'"
              type="button"
              :aria-pressed="isSelected(exercise.id)"
              @click="toggleExercise(exercise)"
            >
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium text-zinc-950 dark:text-[#FAFAFA]">{{ exercise.name }}</span>
                <span class="mt-0.5 block truncate text-xs text-zinc-500 dark:text-[#A1A1AA]">
                  {{ [exercise.muscle_group, exercise.equipment].filter(Boolean).join(' · ') || exercise.description || 'Exercise' }}
                </span>
              </span>
              <span
                class="grid size-5 shrink-0 place-items-center rounded border text-[11px] font-bold"
                :class="isSelected(exercise.id)
                  ? 'border-zinc-950 bg-zinc-950 text-white dark:border-[#FAFAFA] dark:bg-[#FAFAFA] dark:text-[#0A0A0B]'
                  : 'border-zinc-300 dark:border-zinc-600 text-transparent'"
                aria-hidden="true"
              >
                ✓
              </span>
            </button>
          </li>
        </ul>

        <div
          v-if="exercises.length"
          class="mt-4 flex flex-col gap-3 border-t border-zinc-200 dark:border-[#26262A] pt-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p class="text-xs text-zinc-500 dark:text-[#A1A1AA] tabular-nums" aria-live="polite">
            Showing {{ firstVisibleExercise }}–{{ lastVisibleExercise }} · Page {{ page }}
          </p>
          <nav class="flex items-center gap-2" aria-label="Exercise pages">
            <button
              class="h-8 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B] disabled:cursor-not-allowed disabled:opacity-50"
              type="button"
              :disabled="page === 1 || isSearching"
              @click="loadExercises(searchQuery, page - 1)"
            >
              Previous
            </button>
            <button
              class="h-8 rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#161618] px-3 text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B] disabled:cursor-not-allowed disabled:opacity-50"
              type="button"
              :disabled="!hasNextPage || isSearching"
              @click="loadExercises(searchQuery, page + 1)"
            >
              Next
            </button>
          </nav>
        </div>

        <button
          class="mt-5 inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-zinc-600 dark:text-[#A1A1AA] transition hover:bg-zinc-100 dark:hover:bg-[#18181B] hover:text-zinc-950 dark:hover:text-[#FAFAFA]"
          type="button"
          :aria-expanded="showExerciseForm"
          @click="showExerciseForm = !showExerciseForm"
        >
          {{ showExerciseForm ? '− Cancel adding an exercise' : '+ Add a custom exercise' }}
        </button>
        <form
          v-if="showExerciseForm"
          class="mt-3 rounded-lg border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] p-4"
          @submit.prevent="addCustomExercise"
        >
          <h3 class="text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">New exercise</h3>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <label class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA] sm:col-span-2">
              Name
              <input
                v-model="newExercise.name"
                class="mt-1 h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-3 text-sm font-normal text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-400 dark:focus:border-zinc-500"
                maxlength="100"
                required
              >
            </label>
            <label class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">
              Muscle group
              <input
                v-model="newExercise.muscleGroup"
                class="mt-1 h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-3 text-sm font-normal text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-400 dark:focus:border-zinc-500"
                maxlength="50"
              >
            </label>
            <label class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">
              Equipment
              <input
                v-model="newExercise.equipment"
                class="mt-1 h-9 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-3 text-sm font-normal text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-400 dark:focus:border-zinc-500"
                maxlength="50"
              >
            </label>
            <label class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA] sm:col-span-2">
              Description
              <textarea
                v-model="newExercise.description"
                class="mt-1 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-3 py-2 text-sm font-normal text-zinc-950 dark:text-[#FAFAFA] outline-none focus:border-zinc-400 dark:focus:border-zinc-500"
                rows="2"
              />
            </label>
          </div>
          <p v-if="exerciseFormError" class="mt-3 text-sm text-rose-700 dark:text-rose-400" role="alert">{{ exerciseFormError }}</p>
          <button
            class="mt-3 h-9 rounded-md bg-zinc-950 px-3.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-wait disabled:opacity-60 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
            type="submit"
            :disabled="isCreatingExercise"
          >
            {{ isCreatingExercise ? 'Adding…' : 'Add and select exercise' }}
          </button>
        </form>
      </section>

      <aside class="h-fit rounded-lg border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] p-5">
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-sm font-semibold text-zinc-950 dark:text-[#FAFAFA]">Selected exercises</h2>
          <span class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-2 py-0.5 text-xs font-medium text-zinc-600 dark:text-[#A1A1AA] tabular-nums">
            {{ selectedExercises.length }}
          </span>
        </div>
        <p v-if="!selectedExercises.length" class="mt-4 rounded-md border border-dashed border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] px-4 py-5 text-center text-xs text-zinc-500 dark:text-[#A1A1AA]">
          No exercises selected.
        </p>
        <ol v-else class="mt-4 space-y-2.5">
          <li
            v-for="(item, index) in selectedExercises"
            :key="item.exercise.id"
            class="rounded-md border border-zinc-200 dark:border-[#26262A] bg-zinc-50 dark:bg-[#161618] p-2.5"
          >
            <div class="flex items-center gap-2.5">
              <span class="grid size-6 shrink-0 place-items-center rounded border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] text-xs font-semibold text-zinc-600 dark:text-[#A1A1AA] tabular-nums">{{ index + 1 }}</span>
              <span class="min-w-0 flex-1 truncate text-sm font-medium text-zinc-900 dark:text-[#FAFAFA]">{{ item.exercise.name }}</span>
              <button
                class="grid size-6 shrink-0 place-items-center rounded text-zinc-400 dark:text-zinc-500 transition hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-400"
                type="button"
                :aria-label="`Remove ${item.exercise.name}`"
                @click="toggleExercise(item.exercise)"
              >
                ×
              </button>
            </div>
            <textarea
              v-model="item.description"
              class="mt-2 w-full rounded-md border border-zinc-200 dark:border-[#26262A] bg-white dark:bg-[#121214] px-2.5 py-1.5 text-xs font-normal text-zinc-950 dark:text-[#FAFAFA] outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:border-zinc-400 dark:focus:border-zinc-500"
              placeholder="Optional notes (sets, reps, cues)"
              rows="2"
            />
          </li>
        </ol>
        <p v-if="createError" class="mt-4 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-800 dark:text-rose-300" role="alert">
          {{ createError }}
          <NuxtLink
            v-if="createdWorkoutId"
            class="ml-1 font-medium underline"
            :to="`/workouts/${createdWorkoutId}`"
          >
            View created plan
          </NuxtLink>
        </p>
        <button
          class="mt-5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
          type="button"
          :disabled="!workoutName.trim() || !selectedExercises.length || isSaving || isLoadingWorkout || Boolean(createdWorkoutId)"
          @click="save"
        >
          {{ isSaving ? (isEditing ? 'Saving workout…' : 'Creating workout…') : (isEditing ? 'Save changes' : 'Create workout') }}
          <span v-if="!isSaving" aria-hidden="true">→</span>
        </button>
        <p v-if="workoutName.trim() && !selectedExercises.length" class="mt-2 text-center text-xs text-zinc-500 dark:text-[#A1A1AA]">
          Choose at least one exercise.
        </p>
        <p v-else-if="!workoutName.trim()" class="mt-2 text-center text-xs text-zinc-500 dark:text-[#A1A1AA]">
          Enter a workout name to continue.
        </p>
      </aside>
    </div>
  </main>
</template>
