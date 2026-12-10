
import {
    cameraX,
    cameraY,
    ZOOM
} from "./state.js";

import {
    drawChunks
} from "./terrain.js";

import {
    drawPonds
} from "./water.js";

import {
    drawFlowers,
    drawSeeds
} from "./plants.js";

import {
    drawHerbivores
} from "./animals.js";

// ======================
// RENDER SETTINGS
// ======================

export function initializeRenderer(canvas) {
    const ctx = canvas.getContext("2d");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    return ctx;
}

// ======================
// RENDER WORLD
// ======================

export function renderWorld(ctx, canvas) {
    // Reset transformation before clearing
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    ctx.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    // Apply camera and zoom
    ctx.setTransform(
        ZOOM,
        0,
        0,
        ZOOM,
        -cameraX * ZOOM,
        -cameraY * ZOOM
    );

    // Terrain
    drawChunks(
        ctx,
        cameraX,
        cameraY,
        ZOOM,
        canvas
    );

    // Water
    drawPonds(ctx);

    // Plants
    drawFlowers(ctx);
    drawSeeds(ctx);

    // Animals
    drawHerbivores(ctx);

    // Restore default transformation
    ctx.setTransform(1, 0, 0, 1, 0, 0);
}
