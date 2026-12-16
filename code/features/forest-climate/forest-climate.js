/*
 * BIOLOGY-PROJ FOREST & CLIMATE
 * Trees are part of each world, cast visible shade, and create cooler local
 * temperatures. The system hooks into existing world creation, saving,
 * rendering, Creative Mode, and online world transfers.
 */
"use strict";

let forestTrees = [];
let forestTreeSpatialGrid = new Map();
const forestVisibleTrees = [];
const FOREST_TREE_CELL_RADIUS = 420;
const FOREST_TREE_SPECIES = ["oak", "pine", "birch", "willow"];

function createForestTree(x, y, species) {
    const chosen = species || FOREST_TREE_SPECIES[Math.floor(Math.random() * FOREST_TREE_SPECIES.length)];
    const crownRadius = chosen === "pine" ? 46 + Math.random() * 34 : 58 + Math.random() * 42;
    return {
        x, y, species: chosen,
        height: 82 + Math.random() * 58,
        crownRadius,
        shadeRadius: crownRadius * (chosen === "oak" ? 2.25 : 1.85),
        shadeStrength: 0.78 + Math.random() * 0.2,
        leafVariant: Math.floor(Math.random() * 3)
    };
}

function rebuildForestTreeGrid() {
    forestTreeSpatialGrid = buildSpatialGrid(forestTrees);
}

function forestElevationAt(x, y) {
    const gx = Math.max(0, Math.min(elevationColumns - 1, Math.floor(x / WORLD_WIDTH * (elevationColumns - 1))));
    const gy = Math.max(0, Math.min(elevationRows - 1, Math.floor(y / WORLD_HEIGHT * (elevationRows - 1))));
    return elevationMap[gy]?.[gx] ?? 0.5;
}

function generateForestTrees() {
    forestTrees = [];
    const temporaryGrid = new Map();
    const areaRatio = (WORLD_WIDTH * WORLD_HEIGHT) / (40000 * 22500);
    const target = Math.max(70, Math.min(1800, Math.round((500 + Math.random() * 180) * areaRatio)));
    const spacing = 230;

    for (let i = 0; i < target; i++) {
        for (let attempt = 0; attempt < 90; attempt++) {
            const x = 100 + Math.random() * Math.max(1, WORLD_WIDTH - 200);
            const y = 100 + Math.random() * Math.max(1, WORLD_HEIGHT - 200);
            if (isInWater(x, y) || forestElevationAt(x, y) > 0.84) continue;
            const nearby = getNearbySpatialItems(temporaryGrid, x, y, spacing);
            if (nearby.some(tree => Math.hypot(tree.x - x, tree.y - y) < spacing)) continue;
            const tree = createForestTree(x, y);
            forestTrees.push(tree);
            addSpatialItemToGrid(temporaryGrid, tree);
            break;
        }
    }

    rebuildForestTreeGrid();
    updateForestClimateHUD();
}

function forestShadeAt(x, y) {
    if (!forestTrees.length) return 0;
    const nearby = getNearbySpatialItems(forestTreeSpatialGrid, x, y, FOREST_TREE_CELL_RADIUS);
    let combined = 0;
    for (const tree of nearby) {
        const radius = Number(tree.shadeRadius) || 180;
        const distance = Math.hypot(tree.x - x, tree.y - y);
        if (distance >= radius) continue;
        const p = 1 - distance / radius;
        const smooth = p * p * (3 - 2 * p);
        const strength = Math.max(0, Math.min(1, smooth * (Number(tree.shadeStrength) || 0.85)));
        combined = 1 - (1 - combined) * (1 - strength);
    }
    return Math.max(0, Math.min(1, combined));
}

function getForestAmbientTemperature() {
    const season = Math.floor(((Math.max(1, currentDay) - 1) % 80) / 20);
    const seasonalAverage = [15, 24, 13, 3][season];
    const dailySwing = Math.cos((timeOfDay - 15) / 12 * Math.PI) * 6.5;
    return seasonalAverage + dailySwing - (isRaining ? 1.5 : 0);
}

function getForestTemperatureAt(x, y) {
    return getForestAmbientTemperature() - forestShadeAt(x, y) * 5.5;
}

function forestHeatStress(x, y) {
    return Math.max(0, getForestTemperatureAt(x, y) - 24);
}

function updateForestClimateHUD() {
    const display = document.getElementById("temperatureDisplay");
    if (!display) return;
    const x = Math.max(0, Math.min(WORLD_WIDTH, canvas.width / (2 * ZOOM) - cameraX));
    const y = Math.max(0, Math.min(WORLD_HEIGHT, canvas.height / (2 * ZOOM) - cameraY));
    const ambient = getForestAmbientTemperature();
    const local = getForestTemperatureAt(x, y);
    const ambientText = formatForestTemperature(ambient);
    const localText = formatForestTemperature(local);
    display.textContent = Math.abs(ambient - local) >= 0.5
        ? ambientText + " ambient · " + localText + " here"
        : ambientText;
    const count = document.getElementById("treeCountDisplay");
    if (count) count.textContent = forestTrees.length.toLocaleString();
}

function drawForestTrees() {
    if (!forestTrees.length) return;
    const pad = 300;
    const left = -cameraX - pad, top = -cameraY - pad;
    const right = left + canvas.width / ZOOM + pad * 2;
    const bottom = top + canvas.height / ZOOM + pad * 2;
    const visible = getSpatialItemsInBounds(
        forestTreeSpatialGrid, left, top, right, bottom, forestVisibleTrees
    );
    const palettes = {
        oak: [["#315f37","#3e7440","#4f8648"],["#386b39","#4b8044","#5d914d"],["#2f633a","#437a43","#568b4b"]],
        pine: [["#214d3c","#2d6348","#397352"],["#245340","#32694b","#417958"],["#1e4939","#2a6045","#387052"]],
        birch: [["#477c43","#5b9150","#71a45b"],["#4c8245","#629755","#77aa62"],["#42763e","#588d4d","#6da15b"]],
        willow: [["#477344","#5d8750","#71965b"],["#4e7947","#658e53","#7a9d62"],["#416d40","#57834d","#6b925a"]]
    };

    for (const tree of visible) {
        if (tree.x < left || tree.x > right || tree.y < top || tree.y > bottom) continue;
        const radius = Number(tree.crownRadius) || 70;
        const height = Number(tree.height) || 100;
        const colors = (palettes[tree.species] || palettes.oak)[tree.leafVariant || 0];
        ctx.save();

        // A broad soft oval marks the area where the canopy provides shade.
        ctx.fillStyle = "rgba(13, 33, 19, 0.25)";
        ctx.beginPath();
        ctx.ellipse(tree.x + radius * 0.1, tree.y + 7,
            (tree.shadeRadius || radius * 1.8) * 0.72,
            (tree.shadeRadius || radius * 1.8) * 0.34, -0.12, 0, Math.PI * 2);
        ctx.fill();

        const trunk = Math.max(9, radius * 0.19);
        ctx.fillStyle = tree.species === "birch" ? "#d8d0b6" : "#735033";
        ctx.fillRect(tree.x - trunk / 2, tree.y - height * 0.76, trunk, height * 0.76);

        const crownY = tree.y - height * 0.72;
        if (tree.species === "pine") {
            // A single soft evergreen silhouette avoids the stacked-triangle look.
            const topY = crownY - radius * 1.18;
            const baseY = crownY + radius * 1.02;
            ctx.fillStyle = colors[0];
            ctx.beginPath();
            ctx.moveTo(tree.x, topY);
            ctx.bezierCurveTo(tree.x + radius * 0.12, topY + radius * 0.35,
                tree.x + radius * 0.34, crownY - radius * 0.72,
                tree.x + radius * 0.58, crownY - radius * 0.35);
            ctx.quadraticCurveTo(tree.x + radius * 0.42, crownY - radius * 0.28,
                tree.x + radius * 0.82, crownY + radius * 0.12);
            ctx.quadraticCurveTo(tree.x + radius * 0.60, crownY + radius * 0.12,
                tree.x + radius, baseY - radius * 0.12);
            ctx.quadraticCurveTo(tree.x + radius * 0.60, baseY + radius * 0.04,
                tree.x, baseY);
            ctx.quadraticCurveTo(tree.x - radius * 0.60, baseY + radius * 0.04,
                tree.x - radius, baseY - radius * 0.12);
            ctx.quadraticCurveTo(tree.x - radius * 0.60, crownY + radius * 0.12,
                tree.x - radius * 0.82, crownY + radius * 0.12);
            ctx.quadraticCurveTo(tree.x - radius * 0.42, crownY - radius * 0.28,
                tree.x - radius * 0.58, crownY - radius * 0.35);
            ctx.bezierCurveTo(tree.x - radius * 0.34, crownY - radius * 0.72,
                tree.x - radius * 0.12, topY + radius * 0.35,
                tree.x, topY);
            ctx.closePath();
            ctx.fill();

            // Gentle curved branch bands add depth without breaking the outline.
            ctx.fillStyle = colors[1];
            for (let band = 0; band < 3; band++) {
                const y = crownY - radius * 0.34 + band * radius * 0.52;
                const half = radius * (0.34 + band * 0.25);
                ctx.beginPath();
                ctx.moveTo(tree.x, y - radius * 0.20);
                ctx.quadraticCurveTo(tree.x - half * 0.55, y - radius * 0.08,
                    tree.x - half, y + radius * 0.18);
                ctx.quadraticCurveTo(tree.x - half * 0.36, y + radius * 0.12,
                    tree.x, y + radius * 0.28);
                ctx.quadraticCurveTo(tree.x + half * 0.36, y + radius * 0.12,
                    tree.x + half, y + radius * 0.18);
                ctx.quadraticCurveTo(tree.x + half * 0.55, y - radius * 0.08,
                    tree.x, y - radius * 0.20);
                ctx.closePath();
                ctx.fill();
            }

            // Small highlights suggest needles catching the light.
            ctx.strokeStyle = colors[2];
            ctx.globalAlpha = 0.58;
            ctx.lineWidth = Math.max(2, radius * 0.035);
            ctx.lineCap = "round";
            for (let side = -1; side <= 1; side += 2) {
                for (let band = 0; band < 3; band++) {
                    const y = crownY - radius * 0.18 + band * radius * 0.53;
                    ctx.beginPath();
                    ctx.moveTo(tree.x + side * radius * 0.16, y);
                    ctx.quadraticCurveTo(tree.x + side * radius * 0.38, y + radius * 0.08,
                        tree.x + side * radius * (0.48 + band * 0.12), y + radius * 0.19);
                    ctx.stroke();
                }
            }
            ctx.globalAlpha = 1;
        } else {
            ctx.fillStyle = colors[0];
            ctx.beginPath();
            ctx.ellipse(tree.x, crownY, radius * 0.92, radius * 0.82, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = colors[1];
            ctx.beginPath();
            ctx.arc(tree.x - radius * 0.48, crownY + radius * 0.12, radius * 0.48, 0, Math.PI * 2);
            ctx.arc(tree.x + radius * 0.48, crownY + radius * 0.12, radius * 0.5, 0, Math.PI * 2);
            ctx.arc(tree.x, crownY - radius * 0.36, radius * 0.48, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = colors[2];
            ctx.globalAlpha = 0.62;
            ctx.beginPath();
            ctx.arc(tree.x - radius * 0.2, crownY - radius * 0.34, radius * 0.25, 0, Math.PI * 2);
            ctx.arc(tree.x + radius * 0.34, crownY + radius * 0.02, radius * 0.2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
}

// Temperature display preference is stored locally and can be changed mid-simulation.
const fahrenheitModeToggle = document.getElementById("fahrenheitModeToggle");
const runningSettingsButton = document.getElementById("runningSettingsButton");
let useFahrenheit = false;
try {
    useFahrenheit = localStorage.getItem("biologyProjTemperatureUnit") === "fahrenheit";
} catch (_) {}
if (fahrenheitModeToggle) fahrenheitModeToggle.checked = useFahrenheit;

function formatForestTemperature(celsius) {
    const value = useFahrenheit ? (celsius * 9 / 5) + 32 : celsius;
    return value.toFixed(1) + (useFahrenheit ? "°F" : "°C");
}
window.formatForestTemperature = formatForestTemperature;

if (fahrenheitModeToggle) {
    fahrenheitModeToggle.addEventListener("change", () => {
        useFahrenheit = fahrenheitModeToggle.checked;
        try {
            localStorage.setItem("biologyProjTemperatureUnit", useFahrenheit ? "fahrenheit" : "celsius");
        } catch (_) {}
        updateForestClimateHUD();
        if (typeof window.BIOLOGY_PROJ_FIELD_STATION_REFRESH === "function") {
            window.BIOLOGY_PROJ_FIELD_STATION_REFRESH();
        }
    });
}
if (runningSettingsButton) {
    runningSettingsButton.addEventListener("click", () => {
        const openButton = document.getElementById("openSettings");
        if (openButton) openButton.click();
    });
}

// Generate trees for the world already created by the main script.
generateForestTrees();

// Regenerate a forest whenever the player creates a fresh or resized world.
const originalGenerateFreshWorld = generateFreshWorld;
generateFreshWorld = function() {
    const result = originalGenerateFreshWorld.apply(this, arguments);
    generateForestTrees();
    return result;
};

const originalApplyYourWorldSize = applyYourWorldSize;
applyYourWorldSize = function() {
    const changed = originalApplyYourWorldSize.apply(this, arguments);
    if (changed) generateForestTrees();
    return changed;
};

// Include trees in local saves and downloaded world files; old saves remain valid.
const originalCreateWorldSnapshot = createWorldSnapshot;
createWorldSnapshot = function() {
    const snapshot = originalCreateWorldSnapshot.apply(this, arguments);
    snapshot.forestTrees = forestTrees;
    return snapshot;
};

const originalRestoreWorldSnapshot = restoreWorldSnapshot;
restoreWorldSnapshot = function(snapshot) {
    const result = originalRestoreWorldSnapshot.apply(this, arguments);
    forestTrees = Array.isArray(snapshot.forestTrees) ? snapshot.forestTrees : [];
    rebuildForestTreeGrid();
    updateForestClimateHUD();
    return result;
};

// Trees are synchronized as ordinary chunks alongside the existing world.
const originalMakeOnlineWorldTransfer = makeOnlineWorldTransfer;
makeOnlineWorldTransfer = function(includeTerrain, includePonds, includePlants) {
    const chunks = originalMakeOnlineWorldTransfer.apply(this, arguments);
    if (includePlants !== false && forestTrees.length) {
        for (let start = 0; start < forestTrees.length; start += 100) {
            chunks.push({
                kind: "forestTrees",
                index: Math.floor(start / 100),
                total: Math.ceil(forestTrees.length / 100),
                items: forestTrees.slice(start, start + 100).map(tree => ({ ...tree }))
            });
        }
    }
    return chunks;
};

const originalUpdateFlowers = updateFlowers;
updateFlowers = function(deltaTime) {
    const result = originalUpdateFlowers.apply(this, arguments);
    if (weatherModeEnabled && !isRaining) {
        for (const flower of flowers) {
            const stress = forestHeatStress(flower.x, flower.y);
            if (stress > 0 && Number.isFinite(flower.thirst)) {
                flower.thirst = Math.min(100, flower.thirst + deltaTime * stress * 0.012);
            }
        }
    }
    return result;
};

const originalUpdateHerbivores = updateHerbivores;
updateHerbivores = function(deltaTime) {
    for (const animal of herbivores) {
        if (animal.sleeping || !animal.needs) continue;
        const stress = forestHeatStress(animal.x, animal.y);
        if (stress > 0) animal.needs.thirsty = Math.min(100, animal.needs.thirsty + deltaTime * stress * 0.012);
    }
    return originalUpdateHerbivores.apply(this, arguments);
};

const originalUpdateCarnivores = updateCarnivores;
updateCarnivores = function(deltaTime) {
    for (const animal of carnivores) {
        if (animal.sleeping) continue;
        const stress = forestHeatStress(animal.x, animal.y);
        if (stress > 0) animal.thirst = Math.min(100, animal.thirst + deltaTime * stress * 0.012);
    }
    return originalUpdateCarnivores.apply(this, arguments);
};

// Refresh the temperature display while the simulator is open.
let lastForestHUDUpdate = 0;
function updateForestClimateFrame(timestamp) {
    if (timestamp - lastForestHUDUpdate >= 500) {
        updateForestClimateHUD();
        lastForestHUDUpdate = timestamp;
    }
    requestAnimationFrame(updateForestClimateFrame);
}
requestAnimationFrame(updateForestClimateFrame);

window.BIOLOGY_PROJ_FOREST_CLIMATE = {
    version: 1,
    getTrees: () => forestTrees.map(tree => ({ ...tree })),
    getTemperatureAt: (x, y) => getForestTemperatureAt(x, y),
    getShadeAt: (x, y) => forestShadeAt(x, y),
    regenerate: generateForestTrees
};
