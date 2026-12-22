<script setup lang="ts">
const auth = useAuth()
const mode = ref<'login' | 'register'>('login')
const name = ref('')
const email = ref('')
const password = ref('')

const isSubmitting = computed(() => auth.isSigningIn.value || auth.isRegistering.value)

useHead(() => ({
  title: mode.value === 'login' ? 'Sign in | L.O.G.' : 'Create account | L.O.G.'
}))

async function submitLogin() {
  const signedIn = await auth.signIn(email.value, password.value)
  if (signedIn) {
    await navigateTo('/workouts')
  }
}

async function submitRegistration() {
  const registered = await auth.register(name.value, email.value, password.value)
  if (registered) {
    await navigateTo('/workouts')
  }
}

function setMode(nextMode: 'login' | 'register') {
  mode.value = nextMode
  auth.errorMessage.value = null
}
</script>

<template>
  <main class="mx-auto grid min-h-screen w-full max-w-5xl items-center gap-12 px-4 py-12 sm:px-6 md:grid-cols-2 lg:px-8">
    <section class="hidden md:block">
      <p class="mb-6 text-sm font-bold uppercase tracking-[0.24em] text-zinc-950 dark:text-[#FAFAFA]">L.O.G.</p>
      <h1 class="max-w-lg text-4xl font-semibold leading-tight tracking-tight text-zinc-950 lg:text-5xl dark:text-[#FAFAFA]">
        Workout training
      </h1>
      <p class="mt-3 max-w-sm text-sm leading-6 text-zinc-600 dark:text-[#A1A1AA]">
        Plans and workout history.
      </p>
    </section>

    <section
      class="mx-auto w-full max-w-sm rounded-lg border border-zinc-200 bg-white p-6 sm:p-8 dark:border-[#26262A] dark:bg-[#121214]"
      aria-labelledby="login-title"
    >
      <p class="mb-5 text-xs font-bold uppercase tracking-[0.22em] text-zinc-950 md:hidden dark:text-[#FAFAFA]">L.O.G.</p>
      <h2 id="login-title" class="text-xl font-semibold tracking-tight text-zinc-950 dark:text-[#FAFAFA]">
        {{ mode === 'login' ? 'Sign in' : 'Create account' }}
      </h2>

      <form v-if="mode === 'register'" class="mt-6 grid" @submit.prevent="submitRegistration">
        <label class="mb-1.5 text-xs font-medium text-zinc-700 dark:text-[#A1A1AA]" for="name">Name</label>
        <input
          id="name"
          v-model="name"
          class="mb-4 h-10 rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-950 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:placeholder:text-zinc-500 dark:focus:border-zinc-500 dark:focus:ring-zinc-500"
          type="text"
          name="name"
          autocomplete="name"
          placeholder="Your name"
          required
          :disabled="isSubmitting"
        >
        <label class="mb-1.5 text-xs font-medium text-zinc-700 dark:text-[#A1A1AA]" for="email">Email address</label>
        <input
          id="email"
          v-model="email"
          class="mb-4 h-10 rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-950 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:placeholder:text-zinc-500 dark:focus:border-zinc-500 dark:focus:ring-zinc-500"
          type="email"
          name="email"
          autocomplete="username"
          placeholder="you@example.com"
          required
          :disabled="isSubmitting"
        >
        <label class="mb-1.5 text-xs font-medium text-zinc-700 dark:text-[#A1A1AA]" for="password">Password</label>
        <input
          id="password"
          v-model="password"
          class="h-10 rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-950 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:placeholder:text-zinc-500 dark:focus:border-zinc-500 dark:focus:ring-zinc-500"
          type="password"
          name="password"
          autocomplete="current-password"
          :placeholder="mode === 'register' ? 'Create a password' : 'Enter your password'"
          required
          :disabled="isSubmitting"
        >
        <p
          v-if="auth.errorMessage.value"
          class="mt-4 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-400"
          role="alert"
        >
          {{ auth.errorMessage.value }}
        </p>
        <button
          class="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-zinc-950 px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-wait disabled:opacity-60 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
          type="submit"
          :disabled="isSubmitting"
        >
          {{ auth.isRegistering.value ? 'Creating account…' : auth.isSigningIn.value ? 'Signing in…' : 'Create account' }}
          <svg v-if="!isSubmitting" class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M4 10h12m-5-5 5 5-5 5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" />
          </svg>
        </button>
      </form>

      <form v-else class="mt-6 grid" @submit.prevent="submitLogin">
        <label class="mb-1.5 text-xs font-medium text-zinc-700 dark:text-[#A1A1AA]" for="email">Email address</label>
        <input
          id="email"
          v-model="email"
          class="mb-4 h-10 rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-950 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:placeholder:text-zinc-500 dark:focus:border-zinc-500 dark:focus:ring-zinc-500"
          type="email"
          name="email"
          autocomplete="username"
          placeholder="you@example.com"
          required
          :disabled="isSubmitting"
        >
        <label class="mb-1.5 text-xs font-medium text-zinc-700 dark:text-[#A1A1AA]" for="password">Password</label>
        <input
          id="password"
          v-model="password"
          class="h-10 rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-950 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 dark:border-[#26262A] dark:bg-[#161618] dark:text-[#FAFAFA] dark:placeholder:text-zinc-500 dark:focus:border-zinc-500 dark:focus:ring-zinc-500"
          type="password"
          name="password"
          autocomplete="current-password"
          placeholder="Enter your password"
          required
          :disabled="isSubmitting"
        >
        <p
          v-if="auth.errorMessage.value"
          class="mt-4 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-400"
          role="alert"
        >
          {{ auth.errorMessage.value }}
        </p>
        <button
          class="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-zinc-950 px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-wait disabled:opacity-60 dark:bg-[#FAFAFA] dark:text-[#0A0A0B] dark:hover:bg-[#E4E4E7]"
          type="submit"
          :disabled="isSubmitting"
        >
          {{ isSubmitting ? 'Signing in…' : 'Sign in' }}
          <svg v-if="!isSubmitting" class="size-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M4 10h12m-5-5 5 5-5 5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" />
          </svg>
        </button>
      </form>

      <p class="mt-6 border-t border-zinc-200 pt-5 text-center text-xs text-zinc-500 dark:border-[#26262A]">
        {{ mode === 'login' ? 'New to L.O.G.?' : 'Already have an account?' }}
        <button
          class="ml-1 font-medium text-zinc-950 underline underline-offset-4 transition-colors hover:text-zinc-600 dark:text-[#FAFAFA] dark:hover:text-[#A1A1AA]"
          type="button"
          @click="setMode(mode === 'login' ? 'register' : 'login')"
        >
          {{ mode === 'login' ? 'Create an account' : 'Sign in' }}
        </button>
      </p>
    </section>
  </main>
</template>
