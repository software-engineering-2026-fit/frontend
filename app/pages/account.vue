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
    <section class="mx-auto max-w-2xl overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-[#26262A] dark:bg-[#121214]">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 bg-zinc-50/70 p-5 sm:p-6 dark:border-[#26262A] dark:bg-[#161618]">
        <div class="flex min-w-0 items-center gap-4">
          <span class="grid size-12 shrink-0 place-items-center rounded-md bg-zinc-950 text-base font-semibold text-white dark:bg-[#FAFAFA] dark:text-[#0A0A0B]">
            {{ auth.user.value?.name.slice(0, 1).toUpperCase() }}
          </span>
          <div class="min-w-0">
            <p class="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Profile</p>
            <h2 v-if="!editMode" class="mt-0.5 truncate text-lg font-semibold text-zinc-950 dark:text-[#FAFAFA]">{{ auth.user.value?.name }}</h2>
            <input
              v-else
              v-model="auth.user.value.name"
              type="text"
              class="mt-1 h-9 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-950 outline-none placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 dark:border-[#26262A] dark:bg-[#121214] dark:text-[#FAFAFA] dark:placeholder:text-zinc-500 dark:focus:border-zinc-500 dark:focus:ring-zinc-500"
            />
            <p class="mt-0.5 truncate text-xs text-zinc-500">{{ auth.user.value?.email }}</p>
          </div>
        </div>
        <div class="flex w-full items-center gap-2 sm:w-auto">
          <button
            v-if="!editMode"
            class="inline-flex h-8 items-center rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-[#26262A] dark:bg-[#121214] dark:text-[#FAFAFA] dark:hover:bg-[#18181B]"
            type="button"
            @click="editMode=true"
          >
            <span>Edit profile</span>
          </button>
          <template v-else>
            <button
              class="inline-flex h-8 items-center rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
              type="button"
              @click="saveChanges()"
            >
              <span>Save</span>
            </button>
            <button
              class="inline-flex h-8 items-center rounded-md px-3 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
              type="button"
              @click="editMode=false"
            >
              <span>Cancel</span>
            </button>
          </template>
        </div>
      </div>

      <div class="p-5 sm:p-6">
        <div v-if="editMode" class="mb-6">
          <h3 class="text-sm font-medium text-zinc-950 dark:text-[#FAFAFA]">Change password</h3>
          <form class="mt-3 grid gap-3 sm:grid-cols-3" @submit.prevent="changePassword">
            <label class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">
              Current password
              <input
                v-model="currentPassword"
                class="mt-1.5 h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-950 outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:focus:border-zinc-500 dark:focus:ring-zinc-500"
                type="password"
                autocomplete="current-password"
                required
              >
            </label>
            <label class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">
              New password
              <input
                v-model="newPassword"
                class="mt-1.5 h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-950 outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:focus:border-zinc-500 dark:focus:ring-zinc-500"
                type="password"
                minlength="8"
                autocomplete="new-password"
                required
              >
            </label>
            <label class="text-xs font-medium text-zinc-600 dark:text-[#A1A1AA]">
              Confirm new password
              <input
                v-model="confirmPassword"
                class="mt-1.5 h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-950 outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:focus:border-zinc-500 dark:focus:ring-zinc-500"
                type="password"
                minlength="8"
                autocomplete="new-password"
                required
              >
            </label>
            <p v-if="passwordError" class="text-xs font-medium text-rose-700 sm:col-span-3 dark:text-rose-400" role="alert">{{ passwordError }}</p>
            <p v-if="passwordSuccess" class="text-xs font-medium text-emerald-700 sm:col-span-3 dark:text-emerald-400" role="status">{{ passwordSuccess }}</p>
            <div class="sm:col-span-3">
              <button
                class="inline-flex h-9 items-center rounded-md bg-zinc-950 px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-wait disabled:opacity-60 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
                type="submit"
                :disabled="isChangingPassword"
              >
                {{ isChangingPassword ? 'Updating…' : 'Update password' }}
              </button>
            </div>
          </form>
        </div>
        <div :class="editMode ? 'border-t border-zinc-200 pt-5 dark:border-[#26262A]' : ''">
          <h3 class="text-sm font-medium text-rose-700 dark:text-rose-400">Danger zone</h3>
          <p class="mt-1 text-xs text-zinc-500">
            Deleting your account removes your profile, workout plans, sessions, and social links.
          </p>
          <button
            class="mt-3 inline-flex h-9 items-center justify-center rounded-md border border-rose-300 bg-white px-4 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-900/70 dark:bg-[#161618] dark:text-rose-400 dark:hover:bg-rose-950/30"
            type="button"
            @click="showDeleteConfirm = true"
          >
            Delete account
          </button>
        </div>
      </div>
    </section>

    <div
      v-if="showDeleteConfirm"
      class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-title"
    >
      <section class="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-5 dark:border-[#26262A] dark:bg-[#121214]">
        <h2 id="delete-account-title" class="text-base font-semibold text-zinc-950 dark:text-[#FAFAFA]">Delete account?</h2>
        <p class="mt-2 text-sm text-zinc-600 dark:text-[#A1A1AA]">
          This permanently deletes your account and all workout history. This action cannot be undone.
        </p>
        <p v-if="deleteError" class="mt-3 text-xs font-medium text-rose-700 dark:text-rose-400" role="alert">{{ deleteError }}</p>
        <div class="mt-5 flex justify-end gap-2">
          <button
            class="inline-flex h-9 items-center rounded-md border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 disabled:opacity-60 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:hover:bg-[#18181B]"
            type="button"
            :disabled="isDeletingAccount"
            @click="showDeleteConfirm = false"
          >
            Cancel
          </button>
          <button
            class="inline-flex h-9 items-center rounded-md bg-rose-700 px-4 text-sm font-medium text-white transition-colors hover:bg-rose-800 disabled:cursor-wait disabled:opacity-60"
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
