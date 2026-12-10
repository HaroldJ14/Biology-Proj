
import {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    elevationColumns,
    elevationRows,
    FLOWER_BORN_DURATION,
    FLOWER_READY_DURATION,
    FLOWER_OVERRIPE_DURATION,
    SEED_GERMINATION_DURATION,
    SEED_COUNT_MIN,
    SEED_COUNT_MAX,
    SEED_SPREAD_RADIUS
} from "./config.js";

import {
    flowers,
    seeds,
    ponds,
    elevationMap
} from "./state.js";

import {
    isPointInsidePolygon
} from "./geometry.js";

// ======================
// FLOWER SETTINGS
// ======================

const FLOWER_COUNT = 5000;
const FLOWER_SPACING = 250;

// ======================
// GET ELEVATION
// ======================

function getElevation(x, y) {
    const gridX = Math.max(
        0,
        Math.min(
            elevationColumns - 1,
            Math.floor(x / WORLD_WIDTH * elevationColumns)
        )
    );

    const gridY = Math.max(
        0,
        Math.min(
            elevationRows - 1,
            Math.floor(y / WORLD_HEIGHT * elevationRows)
        )
    );

    return elevationMap[gridY][gridX];
}

// ======================
// CHECK WATER
// ======================

export function isInWater(x, y) {
    for (const pond of ponds) {
        if (isPointInsidePolygon(x, y, pond.points)) {
            return true;
        }
    }

    return false;
}

// ======================
// CREATE FLOWER
// ======================

export function createFlower(x, y) {
    return {
        x,
        y,
        elevation: getElevation(x, y),

        phase: "born",
        age: 0,

        growthSpeed: Math.random() * 0.5 + 0.75,

        eatable: false
    };
}

// ======================
// GENERATE FLOWERS
// ======================

export function generateFlowers() {
    flowers.length = 0;

    const grid = new Map();

    function getCell(x, y) {
        const cellX = Math.floor(x / FLOWER_SPACING);
        const cellY = Math.floor(y / FLOWER_SPACING);

        return `${cellX},${cellY}`;
    }

    let attempts = 0;
    const maxAttempts = FLOWER_COUNT * 30;

    while (
        flowers.length < FLOWER_COUNT &&
        attempts < maxAttempts
    ) {
        attempts++;

        const x = Math.random() * WORLD_WIDTH;
        const y = Math.random() * WORLD_HEIGHT;

        if (isInWater(x, y)) continue;

        const cellX = Math.floor(x / FLOWER_SPACING);
        const cellY = Math.floor(y / FLOWER_SPACING);

        let tooClose = false;

        for (let offsetY = -1; offsetY <= 1; offsetY++) {
            for (let offsetX = -1; offsetX <= 1; offsetX++) {
                const key = `${cellX + offsetX},${cellY + offsetY}`;
                const nearby = grid.get(key) || [];

                for (const flower of nearby) {
                    const dx = flower.x - x;
                    const dy = flower.y - y;

                    if (
                        Math.sqrt(dx * dx + dy * dy) <
                        FLOWER_SPACING
                    ) {
                        tooClose = true;
                        break;
                    }
                }

                if (tooClose) break;
            }

            if (tooClose) break;
        }

        if (tooClose) continue;

        const flower = createFlower(x, y);

        flowers.push(flower);

        const key = getCell(x, y);

        if (!grid.has(key)) {
            grid.set(key, []);
        }

        grid.get(key).push(flower);
    }
}

// ======================
// RELEASE SEEDS
// ======================

export function releaseSeeds(flower) {
    const count =
        Math.floor(
            Math.random() *
            (SEED_COUNT_MAX - SEED_COUNT_MIN + 1)
        ) + SEED_COUNT_MIN;

    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;

        const distance =
            Math.random() * SEED_SPREAD_RADIUS;

        const x = flower.x + Math.cos(angle) * distance;
        const y = flower.y + Math.sin(angle) * distance;

        if (
            x < 0 ||
            x > WORLD_WIDTH ||
            y < 0 ||
            y > WORLD_HEIGHT
        ) {
            continue;
        }

        if (isInWater(x, y)) continue;

        seeds.push({
            x,
            y,
            age: 0
        });
    }
}

// ======================
// UPDATE FLOWERS
// ======================

export function updateFlowers(deltaTime) {
    for (let i = flowers.length - 1; i >= 0; i--) {
        const flower = flowers[i];

        flower.age += deltaTime * flower.growthSpeed;

        if (
            flower.phase === "born" &&
            flower.age >= FLOWER_BORN_DURATION
        ) {
            flower.phase = "ready";
            flower.age = 0;
            flower.eatable = true;
        }

        else if (
            flower.phase === "ready" &&
            flower.age >= FLOWER_READY_DURATION
        ) {
            flower.phase = "overripe";
            flower.age = 0;
            flower.eatable = false;
        }

        else if (
            flower.phase === "overripe" &&
            flower.age >= FLOWER_OVERRIPE_DURATION
        ) {
            releaseSeeds(flower);
            flowers.splice(i, 1);
        }
    }
}

// ======================
// UPDATE SEEDS
// ======================

export function updateSeeds(deltaTime) {
    for (let i = seeds.length - 1; i >= 0; i--) {
        const seed = seeds[i];

        seed.age += deltaTime;

        if (seed.age >= SEED_GERMINATION_DURATION) {
            flowers.push(
                createFlower(seed.x, seed.y)
            );

            seeds.splice(i, 1);
        }
    }
}

// ======================
// FLOWER COLORS
// ======================

function getFlowerColor(elevation) {
    const red = Math.round(
        255 - elevation * 180
    );

    const blue = Math.round(
        80 + elevation * 175
    );

    return `rgb(${red}, 70, ${blue})`;
}

// ======================
// DRAW ONE FLOWER
// ======================

export function drawFlower(ctx, x, y, elevation, phase) {
    let size = 6;

    if (phase === "born") {
        size = 3;
    }

    if (phase === "overripe") {
        size = 8;
    }

    if (
        phase === "born" ||
        phase === "overripe"
    ) {
        ctx.fillStyle = "#888888";

        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();

        return;
    }

    const color = getFlowerColor(elevation);

    // Petals
    ctx.fillStyle = color;

    for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * 2 / 5;

        ctx.beginPath();

        ctx.arc(
            x + Math.cos(angle) * size * 0.65,
            y + Math.sin(angle) * size * 0.65,
            size * 0.55,
            0,
            Math.PI * 2
        );

        ctx.fill();
    }

    // Center
    ctx.fillStyle = "#FFD84A";

    ctx.beginPath();
    ctx.arc(x, y, size * 0.35, 0, Math.PI * 2);
    ctx.fill();
}

// ======================
// DRAW ALL FLOWERS
// ======================

export function drawFlowers(ctx) {
    for (const flower of flowers) {
        drawFlower(
            ctx,
            flower.x,
            flower.y,
            flower.elevation,
            flower.phase
        );
    }
}

// ======================
// DRAW SEEDS
// ======================

export function drawSeeds(ctx) {
    ctx.fillStyle = "#79502B";

    for (const seed of seeds) {
        ctx.beginPath();

        ctx.arc(
            seed.x,
            seed.y,
            2,
            0,
            Math.PI * 2
        );

        ctx.fill();
    }
}
