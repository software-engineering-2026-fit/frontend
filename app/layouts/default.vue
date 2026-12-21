<script setup lang="ts">
const auth = useAuth()
const route = useRoute()
const offlineQueue = useOfflineQueue()
const workoutData = useWorkouts()
const api = useWorkoutApi()
const isOnline = ref(true)
const accountMenuOpen = ref(false)
const accountMenuRef = ref<HTMLElement | null>(null)
const { isDark, initTheme, toggleTheme } = useTheme()

initTheme()

async function syncOfflineChanges() {
  if (!navigator.onLine || !auth.user.value) return
  const synced = await offlineQueue.syncPending()
  if (synced > 0) {
    await Promise.all([
      workoutData.loadWorkouts(),
      workoutData.loadWorkoutLogs(),
      api.searchExercises('', 100, 0).catch(() => {})
    ])
  }
}

function updateOnlineStatus() {
  const wasOffline = !isOnline.value
  isOnline.value = navigator.onLine
  if (isOnline.value && (wasOffline || offlineQueue.pendingCount.value > 0)) {
    void syncOfflineChanges()
  }
}

function closeAccountMenu(event: MouseEvent) {
  if (accountMenuRef.value && !accountMenuRef.value.contains(event.target as Node)) {
    accountMenuOpen.value = false
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') accountMenuOpen.value = false
}

watch(() => route.path, () => {
  accountMenuOpen.value = false
})

watch(() => auth.user.value?.id, () => {
  offlineQueue.loadQueue(true)
  if (isOnline.value && offlineQueue.pendingCount.value > 0) {
    void syncOfflineChanges()
  }
})

onMounted(() => {
  offlineQueue.loadQueue()
  updateOnlineStatus()
  window.addEventListener('online', updateOnlineStatus)
  window.addEventListener('offline', updateOnlineStatus)
  document.addEventListener('click', closeAccountMenu)
  document.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('online', updateOnlineStatus)
  window.removeEventListener('offline', updateOnlineStatus)
  document.removeEventListener('click', closeAccountMenu)
  document.removeEventListener('keydown', handleKeydown)
})

async function signOut() {
  auth.signOut()
  await navigateTo('/login')
}
</script>

<template>
  <div class="min-h-screen bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
    <header v-if="route.path !== '/login'" class="sticky top-0 z-20 border-b border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900">
      <div class="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <nav class="flex h-full items-center gap-1" aria-label="Main navigation">
          <NuxtLink
            class="inline-flex h-full items-center px-2"
            active-class="!text-violet-800 dark:!text-violet-300"
            to="/"
            aria-label="Home"
            title="Home"
          >
            <img class="size-10 rounded-lg" src="/icon.svg" alt="" aria-hidden="true">
          </NuxtLink>
          <NuxtLink
            class="inline-flex h-full items-center border-b-2 border-transparent px-3 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-950 dark:hover:text-slate-50"
            active-class="!border-violet-700 !text-slate-950 dark:!text-slate-50"
            to="/workouts"
          >
            Workouts
          </NuxtLink>
          <NuxtLink
            v-if="auth.user.value"
            class="inline-flex h-full items-center border-b-2 border-transparent px-3 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-950 dark:hover:text-slate-50"
            active-class="!border-violet-700 !text-slate-950 dark:!text-slate-50"
            to="/social"
          >
            Social
          </NuxtLink>
          <NuxtLink
            v-if="auth.user.value"
            class="inline-flex h-full items-center border-b-2 border-transparent px-3 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-950 dark:hover:text-slate-50"
            active-class="!border-violet-700 !text-slate-950 dark:!text-slate-50"
            to="/data"
          >
            Data
          </NuxtLink>
        </nav>

        <div class="flex items-center gap-2">
          <template v-if="auth.user.value">
            <NuxtLink
              class="inline-flex h-9 shrink-0 items-center px-2 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-50 hover:underline sm:px-3"
              :class="{ 'text-violet-800 dark:text-violet-300': route.path.startsWith('/profile') }"
              to="/profile"
            >
              Profile
            </NuxtLink>
            <NuxtLink
              class="grid size-9 shrink-0 place-items-center text-slate-700 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-violet-950/40 hover:text-violet-800 dark:hover:text-violet-300"
              active-class="!text-violet-800 dark:!text-violet-300"
              to="/calendar"
              aria-label="Workout calendar"
            >
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="4" y="6" width="16" height="14" rx="2" />
                <path d="M8 4v4M16 4v4M4 10h16M9 14h2v2H9z" />
              </svg>
            </NuxtLink>
            <div ref="accountMenuRef" class="relative">
              <button
                class="grid size-9 shrink-0 place-items-center text-slate-700 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-violet-950/40 hover:text-violet-800 dark:hover:text-violet-300"
                :class="{ 'text-violet-800 dark:text-violet-300': route.path.startsWith('/account') || accountMenuOpen }"
                type="button"
                aria-label="Account and display settings"
                aria-haspopup="menu"
                :aria-expanded="accountMenuOpen"
                title="Account"
                @click="accountMenuOpen = !accountMenuOpen"
              >
                <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
                </svg>
              </button>
              <div
                v-if="accountMenuOpen"
                class="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-1 shadow-lg"
                role="menu"
              >
                <NuxtLink
                  class="block px-4 py-2 text-left text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-violet-950/40"
                  to="/account"
                  role="menuitem"
                  @click="accountMenuOpen = false"
                >
                  Account
                </NuxtLink>
                <div class="my-1 border-t border-slate-100 dark:border-slate-800" aria-hidden="true" />
                <button
                  class="flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-violet-950/40"
                  type="button"
                  role="menuitemcheckbox"
                  :aria-checked="isDark"
                  @click="toggleTheme"
                >
                  <span>Dark mode</span>
                  <span
                    class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
                    :class="isDark ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-600'"
                    aria-hidden="true"
                  >
                    <span
                      class="inline-block size-4 rounded-full bg-white dark:bg-white shadow transition-transform"
                      :class="isDark ? 'translate-x-4' : 'translate-x-0.5'"
                    />
                  </span>
                </button>
              </div>
            </div>
            <NuxtLink
              v-if="auth.user.value.is_admin"
              class="hidden h-9 items-center px-3 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-50 hover:underline sm:inline-flex"
              to="/admin"
            >
              Admin
            </NuxtLink>
            <button
              class="inline-flex h-9 shrink-0 items-center justify-center gap-2 px-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-slate-50"
              type="button"
              @click="signOut"
            >
              <svg class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M8 3H4.5A1.5 1.5 0 0 0 3 4.5v11A1.5 1.5 0 0 0 4.5 17H8m4-3 4-4-4-4m4 4H7" />
              </svg>
              <span>Sign out</span>
            </button>
          </template>
          <NuxtLink
            v-else
            class="inline-flex min-h-9 items-center justify-center bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800"
            to="/login"
          >
            Sign in
          </NuxtLink>
        </div>
      </div>
    </header>

    <div
      v-if="!isOnline"
      class="border-b border-amber-100 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-2 text-center text-xs font-semibold text-amber-900 dark:text-amber-200"
      role="status"
    >
      You are offline. Changes are saved locally and will sync when you reconnect.
      <span v-if="offlineQueue.pendingCount.value > 0">
        ({{ offlineQueue.pendingCount.value }} pending)
      </span>
    </div>
    <div
      v-else-if="offlineQueue.isSyncing.value || offlineQueue.pendingCount.value > 0"
      class="flex flex-wrap items-center justify-center gap-3 border-b border-violet-200 dark:border-violet-800/60 bg-violet-50 dark:bg-violet-950/40 px-4 py-2 text-center text-xs font-semibold text-violet-900 dark:text-violet-200"
      role="status"
    >
      <span v-if="offlineQueue.isSyncing.value">
        Syncing {{ offlineQueue.pendingCount.value }} pending {{ offlineQueue.pendingCount.value === 1 ? 'change' : 'changes' }}…
      </span>
      <span v-else-if="offlineQueue.syncError.value">
        {{ offlineQueue.pendingCount.value }} unsynced {{ offlineQueue.pendingCount.value === 1 ? 'change' : 'changes' }} — {{ offlineQueue.syncError.value }}
      </span>
      <span v-else>
        {{ offlineQueue.pendingCount.value }} pending {{ offlineQueue.pendingCount.value === 1 ? 'change' : 'changes' }} waiting to sync.
      </span>
      <button
        v-if="!offlineQueue.isSyncing.value"
        class="rounded-md border border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-violet-800 dark:text-violet-200 hover:bg-violet-100 dark:hover:bg-violet-900/50"
        type="button"
        @click="syncOfflineChanges"
      >
        Sync now
      </button>
      <button
        v-if="!offlineQueue.isSyncing.value && offlineQueue.syncError.value"
        class="rounded-md border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
        type="button"
        @click="offlineQueue.discardNextFailed"
      >
        Discard failed
      </button>
    </div>

    <NuxtPage />
  </div>
</template>
