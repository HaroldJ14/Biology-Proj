
import {
    generateElevation,
    generateMountains,
    lowerElevationAroundPonds,
    generateTerrainImage
} from "./terrain.js";

import { generatePonds } from "./water.js";

import {
    generateFlowers,
    updateFlowers,
    updateSeeds
} from "./plants.js";

import {
    generateHerbivores,
    updateHerbivores
} from "./animals.js";

import {
    initializeCamera,
    updateCamera,
    changeZoom
} from "./camera.js";

import {
    initializeRenderer,
    renderWorld
} from "./render.js";

import {
    herbivores,
    selectedHerbivore,
    setSelectedHerbivore
} from "./state.js";

// ======================
// HTML ELEMENTS
// ======================

const canvas = document.getElementById("world");
const enterButton = document.getElementById("enterWorld");

const zoomSlider = document.getElementById("zoomSlider");
const zoomValue = document.getElementById("zoomValue");

const sidebar = document.getElementById("herbivoreSidebar");
const closeSidebarButton =
    document.getElementById("closeHerbivoreSidebar");

// ======================
// CANVAS SETUP
// ======================

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

resizeCanvas();

window.addEventListener("resize", resizeCanvas);

// ======================
// GENERATE THE WORLD
// ======================

function generateWorld() {
    generateElevation();

    generatePonds();

    generateMountains();

    lowerElevationAroundPonds();

    generateTerrainImage();

    generateFlowers();

    generateHerbivores();
}

generateWorld();

// ======================
// INITIALIZE SYSTEMS
// ======================

const ctx = initializeRenderer(canvas);

initializeCamera(canvas);

// ======================
// ENTER ECOSYSTEM
// ======================

enterButton.addEventListener("click", () => {
    canvas.requestPointerLock();
});

document.addEventListener("pointerlockchange", () => {
    enterButton.style.display =
        document.pointerLockElement === canvas
            ? "none"
            : "block";
});

// ======================
// ZOOM SLIDER
// ======================

zoomSlider.addEventListener("input", () => {
    const zoom = Number(zoomSlider.value);

    changeZoom(zoom);

    zoomValue.textContent = `${zoom.toFixed(2)}×`;
});

// ======================
// HERBIVORE SIDEBAR
// ======================

function updateSidebar() {
    if (!selectedHerbivore) return;

    const animal = selectedHerbivore;

    document.getElementById("herbivoreName").textContent =
        animal.name;

    document.getElementById("herbivoreSex").textContent =
        animal.sex;

    document.getElementById("herbivoreX").textContent =
        Math.round(animal.x);

    document.getElementById("herbivoreY").textContent =
        Math.round(animal.y);

    document.getElementById("herbivoreSize").textContent =
        animal.size;

    document.getElementById("herbivoreSpeed").textContent =
        animal.speed;

    document.getElementById("herbivoreHunger").textContent =
        Math.round(animal.needs.hunger);

    document.getElementById("herbivoreThirst").textContent =
        Math.round(animal.needs.thirst);

    document.getElementById("herbivoreReproduce").textContent =
        animal.needs.reproduce;

    document.getElementById("herbivoreSleep").textContent =
        animal.needs.sleep;

    document.getElementById("herbivoreFear").textContent =
        animal.needs.fleePredators;

    document.getElementById("herbivoreMate").textContent =
        animal.mate ? animal.mate.name : "None";
}

// ======================
// SELECT HERBIVORE
// ======================

canvas.addEventListener("click", (event) => {
    const rect = canvas.getBoundingClientRect();

    const screenX =
        (event.clientX - rect.left) *
        canvas.width / rect.width;

    const screenY =
        (event.clientY - rect.top) *
        canvas.height / rect.height;

    const worldX =
        screenX / (awaitZoom()) + getCameraX();

    const worldY =
        screenY / (awaitZoom()) + getCameraY();

    let closestAnimal = null;
    let closestDistance = 30 / awaitZoom();

    for (const animal of herbivores) {
        const dx = animal.x - worldX;
        const dy = animal.y - worldY;

        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < closestDistance) {
            closestDistance = distance;
            closestAnimal = animal;
        }
    }

    if (closestAnimal) {
        setSelectedHerbivore(closestAnimal);

        sidebar.style.display = "block";

        updateSidebar();
    }
});

// ======================
// CAMERA VALUES
// ======================

import {
    cameraX,
    cameraY,
    ZOOM
} from "./state.js";

function awaitZoom() {
    return ZOOM;
}

function getCameraX() {
    return cameraX;
}

function getCameraY() {
    return cameraY;
}

// ======================
// CLOSE SIDEBAR
// ======================

closeSidebarButton.addEventListener("click", () => {
    sidebar.style.display = "none";

    setSelectedHerbivore(null);
});

// ======================
// ANIMATION LOOP
// ======================

let lastTime = 0;

function animate(currentTime) {
    const deltaTime = Math.min(
        (currentTime - lastTime) / 1000,
        0.05
    );

    lastTime = currentTime;

    // Update camera
    updateCamera(deltaTime);

    // Update plants
    updateFlowers(deltaTime);
    updateSeeds(deltaTime);

    // Update animals
    updateHerbivores(deltaTime);

    // Draw everything
    renderWorld(ctx, canvas);

    // Update selected animal information
    updateSidebar();

    requestAnimationFrame(animate);
}

// ======================
// START SIMULATION
// ======================

requestAnimationFrame(animate);

