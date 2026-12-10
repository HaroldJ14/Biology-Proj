
import {
    WORLD_WIDTH,
    WORLD_HEIGHT
} from "./config.js";

import {
    cameraX,
    cameraY,
    ZOOM,
    setCamera,
    setZoom
} from "./state.js";

// ======================
// CAMERA SETTINGS
// ======================

const CAMERA_SPEED = 900;

let keys = {};

let canvas = null;
let pointerLocked = false;

// ======================
// INITIALIZE CAMERA
// ======================

export function initializeCamera(worldCanvas) {
    canvas = worldCanvas;

    // Keyboard controls
    window.addEventListener("keydown", (event) => {
        keys[event.key.toLowerCase()] = true;
    });

    window.addEventListener("keyup", (event) => {
        keys[event.key.toLowerCase()] = false;
    });

    // Pointer lock
    canvas.addEventListener("click", () => {
        canvas.requestPointerLock();
    });

    document.addEventListener(
        "pointerlockchange",
        () => {
            pointerLocked =
                document.pointerLockElement === canvas;
        }
    );

    // Mouse movement
    document.addEventListener(
        "mousemove",
        (event) => {
            if (!pointerLocked) return;

            setCamera(
                cameraX - event.movementX / ZOOM,
                cameraY - event.movementY / ZOOM
            );

            clampCamera();
        }
    );
}

// ======================
// UPDATE CAMERA
// ======================

export function updateCamera(deltaTime) {
    let moveX = 0;
    let moveY = 0;

    if (keys["w"] || keys["arrowup"]) {
        moveY -= 1;
    }

    if (keys["s"] || keys["arrowdown"]) {
        moveY += 1;
    }

    if (keys["a"] || keys["arrowleft"]) {
        moveX -= 1;
    }

    if (keys["d"] || keys["arrowright"]) {
        moveX += 1;
    }

    // Normalize diagonal movement
    if (moveX !== 0 && moveY !== 0) {
        moveX *= Math.SQRT1_2;
        moveY *= Math.SQRT1_2;
    }

    setCamera(
        cameraX + moveX * CAMERA_SPEED * deltaTime,
        cameraY + moveY * CAMERA_SPEED * deltaTime
    );

    clampCamera();
}

// ======================
// KEEP CAMERA IN WORLD
// ======================

export function clampCamera() {
    if (!canvas) return;

    const maxX = Math.max(
        0,
        WORLD_WIDTH - canvas.width / ZOOM
    );

    const maxY = Math.max(
        0,
        WORLD_HEIGHT - canvas.height / ZOOM
    );

    setCamera(
        Math.max(0, Math.min(maxX, cameraX)),
        Math.max(0, Math.min(maxY, cameraY))
    );
}

// ======================
// SET ZOOM
// ======================

export function changeZoom(newZoom) {
    const oldZoom = ZOOM;

    // Keep the center of the screen fixed
    const centerX = cameraX + canvas.width / oldZoom / 2;
    const centerY = cameraY + canvas.height / oldZoom / 2;

    setZoom(newZoom);

    setCamera(
        centerX - canvas.width / newZoom / 2,
        centerY - canvas.height / newZoom / 2
    );

    clampCamera();
}
