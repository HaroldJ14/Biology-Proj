import {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    CHUNK_SIZE,
    MAX_CACHED_CHUNKS,
    elevationColumns,
    elevationRows
} from "./config.js";

import {
    elevationMap,
    terrainCanvas,
    terrainCtx,
    chunkCache,
    setTerrainCanvas
} from "./state.js";

import { ponds } from "./state.js";

import {
    isPointInsidePolygon,
    distanceToSegment
} from "./geometry.js";

// ======================
// GENERATE ELEVATION
// ======================

export function generateElevation() {
    elevationMap.length = 0;

    for (let y = 0; y < elevationRows; y++) {
        elevationMap[y] = [];

        for (let x = 0; x < elevationColumns; x++) {
            elevationMap[y][x] = Math.random();
        }
    }

    smoothElevation(10);
}

// ======================
// SMOOTH ELEVATION
// ======================

function smoothElevation(passes) {
    for (let pass = 0; pass < passes; pass++) {
        const newMap = [];

        for (let y = 0; y < elevationRows; y++) {
            newMap[y] = [];

            for (let x = 0; x < elevationColumns; x++) {
                let total = 0;
                let count = 0;

                for (let offsetY = -1; offsetY <= 1; offsetY++) {
                    for (let offsetX = -1; offsetX <= 1; offsetX++) {
                        const sampleX = x + offsetX;
                        const sampleY = y + offsetY;

                        if (
                            sampleX >= 0 &&
                            sampleX < elevationColumns &&
                            sampleY >= 0 &&
                            sampleY < elevationRows
                        ) {
                            total += elevationMap[sampleY][sampleX];
                            count++;
                        }
                    }
                }

                newMap[y][x] = total / count;
            }
        }

        for (let y = 0; y < elevationRows; y++) {
            elevationMap[y] = newMap[y];
        }
    }
}

// ======================
// GENERATE MOUNTAINS
// ======================

export function generateMountains() {
    const mountainCount = 35;

    for (let i = 0; i < mountainCount; i++) {
        const mountain = {
            x: Math.random() * WORLD_WIDTH,
            y: Math.random() * WORLD_HEIGHT,
            radius: Math.random() * 1800 + 1200,
            height: Math.random() * 0.5 + 0.5
        };

        for (let y = 0; y < elevationRows; y++) {
            for (let x = 0; x < elevationColumns; x++) {
                const worldX =
                    x / (elevationColumns - 1) * WORLD_WIDTH;

                const worldY =
                    y / (elevationRows - 1) * WORLD_HEIGHT;

                const dx = worldX - mountain.x;
                const dy = worldY - mountain.y;

                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < mountain.radius) {
                    const influence =
                        1 - distance / mountain.radius;

                    elevationMap[y][x] +=
                        influence * influence * mountain.height;
                }
            }
        }
    }
}

// ======================
// LOWER ELEVATION AROUND PONDS
// ======================

export function lowerElevationAroundPonds() {
    for (const pond of ponds) {
        const points = pond.points;

        const falloffDistance = pond.radius * 2;
        const minimumElevationMultiplier = 0.08;

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;

        for (const point of points) {
            minX = Math.min(minX, point.x);
            maxX = Math.max(maxX, point.x);
            minY = Math.min(minY, point.y);
            maxY = Math.max(maxY, point.y);
        }

        minX -= falloffDistance;
        maxX += falloffDistance;
        minY -= falloffDistance;
        maxY += falloffDistance;

        const startX = Math.max(
            0,
            Math.floor(minX / WORLD_WIDTH * (elevationColumns - 1))
        );

        const endX = Math.min(
            elevationColumns - 1,
            Math.ceil(maxX / WORLD_WIDTH * (elevationColumns - 1))
        );

        const startY = Math.max(
            0,
            Math.floor(minY / WORLD_HEIGHT * (elevationRows - 1))
        );

        const endY = Math.min(
            elevationRows - 1,
            Math.ceil(maxY / WORLD_HEIGHT * (elevationRows - 1))
        );

        for (let y = startY; y <= endY; y++) {
            for (let x = startX; x <= endX; x++) {
                const worldX =
                    x / (elevationColumns - 1) * WORLD_WIDTH;

                const worldY =
                    y / (elevationRows - 1) * WORLD_HEIGHT;

                const inside = isPointInsidePolygon(
                    worldX,
                    worldY,
                    points
                );

                let closestDistance = Infinity;

                for (let i = 0; i < points.length; i++) {
                    const a = points[i];
                    const b = points[(i + 1) % points.length];

                    const distance = distanceToSegment(
                        worldX,
                        worldY,
                        a,
                        b
                    );

                    closestDistance = Math.min(
                        closestDistance,
                        distance
                    );
                }

                if (
                    !inside &&
                    closestDistance > falloffDistance
                ) {
                    continue;
                }

                let multiplier;

                if (inside) {
                    multiplier = minimumElevationMultiplier;
                } else {
                    const progress =
                        closestDistance / falloffDistance;

                    multiplier =
                        minimumElevationMultiplier +
                        (1 - minimumElevationMultiplier) * progress;
                }

                elevationMap[y][x] *= multiplier;
            }
        }
    }
}

// ======================
// ELEVATION COLORS
// ======================

export function grassColor(elevation) {
    const colors = [
        { stop: 0.0, r: 5, g: 65, b: 25 },
        { stop: 0.35, r: 15, g: 125, b: 45 },
        { stop: 0.60, r: 131, g: 214, b: 90 },
        { stop: 0.70, r: 189, g: 161, b: 107 },
        { stop: 0.78, r: 130, g: 130, b: 130 },
        { stop: 0.85, r: 210, g: 210, b: 210 },
        { stop: 0.90, r: 255, g: 255, b: 255 }
    ];

    elevation = Math.max(0, Math.min(1, elevation));

    let lower = colors[0];
    let upper = colors[colors.length - 1];

    for (let i = 0; i < colors.length - 1; i++) {
        if (
            elevation >= colors[i].stop &&
            elevation <= colors[i + 1].stop
        ) {
            lower = colors[i];
            upper = colors[i + 1];
            break;
        }
    }

    const t =
        (elevation - lower.stop) /
        (upper.stop - lower.stop);

    return [
        Math.round(lower.r + (upper.r - lower.r) * t),
        Math.round(lower.g + (upper.g - lower.g) * t),
        Math.round(lower.b + (upper.b - lower.b) * t)
    ];
}

// ======================
// CREATE TERRAIN IMAGE
// ======================

export function generateTerrainImage() {
    const canvas = document.createElement("canvas");

    canvas.width = elevationColumns;
    canvas.height = elevationRows;

    const context = canvas.getContext("2d");

    const imageData = context.createImageData(
        elevationColumns,
        elevationRows
    );

    for (let y = 0; y < elevationRows; y++) {
        for (let x = 0; x < elevationColumns; x++) {
            const color = grassColor(elevationMap[y][x]);
            const index = (y * elevationColumns + x) * 4;

            imageData.data[index] = color[0];
            imageData.data[index + 1] = color[1];
            imageData.data[index + 2] = color[2];
            imageData.data[index + 3] = 255;
        }
    }

    context.putImageData(imageData, 0, 0);

    setTerrainCanvas(canvas, context);
}

// ======================
// CREATE A CHUNK
// ======================

function createChunk(chunkX, chunkY) {
    const worldX = chunkX * CHUNK_SIZE;
    const worldY = chunkY * CHUNK_SIZE;

    const chunkWidth = Math.min(
        CHUNK_SIZE,
        WORLD_WIDTH - worldX
    );

    const chunkHeight = Math.min(
        CHUNK_SIZE,
        WORLD_HEIGHT - worldY
    );

    const chunkCanvas = document.createElement("canvas");

    chunkCanvas.width = chunkWidth;
    chunkCanvas.height = chunkHeight;

    const chunkCtx = chunkCanvas.getContext("2d");

    const sourceX =
        worldX / WORLD_WIDTH * terrainCanvas.width;

    const sourceY =
        worldY / WORLD_HEIGHT * terrainCanvas.height;

    const sourceWidth =
        chunkWidth / WORLD_WIDTH * terrainCanvas.width;

    const sourceHeight =
        chunkHeight / WORLD_HEIGHT * terrainCanvas.height;

    chunkCtx.imageSmoothingEnabled = true;
    chunkCtx.imageSmoothingQuality = "high";

    chunkCtx.drawImage(
        terrainCanvas,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        chunkWidth,
        chunkHeight
    );

    return chunkCanvas;
}

// ======================
// GET OR CREATE CHUNK
// ======================

function getChunk(chunkX, chunkY) {
    const key = `${chunkX},${chunkY}`;

    if (chunkCache.has(key)) {
        const chunk = chunkCache.get(key);

        chunkCache.delete(key);
        chunkCache.set(key, chunk);

        return chunk;
    }

    const chunk = createChunk(chunkX, chunkY);

    chunkCache.set(key, chunk);

    if (chunkCache.size > MAX_CACHED_CHUNKS) {
        const oldestKey = chunkCache.keys().next().value;
        chunkCache.delete(oldestKey);
    }

    return chunk;
}

// ======================
// DRAW VISIBLE CHUNKS
// ======================

export function drawChunks(ctx, cameraX, cameraY, zoom, canvas) {
    const left = -cameraX;
    const top = -cameraY;

    const right = left + canvas.width / zoom;
    const bottom = top + canvas.height / zoom;

    const startX = Math.max(0, Math.floor(left / CHUNK_SIZE));
    const startY = Math.max(0, Math.floor(top / CHUNK_SIZE));

    const worldColumns = WORLD_WIDTH / CHUNK_SIZE;
    const worldRows = Math.ceil(WORLD_HEIGHT / CHUNK_SIZE);

    const endX = Math.min(
        worldColumns - 1,
        Math.floor(right / CHUNK_SIZE)
    );

    const endY = Math.min(
        worldRows - 1,
        Math.floor(bottom / CHUNK_SIZE)
    );

    const preStartX = Math.max(0, startX - 1);
    const preStartY = Math.max(0, startY - 1);

    const preEndX = Math.min(worldColumns - 1, endX + 1);
    const preEndY = Math.min(worldRows - 1, endY + 1);

    const preWidth = preEndX - preStartX + 1;
    const preHeight = preEndY - preStartY + 1;

    if (preWidth * preHeight <= MAX_CACHED_CHUNKS) {
        for (let y = preStartY; y <= preEndY; y++) {
            for (let x = preStartX; x <= preEndX; x++) {
                getChunk(x, y);
            }
        }
    }

    for (let y = startY; y <= endY; y++) {
        for (let x = startX; x <= endX; x++) {
            const chunk = getChunk(x, y);

            ctx.drawImage(
                chunk,
                x * CHUNK_SIZE,
                y * CHUNK_SIZE
            );
        }
    }
}
