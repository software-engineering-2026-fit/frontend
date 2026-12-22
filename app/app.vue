<template>
  <ClientOnly>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <template #fallback>
      <main class="grid min-h-screen place-items-center bg-[#FAFAFA] px-4 dark:bg-[#0A0A0B]">
        <p class="rounded-lg border border-zinc-200 px-6 py-4 text-sm font-medium text-zinc-500 dark:border-[#26262A] dark:text-[#A1A1AA]">
          Loading L.O.G.…
        </p>
      </main>
    </template>
  </ClientOnly>
</template>
