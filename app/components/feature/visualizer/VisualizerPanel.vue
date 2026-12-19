<script lang="ts" setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { Engine, World } from '../../../lib/core/engine';
import { ERMouse } from '../../../lib/core/engine/world/resources';

defineProps({
    empty: {
        type: Boolean,
        default: true,
    },
});

const emit = defineEmits<{
    (event: 'initialized', world: World, ctx: CanvasRenderingContext2D): void;
}>();

const canvas = ref<HTMLCanvasElement | null>(null);
const container = ref<HTMLDivElement | null>(null);
let observer: ResizeObserver | null = null;
const engine = new Engine();
const scene = new World();
engine.attachScene(scene);

onMounted(async () => {
    if (!import.meta.client) return;
    if (!canvas.value || !container.value) return;
    const ctx = canvas.value.getContext('2d');
    if (!ctx) return;

    await nextTick();
    emit('initialized', scene, ctx);

    const updateCanvasSize = () => {
        if (!canvas.value || !ctx || !container.value) return;
        const ratio = window.devicePixelRatio || 1;
        const rect = container.value.getBoundingClientRect();
        const nextWidth = Math.round(rect.width * ratio);
        const nextHeight = Math.round(rect.height * ratio);
        if (ctx.canvas.width === nextWidth && ctx.canvas.height === nextHeight) return;

        ctx.canvas.width = nextWidth;
        ctx.canvas.height = nextHeight;
    };

    updateCanvasSize();
    engine.start();

    observer = new ResizeObserver(updateCanvasSize);
    observer.observe(container.value);
});

onBeforeUnmount(() => {
    observer?.disconnect();
    observer = null;
    scene.getResource(ERMouse)?.dispose();
    engine.stop();
});
</script>

<template>
    <div ref="container" class="visualizer-panel">
        <canvas ref="canvas" class="visualizer-canvas" v-bind="$attrs" />
        <p v-if="empty" class="visualizer-empty">
            Run code to see visuals here.
        </p>
    </div>
</template>

<style scoped>
.visualizer-panel {
    position: relative;
    height: 100%;
    width: 100%;
    background-color: var(--canvas-bg-default-color);
}

.visualizer-canvas {
    display: block;
    width: 100%;
    height: 100%;
}

.visualizer-empty {
    position: absolute;
    inset: 0;
    margin: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    font-family: var(--font-sans);
    font-size: 13px;
    color: var(--color-on-surface-variant);
}
</style>
