<template>
  <UApp>
    <!-- Same chrome as the default layout, but without UContainer's max-width.
         For pages whose value scales with screen area (a map, a dashboard) the
         cap that keeps prose readable just wastes space. Padding still matches
         UContainer's so the header lines up with the rest of the app, and it
         stays fully responsive on small screens. -->
    <div class="w-full px-4 sm:px-6 lg:px-8">
      <AppHeader />
      <ClientOnly>
        <AiApprovalBanner />
      </ClientOnly>
      <main>
        <slot />
      </main>
    </div>
  </UApp>
</template>
