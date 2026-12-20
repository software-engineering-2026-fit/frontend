<script setup lang="ts">
import { messageFrom } from '../composables/useAuth'

const auth = useAuth()
const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const passwordError = ref<string | null>(null)
const passwordSuccess = ref<string | null>(null)
const isChangingPassword = ref(false)
const showDeleteConfirm = ref(false)
const deleteError = ref<string | null>(null)
const isDeletingAccount = ref(false)

useHead({ title: 'Account | L.O.G.' })

async function changePassword() {
  passwordError.value = null
  passwordSuccess.value = null
  if (!currentPassword.value || !newPassword.value) {
    passwordError.value = 'Enter your current password and a new password.'
    return
  }
  if (newPassword.value.length < 8) {
    passwordError.value = 'New password must be at least 8 characters.'
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    passwordError.value = 'New passwords do not match.'
    return
  }
  isChangingPassword.value = true
  try {
    await auth.changePassword(currentPassword.value, newPassword.value)
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    passwordSuccess.value = 'Password changed successfully.'
  } catch (error) {
    passwordError.value = messageFrom(error)
  } finally {
    isChangingPassword.value = false
  }
}

async function confirmDeleteAccount() {
  deleteError.value = null
  isDeletingAccount.value = true
  try {
    await auth.deleteAccount()
    await navigateTo('/login')
  } catch (error) {
    deleteError.value = messageFrom(error)
  } finally {
    isDeletingAccount.value = false
  }
}

let editMode = ref(false)

async function saveChanges() {
    
  try {
    await auth.editUserProfile(auth.user.value?.name)
  } catch (error) {
    console.error('Error saving changes:', error)
  } finally {
    editMode.value = false
  }
}

</script>

<template>
  <main class="mx-auto w-full max-w-4xl px-4 pb-16 pt-10 sm:px-6 lg:px-8">
    <header class="mb-7">
      <h1 class="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50 sm:text-4xl">Account</h1>
    </header>

    <section class="max-w-2xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-slate-900">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 bg-violet-50 dark:bg-violet-950/40 p-5 sm:p-7">
        <div class="flex min-w-0 items-center gap-4">
          <span class="grid size-14 shrink-0 place-items-center rounded-sm bg-violet-700 text-xl font-bold text-white">
            {{ auth.user.value?.name.slice(0, 1).toUpperCase() }}
          </span>
          <div class="min-w-0">
            <p class="text-xs font-semibold uppercase tracking-wider text-violet-800 dark:text-violet-300">Profile</p>
            <h2 v-if="!editMode" class="mt-1 truncate text-xl font-bold text-slate-900 dark:text-slate-100">{{ auth.user.value?.name }}</h2>
            <input
              v-else
              v-model="auth.user.value.name"
              type="text"
              class="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 shadow-sm placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 sm:text-base"
            />
            <p class="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">{{ auth.user.value?.email }}</p>
          </div>
        </div>
        <div class="flex w-full items-center gap-4 sm:w-auto">
          <button
            v-if="!editMode"
            class="inline-flex h-9 items-center text-sm font-semibold text-violet-800 dark:text-violet-300 hover:text-violet-950 hover:underline"
            type="button"
            @click="editMode=true"
          >
            <span>Edit profile</span>
          </button>
          <template v-else>
            <button
              class="inline-flex h-9 items-center text-sm font-semibold text-violet-800 dark:text-violet-300 hover:text-violet-950 hover:underline"
              type="button"
              @click="saveChanges()"
            >
              <span>Save</span>
            </button>
            <button
              class="inline-flex h-9 items-center text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-50 hover:underline"
              type="button"
              @click="editMode=false"
            >
              <span>Cancel</span>
            </button>
          </template>
        </div>
      </div>

      <div class="p-5 sm:p-7">
        <div v-if="editMode" class="mb-5">
          <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Change password</h3>
          <form class="mt-3 grid gap-3 sm:grid-cols-3" @submit.prevent="changePassword">
            <label class="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Current password
              <input
                v-model="currentPassword"
                class="mt-1 min-h-11 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60"
                type="password"
                autocomplete="current-password"
                required
              >
            </label>
            <label class="text-xs font-semibold text-slate-700 dark:text-slate-300">
              New password
              <input
                v-model="newPassword"
                class="mt-1 min-h-11 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60"
                type="password"
                minlength="8"
                autocomplete="new-password"
                required
              >
            </label>
            <label class="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Confirm new password
              <input
                v-model="confirmPassword"
                class="mt-1 min-h-11 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-900/60"
                type="password"
                minlength="8"
                autocomplete="new-password"
                required
              >
            </label>
            <p v-if="passwordError" class="text-sm text-rose-800 dark:text-rose-300 sm:col-span-3" role="alert">{{ passwordError }}</p>
            <p v-if="passwordSuccess" class="text-sm text-emerald-800 dark:text-emerald-300 sm:col-span-3" role="status">{{ passwordSuccess }}</p>
            <div class="sm:col-span-3">
              <button
                class="min-h-11 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-wait disabled:opacity-60"
                type="submit"
                :disabled="isChangingPassword"
              >
                {{ isChangingPassword ? 'Updating…' : 'Update password' }}
              </button>
            </div>
          </form>
        </div>
        <div :class="editMode ? 'mt-6 border-t border-rose-200 dark:border-rose-900/60 pt-5' : ''">
          <h3 class="text-sm font-semibold text-rose-800 dark:text-rose-300">Danger zone</h3>
          <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Deleting your account removes your profile, workout plans, sessions, and social links.
          </p>
          <button
            class="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-rose-800 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            type="button"
            @click="showDeleteConfirm = true"
          >
            Delete account
          </button>
        </div>
      </div>
    </section>

    <div v-if="showDeleteConfirm" class="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
      <section class="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-5 shadow-xl">
        <h2 id="delete-account-title" class="text-lg font-bold text-slate-900 dark:text-slate-100">Delete account?</h2>
        <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">
          This permanently deletes your account and all workout history. This action cannot be undone.
        </p>
        <p v-if="deleteError" class="mt-3 text-sm text-rose-800 dark:text-rose-300" role="alert">{{ deleteError }}</p>
        <div class="mt-5 flex justify-end gap-2">
          <button
            class="min-h-10 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300"
            type="button"
            :disabled="isDeletingAccount"
            @click="showDeleteConfirm = false"
          >
            Cancel
          </button>
          <button
            class="min-h-10 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:cursor-wait disabled:opacity-60"
            type="button"
            :disabled="isDeletingAccount"
            @click="confirmDeleteAccount"
          >
            {{ isDeletingAccount ? 'Deleting…' : 'Delete my account' }}
          </button>
        </div>
      </section>
    </div>
  </main>
</template>
