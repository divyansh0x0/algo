<script lang="ts" setup>
import AppLayout from './components/layout/AppLayout.vue';
import AppHeader from './components/layout/AppHeader.vue';
import FlatButton from './components/ui/FlatButton.vue';
import SettingsDrawer from './components/feature/settings/SettingsDrawer.vue';

const settingsStore = useSettings();
</script>

<template>
    <AppLayout>
        <template #header>
            <AppHeader>
                <template #settings>
                    <FlatButton
                        variant="ghost"
                        icon="settings"
                        aria-label="Open settings"
                        tooltip="Settings"
                        @click="settingsStore.toggleDrawer"
                    />
                </template>
            </AppHeader>
        </template>

        <NuxtPage />
        <SettingsDrawer />
    </AppLayout>
</template>

<style scoped></style>
