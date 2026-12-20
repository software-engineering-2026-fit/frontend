<template>
  <ClientOnly>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <template #fallback>
      <main class="grid min-h-screen place-items-center bg-white dark:bg-slate-900 px-4">
        <p class="border border-slate-300 dark:border-slate-600 px-6 py-4 text-sm font-medium text-slate-500 dark:text-slate-400">
          Loading L.O.G.…
        </p>
      </main>
    </template>
  </ClientOnly>
</template>
