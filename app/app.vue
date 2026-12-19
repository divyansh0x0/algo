<script lang="ts" setup>
import AppLayout from './components/layout/AppLayout.vue';
import AppHeader from './components/layout/AppHeader.vue';

useThemeManager();
</script>

<template>
    <AppLayout>
        <template #header>
            <AppHeader />
        </template>

        <NuxtPage />
    </AppLayout>
</template>

<style scoped></style>
