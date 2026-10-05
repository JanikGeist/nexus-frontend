<template>
  <UApp>
    <UContainer>
      <AppHeader />
      <ClientOnly>
        <AiApprovalBanner />
      </ClientOnly>
      <main>
        <slot />
      </main>
    </UContainer>
  </UApp>
</template>
