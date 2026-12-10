// ======================
// SHARED WORLD STATE
// ======================

export let ponds = [];
export let flowers = [];
export let seeds = [];
export let herbivores = [];

cameraX,
cameraY,
ZOOM


// ======================
// TERRAIN STATE
// ======================

export let elevationMap = [];

export let terrainCanvas = null;
export let terrainCtx = null;

// ======================
// CAMERA STATE
// ======================

export let cameraX = 0;
export let cameraY = 0;

export let ZOOM = 0.65;


// ======================
// SELECTION STATE
// ======================

export let selectedHerbivore = null;

// ======================
// CHUNK CACHE
// ======================

export const chunkCache = new Map();

// ======================
// WORLD INITIALIZATION
// ======================

export function setTerrainCanvas(canvas, context) {
    terrainCanvas = canvas;
    terrainCtx = context;
}

export function setCamera(x, y) {
    cameraX = x;
    cameraY = y;
}

export function setZoom(value) {
    ZOOM = value;
}

export function setSelectedHerbivore(herbivore) {
    selectedHerbivore = herbivore;
}
