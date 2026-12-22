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
  <div class="min-h-screen bg-[#FAFAFA] text-zinc-950 dark:bg-[#0A0A0B] dark:text-[#FAFAFA]">
    <header
      v-if="route.path !== '/login'"
      class="sticky top-0 z-20 border-b border-zinc-200 bg-[#FAFAFA] dark:border-[#26262A] dark:bg-[#0A0A0B]"
    >
      <div class="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        <div class="flex h-full min-w-0 items-center gap-2.5 sm:gap-6">
          <NuxtLink
            class="inline-flex h-full shrink-0 items-center text-sm font-bold uppercase tracking-[0.14em] text-zinc-950 transition-opacity hover:opacity-75 focus:outline-none sm:tracking-[0.2em] dark:text-[#FAFAFA]"
            to="/"
            aria-label="L.O.G. home"
            title="Home"
          >
            L.O.G.
          </NuxtLink>

          <nav class="flex h-full items-center gap-0.5 sm:gap-1" aria-label="Main navigation">
            <NuxtLink
              class="inline-flex h-full items-center border-b-2 border-transparent px-1.5 text-[13px] font-medium text-zinc-600 transition-colors hover:text-zinc-950 sm:px-3 sm:text-sm dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
              active-class="!border-zinc-950 !text-zinc-950 dark:!border-[#FAFAFA] dark:!text-[#FAFAFA]"
              to="/workouts"
            >
              Workouts
            </NuxtLink>
            <NuxtLink
              v-if="auth.user.value"
              class="inline-flex h-full items-center border-b-2 border-transparent px-1.5 text-[13px] font-medium text-zinc-600 transition-colors hover:text-zinc-950 sm:px-3 sm:text-sm dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
              active-class="!border-zinc-950 !text-zinc-950 dark:!border-[#FAFAFA] dark:!text-[#FAFAFA]"
              to="/social"
            >
              Social
            </NuxtLink>
            <NuxtLink
              v-if="auth.user.value"
              class="inline-flex h-full items-center border-b-2 border-transparent px-1.5 text-[13px] font-medium text-zinc-600 transition-colors hover:text-zinc-950 sm:px-3 sm:text-sm dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
              active-class="!border-zinc-950 !text-zinc-950 dark:!border-[#FAFAFA] dark:!text-[#FAFAFA]"
              to="/data"
            >
              Data
            </NuxtLink>
          </nav>
        </div>

        <div class="flex shrink-0 items-center gap-1 sm:gap-2">
          <NuxtLink
            v-if="auth.user.value"
            class="grid size-9 shrink-0 place-items-center rounded-md border border-transparent text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
            active-class="!border-zinc-200 !bg-zinc-100 !text-zinc-950 dark:!border-[#26262A] dark:!bg-[#18181B] dark:!text-[#FAFAFA]"
            to="/calendar"
            aria-label="Workout calendar"
            title="Calendar"
          >
            <svg class="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M8 3v4M16 3v4M3 10h18" />
              <circle cx="8" cy="14" r="1" fill="currentColor" stroke="none" />
              <circle cx="12" cy="14" r="1" fill="currentColor" stroke="none" />
              <circle cx="16" cy="14" r="1" fill="currentColor" stroke="none" />
              <circle cx="8" cy="17.5" r="1" fill="currentColor" stroke="none" />
              <circle cx="12" cy="17.5" r="1" fill="currentColor" stroke="none" />
            </svg>
          </NuxtLink>
          <div v-if="auth.user.value" ref="accountMenuRef" class="relative">
            <button
              class="inline-flex h-8 items-center gap-2 rounded-md border border-zinc-200 bg-white pl-1 pr-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:hover:bg-[#18181B] dark:focus:border-zinc-500 dark:focus:ring-zinc-500"
              :class="{ 'bg-zinc-100 dark:bg-[#18181B]': route.path.startsWith('/account') || route.path.startsWith('/profile') || accountMenuOpen }"
              type="button"
              aria-label="Account menu"
              aria-haspopup="menu"
              :aria-expanded="accountMenuOpen"
              title="Account"
              @click="accountMenuOpen = !accountMenuOpen"
            >
              <span class="grid size-6 place-items-center rounded bg-zinc-950 text-[11px] font-semibold text-white dark:bg-[#FAFAFA] dark:text-[#0A0A0B]">
                {{ auth.user.value.name.slice(0, 1).toUpperCase() }}
              </span>
              <span class="hidden max-w-[120px] truncate sm:inline">{{ auth.user.value.name }}</span>
              <svg
                class="size-3.5 text-zinc-500 transition-transform"
                :class="{ 'rotate-180': accountMenuOpen }"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m4 6 4 4 4-4" />
              </svg>
            </button>

            <div
              v-if="accountMenuOpen"
              class="absolute right-0 z-30 mt-2 w-56 rounded-lg border border-zinc-200 bg-white py-1 shadow-lg dark:border-[#26262A] dark:bg-[#121214]"
              role="menu"
            >
              <div class="border-b border-zinc-200 px-3 py-2 dark:border-[#26262A]">
                <p class="truncate text-sm font-medium text-zinc-950 dark:text-[#FAFAFA]">{{ auth.user.value.name }}</p>
                <p class="truncate text-xs text-zinc-500">{{ auth.user.value.email }}</p>
              </div>

              <div class="py-1">
                <NuxtLink
                  class="flex items-center px-3 py-1.5 text-sm text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
                  to="/profile"
                  role="menuitem"
                  @click="accountMenuOpen = false"
                >
                  Profile
                </NuxtLink>
                <NuxtLink
                  class="flex items-center px-3 py-1.5 text-sm text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
                  to="/account"
                  role="menuitem"
                  @click="accountMenuOpen = false"
                >
                  Account
                </NuxtLink>
                <NuxtLink
                  v-if="auth.user.value.is_admin"
                  class="flex items-center px-3 py-1.5 text-sm text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
                  to="/admin"
                  role="menuitem"
                  @click="accountMenuOpen = false"
                >
                  Admin
                </NuxtLink>
              </div>

              <div class="border-t border-zinc-200 py-1 dark:border-[#26262A]">
                <button
                  class="flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-sm text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
                  type="button"
                  role="menuitemcheckbox"
                  :aria-checked="isDark"
                  @click="toggleTheme"
                >
                  <span>Dark mode</span>
                  <span
                    class="relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors"
                    :class="isDark ? 'bg-[#FAFAFA]' : 'bg-zinc-300'"
                    aria-hidden="true"
                  >
                    <span
                      class="inline-block size-3 rounded-full transition-transform"
                      :class="isDark ? 'translate-x-3.5 bg-[#0A0A0B]' : 'translate-x-0.5 bg-white'"
                    />
                  </span>
                </button>
              </div>

              <div class="border-t border-zinc-200 py-1 dark:border-[#26262A]">
                <button
                  class="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
                  type="button"
                  role="menuitem"
                  @click="signOut"
                >
                  <svg class="size-3.5 shrink-0" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M8 3H4.5A1.5 1.5 0 0 0 3 4.5v11A1.5 1.5 0 0 0 4.5 17H8m4-3 4-4-4-4m4 4H7" />
                  </svg>
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </div>

          <NuxtLink
            v-else
            class="inline-flex h-8 items-center justify-center rounded-md bg-zinc-950 px-3 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
            to="/login"
          >
            Sign in
          </NuxtLink>
        </div>
      </div>
    </header>

    <div
      v-if="!isOnline"
      class="flex items-center justify-center gap-2 border-b border-zinc-200 bg-zinc-100 px-4 py-2 text-center text-xs font-medium text-zinc-700 dark:border-[#26262A] dark:bg-[#121214] dark:text-[#A1A1AA]"
      role="status"
    >
      <span class="size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
      <span>
        You are offline. Changes are saved locally and will sync when you reconnect.
        <span v-if="offlineQueue.pendingCount.value > 0" class="text-zinc-950 dark:text-[#FAFAFA]">
          ({{ offlineQueue.pendingCount.value }} pending)
        </span>
      </span>
    </div>
    <div
      v-else-if="offlineQueue.isSyncing.value || offlineQueue.pendingCount.value > 0"
      class="flex flex-wrap items-center justify-center gap-3 border-b border-zinc-200 bg-zinc-100 px-4 py-2 text-center text-xs font-medium text-zinc-700 dark:border-[#26262A] dark:bg-[#121214] dark:text-[#A1A1AA]"
      role="status"
    >
      <span v-if="offlineQueue.isSyncing.value">
        Syncing {{ offlineQueue.pendingCount.value }} pending {{ offlineQueue.pendingCount.value === 1 ? 'change' : 'changes' }}…
      </span>
      <span v-else-if="offlineQueue.syncError.value" class="text-zinc-950 dark:text-[#FAFAFA]">
        {{ offlineQueue.pendingCount.value }} unsynced {{ offlineQueue.pendingCount.value === 1 ? 'change' : 'changes' }} — {{ offlineQueue.syncError.value }}
      </span>
      <span v-else>
        {{ offlineQueue.pendingCount.value }} pending {{ offlineQueue.pendingCount.value === 1 ? 'change' : 'changes' }} waiting to sync.
      </span>
      <button
        v-if="!offlineQueue.isSyncing.value"
        class="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:hover:bg-[#18181B]"
        type="button"
        @click="syncOfflineChanges"
      >
        Sync now
      </button>
      <button
        v-if="!offlineQueue.isSyncing.value && offlineQueue.syncError.value"
        class="rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-900/70 dark:bg-[#161618] dark:text-rose-400 dark:hover:bg-rose-950/30"
        type="button"
        @click="offlineQueue.discardNextFailed"
      >
        Discard failed
      </button>
    </div>

    <NuxtPage />
  </div>
</template>
