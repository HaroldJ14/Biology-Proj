
import {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    HERBIVORE_COUNT,
    HERBIVORE_SIZE,
    HERBIVORE_SPEED,
    HERBIVORE_TURN_INTERVAL,
    HERBIVORE_TURN_AMOUNT,
    HERBIVORE_HUNGER_RADIUS,
    HERBIVORE_HUNGER_THRESHOLD,
    HERBIVORE_HUNGER_RATE,
    HERBIVORE_EAT_DISTANCE,
    HERBIVORE_HUNGER_REDUCTION,
    HERBIVORE_THIRST_RADIUS,
    HERBIVORE_THIRST_THRESHOLD,
    HERBIVORE_THIRST_RATE,
    HERBIVORE_DRINK_DISTANCE,
    HERBIVORE_THIRST_REDUCTION
} from "./config.js";

import {
    herbivores,
    flowers,
    ponds,
    selectedHerbivore
} from "./state.js";

import {
    getDistance,
    getClosestPondPoint
} from "./geometry.js";

// ======================
// NAME GENERATION
// ======================

const firstNames = [
    "Alex", "Charlie", "Sam", "Jamie",
    "Riley", "Max", "Jordan", "Taylor",
    "Casey", "Morgan", "Robin", "Avery",
    "Leo", "Milo", "Luna", "Nova",
    "Coco", "Pip", "Theo", "Willow",
    "Finn", "Hazel", "Oliver", "Ivy"
];

const lastNames = [
    "Meadow", "River", "Stone", "Berry",
    "Hill", "Brook", "Leaf", "Wood",
    "Field", "Bloom", "Fern", "Cloud"
];

function generateName() {
    const first =
        firstNames[Math.floor(Math.random() * firstNames.length)];

    const last =
        lastNames[Math.floor(Math.random() * lastNames.length)];

    return `${first} ${last}`;
}

// ======================
// GENERATE HERBIVORES
// ======================

export function generateHerbivores() {
    herbivores.length = 0;

    for (let i = 0; i < HERBIVORE_COUNT; i++) {
        const sex = Math.random() < 0.5 ? "male" : "female";

        herbivores.push({
            x: Math.random() * WORLD_WIDTH,
            y: Math.random() * WORLD_HEIGHT,

            size: HERBIVORE_SIZE,
            speed: HERBIVORE_SPEED,

            sex,
            name: generateName(),

            needs: {
                hunger: Math.random() * 30,
                thirst: Math.random() * 30,
                reproduce: 0,
                sleep: 0,
                fleePredators: 0
            },

            direction: Math.random() * Math.PI * 2,

            turnTimer: 0,

            targetFlower: null,
            flowerSearchTimer: 0,

            targetPond: null,
            pondSearchTimer: 0,

            mate: null
        });
    }
}

// ======================
// FIND NEAREST FLOWER
// ======================

function findNearestFlower(herbivore) {
    let closestFlower = null;
    let closestDistance = HERBIVORE_HUNGER_RADIUS;

    for (const flower of flowers) {
        if (!flower.eatable) continue;

        const distance = getDistance(
            herbivore.x,
            herbivore.y,
            flower.x,
            flower.y
        );

        if (distance < closestDistance) {
            closestDistance = distance;
            closestFlower = flower;
        }
    }

    return closestFlower;
}

// ======================
// FIND NEAREST POND
// ======================

function findNearestPond(herbivore) {
    let closestPond = null;
    let closestPoint = null;
    let closestDistance = HERBIVORE_THIRST_RADIUS;

    for (const pond of ponds) {
        const point = getClosestPondPoint(
            herbivore.x,
            herbivore.y,
            pond
        );

        if (
            point &&
            point.distance < closestDistance
        ) {
            closestDistance = point.distance;
            closestPond = pond;
            closestPoint = point;
        }
    }

    return {
        pond: closestPond,
        point: closestPoint
    };
}

// ======================
// MOVE HERBIVORE
// ======================

function moveHerbivore(herbivore, deltaTime) {
    herbivore.x +=
        Math.cos(herbivore.direction) *
        herbivore.speed *
        deltaTime;

    herbivore.y +=
        Math.sin(herbivore.direction) *
        herbivore.speed *
        deltaTime;

    // World boundaries
    if (herbivore.x < 0) {
        herbivore.x = 0;
        herbivore.direction = Math.PI - herbivore.direction;
    }

    if (herbivore.x > WORLD_WIDTH) {
        herbivore.x = WORLD_WIDTH;
        herbivore.direction = Math.PI - herbivore.direction;
    }

    if (herbivore.y < 0) {
        herbivore.y = 0;
        herbivore.direction = -herbivore.direction;
    }

    if (herbivore.y > WORLD_HEIGHT) {
        herbivore.y = WORLD_HEIGHT;
        herbivore.direction = -herbivore.direction;
    }
}

// ======================
// WANDER
// ======================

function wander(herbivore, deltaTime) {
    herbivore.turnTimer -= deltaTime;

    if (herbivore.turnTimer <= 0) {
        herbivore.direction +=
            (Math.random() - 0.5) *
            HERBIVORE_TURN_AMOUNT;

        herbivore.turnTimer =
            Math.random() * HERBIVORE_TURN_INTERVAL;
    }

    moveHerbivore(herbivore, deltaTime);
}

// ======================
// MOVE TOWARD TARGET
// ======================

function moveToward(herbivore, x, y, deltaTime) {
    herbivore.direction = Math.atan2(
        y - herbivore.y,
        x - herbivore.x
    );

    moveHerbivore(herbivore, deltaTime);
}

// ======================
// UPDATE HERBIVORE
// ======================

function updateHerbivore(herbivore, deltaTime) {
    // Increase hunger and thirst
    herbivore.needs.hunger = Math.min(
        100,
        herbivore.needs.hunger +
        HERBIVORE_HUNGER_RATE * deltaTime
    );

    herbivore.needs.thirst = Math.min(
        100,
        herbivore.needs.thirst +
        HERBIVORE_THIRST_RATE * deltaTime
    );

    const hungry =
        herbivore.needs.hunger >= HERBIVORE_HUNGER_THRESHOLD;

    const thirsty =
        herbivore.needs.thirst >= HERBIVORE_THIRST_THRESHOLD;

    // Search timers
    herbivore.flowerSearchTimer -= deltaTime;
    herbivore.pondSearchTimer -= deltaTime;

    // Refresh flower target
    if (
        hungry &&
        herbivore.flowerSearchTimer <= 0
    ) {
        herbivore.targetFlower =
            findNearestFlower(herbivore);

        herbivore.flowerSearchTimer = 1;
    }

    // Refresh pond target
    if (
        thirsty &&
        herbivore.pondSearchTimer <= 0
    ) {
        const result = findNearestPond(herbivore);

        herbivore.targetPond = result.pond;

        herbivore.pondSearchTimer = 1;
    }

    // Decide which need to prioritize
    let priority = "wander";

    if (hungry && thirsty) {
        priority =
            herbivore.needs.thirst >
            herbivore.needs.hunger
                ? "thirst"
                : "hunger";
    } else if (hungry) {
        priority = "hunger";
    } else if (thirsty) {
        priority = "thirst";
    }

    // ======================
    // HUNGER
    // ======================

    if (
        priority === "hunger" &&
        herbivore.targetFlower
    ) {
        const flower = herbivore.targetFlower;

        // Check that the flower still exists and is edible
        if (
            !flowers.includes(flower) ||
            !flower.eatable
        ) {
            herbivore.targetFlower = null;
            herbivore.flowerSearchTimer = 0;
            wander(herbivore, deltaTime);
            return;
        }

        const distance = getDistance(
            herbivore.x,
            herbivore.y,
            flower.x,
            flower.y
        );

        if (distance <= HERBIVORE_EAT_DISTANCE) {
            flowers.splice(flowers.indexOf(flower), 1);

            herbivore.needs.hunger = Math.max(
                0,
                herbivore.needs.hunger -
                HERBIVORE_HUNGER_REDUCTION
            );

            herbivore.targetFlower = null;
            herbivore.flowerSearchTimer = 0;
            return;
        }

        moveToward(
            herbivore,
            flower.x,
            flower.y,
            deltaTime
        );

        return;
    }

    // ======================
    // THIRST
    // ======================

    if (
        priority === "thirst" &&
        herbivore.targetPond
    ) {
        const result = getClosestPondPoint(
            herbivore.x,
            herbivore.y,
            herbivore.targetPond
        );

        if (!result) {
            herbivore.targetPond = null;
            herbivore.pondSearchTimer = 0;
            wander(herbivore, deltaTime);
            return;
        }

        if (result.distance <= HERBIVORE_DRINK_DISTANCE) {
            herbivore.needs.thirst = Math.max(
                0,
                herbivore.needs.thirst -
                HERBIVORE_THIRST_REDUCTION
            );

            herbivore.targetPond = null;
            herbivore.pondSearchTimer = 0;
            return;
        }

        moveToward(
            herbivore,
            result.x,
            result.y,
            deltaTime
        );

        return;
    }

    // No available target: wander
    wander(herbivore, deltaTime);
}

// ======================
// UPDATE ALL HERBIVORES
// ======================

export function updateHerbivores(deltaTime) {
    for (const herbivore of herbivores) {
        updateHerbivore(herbivore, deltaTime);
    }
}

// ======================
// DRAW HERBIVORES
// ======================

export function drawHerbivores(ctx) {
    for (const herbivore of herbivores) {
        const color =
            herbivore.sex === "male"
                ? "#9B59B6"
                : "#D2A4E8";

        // Selection outline
        if (herbivore === selectedHerbivore) {
            ctx.beginPath();

            ctx.arc(
                herbivore.x,
                herbivore.y,
                herbivore.size + 5,
                0,
                Math.PI * 2
            );

            ctx.strokeStyle = "#FFFFFF";
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        // Body
        ctx.beginPath();

        ctx.arc(
            herbivore.x,
            herbivore.y,
            herbivore.size,
            0,
            Math.PI * 2
        );

        ctx.fillStyle = color;
        ctx.fill();

        // Direction indicator
        ctx.beginPath();

        ctx.moveTo(
            herbivore.x,
            herbivore.y
        );

        ctx.lineTo(
            herbivore.x +
            Math.cos(herbivore.direction) *
            herbivore.size,

            herbivore.y +
            Math.sin(herbivore.direction) *
            herbivore.size
        );

        ctx.strokeStyle = "#4A235A";
        ctx.lineWidth = 2;
        ctx.stroke();
    }
}
