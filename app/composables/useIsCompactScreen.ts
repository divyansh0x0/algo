import { onBeforeUnmount, onMounted, ref } from 'vue';

const COMPACT_QUERY = '(max-width: 640px)';

export function useIsCompactScreen() {
    const isCompact = ref(false);
    let mediaQuery: MediaQueryList | null = null;

    function handleChange(event: MediaQueryListEvent) {
        isCompact.value = event.matches;
    }

    onMounted(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return;
        }
        mediaQuery = window.matchMedia(COMPACT_QUERY);
        isCompact.value = mediaQuery.matches;
        mediaQuery.addEventListener('change', handleChange);
    });

    onBeforeUnmount(() => {
        mediaQuery?.removeEventListener('change', handleChange);
        mediaQuery = null;
    });

    return isCompact;
}
