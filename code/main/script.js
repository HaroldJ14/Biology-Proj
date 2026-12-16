/*
 * BIOLOGY ECOSYSTEM SIMULATOR — SCRIPT GUIDE
 *
 * This file contains the simulator's game logic, world generation, drawing,
 * interface controls, and local save system. The comments below are a map
 * for navigating the code; they do not change how the simulator runs.
 *
 * MAIN SYSTEMS
 * - Interface: creature selection, sidebars, the encyclopedia, settings,
 *   music controls, and the in-world legend.
 * - Genetics: inherited creature colors, mutations, color comparisons,
 *   and the Genetic Variation color wheel.
 * - World and time: world dimensions, camera/zoom, day and night, weather,
 *   elevation, terrain colors, ponds, and mountains.
 * - Plants: flower creation, growth stages, thirst, seed production,
 *   seed spreading, and germination.
 * - Animals: creature creation, movement, needs, feeding, drinking,
 *   sleeping, fleeing, reproduction, aging, and death.
 * - Learning: each animal stores its own remembered food, water, hunting,
 *   and danger locations; memories influence later decisions and fade.
 * - Rendering: terrain chunks, flowers, seeds, animals, water, lighting,
 *   and the population chart are drawn here.
 * - Sandbox editor: Creative Mode tools for placing, moving, and removing
 *   objects, painting water, and raising or lowering terrain.
 * - Saving: worlds are stored locally in the browser using IndexedDB.
 *
 * HOW THE MAIN LOOP WORKS
 * 1. requestAnimationFrame calls animate() for each browser frame.
 * 2. When the simulation is running, animate() updates weather, plants,
 *    seeds, herbivores, carnivores, the interface, and population history.
 * 3. drawWorld() renders the current world after those updates.
 * 4. When paused or still at the title menu, the world can still be drawn,
 *    but creature and environment simulation updates do not advance.
 *
 * QUICK READING TIP
 * Start with the large section headings (the lines made from // =====).
 * Constants usually tune behavior; create/generate functions make things;
 * update functions advance simulation state; draw functions render it.
 * Event listeners connect user actions to those systems.
 *
 * IMPORTANT: Keep this file's behavior in sync with index.html and style.css.
 * Add explanatory comments when extending a system, and avoid changing
 * unrelated logic while making a focused feature update.
 */


const canvas = document.getElementById("world");

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

const ctx = canvas.getContext("2d");

const herbivoreSidebar =
    document.getElementById("herbivoreSidebar");

const closeHerbivoreSidebar =
    document.getElementById("closeHerbivoreSidebar");

let selectedHerbivore = null;
let selectedCreatureType = null;
let selectedFlower = null;

const legendToggle = document.getElementById("toggleLegend");
const worldLegend = document.getElementById("worldLegend");
const closeLegend = document.getElementById("closeLegend");

legendToggle.addEventListener("click", () => {
    const isOpen = worldLegend.classList.toggle("open");
    legendToggle.setAttribute("aria-expanded", String(isOpen));
});
closeLegend.addEventListener("click", () => {
    worldLegend.classList.remove("open");
    legendToggle.setAttribute("aria-expanded", "false");
});

// ======================
// CREATURE ENCYCLOPEDIA
// ======================

const encyclopedia = document.getElementById("creatureEncyclopedia");
const encyclopediaList = document.getElementById("encyclopediaList");
const encyclopediaDetails = document.getElementById("encyclopediaDetails");
const encyclopediaSearch = document.getElementById("encyclopediaSearch");
const encyclopediaCount = document.getElementById("encyclopediaCount");
const encyclopediaRecords = new Map();
let nextEncyclopediaId = 1;
let encyclopediaSpeciesFilter = "all";
let selectedEncyclopediaId = null;
let lastEncyclopediaSync = 0;

document.getElementById("openEncyclopedia").addEventListener("click", () => {
    encyclopedia.classList.add("open");
    syncCreatureEncyclopedia();
    renderCreatureEncyclopedia();
});

document.getElementById("closeEncyclopedia").addEventListener("click", () => {
    encyclopedia.classList.remove("open");
});

encyclopediaSearch.addEventListener("input", renderCreatureEncyclopedia);

document.querySelectorAll(".encyclopediaFilters button").forEach(button => {
    button.addEventListener("click", () => {
        encyclopediaSpeciesFilter = button.dataset.species;
        document.querySelectorAll(".encyclopediaFilters button").forEach(item => {
            item.classList.toggle("active", item === button);
        });
        renderCreatureEncyclopedia();
    });
});

function clearCreatureEncyclopedia() {
    encyclopediaRecords.clear();
    nextEncyclopediaId = 1;
    selectedEncyclopediaId = null;
    lastEncyclopediaSync = 0;
    encyclopediaList.replaceChildren();
    encyclopediaDetails.textContent = "Select a creature to inspect its profile.";
}

function syncCreatureEncyclopedia() {
    let changed = false;
    const living = [
        ...herbivores.map(creature => ({ creature, species: "herbivore" })),
        ...carnivores.map(creature => ({ creature, species: "carnivore" }))
    ];
    const livingIds = new Set();

    for (const item of living) {
        const creature = item.creature;
        if (!creature.encyclopediaId) {
            creature.encyclopediaId = nextEncyclopediaId++;
        }
        let record = encyclopediaRecords.get(creature.encyclopediaId);
        if (!record) {
            record = {
                id: creature.encyclopediaId,
                species: item.species,
                creature,
                status: "Alive"
            };
            encyclopediaRecords.set(record.id, record);
            changed = true;
        }
        if (record.status !== "Alive") changed = true;
        record.status = "Alive";
        record.creature = creature;
        livingIds.add(record.id);
    }

    for (const record of encyclopediaRecords.values()) {
        if (!livingIds.has(record.id) && record.status !== "No longer living") {
            record.status = "No longer living";
            changed = true;
        }
    }
    return changed;
}

function addEncyclopediaDetail(parent, label, value) {
    const paragraph = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = label + ": ";
    paragraph.append(strong, document.createTextNode(
        value === undefined || value === null || value === "" ? "Unknown" : String(value)
    ));
    parent.appendChild(paragraph);
}

function showEncyclopediaProfile(record) {
    selectedEncyclopediaId = record.id;
    const creature = record.creature;
    const physical = creature.physical;
    encyclopediaDetails.replaceChildren();

    const heading = document.createElement("h3");
    heading.textContent = creature.name;
    encyclopediaDetails.appendChild(heading);

    const species = document.createElement("p");
    species.textContent = record.species === "herbivore" ? "Herbivore • Circle" : "Carnivore • Triangle";
    encyclopediaDetails.appendChild(species);

    addEncyclopediaDetail(encyclopediaDetails, "Record", "#" + record.id);
    addEncyclopediaDetail(encyclopediaDetails, "Status", record.status);
    addEncyclopediaDetail(encyclopediaDetails, "Sex", creature.sex);
    addEncyclopediaDetail(encyclopediaDetails, "Generation", physical.generation);
    addEncyclopediaDetail(encyclopediaDetails, "Age", (physical.age / DAY_LENGTH).toFixed(1) + " days");
    addEncyclopediaDetail(encyclopediaDetails, "Expected lifespan", physical.lifespanDays.toFixed(1) + " days");
    addEncyclopediaDetail(encyclopediaDetails, "Size", creature.size);
    addEncyclopediaDetail(encyclopediaDetails, "Speed", Number(creature.speed).toFixed(2));
    addEncyclopediaDetail(encyclopediaDetails, "Position", Math.round(creature.x) + ", " + Math.round(creature.y));

    if (geneticVariationMode && creature.color) {
        const codes = geneticColorToCodes(creature.color);
        addEncyclopediaDetail(encyclopediaDetails, "Genetic color", codes.hex + " / " + codes.rgb);
    }

    const familyHeading = document.createElement("h4");
    familyHeading.textContent = "Family";
    encyclopediaDetails.appendChild(familyHeading);
    addEncyclopediaDetail(encyclopediaDetails, "Parents", creature.physical.parents?.join(", ") || "Unknown / original population");
    addEncyclopediaDetail(encyclopediaDetails, "Children", physical.children.length ? physical.children.join(", ") : "None recorded");

    const needsHeading = document.createElement("h4");
    needsHeading.textContent = "Current needs";
    encyclopediaDetails.appendChild(needsHeading);
    if (record.species === "herbivore") {
        addEncyclopediaDetail(encyclopediaDetails, "Hunger", creature.needs.hungry.toFixed(1) + "%");
        addEncyclopediaDetail(encyclopediaDetails, "Thirst", creature.needs.thirsty.toFixed(1) + "%");
        addEncyclopediaDetail(encyclopediaDetails, "Sleep", creature.needs.sleep.toFixed(1));
    } else {
        addEncyclopediaDetail(encyclopediaDetails, "Hunger", creature.hunger.toFixed(1) + "%");
        addEncyclopediaDetail(encyclopediaDetails, "Thirst", creature.thirst.toFixed(1) + "%");
        addEncyclopediaDetail(encyclopediaDetails, "Sleep", creature.sleep.toFixed(1));
    }
}

function renderCreatureEncyclopedia() {
    const query = encyclopediaSearch.value.trim().toLowerCase();
    const records = [...encyclopediaRecords.values()].filter(record => {
        const matchesSpecies = encyclopediaSpeciesFilter === "all" || record.species === encyclopediaSpeciesFilter;
        return matchesSpecies && record.creature.name.toLowerCase().includes(query);
    }).sort((a, b) => a.creature.name.localeCompare(b.creature.name));

    encyclopediaList.replaceChildren();
    const visibleRecords = records.slice(0, 200);

    for (const record of visibleRecords) {
        const button = document.createElement("button");
        button.className = "encyclopediaCreature";
        if (record.id === selectedEncyclopediaId) button.classList.add("active");
        button.textContent = record.creature.name + " • " + (record.species === "herbivore" ? "Herbivore" : "Carnivore") + (record.status === "Alive" ? "" : " • Archived");
        button.addEventListener("click", () => {
            showEncyclopediaProfile(record);
            renderCreatureEncyclopedia();
        });
        encyclopediaList.appendChild(button);
    }

    encyclopediaCount.textContent = records.length > 200
        ? records.length + " records • showing first 200 (use search to narrow)"
        : records.length + " creature records";

    if (selectedEncyclopediaId === null || !encyclopediaRecords.has(selectedEncyclopediaId)) {
        encyclopediaDetails.textContent = "Select a creature to inspect its profile.";
    } else {
        showEncyclopediaProfile(encyclopediaRecords.get(selectedEncyclopediaId));
    }
}

// ======================
// CREATURE SELECTION
// ======================

function selectHerbivore(event) {
    if (editorMode !== "off") return;
    let screenX;
    let screenY;

    if (document.pointerLockElement === canvas) {
        screenX = canvas.width / 2;
        screenY = canvas.height / 2;

        document.exitPointerLock();
    } else {
        const rect = canvas.getBoundingClientRect();

        screenX =
            (event.clientX - rect.left) *
            (canvas.width / rect.width);

        screenY =
            (event.clientY - rect.top) *
            (canvas.height / rect.height);
    }

    const worldX = screenX / ZOOM - cameraX;
    const worldY = screenY / ZOOM - cameraY;

    let closestFlower = null;
    let closestFlowerDistance = Infinity;
    const nearbyFlowers = getSpatialItemsInBounds(
        flowerSpatialGrid,
        worldX - 35 / ZOOM,
        worldY - 35 / ZOOM,
        worldX + 35 / ZOOM,
        worldY + 35 / ZOOM
    );

    for (const flower of nearbyFlowers) {
        const distance = Math.hypot(flower.x - worldX, flower.y - worldY);
        if (distance < 22 + 10 / ZOOM && distance < closestFlowerDistance) {
            closestFlower = flower;
            closestFlowerDistance = distance;
        }
    }

    if (closestFlower) {
        selectedHerbivore = null;
        selectedCreatureType = null;
        selectedFlower = closestFlower;
        document.getElementById("creatureSidebarDetails").hidden = true;
        document.getElementById("flowerSidebarDetails").hidden = false;
        herbivoreSidebar.classList.add("open");
        updateHerbivoreSidebar();
        return;
    }

    let closestCreature = null;
    let closestType = null;
    let closestDistance = Infinity;

    for (const creature of herbivores) {
        const distance = Math.hypot(
            creature.x - worldX,
            creature.y - worldY
        );

        if (
            distance < creature.size + 10 / ZOOM &&
            distance < closestDistance
        ) {
            closestCreature = creature;
            closestType = "herbivore";
            closestDistance = distance;
        }
    }

    for (const creature of carnivores) {
        const distance = Math.hypot(
            creature.x - worldX,
            creature.y - worldY
        );

        if (
            distance < creature.size + 10 / ZOOM &&
            distance < closestDistance
        ) {
            closestCreature = creature;
            closestType = "carnivore";
            closestDistance = distance;
        }
    }

    if (!closestCreature) return;

    // Clicking the currently followed creature stops following it.
    if (selectedHerbivore === closestCreature) {
        selectedHerbivore = null;
        selectedCreatureType = null;
        herbivoreSidebar.classList.remove("open");
        return;
    }

    selectedFlower = null;
    document.getElementById("creatureSidebarDetails").hidden = false;
    document.getElementById("flowerSidebarDetails").hidden = true;
    selectedHerbivore = closestCreature;
    selectedCreatureType = closestType;

    herbivoreSidebar.classList.add("open");

    updateHerbivoreSidebar();
}

canvas.addEventListener("click", selectHerbivore);

closeHerbivoreSidebar.addEventListener("click", () => {
    herbivoreSidebar.classList.remove("open");
    selectedHerbivore = null;
    selectedCreatureType = null;
    selectedFlower = null;
});

// Escape stops camera following and closes the creature sidebar.
document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || (!selectedHerbivore && !selectedFlower)) return;

    selectedHerbivore = null;
    selectedCreatureType = null;
    selectedFlower = null;
    herbivoreSidebar.classList.remove("open");
});

// ======================
// UPDATE HERBIVORE SIDEBAR
// ======================

// Update a creature stat meter. Need and caretaking values use a 0–100 scale.
function setStatBar(id, value, maxValue = 100) {
    const bar = document.getElementById(id + "Bar");
    const fill = document.getElementById(id + "Fill");
    const na = document.getElementById(id + "NA");
    bar.setAttribute("aria-valuemax", maxValue);

    if (value === null || !Number.isFinite(Number(value))) {
        bar.style.display = "none";
        if (na) na.hidden = false;
        return;
    }

    const amount = Math.max(0, Math.min(maxValue, Number(value)));
    const percentage = amount / maxValue * 100;
    bar.style.display = "block";
    bar.setAttribute("aria-valuenow", amount.toFixed(1));
    fill.style.width = percentage + "%";
    if (na) na.hidden = true;
}

function updateHerbivoreSidebar() {
    if (selectedFlower) {
        if (!flowers.includes(selectedFlower)) {
            selectedFlower = null;
            herbivoreSidebar.classList.remove("open");
            return;
        }

        document.getElementById("creatureSidebarDetails").hidden = true;
        document.getElementById("flowerSidebarDetails").hidden = false;
        const thirst = Math.max(0, Math.min(100, selectedFlower.thirst || 0));
        const thirstBar = document.getElementById("flowerThirstBar");
        document.getElementById("flowerInfoX").textContent = Math.round(selectedFlower.x);
        document.getElementById("flowerInfoY").textContent = Math.round(selectedFlower.y);
        document.getElementById("flowerInfoStage").textContent = selectedFlower.phase;
        document.getElementById("flowerThirstValue").textContent = Math.round(thirst) + "%";
        document.getElementById("flowerThirstFill").style.width = thirst + "%";
        thirstBar.setAttribute("aria-valuenow", thirst.toFixed(1));
        document.getElementById("flowerWaterSource").textContent =
            !weatherModeEnabled ? "Weather Mode is off." :
            isRaining ? "Being watered by rain." :
            selectedFlower.hasNearbyWater ? "Getting water from a nearby pond." :
            "No nearby water. Waiting for rain.";
        return;
    }

    if (!selectedHerbivore) return;
    document.getElementById("creatureSidebarDetails").hidden = false;
    document.getElementById("flowerSidebarDetails").hidden = true;

    const creature = selectedHerbivore;
    const isCarnivore = selectedCreatureType === "carnivore";

    // Close the sidebar if the selected creature has died.
    const stillExists = isCarnivore
        ? carnivores.includes(creature)
        : herbivores.includes(creature);

    if (!stillExists) {
        selectedHerbivore = null;
        selectedCreatureType = null;
        herbivoreSidebar.classList.remove("open");
        return;
    }

    document.getElementById("herbivoreName").textContent =
        creature.name;

    document.getElementById("herbivoreSex").textContent =
        creature.sex;

    document.getElementById("herbivoreX").textContent =
        Math.round(creature.x);

    document.getElementById("herbivoreY").textContent =
        Math.round(creature.y);

    document.getElementById("herbivoreSize").textContent =
        creature.size;

    document.getElementById("herbivoreSpeed").textContent =
        Number(creature.speed).toFixed(2);

    document.getElementById("herbivoreAge").textContent =
        (creature.physical.age / DAY_LENGTH).toFixed(1);

    document.getElementById("herbivoreLifespan").textContent =
        creature.physical.lifespanDays.toFixed(1);

    const geneticColorRow = document.getElementById("geneticColorRow");
    geneticColorRow.style.display =
        geneticVariationMode && creature.color ? "block" : "none";

    if (geneticVariationMode && creature.color) {
        const colorCodes = geneticColorToCodes(creature.color);
        document.getElementById("herbivoreColor").textContent =
            `${colorCodes.hex} / ${colorCodes.rgb}`;
    }

    document.getElementById("herbivoreGeneration").textContent =
        creature.physical.generation;

    document.getElementById("herbivoreChildren").textContent =
        creature.physical.children.length > 0
            ? creature.physical.children.join(", ")
            : "None";

    const caretakingRow =
        document.getElementById("caretakingRow");

    if (creature.physical.children.length > 0) {
        caretakingRow.style.display = "grid";
        setStatBar("herbivoreCaretaking", creature.caretaking);
    } else {
        caretakingRow.style.display = "none";
    }

    setStatBar("herbivoreHunger", isCarnivore ? creature.hunger : creature.needs.hungry);
    setStatBar("herbivoreThirst", isCarnivore ? creature.thirst : creature.needs.thirsty);
    setStatBar("herbivoreReproduce", isCarnivore ? creature.reproduce : creature.needs.reproduce);
    setStatBar("herbivoreSleep", isCarnivore ? creature.sleep : creature.needs.sleep, 60);
    setStatBar("herbivoreFear", isCarnivore ? null : creature.needs.fleePredators);
    setStatBar("creatureChase", isCarnivore ? creature.chase : null);

    document.getElementById("herbivoreMate").textContent =
        creature.mate
            ? creature.mate.name
            : "None";
}

// ======================
// WORLD SETTINGS
// ======================

let WORLD_WIDTH = 40000;
let WORLD_HEIGHT = 22500;

// ======================
// GENETIC VARIATION
// ======================

let geneticVariationMode = false;
let lowPolyMode = false;
const lowPolyToggle = document.getElementById("lowPolyModeToggle");
lowPolyToggle.addEventListener("change", () => {
    lowPolyMode = lowPolyToggle.checked;
});
// GV MODE: Carnivores prefer prey whose hue is similar to their own.
// MAX_COLOR_DIFFERENCE is the largest allowed hue gap (in degrees).
// CARNIVORE_COLOR_PREFERENCE_WEIGHT controls how strongly hue difference
// affects prey choice: a larger gap increases the prey's distance score.
const MAX_COLOR_DIFFERENCE = 105;
const CARNIVORE_COLOR_PREFERENCE_WEIGHT = 5;

let selectedGeneticColor = { h: 0, s: 0, l: 100 };

function createWhiteGeneticColor() {
    return { ...selectedGeneticColor };
}

function mutateGeneticColor(parentA, parentB = null) {
    if (!parentA) return createWhiteGeneticColor();

    let baseHue = parentA.h;

    if (parentB) {
        const a = parentA.h * Math.PI / 180;
        const b = parentB.h * Math.PI / 180;
        const x = Math.cos(a) + Math.cos(b);
        const y = Math.sin(a) + Math.sin(b);

        baseHue = Math.hypot(x, y) < 0.001
            ? Math.random() * 360
            : (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    }

    const parentSaturation = parentB
        ? (parentA.s + parentB.s) / 2
        : parentA.s;

    // Stronger mutations help populations explore more of the color wheel.
    const largeMutation = Math.random() < 0.12;
    const hue = parentSaturation < 5 || largeMutation
        ? Math.random() * 360
        : (baseHue + (Math.random() - 0.5) * 90 + 360) % 360;

    const saturationChange = parentSaturation < 5
        ? 20 + Math.random() * 25
        : largeMutation
            ? (Math.random() - 0.5) * 70
            : (Math.random() - 0.5) * 40;

    const brightestParent = parentB
        ? Math.max(parentA.l, parentB.l)
        : parentA.l;

    return {
        h: hue,
        s: Math.max(0, Math.min(100, parentSaturation + saturationChange)),
        l: Math.max(70, Math.min(100, brightestParent + (Math.random() - 0.5) * 4))
    };
}

function geneticColorToRGB(color) {
    const saturation = Math.max(0, Math.min(100, color.s)) / 100;
    const hueSection = ((color.h % 360) + 360) % 360 / 60;
    const second = 1 - Math.abs(hueSection % 2 - 1);

    let red = 0, green = 0, blue = 0;

    if (hueSection < 1) [red, green, blue] = [1, second, 0];
    else if (hueSection < 2) [red, green, blue] = [second, 1, 0];
    else if (hueSection < 3) [red, green, blue] = [0, 1, second];
    else if (hueSection < 4) [red, green, blue] = [0, second, 1];
    else if (hueSection < 5) [red, green, blue] = [second, 0, 1];
    else [red, green, blue] = [1, 0, second];

    const toByte = value => Math.round((1 - saturation + value * saturation) * 255);
    return {
        r: toByte(red),
        g: toByte(green),
        b: toByte(blue)
    };
}

function colorToCSS(color) {
    const { r, g, b } = geneticColorToRGB(color);
    return `rgb(${r}, ${g}, ${b})`;
}

function geneticColorToCodes(color) {
    const { r, g, b } = geneticColorToRGB(color);
    const hex = "#" + [r, g, b]
        .map(value => value.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();

    return { hex, rgb: `rgb(${r}, ${g}, ${b})` };
}

function getColorHueDistance(a, b) {
    if (!a || !b || a.s < 5 || b.s < 5) return 0;
    const difference = Math.abs(a.h - b.h) % 360;
    return Math.min(difference, 360 - difference);
}

function getGeneticColorDistance(a, b) {
    if (!a || !b) return 0;

    const hueDifference = Math.abs(a.h - b.h) % 360;
    const shortestHueDifference = Math.min(hueDifference, 360 - hueDifference);
    const averageSaturation = (a.s + b.s) / 200;
    const saturationDifference = Math.abs(a.s - b.s);

    // Hue matters less for pale colors; saturation is compared separately.
    return shortestHueDifference * averageSaturation +
        saturationDifference * 0.75;
}

function setGeneticVariationMode(enabled) {
    geneticVariationMode = enabled;
    geneticWheelSection.style.display = enabled ? "block" : "none";
    geneticLivePanel.style.display = enabled && simulationStarted ? "block" : "none";
    if (!enabled) return;
    for (const creature of herbivores) creature.color = createWhiteGeneticColor();
    for (const creature of carnivores) creature.color = createWhiteGeneticColor();
    for (const flower of flowers) flower.color = createWhiteGeneticColor();
    for (const seed of seeds) seed.color = createWhiteGeneticColor();
    drawGeneticColorWheel(geneticColorWheel, true);
}

const CHUNK_SIZE = 1000;
const MAX_CACHED_CHUNKS = 24;

let ZOOM = 0.65;

let worldColumns = WORLD_WIDTH / CHUNK_SIZE;
let worldRows = Math.ceil(WORLD_HEIGHT / CHUNK_SIZE);

// ======================
// TIME OF DAY
// ======================

const DAY_LENGTH = 180; // 3 real-time minutes

let timeOfDay = 8; // Start at 8 AM
let currentDay = 1;

const dayDisplay = document.getElementById("dayDisplay");
const timeDisplay = document.getElementById("timeDisplay");
const weatherDisplay = document.getElementById("weatherDisplay");
let isRaining = false;
let rainRemaining = 0;
let weatherTimer = 0;
const timePanel = document.getElementById("timePanel");
const toggleTime = document.getElementById("toggleTime");

toggleTime.addEventListener("click", () => {
    timePanel.classList.toggle("open");
    toggleTime.textContent = timePanel.classList.contains("open")
        ? "Time ▲"
        : "Time ▼";
});

function updateWeather(deltaTime) {
    if (!weatherModeEnabled) {
        isRaining = false;
        rainRemaining = 0;
        weatherTimer = 0;
        weatherDisplay.textContent = "Off";
        return;
    }

    if (isRaining) {
        rainRemaining -= deltaTime;
        if (rainRemaining <= 0) {
            isRaining = false;
            weatherTimer = 110 + Math.random() * 80;
        }
    } else {
        weatherTimer -= deltaTime;
        if (weatherTimer <= 0) {
            isRaining = true;
            rainRemaining = 18 + Math.random() * 17;
        }
    }

    weatherDisplay.textContent = isRaining ? "Raining" : "Clear";
}

function drawRainOverlay(time) {
    if (!isRaining) return;
    ctx.save();
    ctx.strokeStyle = "rgba(155, 205, 255, 0.48)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 105; i++) {
        const x = (i * 97 + time * 0.34) % canvas.width;
        const y = (i * 53 + time * 1.05) % canvas.height;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 5, y + 14);
    }
    ctx.stroke();
    ctx.restore();
}

function updateTime(deltaTime) {
    timeOfDay += (24 / DAY_LENGTH) * deltaTime;

    if (timeOfDay >= 24) {
        timeOfDay -= 24;
        currentDay++;
    }

    const hours24 = Math.floor(timeOfDay);
    const minutes = Math.floor((timeOfDay - hours24) * 60);
    const period = hours24 >= 12 ? "PM" : "AM";
    const hours12 = hours24 % 12 || 12;

    dayDisplay.textContent = currentDay;
    timeDisplay.textContent =
        hours12 + ":" + String(minutes).padStart(2, "0") + " " + period;
}

// ======================
// ELEVATION SETTINGS
// ======================

let elevationColumns = 400;
let elevationRows = 225;

const elevationMap = [];

// ======================
// FLOWER LIFE CYCLE
// ======================

// Flowers complete their life cycle in about three in-game days.
const FLOWER_BORN_DURATION = 180;
const FLOWER_READY_DURATION = 180;
const FLOWER_OVERRIPE_DURATION = 180;

const SEED_GERMINATION_DURATION = 20;
const SEED_COUNT_MIN = 3;
const SEED_COUNT_MAX = 5;
const SEED_SPREAD_RADIUS = 90;

// ======================
// HERBIVORE SETTINGS
// ======================

const HERBIVORE_COUNT = Math.floor(Math.random() * (2500 - 1500 + 1)) + 1500;
const HERBIVORE_TURN_INTERVAL = 3;
const HERBIVORE_TURN_AMOUNT = 3.6;

const HERBIVORE_MIN_SPEED = 30;
const HERBIVORE_MAX_SPEED = 95;
const HERBIVORE_BASE_LIFESPAN_DAYS = 30;

const HERBIVORE_HUNGER_RADIUS = 500;
const HERBIVORE_HUNGER_THRESHOLD = 35;
const HERBIVORE_HUNGER_RATE = 0.5;
const HERBIVORE_EAT_DISTANCE = 18;
const HERBIVORE_HUNGER_REDUCTION = 60;

const HERBIVORE_THIRST_RADIUS = 700;
const HERBIVORE_THIRST_THRESHOLD = 35;
const HERBIVORE_THIRST_RATE = 0.5;
const HERBIVORE_DRINK_DISTANCE = 14;
const HERBIVORE_THIRST_REDUCTION = 70;

const HERBIVORE_FLEE_RADIUS = 300;
const HERBIVORE_FLEE_DISTANCE = 450;

const BLUE_FLOWER_THIRST_REDUCTION = 65;
const BLUE_FLOWER_HUNGER_REDUCTION = 75;

const PINK_FLOWER_HUNGER_REDUCTION = 100;
const PINK_FLOWER_THIRST_REDUCTION = 25;

const HERBIVORE_REPRODUCE_RATE = 0.25;
const HERBIVORE_MATURITY_AGE = 30;
const HERBIVORE_REPRODUCE_COOLDOWN = 120;
const HERBIVORE_MATE_SEARCH_INTERVAL = 1;
const HERBIVORE_MATE_RADIUS = 500;
const HERBIVORE_MATE_DISTANCE = 20;

// ======================
// CARNIVORE SETTINGS
// ======================

const CARNIVORE_MIN_COUNT = 100;
const CARNIVORE_MAX_COUNT = 250;
const CARNIVORE_MIN_SIZE = 10;
const CARNIVORE_MAX_SIZE = 25;
const CARNIVORE_MIN_SPEED = 40;
const CARNIVORE_MAX_SPEED = 110;
const CARNIVORE_BASE_LIFESPAN_DAYS = 30;
const CARNIVORE_COLOR = "#FF2222";

const CARNIVORE_HUNGER_RATE = 0.35;
const CARNIVORE_HUNGER_THRESHOLD = 35;
const CARNIVORE_HUNGER_RADIUS = 900;
const CARNIVORE_EAT_DISTANCE = 22;
const CARNIVORE_HUNGER_REDUCTION = 75;

const CARNIVORE_THIRST_RATE = 0.3;
const CARNIVORE_THIRST_THRESHOLD = 35;
const CARNIVORE_THIRST_RADIUS = 900;
const CARNIVORE_DRINK_DISTANCE = 14;
const CARNIVORE_THIRST_REDUCTION = 70;

const CARNIVORE_SLEEP_THRESHOLD = 45;
const CARNIVORE_SLEEP_RATE = 2;
const CARNIVORE_SLEEP_RECOVERY = 0.8;
const CARNIVORE_SLEEP_REST_RATE = 1.5;

const CARNIVORE_TURN_INTERVAL = 3;
const CARNIVORE_TURN_AMOUNT = 2.4;

const CARNIVORE_REPRODUCE_RATE = 0.25;
const CARNIVORE_REPRODUCE_THRESHOLD = 75;
const CARNIVORE_MATURITY_AGE = 30;
const CARNIVORE_REPRODUCE_COOLDOWN = 120;
const CARNIVORE_MATE_SEARCH_INTERVAL = 1;
const CARNIVORE_MATE_RADIUS = 2500;
const CARNIVORE_MATE_DISTANCE = 20;

// ======================
// HERBIVORE SOUND EFFECTS
// ======================

function playHerbivoreSound(filename, x, y) {
    const left = -cameraX;
    const top = -cameraY;
    const right = left + canvas.width / ZOOM;
    const bottom = top + canvas.height / ZOOM;

    // Only play sounds for herbivores currently visible on screen.
    if (x < left || x > right || y < top || y > bottom) return;

    const sound = new Audio(filename);
    sound.volume = 0.5;
    sound.play().catch(() => {});
}

// ======================
// POINTER LOCK
// ======================

let simulationStarted = false;
let simulationPaused = false;
let simulationSpeed = 1;

const simulationSpeedValue = document.getElementById("simulationSpeedValue");
const simulationSpeedButtons = document.querySelectorAll("#simulationSpeedControls button");

function setSimulationSpeed(speed) {
    simulationSpeed = Number(speed);
    simulationSpeedButtons.forEach(button => {
        button.classList.toggle("active", Number(button.dataset.speed) === simulationSpeed);
    });
    simulationSpeedValue.textContent = simulationSpeed + "×";
}

simulationSpeedButtons.forEach(button => {
    button.addEventListener("click", () => setSimulationSpeed(button.dataset.speed));
});

const mainMenu = document.getElementById("mainMenu");
const mainMenuContent = document.getElementById("mainMenuContent");
const backToMenuButton = document.getElementById("backToMenu");
const startSimulationButton = document.getElementById("startSimulation");
const openSettingsButton = document.getElementById("openSettings");
const closeSettingsButton = document.getElementById("closeSettings");
const settingsPanel = document.getElementById("settingsPanel");

// ======================
// ONLINE ECOSYSTEMS LOBBY + SUPABASE AUTHENTICATION
// ======================
const openOnlineEcosystemsButton = document.getElementById("openOnlineEcosystems");
const onlineLobby = document.getElementById("onlineLobby");
const closeOnlineLobbyButton = document.getElementById("closeOnlineLobby");
const onlineStatus = document.getElementById("onlineStatus");
const onlineViews = [...onlineLobby.querySelectorAll(".onlineView")];
const friendSearchInput = document.getElementById("friendSearchInput");
const friendSearchButton = document.getElementById("friendSearchButton");
const friendSearchResults = document.getElementById("friendSearchResults");
const friendRequestsList = document.getElementById("friendRequestsList");
const friendsList = document.getElementById("friendsList");
const friendsStatus = document.getElementById("friendsStatus");
let friendPresenceTimer = null;
let friendRefreshTimer = null;
const onlineAuthPanel = document.getElementById("onlineAuthPanel");
const onlineAccountBar = document.getElementById("onlineAccountBar");
const onlineAccountUsername = document.getElementById("onlineAccountUsername");
const onlineEmailVerification = document.getElementById("onlineEmailVerification");
const onlineAuthStatus = document.getElementById("onlineAuthStatus");
const onlineSignInForm = document.getElementById("onlineSignInForm");
const onlineSignUpForm = document.getElementById("onlineSignUpForm");
const onlineRecoveryForm = document.getElementById("onlineRecoveryForm");
const onlineSignInEmail = document.getElementById("onlineSignInEmail");
const onlineSignInPassword = document.getElementById("onlineSignInPassword");
const onlineSignUpUsername = document.getElementById("onlineSignUpUsername");
const onlineSignUpEmail = document.getElementById("onlineSignUpEmail");
const onlineSignUpPassword = document.getElementById("onlineSignUpPassword");
const onlineSignUpConfirm = document.getElementById("onlineSignUpConfirm");
const onlineRecoveryPassword = document.getElementById("onlineRecoveryPassword");
const onlineRecoveryConfirm = document.getElementById("onlineRecoveryConfirm");
const onlineForgotPasswordButton = document.getElementById("onlineForgotPassword");
const onlineGitHubSignInButton = document.getElementById("onlineGitHubSignIn");
const onlineCancelRecoveryButton = document.getElementById("onlineCancelRecovery");
const onlineSignOutButton = document.getElementById("onlineSignOut");
const onlineOpenUsernameSettingsButton = document.getElementById("onlineOpenUsernameSettings");
const onlineUsernameSettings = document.getElementById("onlineUsernameSettings");
const onlineUsernameChangeForm = document.getElementById("onlineUsernameChangeForm");
const onlineNewUsername = document.getElementById("onlineNewUsername");
const onlineUsernameChangeLimit = document.getElementById("onlineUsernameChangeLimit");
const onlineUsernameChangeStatus = document.getElementById("onlineUsernameChangeStatus");
const onlineChangeUsernameSubmit = document.getElementById("onlineChangeUsernameSubmit");
const onlineCancelUsernameChangeButton = document.getElementById("onlineCancelUsernameChange");
const onlineAuthTabs = [...onlineLobby.querySelectorAll("[data-auth-mode]")];

const supabaseConfig = window.BIOLOGY_PROJ_SUPABASE_CONFIG || {};
const supabaseUrl = typeof supabaseConfig.url === "string" ? supabaseConfig.url.trim() : "";
const supabaseKey = typeof supabaseConfig.anonKey === "string"
    ? supabaseConfig.anonKey.trim()
    : (typeof supabaseConfig.publishableKey === "string" ? supabaseConfig.publishableKey.trim() : "");

let onlineSupabase = null;
let currentOnlineUser = null;
let currentOnlineUsername = "";
let currentOnlineView = "home";

if (
    window.supabase &&
    typeof window.supabase.createClient === "function" &&
    supabaseUrl.startsWith("https://") &&
    supabaseKey.length > 20
) {
    onlineSupabase = window.supabase.createClient(supabaseUrl, supabaseKey);
}

function setOnlineAuthStatus(message, isError = false) {
    onlineAuthStatus.textContent = message;
    onlineAuthStatus.classList.toggle("error", isError);
}

function setOnlineAuthMode(mode) {
    onlineSignInForm.hidden = mode !== "signin";
    onlineSignUpForm.hidden = mode !== "signup";
    onlineRecoveryForm.hidden = mode !== "recovery";

    onlineAuthTabs.forEach(tab => {
        const selected = tab.dataset.authMode === mode;
        tab.classList.toggle("active", selected);
        tab.setAttribute("aria-selected", String(selected));
    });

    setOnlineAuthStatus("");
}

async function loadOnlineProfile(user) {
    if (!onlineSupabase || !user) return;

    const { data, error } = await onlineSupabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .maybeSingle();

    if (error) {
        console.warn("Biology-Proj profile lookup failed:", error.message);
        return;
    }

    if (currentOnlineUser && currentOnlineUser.id === user.id && data?.username) {
        currentOnlineUsername = data.username;
        renderOnlineAccount();
        await loadUsernameChangeStatus();
    }
}

async function loadUsernameChangeStatus() {
    if (!onlineSupabase || !currentOnlineUser) return;

    onlineUsernameChangeLimit.textContent = "Checking username change availability…";
    const { data, error } = await onlineSupabase.rpc("get_username_change_status");

    if (error) {
        onlineUsernameChangeLimit.textContent = "Username change settings need to be configured.";
        console.warn("Username change status unavailable:", error.message);
        return;
    }

    const remaining = Number(data?.changes_remaining ?? 0);
    if (remaining > 0) {
        onlineUsernameChangeLimit.textContent = remaining + " of 2 username changes available in the current 14-day period.";
        onlineChangeUsernameSubmit.disabled = false;
    } else {
        const resetDate = data?.next_available_at ? new Date(data.next_available_at) : null;
        onlineUsernameChangeLimit.textContent = resetDate && !Number.isNaN(resetDate.getTime())
            ? "No changes available. Your next change becomes available " + resetDate.toLocaleString() + "."
            : "No username changes are currently available.";
        onlineChangeUsernameSubmit.disabled = true;
    }
}

function renderOnlineAccount() {
    const signedIn = Boolean(currentOnlineUser);
    onlineAuthPanel.hidden = signedIn;
    onlineAccountBar.hidden = !signedIn;
    if (!signedIn) onlineUsernameSettings.hidden = true;

    if (signedIn) {
        const metadataUsername = currentOnlineUser.user_metadata?.username;
        onlineAccountUsername.textContent = currentOnlineUsername || metadataUsername || "Explorer";
        onlineEmailVerification.textContent = currentOnlineUser.email_confirmed_at
            ? "Email verified"
            : "Email not verified";
        onlineViews.forEach(view => {
            view.hidden = view.id !== "online" + currentOnlineView[0].toUpperCase() + currentOnlineView.slice(1);
        });
        onlineStatus.textContent = "Signed in. Online server records are ready; live world simulation is the next stage.";
    } else {
        currentOnlineUsername = "";
        onlineViews.forEach(view => { view.hidden = true; });
    }
}

function showOnlineView(viewName) {
    if (!currentOnlineUser) {
        setOnlineAuthStatus("Sign in or create an account to enter Online Ecosystems.");
        return;
    }

    currentOnlineView = viewName;
    onlineViews.forEach(view => {
        view.hidden = view.id !== "online" + viewName[0].toUpperCase() + viewName.slice(1);
    });
}

onlineOpenUsernameSettingsButton.addEventListener("click", async () => {
    onlineUsernameSettings.hidden = !onlineUsernameSettings.hidden;
    if (onlineUsernameSettings.hidden) return;
    onlineNewUsername.value = currentOnlineUsername;
    onlineUsernameChangeStatus.textContent = "";
    await loadUsernameChangeStatus();
});

onlineCancelUsernameChangeButton.addEventListener("click", () => {
    onlineUsernameSettings.hidden = true;
    onlineUsernameChangeForm.reset();
    onlineUsernameChangeStatus.textContent = "";
});

onlineUsernameChangeForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!onlineSupabase || !currentOnlineUser) return;

    const username = onlineNewUsername.value.trim();
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
        onlineUsernameChangeStatus.textContent = "Use 3–20 letters, numbers, or underscores.";
        onlineUsernameChangeStatus.classList.add("error");
        return;
    }
    if (username === currentOnlineUsername) {
        onlineUsernameChangeStatus.textContent = "That's already your username.";
        onlineUsernameChangeStatus.classList.remove("error");
        return;
    }

    onlineChangeUsernameSubmit.disabled = true;
    onlineChangeUsernameSubmit.textContent = "Saving…";
    onlineUsernameChangeStatus.classList.remove("error");
    onlineUsernameChangeStatus.textContent = "Updating your username…";

    try {
        const { data, error } = await onlineSupabase.rpc("change_username", {
            p_new_username: username
        });
        if (error) throw error;

        currentOnlineUsername = data?.username || username;
        onlineAccountUsername.textContent = currentOnlineUsername;
        onlineUsernameChangeStatus.textContent = "Username changed successfully!";
        onlineUsernameChangeForm.reset();
        await loadUsernameChangeStatus();
    } catch (error) {
        onlineUsernameChangeStatus.textContent = error.message || "Your username couldn't be changed.";
        onlineUsernameChangeStatus.classList.add("error");
        await loadUsernameChangeStatus();
    } finally {
        onlineChangeUsernameSubmit.textContent = "Save username";
        if (!onlineUsernameChangeLimit.textContent.startsWith("No changes available")) {
            onlineChangeUsernameSubmit.disabled = false;
        }
    }
});

openOnlineEcosystemsButton.addEventListener("click", () => {
    mainMenuContent.classList.add("online-open");
    onlineLobby.hidden = false;
    if (currentOnlineUser) showOnlineView("home");
    else renderOnlineAccount();
});

closeOnlineLobbyButton.addEventListener("click", () => {
    onlineLobby.hidden = true;
    mainMenuContent.classList.remove("online-open");
});

onlineAuthTabs.forEach(tab => {
    tab.addEventListener("click", () => setOnlineAuthMode(tab.dataset.authMode));
});

onlineLobby.querySelectorAll("[data-online-view]").forEach(button => {
    button.addEventListener("click", async () => {
        const view = button.dataset.onlineView;
        showOnlineView(view);
        if (view === "discover") await loadDiscoverWorlds();
        if (view === "mine") await loadMyOnlineWorlds();
        if (view === "friends") await refreshFriendsPanel();
    });
});

onlineSignUpForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!onlineSupabase) {
        setOnlineAuthStatus("Supabase isn't connected yet. Add your project URL and publishable/anon key to supabase-config.js.", true);
        return;
    }

    const username = onlineSignUpUsername.value.trim();
    const email = onlineSignUpEmail.value.trim();
    const password = onlineSignUpPassword.value;
    const confirmation = onlineSignUpConfirm.value;

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
        setOnlineAuthStatus("Usernames must be 3–20 characters and use only letters, numbers, or underscores.", true);
        return;
    }

    if (password !== confirmation) {
        setOnlineAuthStatus("Those passwords don't match yet.", true);
        return;
    }

    const submitButton = onlineSignUpForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Creating account…";
    setOnlineAuthStatus("Creating your account…");

    try {
        const { data, error } = await onlineSupabase.auth.signUp({
            email,
            password,
            options: {
                data: { username },
                emailRedirectTo: window.location.origin + window.location.pathname
            }
        });

        if (error) throw error;

        onlineSignUpForm.reset();

        if (data.session && data.user) {
            currentOnlineUser = data.user;
            currentOnlineUsername = username;
            renderOnlineAccount();
            setOnlineAuthStatus("Your account is ready. Welcome to Biology-Proj!");
        } else {
            setOnlineAuthStatus("Account created! Check your email for the confirmation link. Once confirmed, sign in with your email and password.");
        }
    } catch (error) {
        setOnlineAuthStatus(error.message || "Account creation failed. The username might already be taken.", true);
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Create account";
    }
});

onlineSignInForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!onlineSupabase) {
        setOnlineAuthStatus("Supabase isn't connected yet. Add your project URL and publishable/anon key to supabase-config.js.", true);
        return;
    }

    const email = onlineSignInEmail.value.trim();
    const password = onlineSignInPassword.value;
    const submitButton = onlineSignInForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Signing in…";
    setOnlineAuthStatus("Signing in…");

    try {
        const { data, error } = await onlineSupabase.auth.signInWithPassword({ email, password });
        if (error) throw error;

        currentOnlineUser = data.user;
        currentOnlineUsername = data.user.user_metadata?.username || "";
        renderOnlineAccount();
        onlineSignInForm.reset();
        if (currentOnlineUser) loadOnlineProfile(currentOnlineUser);
    } catch (error) {
        setOnlineAuthStatus(error.message || "Sign-in failed. Check your email and password.", true);
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Sign in";
    }
});

onlineGitHubSignInButton.addEventListener("click", async () => {
    if (!onlineSupabase) {
        setOnlineAuthStatus("Supabase isn't connected yet. Configure it before signing in with GitHub.", true);
        return;
    }

    onlineGitHubSignInButton.disabled = true;
    onlineGitHubSignInButton.textContent = "Connecting to GitHub…";
    setOnlineAuthStatus("Redirecting to GitHub…");

    try {
        const { error } = await onlineSupabase.auth.signInWithOAuth({
            provider: "github",
            options: {
                redirectTo: window.location.origin + window.location.pathname
            }
        });
        if (error) throw error;
    } catch (error) {
        setOnlineAuthStatus(error.message || "GitHub sign-in couldn't start. Please try again.", true);
        onlineGitHubSignInButton.disabled = false;
        onlineGitHubSignInButton.textContent = "Continue with GitHub";
    }
});

onlineForgotPasswordButton.addEventListener("click", async () => {
    if (!onlineSupabase) {
        setOnlineAuthStatus("Supabase isn't connected yet. Configure it before requesting password recovery.", true);
        return;
    }

    const email = onlineSignInEmail.value.trim();
    if (!email) {
        setOnlineAuthStatus("Enter your email address above first, then choose Forgot password.");
        onlineSignInEmail.focus();
        return;
    }

    try {
        const { error } = await onlineSupabase.auth.resetPasswordForEmail(email, {
            redirectTo: window.location.origin + window.location.pathname
        });
        if (error) throw error;
        setOnlineAuthStatus("Password reset instructions have been sent if that email has an account.");
    } catch (error) {
        setOnlineAuthStatus(error.message || "Password reset could not be sent.", true);
    }
});

onlineRecoveryForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!onlineSupabase) return;
    const password = onlineRecoveryPassword.value;
    if (password !== onlineRecoveryConfirm.value) {
        setOnlineAuthStatus("Those new passwords don't match yet.", true);
        return;
    }

    const submitButton = onlineRecoveryForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Updating…";

    try {
        const { error } = await onlineSupabase.auth.updateUser({ password });
        if (error) throw error;
        onlineRecoveryForm.reset();
        currentOnlineUser = null;
        currentOnlineUsername = "";
        renderOnlineAccount();
        setOnlineAuthMode("signin");
        setOnlineAuthStatus("Password updated! Sign in with your new password.");
        await onlineSupabase.auth.signOut();
    } catch (error) {
        setOnlineAuthStatus(error.message || "Password could not be updated.", true);
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Update password";
    }
});

onlineCancelRecoveryButton.addEventListener("click", () => setOnlineAuthMode("signin"));

onlineSignOutButton.addEventListener("click", async () => {
    if (!onlineSupabase) return;

    try {
        const { error } = await onlineSupabase.auth.signOut();
        if (error) throw error;
        currentOnlineUser = null;
        currentOnlineUsername = "";
        renderOnlineAccount();
        setOnlineAuthMode("signin");
        setOnlineAuthStatus("You have signed out.");
    } catch (error) {
        setOnlineAuthStatus(error.message || "Sign out failed.", true);
    }
});

// ======================
 // FRIENDS + ONLINE STATUS
 // ======================
function setFriendsStatus(message, isError = false) {
    friendsStatus.textContent = message;
    friendsStatus.classList.toggle("error", isError);
}

function stopFriendPresence() {
    if (friendPresenceTimer !== null) window.clearInterval(friendPresenceTimer);
    if (friendRefreshTimer !== null) window.clearInterval(friendRefreshTimer);
    friendPresenceTimer = null;
    friendRefreshTimer = null;
}

async function updateMyOnlinePresence() {
    if (!onlineSupabase || !currentOnlineUser) return;
    const { error } = await onlineSupabase
        .from("user_presence")
        .upsert(
            { user_id: currentOnlineUser.id, last_seen: new Date().toISOString() },
            { onConflict: "user_id" }
        );
    if (error) console.warn("Friend presence update failed:", error.message);
}

function startFriendPresence() {
    stopFriendPresence();
    if (!onlineSupabase || !currentOnlineUser) return;
    updateMyOnlinePresence();
    friendPresenceTimer = window.setInterval(updateMyOnlinePresence, 25000);
    friendRefreshTimer = window.setInterval(() => {
        if (currentOnlineUser && currentOnlineView === "friends" && !onlineLobby.hidden) {
            refreshFriendsPanel();
        }
    }, 20000);
}

function makeFriendCard(username, detail) {
    const card = document.createElement("div");
    card.className = "onlineWorldCard";
    const name = document.createElement("strong");
    name.textContent = username;
    card.append(name);
    if (detail) {
        const note = document.createElement("p");
        note.textContent = detail;
        card.append(note);
    }
    return card;
}

async function searchFriends() {
    if (!onlineSupabase || !currentOnlineUser) return;
    const query = friendSearchInput.value.trim();
    if (query.length < 2) {
        friendSearchResults.replaceChildren(makeFriendCard("Enter at least 2 characters", "Search uses Biology-Proj usernames."));
        return;
    }
    friendSearchButton.disabled = true;
    friendSearchButton.textContent = "Searching…";
    try {
        const { data, error } = await onlineSupabase.rpc("search_users_by_username", { p_query: query });
        if (error) throw error;
        friendSearchResults.replaceChildren();
        if (!data?.length) {
            friendSearchResults.append(makeFriendCard("No players found", "Try another username."));
            return;
        }
        data.forEach(player => {
            const card = makeFriendCard(player.username,
                player.relationship === "friends" ? "Already friends" :
                player.relationship === "incoming" ? "They sent you a request" :
                player.relationship === "outgoing" ? "Request already sent" : "Biology-Proj player");
            if (player.relationship === "none") {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "onlinePrimary";
                button.textContent = "Add friend";
                button.addEventListener("click", async () => {
                    button.disabled = true;
                    button.textContent = "Sending…";
                    const { error: sendError } = await onlineSupabase.rpc("send_friend_request", { p_target_user_id: player.user_id });
                    if (sendError) {
                        setFriendsStatus(sendError.message, true);
                        button.disabled = false;
                        button.textContent = "Add friend";
                    } else {
                        setFriendsStatus("Friend request sent to " + player.username + "!");
                        await searchFriends();
                        await loadFriendRequests();
                    }
                });
                card.append(button);
            }
            friendSearchResults.append(card);
        });
    } catch (error) {
        friendSearchResults.replaceChildren(makeFriendCard("Search failed", error.message || "Please try again."));
    } finally {
        friendSearchButton.disabled = false;
        friendSearchButton.textContent = "Search";
    }
}

async function loadFriendRequests() {
    const { data, error } = await onlineSupabase.rpc("get_friend_requests");
    if (error) throw error;
    friendRequestsList.replaceChildren();
    if (!data?.length) {
        friendRequestsList.append(makeFriendCard("No pending requests", ""));
        return;
    }
    data.forEach(request => {
        const card = makeFriendCard(request.username,
            request.direction === "incoming" ? "Incoming friend request" : "Friend request sent");
        if (request.direction === "incoming") {
            const actions = document.createElement("div");
            actions.className = "onlineFriendActions";
            [["Accept", true], ["Decline", false]].forEach(([label, accept]) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "onlinePrimary";
                button.textContent = label;
                button.addEventListener("click", async () => {
                    button.disabled = true;
                    const { error: responseError } = await onlineSupabase.rpc("respond_to_friend_request", {
                        p_request_id: request.request_id, p_accept: accept
                    });
                    if (responseError) {
                        setFriendsStatus(responseError.message, true);
                        button.disabled = false;
                    } else {
                        setFriendsStatus(accept ? "You are now friends with " + request.username + "!" : "Request declined.");
                        await refreshFriendsPanel();
                    }
                });
                actions.append(button);
            });
            card.append(actions);
        }
        friendRequestsList.append(card);
    });
}

async function loadFriendsList() {
    const { data, error } = await onlineSupabase.rpc("get_my_friends");
    if (error) throw error;
    friendsList.replaceChildren();
    if (!data?.length) {
        friendsList.append(makeFriendCard("No friends yet", "Search for a username above to add someone."));
        return;
    }
    data.forEach(friend => {
        const online = Boolean(friend.is_online);
        const card = makeFriendCard(friend.username, online ? "Online now" : "Offline");
        const status = document.createElement("span");
        status.className = "onlineFriendDot " + (online ? "online" : "offline");
        status.setAttribute("aria-label", online ? "Online" : "Offline");
        card.prepend(status);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "onlineTextButton";
        remove.textContent = "Remove friend";
        remove.addEventListener("click", async () => {
            if (!window.confirm("Remove " + friend.username + " from your friends?")) return;
            remove.disabled = true;
            const { error: removeError } = await onlineSupabase.rpc("remove_friend", { p_friend_id: friend.friend_id });
            if (removeError) {
                setFriendsStatus(removeError.message, true);
                remove.disabled = false;
            } else {
                setFriendsStatus(friend.username + " was removed from your friends.");
                await loadFriendsList();
            }
        });
        card.append(remove);
        friendsList.append(card);
    });
}

async function refreshFriendsPanel() {
    if (!onlineSupabase || !currentOnlineUser) return;
    setFriendsStatus("Updating friends…");
    try {
        await Promise.all([loadFriendRequests(), loadFriendsList()]);
        setFriendsStatus("Friends list is up to date.");
    } catch (error) {
        setFriendsStatus(error.message || "Couldn't load friends.", true);
    }
}

friendSearchButton.addEventListener("click", searchFriends);
friendSearchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") searchFriends();
});

if (!onlineSupabase) {
    setOnlineAuthStatus("Supabase isn't connected yet. Add your project URL and publishable/anon key to supabase-config.js.");
    onlineSignInForm.querySelector('button[type="submit"]').disabled = true;
    onlineSignUpForm.querySelector('button[type="submit"]').disabled = true;
    onlineForgotPasswordButton.disabled = true;
    onlineGitHubSignInButton.disabled = true;
    onlineRecoveryForm.querySelector('button[type="submit"]').disabled = true;
} else {
    onlineSupabase.auth.onAuthStateChange((event, session) => {
        currentOnlineUser = session?.user || null;

        if (event === "SIGNED_OUT" || !session?.user) stopFriendPresence();

        if (event === "PASSWORD_RECOVERY") {
            currentOnlineUsername = "";
            onlineAuthPanel.hidden = false;
            onlineAccountBar.hidden = true;
            onlineViews.forEach(view => { view.hidden = true; });
            setOnlineAuthMode("recovery");
            return;
        }

        if (event === "SIGNED_OUT") currentOnlineUsername = "";
        renderOnlineAccount();

        if (session?.user) {
            window.setTimeout(async () => {
                await loadOnlineProfile(session.user);
                if (currentOnlineUser?.id === session.user.id) startFriendPresence();
            }, 0);
        }
    });
}

// ======================
// ONLINE ECOSYSTEM DATABASE
// ======================

const onlineDiscoverList = document.getElementById("onlineDiscoverList");
const onlineMineList = document.getElementById("onlineMineList");

function setOnlineStatus(message, isError = false) {
    onlineStatus.textContent = message;
    onlineStatus.classList.toggle("error", isError);
}

let activeOnlineChannel = null;
let activeOnlineWorldId = null;
let isOnlineHost = false;
let onlineSnapshotReceived = false;
let lastOnlineSnapshotTime = 0;
let lastOnlinePlantSnapshotTime = 0;
let onlineWorldTransferCounter = 0;
let onlineWorldTransferBusy = false;
let onlineWorldTransferPendingFull = false;
let pendingOnlineWorldTransfer = null;

function makeOnlineCreatureSnapshot() {
    return {
        sent_at: Date.now(),
        time_of_day: timeOfDay,
        current_day: currentDay,
        herbivores: herbivores.map(animal => ({
            x: animal.x, y: animal.y, color: animal.color,
            size: animal.size, name: animal.name, sex: animal.sex,
            sleeping: Boolean(animal.sleeping)
        })),
        carnivores: carnivores.map(animal => ({
            x: animal.x, y: animal.y, color: animal.color,
            size: animal.size, name: animal.name, sex: animal.sex,
            sleeping: Boolean(animal.sleeping)
        })),
        counts: {
            herbivores: herbivores.length,
            carnivores: carnivores.length,
            flowers: flowers.length
        }
    };
}

function applyOnlineCreatureSnapshot(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.herbivores) || !Array.isArray(snapshot.carnivores)) return;

    const validCreature = animal =>
        Number.isFinite(animal.x) && Number.isFinite(animal.y) &&
        Number.isFinite(animal.size) && animal.x >= 0 && animal.y >= 0 &&
        animal.x <= WORLD_WIDTH && animal.y <= WORLD_HEIGHT;

    herbivores = snapshot.herbivores.filter(validCreature).map(animal => ({
        x: animal.x, y: animal.y, color: animal.color,
        size: animal.size, name: String(animal.name || "Herbivore"),
        sex: animal.sex === "female" ? "female" : "male",
        sleeping: Boolean(animal.sleeping)
    }));
    carnivores = snapshot.carnivores.filter(validCreature).map(animal => ({
        x: animal.x, y: animal.y, color: animal.color,
        size: animal.size, name: String(animal.name || "Carnivore"),
        sex: animal.sex === "female" ? "female" : "male",
        sleeping: Boolean(animal.sleeping)
    }));

    herbivoreSpatialGrid = buildSpatialGrid(herbivores);
    carnivoreSpatialGrid = buildSpatialGrid(carnivores);
    selectedHerbivore = null;
    selectedCreatureType = null;
    if (Number.isFinite(snapshot.time_of_day)) timeOfDay = snapshot.time_of_day;
    if (Number.isFinite(snapshot.current_day)) currentDay = snapshot.current_day;
    updateTime(0);
    onlineSnapshotReceived = true;
}

async function sendOnlineCreatureSnapshot() {
    if (!isOnlineHost || !activeOnlineChannel) return;
    const status = await activeOnlineChannel.send({
        type: "broadcast",
        event: "creature_snapshot",
        payload: makeOnlineCreatureSnapshot()
    });
    if (status !== "ok") setOnlineStatus("Live creature sync send failed (" + String(status) + ").", true);
}

function makeOnlineWorldTransfer(includeTerrain = true, includePonds = true, includePlants = true) {
    const chunks = [];
    const addChunks = (kind, items, chunkSize) => {
        for (let start = 0; start < items.length; start += chunkSize) {
            chunks.push({ kind, index: Math.floor(start / chunkSize),
                total: Math.ceil(items.length / chunkSize), items: items.slice(start, start + chunkSize) });
        }
    };
    if (includePonds) {
        addChunks("ponds", ponds.map(pond => ({
            x: pond.x, y: pond.y, radius: pond.radius,
            points: (pond.points || []).map(point => ({ x: point.x, y: point.y })),
            path: pond.path ? pond.path.map(point => ({ x: point.x, y: point.y })) : null,
            brushRadius: pond.brushRadius,
            holes: (pond.holes || []).map(hole => hole.map(point => ({ x: point.x, y: point.y }))),
            depth: pond.depth, shape: pond.shape
        })), 40);
    }
    if (includePlants) {
        addChunks("flowers", flowers.map(flower => ({
            x: flower.x, y: flower.y, elevation: flower.elevation, type: flower.type,
            color: flower.color ? { ...flower.color } : null, phase: flower.phase,
            age: flower.age, growthSpeed: flower.growthSpeed,
            lifespanVariation: flower.lifespanVariation, thirst: flower.thirst,
            hasNearbyWater: flower.hasNearbyWater, eatable: flower.eatable
        })), 120);
        addChunks("seeds", seeds.map(seed => ({
            x: seed.x, y: seed.y, age: seed.age,
            color: seed.color ? { ...seed.color } : null
        })), 250);
    }
    if (includeTerrain) addChunks("terrain", elevationMap.map(row => row.slice()), 8);
    return chunks;
}

async function sendOnlineWorldTransfer(includeTerrain = true, includePonds = true, includePlants = true) {
    if (!isOnlineHost || !activeOnlineChannel) return;
    if (onlineWorldTransferBusy) {
        if (includeTerrain || includePonds) onlineWorldTransferPendingFull = true;
        return;
    }
    onlineWorldTransferBusy = true;
    try {
        const chunks = makeOnlineWorldTransfer(includeTerrain, includePonds, includePlants);
        const transferId = Date.now().toString(36) + "-" + (++onlineWorldTransferCounter).toString(36);
        const totals = { ponds: 0, flowers: 0, seeds: 0, terrain: 0 };
        for (const chunk of chunks) totals[chunk.kind] = chunk.total;
        const send = async (event, payload) => {
            const status = await activeOnlineChannel.send({ type: "broadcast", event, payload });
            if (status !== "ok") {
                setOnlineStatus("World sync message failed (" + String(status) + ").", true);
                return false;
            }
            return true;
        };
        if (!await send("world_transfer_start", {
            transfer_id: transferId, world_width: WORLD_WIDTH, world_height: WORLD_HEIGHT,
            totals, replace: { ponds: includePonds, flowers: includePlants,
                seeds: includePlants, forestTrees: includePlants, terrain: includeTerrain }
        })) return;
        for (const chunk of chunks) {
            if (!await send("world_transfer_chunk", { transfer_id: transferId, ...chunk })) return;
            await new Promise(resolve => window.setTimeout(resolve, 20));
        }
        await send("world_transfer_end", { transfer_id: transferId });
    } finally {
        onlineWorldTransferBusy = false;
        if (onlineWorldTransferPendingFull && isOnlineHost && activeOnlineChannel) {
            onlineWorldTransferPendingFull = false;
            sendOnlineWorldTransfer(true, true, true);
        }
    }
}

function applyOnlineWorldTransfer(transfer) {
    const complete = kind => {
        const total = transfer.totals[kind] || 0;
        return total === 0 || transfer.received[kind].size === total;
    };
    if (!["ponds", "flowers", "seeds", "forestTrees", "terrain"].every(complete)) return false;
    const collect = kind => {
        const result = [];
        for (let index = 0; index < (transfer.totals[kind] || 0); index++) {
            result.push(...transfer.received[kind].get(index));
        }
        return result;
    };
    if (transfer.replace.ponds) {
        ponds = collect("ponds");
        pondSpatialGrid = buildSpatialGrid(ponds);
    }
    if (transfer.replace.flowers) {
        flowers = collect("flowers");
        flowerSpatialGrid = buildSpatialGrid(flowers);
    }
    if (transfer.replace.seeds) {
        seeds = collect("seeds");
        seedSpatialGrid = buildSpatialGrid(seeds);
    }
    if (transfer.replace.forestTrees) {
        forestTrees = collect("forestTrees");
        rebuildForestTreeGrid();
        updateForestClimateHUD();
    }
    if (transfer.replace.terrain) {
        elevationMap.splice(0, elevationMap.length, ...collect("terrain"));
    }
    if (transfer.replace.ponds || transfer.replace.terrain) {
        generateTerrainImage();
        chunkCache.clear();
    }
    return true;
}

async function requestOnlineWorldSnapshot() {
    if (!activeOnlineChannel || isOnlineHost) return;
    await activeOnlineChannel.send({
        type: "broadcast", event: "snapshot_request",
        payload: { user_id: currentOnlineUser?.id, include_world: true }
    });
}

async function connectToOnlinePresence(worldId, worldName) {
    if (!onlineSupabase || !currentOnlineUser) return;

    if (activeOnlineChannel) {
        await onlineSupabase.removeChannel(activeOnlineChannel);
        activeOnlineChannel = null;
        activeOnlineWorldId = null;
    }

    isOnlineHost = false;
    onlineSnapshotReceived = false;
    const topic = "ecosystem:" + worldId;
    const channel = onlineSupabase.channel(topic, {
        config: {
            private: true,
            presence: { key: currentOnlineUser.id }
        }
    });

    channel.on("broadcast", { event: "creature_snapshot" }, message => {
        if (!isOnlineHost) applyOnlineCreatureSnapshot(message.payload);
    });

    channel.on("broadcast", { event: "world_transfer_start" }, message => {
        if (isOnlineHost) return;
        const payload = message.payload || {};
        if (!payload.transfer_id || !payload.totals || !payload.replace) return;
        pendingOnlineWorldTransfer = {
            id: payload.transfer_id, totals: payload.totals, replace: payload.replace,
            received: { ponds: new Map(), flowers: new Map(), seeds: new Map(), forestTrees: new Map(), terrain: new Map() }
        };
    });

    channel.on("broadcast", { event: "world_transfer_chunk" }, message => {
        if (isOnlineHost || !pendingOnlineWorldTransfer) return;
        const payload = message.payload || {};
        if (payload.transfer_id !== pendingOnlineWorldTransfer.id) return;
        const kind = payload.kind;
        if (!pendingOnlineWorldTransfer.received[kind] ||
            !Number.isInteger(payload.index) || !Array.isArray(payload.items)) return;
        pendingOnlineWorldTransfer.received[kind].set(payload.index, payload.items);
    });

    channel.on("broadcast", { event: "world_transfer_end" }, message => {
        if (isOnlineHost || !pendingOnlineWorldTransfer) return;
        if (message.payload?.transfer_id !== pendingOnlineWorldTransfer.id) return;
        const completed = applyOnlineWorldTransfer(pendingOnlineWorldTransfer);
        pendingOnlineWorldTransfer = null;
        if (completed) {
            onlineSnapshotReceived = true;
            setOnlineStatus("World and creatures synced with the host.");
        } else {
            setOnlineStatus("World sync was incomplete. Requesting a fresh snapshot…", true);
            requestOnlineWorldSnapshot();
        }
    });

    channel.on("broadcast", { event: "snapshot_request" }, async () => {
        if (isOnlineHost) {
            await sendOnlineCreatureSnapshot();
            await sendOnlineWorldTransfer(true, true, true);
        }
    });

    channel.on("presence", { event: "sync" }, () => {
        const players = Object.values(channel.presenceState()).flat();
        const orderedPlayers = players.slice().sort((a, b) => {
            const byTime = String(a.joined_at || "").localeCompare(String(b.joined_at || ""));
            return byTime || String(a.user_id || "").localeCompare(String(b.user_id || ""));
        });
        const host = orderedPlayers[0];
        isOnlineHost = host?.user_id === currentOnlineUser.id;
        const hostName = host?.username || "another player";
        const playerCount = players.length;
        setOnlineStatus(
            "Connected to " + (worldName || "ecosystem") + " • " +
            playerCount + (playerCount === 1 ? " player" : " players") +
            " online • Host: " + hostName +
            (isOnlineHost ? " (you)" : onlineSnapshotReceived ? " • Synced" : " • Waiting for host")
        );
        if (isOnlineHost && simulationStarted && playerCount > 1) {
            sendOnlineCreatureSnapshot();
            sendOnlineWorldTransfer(true, true, true);
        }
    });

    channel.subscribe(async status => {
        if (status === "SUBSCRIBED") {
            activeOnlineChannel = channel;
            activeOnlineWorldId = worldId;
            const { error } = await channel.track({
                user_id: currentOnlineUser.id,
                username: currentOnlineUsername || "Player",
                joined_at: new Date().toISOString()
            });
            if (error) {
                setOnlineStatus("Connected, but couldn't publish your presence: " + error.message, true);
                return;
            }

        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            setOnlineStatus("Live presence connection failed (" + status + "). Check your Realtime settings and channel policies.", true);
        }
    });
}

async function enterOnlineEcosystem(worldId, worldName) {
    if (!onlineSupabase || !currentOnlineUser) { setOnlineStatus("Sign in before entering an ecosystem.", true); return; }
    setOnlineStatus("Loading " + (worldName || "your ecosystem") + " settings…");
    const { data: world, error } = await onlineSupabase.from("online_ecosystems").select("id,name,simulation_settings").eq("id", worldId).single();
    if (error) { setOnlineStatus("Couldn't load this ecosystem's settings: " + error.message, true); return; }
    const settings = world.simulation_settings || {};
    const bounded = (value, fallback, min, max, step = 1) => { const n = Number(value); return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n / step) * step)) : fallback; };
    const useYourMode = settings.your_mode === true;
    yourModeToggle.checked = useYourMode;
    yourFlowerCountInput.value = bounded(settings.starting_flowers, 10000, 0, 15000);
    yourHerbivoreCountInput.value = bounded(settings.starting_herbivores, HERBIVORE_COUNT, 0, 10000);
    yourCarnivoreCountInput.value = bounded(settings.starting_carnivores, 175, 0, 5000);
    yourWorldWidthInput.value = bounded(settings.world_width, 40000, 5000, 80000, 2500);
    yourWorldHeightInput.value = bounded(settings.world_height, 22500, 5000, 80000, 2500);
    updateYourModeInputs();
    const width = useYourMode ? getWorldDimension(yourWorldWidthInput, 40000) : 40000;
    const height = useYourMode ? getWorldDimension(yourWorldHeightInput, 22500) : 22500;
    if (WORLD_WIDTH !== width || WORLD_HEIGHT !== height) {
        WORLD_WIDTH = width; WORLD_HEIGHT = height; worldColumns = WORLD_WIDTH / CHUNK_SIZE; worldRows = Math.ceil(WORLD_HEIGHT / CHUNK_SIZE);
        elevationColumns = Math.max(50, Math.round(WORLD_WIDTH / 100)); elevationRows = Math.max(50, Math.round(WORLD_HEIGHT / 100)); elevationMap.length = 0;
        for (let y = 0; y < elevationRows; y++) elevationMap[y] = Array.from({length:elevationColumns}, () => Math.random());
    }
    const color = settings.genetic_starting_color;
    selectedGeneticColor = color && Number.isFinite(Number(color.h)) && Number.isFinite(Number(color.s)) && Number.isFinite(Number(color.l)) ? {h:bounded(color.h,0,0,360),s:bounded(color.s,0,0,100),l:bounded(color.l,100,70,100)} : {h:0,s:0,l:100};
    geneticVariationToggle.checked = settings.genetic_variation_mode === true; setGeneticVariationMode(geneticVariationToggle.checked);
    weatherModeToggle.checked = settings.weather_mode === true; weatherModeEnabled = weatherModeToggle.checked;
    creativeModeToggle.checked = settings.creative_mode === true; applyCreativeModeSettings();
    generateFreshWorld();
    updateYourModeInputs();
    await connectToOnlinePresence(world.id, world.name || worldName || "ecosystem");
    startSimulationButton.click();
    if (!isOnlineHost) {
        setOnlineStatus("Connected to " + (world.name || worldName || "ecosystem") +
            " • Waiting for the host's creature snapshot…");
    }
}
function makeOnlineWorldCard(world, isOwner = false) {
    const card = document.createElement("article");
    card.className = "onlineWorldCard";
    const title = document.createElement("strong");
    title.textContent = world.name || "Unnamed Ecosystem";
    const details = document.createElement("p");
    const permissionLabels = { view: "View only", limited: "Limited interaction", full: "Full interaction" };
    details.textContent =
        (world.world_type === "shared" ? "Shared multiplayer" : "Visitable world") +
        " · " + (permissionLabels[world.visitor_permissions] || "Permissions not set") +
        " · " + (world.server_availability === "persistent" ? "Configured to stay available" : "Owner-online availability");
    const owner = document.createElement("small");
    owner.textContent = "Created by " + (world.owner_username || "Explorer");
    card.append(title, details, owner);

    if (isOwner) {
        const visibility = document.createElement("small");
        visibility.textContent = world.visibility === "public" ? "Public" : "Private · invitation code required";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "onlinePrimary";
        editButton.textContent = "Edit Settings";

        const editor = document.createElement("div");
        editor.className = "onlineWorldEdit";
        editor.hidden = true;

        const makeField = (caption, tag, options, value) => {
            const label = document.createElement("label");
            label.textContent = caption;
            const input = document.createElement(tag);
            if (tag === "input") {
                input.type = "text";
                input.maxLength = 32;
                input.value = value || "";
            } else {
                options.forEach(option => {
                    const item = document.createElement("option");
                    item.value = option.value;
                    item.textContent = option.label;
                    input.append(item);
                });
                input.value = value;
            }
            label.append(input);
            editor.append(label);
            return input;
        };

        const nameInput = makeField("World name", "input", [], world.name);
        const typeInput = makeField("World type", "select", [
            { value: "shared", label: "Shared multiplayer world" },
            { value: "visitable", label: "My own world (visitors can visit)" }
        ], world.world_type);
        const visibilityInput = makeField("Visibility", "select", [
            { value: "private", label: "Private — invitation code only" },
            { value: "public", label: "Public — discoverable by others" }
        ], world.visibility);
        const permissionsInput = makeField("Visitor permissions", "select", [
            { value: "view", label: "View only" },
            { value: "limited", label: "Limited interaction" },
            { value: "full", label: "Full interaction" }
        ], world.visitor_permissions);
        const availabilityInput = makeField("Server availability preference", "select", [
            { value: "owner_online", label: "Only run while I'm online" },
            { value: "persistent", label: "Keep running when I leave" }
        ], world.server_availability);

        const actions = document.createElement("div");
        actions.className = "onlineWorldEditActions";
        const saveButton = document.createElement("button");
        saveButton.type = "button";
        saveButton.className = "onlinePrimary";
        saveButton.textContent = "Save Settings";
        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.textContent = "Cancel";
        const editStatus = document.createElement("p");
        editStatus.className = "onlineWorldEditStatus";
        editStatus.setAttribute("role", "status");
        actions.append(saveButton, cancelButton);
        editor.append(actions, editStatus);

        editButton.addEventListener("click", () => {
            editor.hidden = !editor.hidden;
            editStatus.textContent = "";
            editStatus.classList.remove("error");
        });
        cancelButton.addEventListener("click", () => {
            editor.hidden = true;
            nameInput.value = world.name;
            typeInput.value = world.world_type;
            visibilityInput.value = world.visibility;
            permissionsInput.value = world.visitor_permissions;
            availabilityInput.value = world.server_availability;
            editStatus.textContent = "";
            editStatus.classList.remove("error");
        });
        saveButton.addEventListener("click", async () => {
            const name = nameInput.value.trim();
            if (!name || name.length > 32) {
                editStatus.textContent = "World names must be 1–32 characters.";
                editStatus.classList.add("error");
                return;
            }
            saveButton.disabled = true;
            saveButton.textContent = "Saving…";
            editStatus.classList.remove("error");
            editStatus.textContent = "Updating world settings…";
            try {
                const { error } = await onlineSupabase.rpc("update_ecosystem_settings", {
                    p_ecosystem_id: world.id,
                    p_name: name,
                    p_world_type: typeInput.value,
                    p_visibility: visibilityInput.value,
                    p_visitor_permissions: permissionsInput.value,
                    p_server_availability: availabilityInput.value
                });
                if (error) throw error;
                setOnlineStatus("Settings saved for " + name + "!");
                await loadMyOnlineWorlds();
            } catch (error) {
                editStatus.textContent = error.message || "Settings could not be saved.";
                editStatus.classList.add("error");
            } finally {
                saveButton.disabled = false;
                saveButton.textContent = "Save Settings";
            }
        });

        const enterButton = document.createElement("button");
        enterButton.type = "button"; enterButton.className = "onlinePrimary"; enterButton.textContent = "Enter World";
        enterButton.addEventListener("click", async () => { enterButton.disabled = true; enterButton.textContent = "Loading…"; try { await enterOnlineEcosystem(world.id, world.name); } finally { enterButton.disabled = false; enterButton.textContent = "Enter World"; } });
        card.append(visibility, enterButton, editButton, editor);
    } else {
        const joinButton = document.createElement("button");
        joinButton.type = "button";
        joinButton.className = "onlinePrimary";
        joinButton.textContent = "Join world";
        joinButton.addEventListener("click", async () => {
            joinButton.disabled = true;
            const { data, error } = await onlineSupabase.rpc("join_ecosystem", {
                p_world_id: world.id,
                p_invite_code: null
            });
            if (error) {
                setOnlineStatus(error.message || "Could not join that world.", true);
                joinButton.disabled = false;
                return;
            }
            joinButton.textContent = "Loading world…";
            await enterOnlineEcosystem(world.id, data?.name || world.name);
            joinButton.textContent = "Entered";
        });
        card.append(joinButton);
    }
    return card;
}

async function loadDiscoverWorlds() {
    if (!onlineSupabase || !currentOnlineUser) return;
    onlineDiscoverList.textContent = "Finding public ecosystems…";
    const { data, error } = await onlineSupabase
        .from("online_ecosystems")
        .select("id,name,owner_username,world_type,visibility,visitor_permissions,server_availability,simulation_settings,created_at")
        .eq("visibility", "public")
        .order("created_at", { ascending: false })
        .limit(50);
    onlineDiscoverList.replaceChildren();
    if (error) {
        onlineDiscoverList.textContent = "Couldn't load public worlds: " + error.message;
        return;
    }
    if (!data?.length) {
        onlineDiscoverList.textContent = "No public ecosystems yet. Create one to get started!";
        return;
    }
    data.forEach(world => onlineDiscoverList.append(makeOnlineWorldCard(world)));
}

async function loadMyOnlineWorlds() {
    if (!onlineSupabase || !currentOnlineUser) return;
    onlineMineList.textContent = "Loading your ecosystems…";
    const { data, error } = await onlineSupabase
        .from("online_ecosystems")
        .select("id,name,owner_username,world_type,visibility,visitor_permissions,server_availability,simulation_settings,created_at")
        .eq("owner_id", currentOnlineUser.id)
        .order("created_at", { ascending: false });
    onlineMineList.replaceChildren();
    if (error) {
        onlineMineList.textContent = "Couldn't load your worlds: " + error.message;
        return;
    }
    if (!data?.length) {
        onlineMineList.textContent = "You haven't created an online ecosystem yet.";
        return;
    }
    data.forEach(world => onlineMineList.append(makeOnlineWorldCard(world, true)));
}

const onlineYourModeToggle = document.getElementById("onlineYourMode");
const onlineYourModeInputs = [
    document.getElementById("onlineFlowerCount"),
    document.getElementById("onlineHerbivoreCount"),
    document.getElementById("onlineCarnivoreCount"),
    document.getElementById("onlineWorldWidth"),
    document.getElementById("onlineWorldHeight")
];
onlineYourModeToggle.addEventListener("change", () => {
    onlineYourModeInputs.forEach(input => input.disabled = !onlineYourModeToggle.checked);
});

function getOnlineWorldSimulationSettings() {
    const yourMode = onlineYourModeToggle.checked;
    const boundedNumber = (input, min, max, step = 1) => {
        const value = Number(input.value);
        if (!Number.isFinite(value)) return min;
        return Math.max(min, Math.min(max, Math.round(value / step) * step));
    };
    return {
        your_mode: yourMode,
        starting_flowers: boundedNumber(onlineYourModeInputs[0], 0, 15000),
        starting_herbivores: boundedNumber(onlineYourModeInputs[1], 0, 10000),
        starting_carnivores: boundedNumber(onlineYourModeInputs[2], 0, 5000),
        world_width: boundedNumber(onlineYourModeInputs[3], 5000, 80000, 2500),
        world_height: boundedNumber(onlineYourModeInputs[4], 5000, 80000, 2500),
        weather_mode: document.getElementById("onlineWeatherMode").checked,
        creative_mode: document.getElementById("onlineCreativeMode").checked,
        genetic_variation_mode: document.getElementById("onlineGeneticVariation").checked,
        genetic_starting_color: { ...selectedGeneticColor }
    };
}

document.getElementById("prepareOnlineWorld").addEventListener("click", async () => {
    if (!onlineSupabase || !currentOnlineUser) {
        setOnlineStatus("Sign in before creating an online ecosystem.", true);
        return;
    }
    const name = document.getElementById("onlineWorldName").value.trim();
    if (!name || name.length > 32) {
        setOnlineStatus("Please enter a world name between 1 and 32 characters.", true);
        return;
    }
    const button = document.getElementById("prepareOnlineWorld");
    button.disabled = true;
    button.textContent = "Creating server…";
    setOnlineStatus("Creating your online ecosystem…");
    try {
        const { data, error } = await onlineSupabase.rpc("create_ecosystem", {
            p_name: name,
            p_world_type: document.getElementById("onlineWorldType").value,
            p_visibility: document.getElementById("onlineVisibility").value,
            p_visitor_permissions: document.getElementById("onlinePermissions").value,
            p_server_availability: document.getElementById("onlinePersistence").value
        });
        if (error) throw error;

        const simulationSettings = getOnlineWorldSimulationSettings();
        const { error: settingsError } = await onlineSupabase.rpc("save_ecosystem_simulation_settings", {
            p_ecosystem_id: data.id,
            p_settings: simulationSettings
        });
        if (settingsError) {
            throw new Error("The server was created, but its simulation settings could not be saved: " + settingsError.message + " You can retry after running the settings SQL setup.");
        }

        setOnlineStatus("Created " + data.name + "! Your invitation code is " + data.invite_code + ". Save this code; it is only shown when the world is created.");
        await loadMyOnlineWorlds();
        showOnlineView("mine");
    } catch (error) {
        setOnlineStatus(error.message || "The online ecosystem could not be created.", true);
    } finally {
        button.disabled = false;
        button.textContent = "Create Online Server";
    }
});

document.getElementById("checkOnlineInvite").addEventListener("click", async () => {
    if (!onlineSupabase || !currentOnlineUser) {
        setOnlineStatus("Sign in before joining an ecosystem.", true);
        return;
    }
    const code = document.getElementById("onlineInviteCode").value.trim();
    if (!code) {
        setOnlineStatus("Enter an invitation code first.", true);
        return;
    }
    const button = document.getElementById("checkOnlineInvite");
    button.disabled = true;
    button.textContent = "Joining…";
    try {
        const { data, error } = await onlineSupabase.rpc("join_ecosystem", {
            p_world_id: null,
            p_invite_code: code
        });
        if (error) throw error;
        setOnlineStatus("You've joined " + data.name + "! Loading the actual ecosystem will be the next multiplayer step.");
        document.getElementById("onlineInviteCode").value = "";
    } catch (error) {
        setOnlineStatus(error.message || "That invitation code could not be used.", true);
    } finally {
        button.disabled = false;
        button.textContent = "Continue";
    }
});

const titleStartMusic = new Audio("../../audio/music/Title%20-%20Start.wav");
const titleLoopMusic = new Audio("../../audio/music/Title%20-%20Loop.wav");
const pauseMenuMusic = new Audio("../../audio/music/Pause.wav");
titleStartMusic.preload = "auto";
titleLoopMusic.preload = "auto";
pauseMenuMusic.preload = "auto";
titleLoopMusic.loop = false;
pauseMenuMusic.loop = true;

let titleMusicStarted = false;
let musicModeEnabled = true;
const musicModeToggle = document.getElementById("musicModeToggle");
const toggleMusicButton = document.getElementById("toggleMusic");

function updateMusicControls() {
    musicModeToggle.checked = musicModeEnabled;
    toggleMusicButton.textContent = musicModeEnabled ? "Music: On" : "Music: Off";
    toggleMusicButton.setAttribute("aria-pressed", String(musicModeEnabled));
}

function startPauseMusic() {
    if (!musicModeEnabled) return;
    stopTitleMusic();
    pauseMenuMusic.currentTime = 0;
    pauseMenuMusic.play().catch(() => {});
}

function stopPauseMusic() {
    pauseMenuMusic.pause();
    pauseMenuMusic.currentTime = 0;
}

function startTitleLoop() {
    if (!musicModeEnabled) return;
    stopPauseMusic();
    titleStartMusic.pause();
    titleStartMusic.currentTime = 0;
    titleLoopMusic.currentTime = 0;
    titleLoopMusic.play().catch(() => {});
    titleMusicStarted = true;
}

function startTitleMusic() {
    if (!musicModeEnabled || titleMusicStarted || simulationStarted) return;
    stopPauseMusic();
    titleMusicStarted = true;
    titleLoopMusic.pause();
    titleLoopMusic.currentTime = 0;
    titleStartMusic.currentTime = 0;
    titleStartMusic.play().catch(() => {
        titleMusicStarted = false;
    });
}

function stopTitleMusic() {
    titleStartMusic.pause();
    titleLoopMusic.pause();
    titleStartMusic.currentTime = 0;
    titleLoopMusic.currentTime = 0;
    titleMusicStarted = false;
}

function setMusicMode(enabled) {
    musicModeEnabled = Boolean(enabled);
    if (!musicModeEnabled) {
        stopTitleMusic();
        stopPauseMusic();
    } else if (simulationStarted && simulationPaused) {
        startPauseMusic();
    } else if (!simulationStarted) {
        startTitleMusic();
    }
    updateMusicControls();
}

musicModeToggle.addEventListener("change", () => {
    setMusicMode(musicModeToggle.checked);
});

toggleMusicButton.addEventListener("click", () => {
    setMusicMode(!musicModeEnabled);
});

updateMusicControls();

titleStartMusic.addEventListener("ended", () => {
    if (musicModeEnabled && !simulationStarted) {
        setTimeout(() => {
            if (musicModeEnabled && !simulationStarted) {
                titleLoopMusic.currentTime = 0;
                titleLoopMusic.play().catch(() => {});
            }
        }, -8);
    }
});

titleLoopMusic.addEventListener("ended", () => {
    if (musicModeEnabled && !simulationStarted) {
        setTimeout(() => {
            if (musicModeEnabled && !simulationStarted) {
                titleLoopMusic.currentTime = 0;
                titleLoopMusic.play().catch(() => {});
            }
        }, 0);
    }
});

// Browsers may block autoplay until the visitor interacts with the page.
document.addEventListener("pointerdown", startTitleMusic, { once: true });
document.addEventListener("keydown", startTitleMusic, { once: true });

const geneticVariationToggle = document.getElementById("geneticVariationToggle");
const yourModeToggle = document.getElementById("yourModeToggle");
const yourModeOptions = document.getElementById("yourModeOptions");
const yourModeHelp = document.getElementById("yourModeHelp");
const yourFlowerCountInput = document.getElementById("yourFlowerCount");
const yourHerbivoreCountInput = document.getElementById("yourHerbivoreCount");
const yourCarnivoreCountInput = document.getElementById("yourCarnivoreCount");
const yourWorldWidthInput = document.getElementById("yourWorldWidth");
const yourWorldHeightInput = document.getElementById("yourWorldHeight");

function getWorldDimension(input, fallback) {
    const value = Number(input.value);
    if (!Number.isFinite(value)) return fallback;
    return Math.max(5000, Math.min(80000, Math.round(value / 2500) * 2500));
}

function applyYourWorldSize() {
    const width = getWorldDimension(yourWorldWidthInput, 40000);
    const height = getWorldDimension(yourWorldHeightInput, 22500);

    if (width === WORLD_WIDTH && height === WORLD_HEIGHT) return false;

    WORLD_WIDTH = width;
    WORLD_HEIGHT = height;
    worldColumns = WORLD_WIDTH / CHUNK_SIZE;
    worldRows = Math.ceil(WORLD_HEIGHT / CHUNK_SIZE);
    elevationColumns = Math.max(50, Math.round(WORLD_WIDTH / 100));
    elevationRows = Math.max(50, Math.round(WORLD_HEIGHT / 100));

    elevationMap.length = 0;
    for (let y = 0; y < elevationRows; y++) {
        elevationMap[y] = [];
        for (let x = 0; x < elevationColumns; x++) {
            elevationMap[y][x] = Math.random();
        }
    }

    for (let pass = 0; pass < 10; pass++) {
        const smoothed = [];
        for (let y = 0; y < elevationRows; y++) {
            smoothed[y] = [];
            for (let x = 0; x < elevationColumns; x++) {
                let total = 0;
                let count = 0;
                for (let oy = -1; oy <= 1; oy++) {
                    for (let ox = -1; ox <= 1; ox++) {
                        const sx = x + ox;
                        const sy = y + oy;
                        if (sx < 0 || sx >= elevationColumns || sy < 0 || sy >= elevationRows) continue;
                        total += elevationMap[sy][sx];
                        count++;
                    }
                }
                smoothed[y][x] = total / count;
            }
        }
        for (let y = 0; y < elevationRows; y++) elevationMap[y] = smoothed[y];
    }

    ponds = [];
    flowers = [];
    seeds = [];
    herbivores = [];
    carnivores = [];
    resetHerbivoreDeathCounts();

    pondSpatialGrid = new Map();
    flowerSpatialGrid = new Map();
    seedSpatialGrid = new Map();
    herbivoreSpatialGrid = new Map();
    carnivoreSpatialGrid = new Map();

    generatePonds();
    generateMountains();
    lowerElevationAroundPonds();
    generateTerrainImage();
    chunkCache.clear();

    cameraX = (canvas.width / ZOOM - WORLD_WIDTH) / 2;
    cameraY = (canvas.height / ZOOM - WORLD_HEIGHT) / 2;
    clampCamera();
    return true;
}

function getStartingPopulation(input, fallback, maximum) {
    const value = Number(input.value);
    if (!Number.isFinite(value)) return fallback;
    return Math.max(0, Math.min(maximum, Math.floor(value)));
}
const geneticWheelSection = document.getElementById("geneticWheelSection");
const geneticColorWheel = document.getElementById("geneticColorWheel");
const geneticLivePanel = document.getElementById("geneticLivePanel");
const geneticLiveColorWheel = document.getElementById("geneticLiveColorWheel");
let lastGeneticWheelDraw = 0;

let geneticWheelBackground = null;

function drawGeneticColorWheel(targetCanvas = geneticColorWheel, showSelected = true) {
    if (!geneticVariationMode || !targetCanvas) return;
    const ctxWheel = targetCanvas.getContext("2d");
    const size = targetCanvas.width, center = size / 2, radius = center - 12;

    // Build the wheel's static pixels only once, then reuse them for both panels.
    if (!geneticWheelBackground) {
        const image = ctxWheel.createImageData(size, size);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const dx = x - center, dy = y - center;
                const distance = Math.hypot(dx, dy);
                if (distance > radius) continue;
                const hue = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
                const saturation = distance / radius;
                // Blend from white at the center to a fully saturated hue at the edge.
                const section = hue / 60;
                const chroma = 1;
                const second = chroma * (1 - Math.abs(section % 2 - 1));
                let rr=0,gg=0,bb=0;
                if(section<1)[rr,gg,bb]=[chroma,second,0];
                else if(section<2)[rr,gg,bb]=[second,chroma,0];
                else if(section<3)[rr,gg,bb]=[0,chroma,second];
                else if(section<4)[rr,gg,bb]=[0,second,chroma];
                else if(section<5)[rr,gg,bb]=[second,0,chroma];
                else [rr,gg,bb]=[chroma,0,second];
                const index=(y*size+x)*4;
                image.data[index]=Math.round((1-saturation+rr*saturation)*255);
                image.data[index+1]=Math.round((1-saturation+gg*saturation)*255);
                image.data[index+2]=Math.round((1-saturation+bb*saturation)*255);
                image.data[index+3]=255;
            }
        }
        geneticWheelBackground = image;
    }

    ctxWheel.clearRect(0,0,size,size);
    ctxWheel.putImageData(geneticWheelBackground,0,0);

    function drawIndividuals(items, shape) {
        ctxWheel.strokeStyle="rgba(15,20,30,.9)";
        ctxWheel.lineWidth=0.7;
        for(const item of items){
            if(!item.color)continue;
            const angle=item.color.h*Math.PI/180;
            const distance=radius*Math.max(0,Math.min(100,item.color.s))/100;
            const px=center+Math.cos(angle)*distance;
            const py=center+Math.sin(angle)*distance;
            const markerSize=3;
            ctxWheel.fillStyle=colorToCSS(item.color);
            ctxWheel.beginPath();

            if(shape==="circle"){
                ctxWheel.arc(px,py,markerSize,0,Math.PI*2);
            }else if(shape==="square"){
                ctxWheel.rect(px-markerSize,py-markerSize,markerSize*2,markerSize*2);
            }else{
                ctxWheel.moveTo(px,py-markerSize*1.25);
                ctxWheel.lineTo(px+markerSize*1.1,py+markerSize);
                ctxWheel.lineTo(px-markerSize*1.1,py+markerSize);
                ctxWheel.closePath();
            }

            ctxWheel.fill();
            ctxWheel.stroke();
        }
    }
    drawIndividuals(herbivores,"circle");
    drawIndividuals(flowers,"square");
    drawIndividuals(carnivores,"triangle");

    if(showSelected && !simulationStarted) {
        const selectedAngle=selectedGeneticColor.h*Math.PI/180;
        const selectedDistance=radius*selectedGeneticColor.s/100;
        const sx=center+Math.cos(selectedAngle)*selectedDistance;
        const sy=center+Math.sin(selectedAngle)*selectedDistance;
        ctxWheel.beginPath();ctxWheel.arc(sx,sy,6,0,Math.PI*2);
        ctxWheel.strokeStyle="white";ctxWheel.lineWidth=2;ctxWheel.stroke();
    }
}

function selectGeneticWheelColor(event) {
    if(simulationStarted)return;
    const rect=geneticColorWheel.getBoundingClientRect();
    const x=(event.clientX-rect.left)*geneticColorWheel.width/rect.width-geneticColorWheel.width/2;
    const y=(event.clientY-rect.top)*geneticColorWheel.height/rect.height-geneticColorWheel.height/2;
    const radius=geneticColorWheel.width/2-12;
    const distance=Math.min(radius,Math.hypot(x,y));
    selectedGeneticColor={
        h:(Math.atan2(y,x)*180/Math.PI+360)%360,
        s:distance/radius*100,
        l:100
    };
    // Apply the selected starting color to the initial populations before the simulation begins.
    for(const individual of [...flowers,...herbivores,...carnivores,...seeds]){
        individual.color={...selectedGeneticColor};
    }
    drawGeneticColorWheel();
}
geneticColorWheel.addEventListener("pointerdown",selectGeneticWheelColor);


openSettingsButton.addEventListener("click", () => { settingsPanel.classList.add("open"); drawGeneticColorWheel(geneticColorWheel, true); });
closeSettingsButton.addEventListener("click", () => settingsPanel.classList.remove("open"));
geneticVariationToggle.addEventListener("change", () => {
    if (simulationStarted) {
        geneticVariationToggle.checked = geneticVariationMode;
        return;
    }
    setGeneticVariationMode(geneticVariationToggle.checked);
});

function updateYourModeInputs() {
    const enabled = yourModeToggle.checked && !simulationStarted;
    yourFlowerCountInput.disabled = !enabled;
    yourHerbivoreCountInput.disabled = !enabled;
    yourCarnivoreCountInput.disabled = !enabled;
    yourWorldWidthInput.disabled = !enabled;
    yourWorldHeightInput.disabled = !enabled;
}

yourModeToggle.addEventListener("change", () => {
    if (simulationStarted) {
        yourModeToggle.checked = false;
        return;
    }
    updateYourModeInputs();
});

updateYourModeInputs();

startSimulationButton.addEventListener("click", () => {
    stopTitleMusic();
    stopPauseMusic();
    if (!simulationStarted && yourModeToggle.checked) {
        const worldSizeChanged = applyYourWorldSize();
        seeds = [];
        seedSpatialGrid = new Map();
        generateFlowers(getStartingPopulation(yourFlowerCountInput, 10000, 15000));
        generateHerbivores(getStartingPopulation(yourHerbivoreCountInput, HERBIVORE_COUNT, 10000));
        generateCarnivores(getStartingPopulation(yourCarnivoreCountInput, 175, 5000));
        flowerSpatialGrid = buildSpatialGrid(flowers);
        herbivoreSpatialGrid = buildSpatialGrid(herbivores);
        carnivoreSpatialGrid = buildSpatialGrid(carnivores);
        if (worldSizeChanged) {
            zoomSlider.value = ZOOM;
            zoomValue.textContent = ZOOM.toFixed(2) + "×";
        }
        populationHistory.herbivores.length = 0;
        populationHistory.flowers.length = 0;
        populationHistory.carnivores.length = 0;
        populationTimer = 0;
        recordPopulation();
        drawPopulationChart();
    }
    if (!simulationStarted) {
        isRaining = false;
        rainRemaining = 0;
        weatherTimer = 70 + Math.random() * 70;
        weatherDisplay.textContent = weatherModeEnabled ? "Clear" : "Off";
    }
    simulationStarted = true;
    simulationPaused = false;
    document.body.classList.add("simulation-running");
    geneticLivePanel.style.display = geneticVariationMode ? "block" : "none";
    if (geneticVariationMode) drawGeneticColorWheel(geneticLiveColorWheel, false);
    geneticVariationToggle.disabled = true;
    document.getElementById("geneticVariationHelp").textContent =
        "Locked for this simulation. Restart the page to choose a different setting.";
    creativeModeToggle.disabled = true;
    creativeModeHelp.textContent =
        "Locked for this simulation. Restart the page to choose a different setting.";
    weatherModeToggle.disabled = true;
    weatherModeHelp.textContent =
        "Locked for this simulation. Restart the page to choose a different setting.";
    yourModeToggle.checked = false;
    yourModeToggle.disabled = true;
    yourFlowerCountInput.disabled = true;
    yourHerbivoreCountInput.disabled = true;
    yourCarnivoreCountInput.disabled = true;
    yourModeHelp.textContent =
        "Locked for this simulation. Restart the page to choose a different setting.";
    setEditorMode("off");
    settingsPanel.classList.remove("open");
    mainMenu.style.display = "none";
    startSimulationButton.textContent = "Resume Simulation";
});

backToMenuButton.addEventListener("click", () => {
    if (!simulationStarted) return;
    stopTitleMusic();
    if (musicModeEnabled) startPauseMusic();
    else stopPauseMusic();
    document.body.classList.remove("simulation-running");
    simulationPaused = true;
    setEditorMode("off");
    if (document.pointerLockElement) document.exitPointerLock();
    mainMenu.style.display = "flex";
    startSimulationButton.textContent = "Resume Simulation";
});

const enterButton = document.getElementById("enterWorld");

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
// CAMERA
// ======================

let cameraX = (canvas.width / ZOOM - WORLD_WIDTH) / 2;
let cameraY = (canvas.height / ZOOM - WORLD_HEIGHT) / 2;

function clampCamera() {
    const minCameraX = Math.min(
        0,
        canvas.width / ZOOM - WORLD_WIDTH
    );

    const minCameraY = Math.min(
        0,
        canvas.height / ZOOM - WORLD_HEIGHT
    );

    cameraX = Math.max(minCameraX, Math.min(0, cameraX));
    cameraY = Math.max(minCameraY, Math.min(0, cameraY));
}

// Keep the camera centered on the same world position when the viewport changes.
window.addEventListener("resize", () => {
    const centerWorldX = canvas.width / (2 * ZOOM) - cameraX;
    const centerWorldY = canvas.height / (2 * ZOOM) - cameraY;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    cameraX = canvas.width / (2 * ZOOM) - centerWorldX;
    cameraY = canvas.height / (2 * ZOOM) - centerWorldY;

    clampCamera();
});

// Smoothly move the camera toward the selected creature.
function followSelectedCreature(deltaTime) {
    if (!selectedHerbivore) return;

    const stillExists = selectedCreatureType === "carnivore"
        ? carnivores.includes(selectedHerbivore)
        : herbivores.includes(selectedHerbivore);

    if (!stillExists) {
        selectedHerbivore = null;
        selectedCreatureType = null;
        herbivoreSidebar.classList.remove("open");
        return;
    }

    const targetCameraX =
        canvas.width / (2 * ZOOM) - selectedHerbivore.x;

    const targetCameraY =
        canvas.height / (2 * ZOOM) - selectedHerbivore.y;

    // Exponential smoothing keeps camera movement consistent at different frame rates.
    const smoothing = 1 - Math.exp(-5 * deltaTime);

    cameraX += (targetCameraX - cameraX) * smoothing;
    cameraY += (targetCameraY - cameraY) * smoothing;

    clampCamera();
}

document.addEventListener("mousemove", (event) => {
    if (document.pointerLockElement !== canvas) return;

    cameraX -= event.movementX / ZOOM;
    cameraY -= event.movementY / ZOOM;

    clampCamera();
});

// ======================
// ZOOM SLIDER
// ======================

const zoomSlider = document.getElementById("zoomSlider");
const zoomValue = document.getElementById("zoomValue");

zoomSlider.value = ZOOM;
zoomValue.textContent = ZOOM.toFixed(2) + "×";

zoomSlider.addEventListener("input", () => {
    const oldZoom = ZOOM;
    const newZoom = Number(zoomSlider.value);

    const centerWorldX =
        canvas.width / (2 * oldZoom) - cameraX;

    const centerWorldY =
        canvas.height / (2 * oldZoom) - cameraY;

    ZOOM = newZoom;

    cameraX =
        canvas.width / (2 * ZOOM) - centerWorldX;

    cameraY =
        canvas.height / (2 * ZOOM) - centerWorldY;

    clampCamera();

    zoomValue.textContent = ZOOM.toFixed(2) + "×";
});

// ======================
// GENERATE ELEVATION
// ======================

for (let y = 0; y < elevationRows; y++) {
    elevationMap[y] = [];

    for (let x = 0; x < elevationColumns; x++) {
        elevationMap[y][x] = Math.random();
    }
}

// ======================
// SMOOTH ELEVATION
// ======================

for (let pass = 0; pass < 10; pass++) {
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

// ======================
// ELEVATION COLORS
// ======================

function grassColor(elevation) {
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

    // The highest terrain can exceed the final color stop. Keep those
    // elevations at the final snow color instead of extrapolating past it.
    const highestColor = colors[colors.length - 1];
    if (elevation >= highestColor.stop) {
        return [highestColor.r, highestColor.g, highestColor.b];
    }

    let lower = colors[0];
    let upper = colors[1];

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

    const red = Math.round(lower.r + (upper.r - lower.r) * t);
    const green = Math.round(lower.g + (upper.g - lower.g) * t);
    const blue = Math.round(lower.b + (upper.b - lower.b) * t);

    return [red, green, blue];
}

// ======================
// WORLD STORAGE
// ======================

let ponds = [];
let flowers = [];
let seeds = [];
let herbivores = [];
let carnivores = [];
let herbivoreDeathCounts = { hunger: 0, thirst: 0, oldAge: 0, predation: 0 };

function resetHerbivoreDeathCounts() {
    herbivoreDeathCounts = { hunger: 0, thirst: 0, oldAge: 0, predation: 0 };
}
// ======================
// SPATIAL PARTITIONING
// ======================

const SPATIAL_CELL_SIZE = 1000;
let pondSpatialGrid = new Map();
let flowerSpatialGrid = new Map();
let seedSpatialGrid = new Map();
let herbivoreSpatialGrid = new Map();
let carnivoreSpatialGrid = new Map();

const visiblePondBuffer = [];
const visibleFlowerBuffer = [];
const visibleSeedBuffer = [];
const visibleHerbivoreBuffer = [];
const visibleCarnivoreBuffer = [];
const visibleHomeHerbivoreBuffer = [];
const visibleHomeCarnivoreBuffer = [];
const drawnHomeIds = new Set();

// Numeric keys avoid repeatedly creating coordinate strings.
// World cell coordinates stay far below this 100,000-cell row width.
function getSpatialCellKey(cellX, cellY) {
    return cellY * 100000 + cellX;
}

function addSpatialItemToGrid(grid, item) {
    const cellX = Math.floor(item.x / SPATIAL_CELL_SIZE);
    const cellY = Math.floor(item.y / SPATIAL_CELL_SIZE);
    const key = getSpatialCellKey(cellX, cellY);
    let cell = grid.get(key);

    if (!cell) {
        cell = [];
        grid.set(key, cell);
    }

    cell.push(item);
}

function removeSpatialItemFromGrid(grid, item) {
    const cellX = Math.floor(item.x / SPATIAL_CELL_SIZE);
    const cellY = Math.floor(item.y / SPATIAL_CELL_SIZE);
    const key = getSpatialCellKey(cellX, cellY);
    const cell = grid.get(key);
    if (!cell) return;

    const index = cell.indexOf(item);
    if (index !== -1) cell.splice(index, 1);
    if (cell.length === 0) grid.delete(key);
}

function buildSpatialGrid(items) {
    const grid = new Map();
    for (const item of items) addSpatialItemToGrid(grid, item);
    return grid;
}

function getNearbySpatialItems(grid, x, y, radius) {
    const nearby = [];
    const minX = Math.floor((x - radius) / SPATIAL_CELL_SIZE);
    const maxX = Math.floor((x + radius) / SPATIAL_CELL_SIZE);
    const minY = Math.floor((y - radius) / SPATIAL_CELL_SIZE);
    const maxY = Math.floor((y + radius) / SPATIAL_CELL_SIZE);
    for (let cy = minY; cy <= maxY; cy++) {
        for (let cx = minX; cx <= maxX; cx++) {
            const cell = grid.get(getSpatialCellKey(cx, cy));
            if (cell) {
                for (const item of cell) nearby.push(item);
            }
        }
    }
    return nearby;
}

function getSpatialItemsInBounds(grid, left, top, right, bottom, visible = []) {
    visible.length = 0;
    const minX = Math.floor(left / SPATIAL_CELL_SIZE);
    const maxX = Math.floor(right / SPATIAL_CELL_SIZE);
    const minY = Math.floor(top / SPATIAL_CELL_SIZE);
    const maxY = Math.floor(bottom / SPATIAL_CELL_SIZE);

    for (let cellY = minY; cellY <= maxY; cellY++) {
        for (let cellX = minX; cellX <= maxX; cellX++) {
            const cell = grid.get(getSpatialCellKey(cellX, cellY));
            if (!cell) continue;

            for (const item of cell) {
                if (
                    item.x >= left &&
                    item.x <= right &&
                    item.y >= top &&
                    item.y <= bottom
                ) {
                    visible.push(item);
                }
            }
        }
    }

    return visible;
}

// ======================
// GENERATE PONDS
// ======================

function generatePonds() {
    ponds = [];
    const generationGrid = new Map();

    const pondCount = Math.floor(Math.random() * 351) + 500;

    for (let i = 0; i < pondCount; i++) {
        for (let attempt = 0; attempt < 200; attempt++) {
            const pondRadius = Math.random() * 120 + 80;
            const margin = pondRadius * 1.5 + 20;

            const pondX =
                margin + Math.random() * (WORLD_WIDTH - margin * 2);

            const pondY =
                margin + Math.random() * (WORLD_HEIGHT - margin * 2);

            let overlaps = false;
            const nearbyPonds = getNearbySpatialItems(
                generationGrid,
                pondX,
                pondY,
                pondRadius * 1.5 + 320
            );

            for (const other of nearbyPonds) {
                const dx = pondX - other.x;
                const dy = pondY - other.y;
                const minimumDistance =
                    pondRadius * 1.5 + other.radius * 1.5 + 20;

                if (dx * dx + dy * dy < minimumDistance * minimumDistance) {
                    overlaps = true;
                    break;
                }
            }

            if (overlaps) continue;

            const points = [];

            for (let j = 0; j < 10; j++) {
                const angle =
                    (Math.PI * 2 / 10) * j +
                    (Math.random() - 0.5) * 0.7;

                const randomRadius =
                    pondRadius * (0.45 + Math.random() * 0.9);

                points.push({
                    x: pondX + Math.cos(angle) * randomRadius,
                    y: pondY + Math.sin(angle) * randomRadius
                });
            }

            const pond = {
                x: pondX,
                y: pondY,
                radius: pondRadius,
                points: points
            };
            ponds.push(pond);

            const cellKey = getSpatialCellKey(
                Math.floor(pondX / SPATIAL_CELL_SIZE),
                Math.floor(pondY / SPATIAL_CELL_SIZE)
            );
            if (!generationGrid.has(cellKey)) generationGrid.set(cellKey, []);
            generationGrid.get(cellKey).push(pond);
            break;
        }
    }

    pondSpatialGrid = buildSpatialGrid(ponds);
}

// ======================
// GENERATE MOUNTAINS
// ======================

function generateMountains() {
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

                    const peak = influence * influence;

                    elevationMap[y][x] +=
                        peak * mountain.height;
                }
            }
        }
    }
}

// ======================
// LOWER ELEVATION AROUND PONDS
// ======================

function isPointInsidePolygon(x, y, points) {
    let inside = false;

    for (
        let i = 0, j = points.length - 1;
        i < points.length;
        j = i++
    ) {
        const a = points[i];
        const b = points[j];

        const intersects =
            (a.y > y) !== (b.y > y) &&
            x < (b.x - a.x) * (y - a.y) /
                (b.y - a.y) + a.x;

        if (intersects) {
            inside = !inside;
        }
    }

    return inside;
}

function distanceToSegment(px, py, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;

    const lengthSquared = dx * dx + dy * dy;

    let t = 0;

    if (lengthSquared > 0) {
        t = (
            (px - a.x) * dx +
            (py - a.y) * dy
        ) / lengthSquared;

        t = Math.max(0, Math.min(1, t));
    }

    const closestX = a.x + t * dx;
    const closestY = a.y + t * dy;

    const diffX = px - closestX;
    const diffY = py - closestY;

    return Math.sqrt(diffX * diffX + diffY * diffY);
}

// ======================
// FIND THE NEAREST POND EDGE
// ======================


function getClosestPondPoint(x, y, pond) {
    // Hand-painted water is a thick line, not a filled polygon.
    // Find the nearest point on its centerline and then move out to the bank.
    if (pond.path && pond.brushRadius) {
        let nearestX = pond.path[0].x;
        let nearestY = pond.path[0].y;
        let closestDistance = Math.hypot(x - nearestX, y - nearestY);

        for (let i = 1; i < pond.path.length; i++) {
            const a = pond.path[i - 1];
            const b = pond.path[i];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const lengthSquared = dx * dx + dy * dy;
            let t = lengthSquared > 0
                ? ((x - a.x) * dx + (y - a.y) * dy) / lengthSquared
                : 0;
            t = Math.max(0, Math.min(1, t));

            const pointX = a.x + dx * t;
            const pointY = a.y + dy * t;
            const distance = Math.hypot(x - pointX, y - pointY);

            if (distance < closestDistance) {
                closestDistance = distance;
                nearestX = pointX;
                nearestY = pointY;
            }
        }

        if (closestDistance <= pond.brushRadius) {
            return { x, y, distance: 0 };
        }

        const offset = pond.brushRadius / closestDistance;
        return {
            x: nearestX + (x - nearestX) * offset,
            y: nearestY + (y - nearestY) * offset,
            distance: closestDistance - pond.brushRadius
        };
    }

    if (isPointInsidePolygon(x, y, pond.points)) {
        return { x: x, y: y, distance: 0 };
    }

    let closestPoint = null;
    let closestDistanceSquared = Infinity;

    for (let i = 0; i < pond.points.length; i++) {
        const a = pond.points[i];
        const b = pond.points[(i + 1) % pond.points.length];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lengthSquared = dx * dx + dy * dy;
        let t = 0;

        if (lengthSquared > 0) {
            t = ((x - a.x) * dx + (y - a.y) * dy) / lengthSquared;
            t = Math.max(0, Math.min(1, t));
        }

        const pointX = a.x + t * dx;
        const pointY = a.y + t * dy;
        const distanceX = x - pointX;
        const distanceY = y - pointY;
        const distanceSquared = distanceX * distanceX + distanceY * distanceY;

        if (distanceSquared < closestDistanceSquared) {
            closestDistanceSquared = distanceSquared;
            closestPoint = { x: pointX, y: pointY };
        }
    }

    if (closestPoint) closestPoint.distance = Math.sqrt(closestDistanceSquared);
    return closestPoint;
}

function findNearestPond(x, y, radius, creature = null) {
    let closestPond = null;
    let closestScore = radius;

    const nearbyPonds = getNearbySpatialItems(
        pondSpatialGrid, x, y, radius + 300
    );

    // Long hand-painted rivers can have a center far from the creature.
    // Include painted strokes directly so their outer sections remain reachable.
    for (const pond of ponds) {
        if (!pond.path || !pond.brushRadius || nearbyPonds.includes(pond)) continue;
        const reach = radius + pond.radius;
        const dx = x - pond.x;
        const dy = y - pond.y;
        if (dx * dx + dy * dy <= reach * reach) nearbyPonds.push(pond);
    }

    for (const pond of nearbyPonds) {
        const point = getClosestPondPoint(x, y, pond);

        if (!point || point.distance >= radius) continue;

        const learningBonus = creature
            ? getLearningBonus(creature, "water", point.x, point.y)
            : 0;
        const score = point.distance - learningBonus;

        if (score < closestScore) {
            closestScore = score;
            closestPond = pond;
        }
    }

    return closestPond;
}

function lowerElevationAroundPonds() {
    for (const pond of ponds) {
        const points = pond.points;

        // Blend pond depressions into the surrounding landscape gradually.
        const falloffDistance = pond.radius * 4;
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
                    const progress = Math.min(
                        1,
                        closestDistance / falloffDistance
                    );

                    // Smoothstep eases the terrain back to its original height.
                    const smoothProgress =
                        progress * progress * (3 - 2 * progress);

                    multiplier =
                        minimumElevationMultiplier +
                        (1 - minimumElevationMultiplier) * smoothProgress;
                }

                elevationMap[y][x] *= multiplier;
            }
        }
    }
}

// ======================
// CREATE TERRAIN IMAGE
// ======================

const terrainCanvas = document.createElement("canvas");
const TERRAIN_INTERPOLATION_SCALE = 3;

function getTerrainImageSize() {
    return {
        width: (elevationColumns - 1) * TERRAIN_INTERPOLATION_SCALE + 1,
        height: (elevationRows - 1) * TERRAIN_INTERPOLATION_SCALE + 1
    };
}

const initialTerrainSize = getTerrainImageSize();
terrainCanvas.width = initialTerrainSize.width;
terrainCanvas.height = initialTerrainSize.height;

const terrainCtx = terrainCanvas.getContext("2d");

// Precalculate terrain colors once instead of rebuilding the color stops
// for every single output pixel.
const TERRAIN_COLOR_LEVELS = 1024;
// Clamp color channels to 0–255 rather than allowing byte overflow.
const terrainColorLookup = new Uint8ClampedArray(TERRAIN_COLOR_LEVELS * 3);

for (let i = 0; i < TERRAIN_COLOR_LEVELS; i++) {
    const color = grassColor(i / (TERRAIN_COLOR_LEVELS - 1));
    const index = i * 3;
    terrainColorLookup[index] = color[0];
    terrainColorLookup[index + 1] = color[1];
    terrainColorLookup[index + 2] = color[2];
}

function generateTerrainImage() {
    // Render the terrain at a higher resolution than the elevation grid.
    // Bilinear interpolation fills the gaps between elevation samples,
    // creating smoother color transitions in normal terrain mode.
    const terrainSize = getTerrainImageSize();

    if (
        terrainCanvas.width !== terrainSize.width ||
        terrainCanvas.height !== terrainSize.height
    ) {
        terrainCanvas.width = terrainSize.width;
        terrainCanvas.height = terrainSize.height;
    }

    const imageData = terrainCtx.createImageData(
        terrainSize.width,
        terrainSize.height
    );

    for (let y = 0; y < terrainSize.height; y++) {
        const gridY = y / TERRAIN_INTERPOLATION_SCALE;
        const y0 = Math.floor(gridY);
        const y1 = Math.min(elevationRows - 1, y0 + 1);
        const fy = gridY - y0;

        for (let x = 0; x < terrainSize.width; x++) {
            const gridX = x / TERRAIN_INTERPOLATION_SCALE;
            const x0 = Math.floor(gridX);
            const x1 = Math.min(elevationColumns - 1, x0 + 1);
            const fx = gridX - x0;

            const top =
                elevationMap[y0][x0] * (1 - fx) +
                elevationMap[y0][x1] * fx;
            const bottom =
                elevationMap[y1][x0] * (1 - fx) +
                elevationMap[y1][x1] * fx;
            const interpolatedElevation =
                top * (1 - fy) + bottom * fy;

            const colorIndex = Math.round(
                Math.max(0, Math.min(1, interpolatedElevation)) *
                (TERRAIN_COLOR_LEVELS - 1)
            ) * 3;
            const index = (y * terrainSize.width + x) * 4;

            imageData.data[index] = terrainColorLookup[colorIndex];
            imageData.data[index + 1] = terrainColorLookup[colorIndex + 1];
            imageData.data[index + 2] = terrainColorLookup[colorIndex + 2];
            imageData.data[index + 3] = 255;
        }
    }

    terrainCtx.putImageData(imageData, 0, 0);
}

// ======================
// CHUNK STORAGE
// ======================

const chunkCache = new Map();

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

function drawChunks() {
    const left = -cameraX;
    const top = -cameraY;

    const right = left + canvas.width / ZOOM;
    const bottom = top + canvas.height / ZOOM;

    const startX = Math.max(0, Math.floor(left / CHUNK_SIZE));
    const startY = Math.max(0, Math.floor(top / CHUNK_SIZE));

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

            const screenX = x * CHUNK_SIZE;
            const screenY = y * CHUNK_SIZE;

            ctx.drawImage(chunk, screenX, screenY);
        }
    }
}

// ======================
// DRAW FLOWER
// ======================

function drawFlower(x, y, elevation, phase, type, color = null, thirst = 0) {
    const size = Math.max(0.65, 1 - thirst / 300);
    let red, green, blue;

    if (phase === "born" || phase === "overripe") {
        // Immature and overripe flowers stay gray, even in Genetic Variation Mode.
        red = 130; green = 130; blue = 130;
        ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
    } else if (geneticVariationMode && color) {
        ctx.fillStyle = colorToCSS(color);
    } else if (type === "blue") {
        red = 50; green = 100; blue = 255;
        ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
    } else {
        red = 255; green = 100; blue = 180;
        ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
    }

    // Draw all five petals in one path so the canvas only needs one fill.
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
        const angle = (Math.PI * 2 / 5) * i;
        const petalX = x + Math.cos(angle) * 12 * size;
        const petalY = y + Math.sin(angle) * 12 * size;
        ctx.moveTo(petalX + 8 * size, petalY);
        ctx.arc(petalX, petalY, 8 * size, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.fillStyle = "#FFD700";
    ctx.beginPath();
    ctx.arc(x, y, 6 * size, 0, Math.PI * 2);
    ctx.fill();
}

// ======================
// GENERATE FLOWERS
// ======================

function isNearPondWater(x, y) {
    const nearbyPonds = getNearbySpatialItems(pondSpatialGrid, x, y, 500);
    for (const pond of nearbyPonds) {
        const dx = x - pond.x;
        const dy = y - pond.y;
        const waterReach = pond.radius + 150;
        if (dx * dx + dy * dy <= waterReach * waterReach) return true;
    }
    return false;
}

function createFlower(x, y, inheritedColor = null) {
    const gridX = Math.min(
        elevationColumns - 1,
        Math.floor(
            x / WORLD_WIDTH * (elevationColumns - 1)
        )
    );

    const gridY = Math.min(
        elevationRows - 1,
        Math.floor(
            y / WORLD_HEIGHT * (elevationRows - 1)
        )
    );

    return {
        x: x,
        y: y,
        elevation: elevationMap[gridY][gridX],
        type: elevationMap[gridY][gridX] >= 0.75 ? "blue" : "pink",
        color: inheritedColor ? mutateGeneticColor(inheritedColor) : createWhiteGeneticColor(),

        phase: "born",
        age: 0,
        growthSpeed: Math.random() * 0.5 + 0.75,
        // Each flower's lifespan varies by up to 20% in either direction.
        lifespanVariation: Math.random() * 0.4 + 0.8,
        thirst: 0,
        hasNearbyWater: isNearPondWater(x, y),
        eatable: false
    };
}

function isInWater(x, y) {
    for (const pond of ponds) {
        let inside = false;
        if (pond.path && pond.brushRadius) {
            for (let i = 1; i < pond.path.length; i++) {
                if (distanceToSegment(x, y, pond.path[i - 1], pond.path[i]) <= pond.brushRadius) {
                    inside = true;
                    break;
                }
            }
            if (!inside && pond.path.length === 1) {
                inside = Math.hypot(x - pond.path[0].x, y - pond.path[0].y) <= pond.brushRadius;
            }
        } else {
            inside = isPointInsidePolygon(x, y, pond.points);
        }
        if (inside && !(pond.holes || []).some(hole => isPointInsidePolygon(x, y, hole))) return true;
    }
    return false;
}

function releaseSeeds(flower) {
    const seedCount =
        Math.floor(
            Math.random() *
            (SEED_COUNT_MAX - SEED_COUNT_MIN + 1)
        ) + SEED_COUNT_MIN;

    for (let i = 0; i < seedCount; i++) {
        const angle = Math.random() * Math.PI * 2;

        const distance =
            Math.random() * SEED_SPREAD_RADIUS;

        const seedX = Math.max(
            0,
            Math.min(
                WORLD_WIDTH,
                flower.x + Math.cos(angle) * distance
            )
        );

        const seedY = Math.max(
            0,
            Math.min(
                WORLD_HEIGHT,
                flower.y + Math.sin(angle) * distance
            )
        );

        if (isInWater(seedX, seedY)) continue;

        const seed = {
            x: seedX,
            y: seedY,
            age: 0,
            color: flower.color ? { ...flower.color } : createWhiteGeneticColor()
        };
        seeds.push(seed);
        addSpatialItemToGrid(seedSpatialGrid, seed);
    }
}

function generateFlowers(count = yourModeToggle.checked
    ? getStartingPopulation(yourFlowerCountInput, 10000, 15000)
    : 10000) {
    flowers = [];

    const flowerCount = count;

    const spacing = 250;
    const flowerGrid = new Map();

    for (let i = 0; i < flowerCount; i++) {
        for (let attempt = 0; attempt < 30; attempt++) {
            const flowerX = Math.random() * WORLD_WIDTH;
            const flowerY = Math.random() * WORLD_HEIGHT;

            let tooClose = false;

            // Only inspect ponds close enough for their exclusion zones to reach this flower.
            const nearbyPonds = getNearbySpatialItems(
                pondSpatialGrid, flowerX, flowerY, 300
            );

            for (const pond of nearbyPonds) {
                const dx = flowerX - pond.x;
                const dy = flowerY - pond.y;
                const exclusionRadius = pond.radius * 1.5;

                if (dx * dx + dy * dy < exclusionRadius * exclusionRadius) {
                    tooClose = true;
                    break;
                }
            }

            if (tooClose) continue;

            const cellX = Math.floor(flowerX / spacing);
            const cellY = Math.floor(flowerY / spacing);

            for (let offsetY = -1; offsetY <= 1; offsetY++) {
                for (let offsetX = -1; offsetX <= 1; offsetX++) {
                    const key =
                        `${cellX + offsetX},${cellY + offsetY}`;

                    const nearby = flowerGrid.get(key) || [];

                    for (const flower of nearby) {
                        const dx = flowerX - flower.x;
                        const dy = flowerY - flower.y;

                        if (Math.sqrt(dx * dx + dy * dy) < spacing) {
                            tooClose = true;
                            break;
                        }
                    }

                    if (tooClose) break;
                }

                if (tooClose) break;
            }

            if (tooClose) continue;

            const flower = createFlower(flowerX, flowerY);

            // Give 20% of the original population a head start into the ripe stage.
            if (Math.random() < 0.4) {
                const bornDuration = FLOWER_BORN_DURATION * flower.lifespanVariation;
                const readyDuration = FLOWER_READY_DURATION * flower.lifespanVariation;
                flower.age = bornDuration + Math.random() * readyDuration;
                flower.phase = "ready";
                flower.eatable = true;
            }

            flowers.push(flower);

            const key = `${cellX},${cellY}`;

            if (!flowerGrid.has(key)) {
                flowerGrid.set(key, []);
            }

            flowerGrid.get(key).push(flower);

            break;
        }
    }
}

// ======================
// UPDATE FLOWERS
// ======================

function updateFlowers(deltaTime) {
    for (let i = flowers.length - 1; i >= 0; i--) {
        const flower = flowers[i];

        // Older world saves may not contain the newer plant hydration fields.
        if (!Number.isFinite(flower.thirst)) flower.thirst = 0;
        if (typeof flower.hasNearbyWater !== "boolean") {
            flower.hasNearbyWater = isNearPondWater(flower.x, flower.y);
        }

        if (!weatherModeEnabled) {
            flower.thirst = 0;
        } else if (isRaining) {
            flower.thirst = Math.max(0, flower.thirst - deltaTime * 5);
        } else if (flower.hasNearbyWater) {
            flower.thirst = Math.max(0, flower.thirst - deltaTime * 1.5);
        } else {
            flower.thirst = Math.min(100, flower.thirst + deltaTime * 0.4);
        }

        const hydrationGrowth = Math.max(0.25, 1 - flower.thirst / 120);
        flower.age += deltaTime * flower.growthSpeed * hydrationGrowth;

        // Older saves without this property use the standard lifespan.
        const lifespanVariation = flower.lifespanVariation || 1;
        const bornDuration = FLOWER_BORN_DURATION * lifespanVariation;
        const readyDuration = FLOWER_READY_DURATION * lifespanVariation;
        const overripeDuration = FLOWER_OVERRIPE_DURATION * lifespanVariation;

        if (flower.age < bornDuration) {
            flower.phase = "born";

        } else if (
            flower.age <
            bornDuration + readyDuration
        ) {
            flower.phase = "ready";

        } else if (
            flower.age <
            bornDuration + readyDuration + overripeDuration
        ) {
            flower.phase = "overripe";

        } else {
            // Flowers can only release seeds during daytime (6 AM–6 PM).
            const isDaytime = timeOfDay >= 6 && timeOfDay < 18;

            if (isDaytime) {
                releaseSeeds(flower);
                flowers.splice(i, 1);
                continue;
            }

            // Keep overripe flowers until daytime so they can reproduce then.
            flower.phase = "overripe";
        }

        flower.eatable = flower.phase === "ready";
    }
}

function drawSeeds() {
    const left = -cameraX - 30;
    const top = -cameraY - 30;
    const right = left + canvas.width / ZOOM + 60;
    const bottom = top + canvas.height / ZOOM + 60;
    const visibleSeeds = getSpatialItemsInBounds(
        seedSpatialGrid, left, top, right, bottom, visibleSeedBuffer
    );

    ctx.fillStyle = "#76512F";
    for (const seed of visibleSeeds) {
        ctx.beginPath();
        ctx.arc(seed.x, seed.y, 2, 0, Math.PI * 2);
        ctx.fill();
    }
}

function updateSeeds(deltaTime) {
    for (let i = seeds.length - 1; i >= 0; i--) {
        const seed = seeds[i];

        seed.age += deltaTime;

        if (seed.age >= SEED_GERMINATION_DURATION) {
            flowers.push(createFlower(seed.x, seed.y, seed.color));
            removeSpatialItemFromGrid(seedSpatialGrid, seed);
            seeds.splice(i, 1);
        }
    }
}

// ======================
// DRAW VISIBLE FLOWERS
// ======================

function drawFlowers() {
    const left = -cameraX - 30;
    const top = -cameraY - 30;

    const right = left + canvas.width / ZOOM + 60;
    const bottom = top + canvas.height / ZOOM + 60;

    const visibleFlowers = getSpatialItemsInBounds(
        flowerSpatialGrid, left, top, right, bottom, visibleFlowerBuffer
    );

    for (const flower of visibleFlowers) {
        if (
            flower.x < left ||
            flower.x > right ||
            flower.y < top ||
            flower.y > bottom
        ) {
            continue;
        }

        drawFlower(
            flower.x,
            flower.y,
            flower.elevation,
            flower.phase,
            flower.type,
            flower.color,
            flower.thirst
        );
    }
}

// ======================
// GENERATE HERBIVORE NAMES
// ======================

function generateName() {
    const consonants = "bcdfghjklmnpqrstvwxyz";
    const vowels = "aeiou";

    const length = Math.floor(Math.random() * 8) + 3;

    let name = "";
    let previousWasVowel = Math.random() < 0.5;
    let consecutiveCount = 0;

    for (let i = 0; i < length; i++) {
        let useVowel = Math.random() < 0.5;
        if (consecutiveCount >= 2) useVowel = !previousWasVowel;
        else if (i === 0) useVowel = previousWasVowel;

        const alphabet = useVowel ? vowels : consonants;
        name += alphabet[Math.floor(Math.random() * alphabet.length)];

        if (i > 0 && useVowel === previousWasVowel) consecutiveCount++;
        else consecutiveCount = 1;
        previousWasVowel = useVowel;
    }

    return name;
}


// ======================
// CREATE HERBIVORE
// ======================

// ======================
// CREATE CARNIVORE
// ======================

// ======================
// INDIVIDUAL LEARNING
// ======================

const LEARNING_MEMORY_LIMIT = 8;
const LEARNING_MEMORY_RADIUS = 550;
const LEARNING_MEMORY_DECAY = 0.0008;

function rememberPattern(creature, category, x, y) {
    if (!creature.learning) {
        creature.learning = { food: [], water: [], hunting: [] };
    }

    const memories = creature.learning[category];
    if (!memories) return;

    let closestMemory = null;
    let closestDistance = LEARNING_MEMORY_RADIUS;

    for (const memory of memories) {
        const distance = Math.hypot(memory.x - x, memory.y - y);
        if (distance < closestDistance) {
            closestDistance = distance;
            closestMemory = memory;
        }
    }

    if (closestMemory) {
        closestMemory.strength = Math.min(5, closestMemory.strength + 0.75);
        closestMemory.x = closestMemory.x * 0.75 + x * 0.25;
        closestMemory.y = closestMemory.y * 0.75 + y * 0.25;
    } else {
        memories.push({ x, y, strength: 1 });
        if (memories.length > LEARNING_MEMORY_LIMIT) memories.shift();
    }
}

function getLearningBonus(creature, category, x, y) {
    const memories = creature.learning?.[category];
    if (!memories || memories.length === 0) return 0;

    let bonus = 0;

    for (const memory of memories) {
        const distance = Math.hypot(memory.x - x, memory.y - y);
        if (distance >= LEARNING_MEMORY_RADIUS) continue;

        const familiarity = 1 - distance / LEARNING_MEMORY_RADIUS;
        bonus = Math.max(
            bonus,
            memory.strength * 35 * familiarity
        );
    }

    return bonus;
}

function getDangerPenalty(creature, x, y) {
    const memories = creature.learning?.danger;
    if (!memories || memories.length === 0) return 0;

    let penalty = 0;
    const dangerRadius = LEARNING_MEMORY_RADIUS * 1.25;

    for (const memory of memories) {
        const distance = Math.hypot(memory.x - x, memory.y - y);
        if (distance >= dangerRadius) continue;

        const familiarity = 1 - distance / dangerRadius;
        penalty = Math.max(
            penalty,
            memory.strength * 55 * familiarity
        );
    }

    return penalty;
}

function decayLearningMemories(creature, deltaTime) {
    if (!creature.learning) return;

    for (const category of Object.values(creature.learning)) {
        for (let i = category.length - 1; i >= 0; i--) {
            category[i].strength -= LEARNING_MEMORY_DECAY * deltaTime;

            if (category[i].strength <= 0.1) {
                category.splice(i, 1);
            }
        }
    }
}

function createCarnivore(
    x,
    y,
    generation = 1,
    isBaby = false,
    inheritedSize = null,
    inheritedSpeed = null,
    inheritedColor = null
) {
    if (inheritedSize === null) {
        inheritedSize = Math.round(
            (Math.random() * (CARNIVORE_MAX_SIZE - CARNIVORE_MIN_SIZE) +
                CARNIVORE_MIN_SIZE) * 100
        ) / 100;
    }

    if (inheritedSpeed === null) {
        inheritedSpeed = Math.round(
            (Math.random() * (CARNIVORE_MAX_SPEED - CARNIVORE_MIN_SPEED) +
                CARNIVORE_MIN_SPEED) * 100
        ) / 100;
    }

    return {
        x: x,
        y: y,
        color: inheritedColor || createWhiteGeneticColor(),

        size: inheritedSize,
        speed: inheritedSpeed,

        physical: {
            generation: generation,
            children: [],
            dependents: [],
            age: isBaby ? 0 : CARNIVORE_MATURITY_AGE,
            lifespanDays: getCreatureLifespanDays(
                inheritedSpeed,
                CARNIVORE_MIN_SPEED,
                CARNIVORE_MAX_SPEED,
                CARNIVORE_BASE_LIFESPAN_DAYS
            )
        },

        name: generateName(),
        sex: Math.random() < 0.5 ? "male" : "female",
        reproduce: isBaby ? 0 : Math.random() * 30,
        mate: null,

        direction: Math.random() * Math.PI * 2,
        turnTimer: Math.random() * 3,

        target: null,
        targetPond: null,
        pondSearchTimer: 0,
        preySearchTimer: 0,
        mateSearchTimer: 0,
        reproduceCooldown: 0,

        hunger: Math.random() * 30,
        thirst: Math.random() * 30,
        sleep: Math.random() * 30,
        sleeping: false,
        chase: 0,
        caretaking: 0,
        learning: { food: [], water: [], hunting: [], danger: [] }
    };
}

function generateCarnivores(count = yourModeToggle.checked
    ? getStartingPopulation(yourCarnivoreCountInput, 175, 5000)
    : Math.floor(
        Math.random() * (CARNIVORE_MAX_COUNT - CARNIVORE_MIN_COUNT + 1)
    ) + CARNIVORE_MIN_COUNT) {
    carnivores = [];

    const carnivoreCount = count;

    for (let i = 0; i < carnivoreCount; i++) {
        carnivores.push(
            createCarnivore(
                Math.random() * WORLD_WIDTH,
                Math.random() * WORLD_HEIGHT
            )
        );
    }
}

// ======================
// CARNIVORE REPRODUCTION
// ======================

function findCarnivoreMate(carnivore) {
    let closestMate = null;
    let closestMateScore = CARNIVORE_MATE_RADIUS;

    const nearbyCarnivores = getNearbySpatialItems(
        carnivoreSpatialGrid, carnivore.x, carnivore.y, CARNIVORE_MATE_RADIUS
    );

    for (const candidate of nearbyCarnivores) {
        if (!carnivores.includes(candidate)) continue;
        if (candidate === carnivore) continue;
        if (candidate.sex === carnivore.sex) continue;
        if (candidate.mate !== null || carnivore.mate !== null) continue;
        if (candidate.physical.age < CARNIVORE_MATURITY_AGE) continue;
        if (carnivore.physical.age < CARNIVORE_MATURITY_AGE) continue;
        if (candidate.reproduceCooldown > 0 || carnivore.reproduceCooldown > 0) continue;
        if (
            candidate.physical.generation !==
            carnivore.physical.generation
        ) continue;

        const dx = candidate.x - carnivore.x;
        const dy = candidate.y - carnivore.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const colorPenalty = geneticVariationMode
            ? getGeneticColorDistance(carnivore.color, candidate.color) * 3
            : 0;
        const score = distance + colorPenalty;

        if (score < closestMateScore) {
            closestMateScore = score;
            closestMate = candidate;
        }
    }

    if (closestMate !== null) {
        carnivore.mate = closestMate;
        closestMate.mate = carnivore;
    }
}

function isCarnivoreReproductionHighest(carnivore) {
    return getCarnivorePriorities(carnivore).prioritizeReproduction;
}



function getCarnivorePriorities(carnivore) {
    // Every available need competes by its current numerical value.
    // Strict > preserves the existing tie order.
    let highestValue = -Infinity;
    let chosen = null;

    if (carnivore.caretaking > highestValue) {
        highestValue = carnivore.caretaking;
        chosen = "caretaking";
    }
    if (carnivore.sleep > highestValue) {
        highestValue = carnivore.sleep;
        chosen = "sleep";
    }
    if (carnivore.thirst > highestValue) {
        highestValue = carnivore.thirst;
        chosen = "thirst";
    }
    if (carnivore.hunger > highestValue) {
        highestValue = carnivore.hunger;
        chosen = "hunger";
    }
    if (
        carnivore.physical.age >= CARNIVORE_MATURITY_AGE &&
        carnivore.reproduceCooldown <= 0 &&
        carnivore.reproduce > highestValue
    ) {
        highestValue = carnivore.reproduce;
        chosen = "reproduction";
    }

    return {
        prioritizeCaretaking: chosen === "caretaking",
        prioritizeSleep: chosen === "sleep",
        prioritizeThirst: chosen === "thirst",
        prioritizeHunger: chosen === "hunger",
        prioritizeReproduction: chosen === "reproduction"
    };
}

function reproduceCarnivores(parentA, parentB) {
    if (!carnivores.includes(parentA)) return;
    if (!carnivores.includes(parentB)) return;
    if (parentA.mate !== parentB || parentB.mate !== parentA) return;
    if (parentA.physical.age < CARNIVORE_MATURITY_AGE) return;
    if (parentB.physical.age < CARNIVORE_MATURITY_AGE) return;
    if (parentA.reproduceCooldown > 0 || parentB.reproduceCooldown > 0) return;

    const bothPursuing =
        isCarnivoreReproductionHighest(parentA) &&
        isCarnivoreReproductionHighest(parentB);

    const babyCount = bothPursuing ? 2 : 1;
    const generation =
        Math.max(
            parentA.physical.generation,
            parentB.physical.generation
        ) + 1;

    const babySize = (parentA.size + parentB.size) / 2;
    const babySpeed = (parentA.speed + parentB.speed) / 2;
    const centerX = (parentA.x + parentB.x) / 2;
    const centerY = (parentA.y + parentB.y) / 2;

    for (let i = 0; i < babyCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.random() * 15;

        const babyX = Math.max(
            0,
            Math.min(WORLD_WIDTH, centerX + Math.cos(angle) * distance)
        );
        const babyY = Math.max(
            0,
            Math.min(WORLD_HEIGHT, centerY + Math.sin(angle) * distance)
        );

        const baby = createCarnivore(
            babyX,
            babyY,
            generation,
            true,
            babySize,
            babySpeed,
            mutateGeneticColor(parentA.color, parentB.color)
        );

        baby.physical.parents = [parentA.name, parentB.name];
        carnivores.push(baby);
        parentA.physical.dependents.push(baby);
        parentB.physical.dependents.push(baby);
        parentA.physical.children.push(baby.name);
        parentB.physical.children.push(baby.name);
    }


    parentA.reproduce = 0;
    parentB.reproduce = 0;
    parentA.reproduceCooldown = CARNIVORE_REPRODUCE_COOLDOWN;
    parentB.reproduceCooldown = CARNIVORE_REPRODUCE_COOLDOWN;
    parentA.mate = null;
    parentB.mate = null;
}

// ======================
function getSizeEffectFactor(size) {
    // 17.5 is the midpoint of the current 10–25 size range.
    return Math.max(0.5, Math.min(1.5, size / 17.5));
}

function getSpeedEffectFactor(speed, minimum, maximum) {
    // Slowest = 0.75x; fastest = 1.25x; midpoint = 1x.
    const progress = (speed - minimum) / (maximum - minimum);
    return 0.75 + Math.max(0, Math.min(1, progress)) * 0.5;
}

function getCreatureLifespanDays(speed, minimum, maximum, baseLifespan) {
    return baseLifespan * getSpeedEffectFactor(speed, minimum, maximum);
}

// UPDATE CARNIVORES
// ======================

function updateCarnivores(deltaTime) {
    // The carnivore grid was already built at the start of this frame
    // in updateHerbivores. Only herbivores need rebuilding after moving. 
    herbivoreSpatialGrid = buildSpatialGrid(herbivores);

    for (let i = carnivores.length - 1; i >= 0; i--) {
        const carnivore = carnivores[i];
        decayLearningMemories(carnivore, deltaTime);

        carnivore.physical.age += deltaTime;
        carnivore.reproduceCooldown = Math.max(
            0,
            carnivore.reproduceCooldown - deltaTime
        );
        const caretakingTarget = updateCaretaking(carnivore, carnivores);

        const isNight = timeOfDay >= 18 || timeOfDay < 6;

        if (isNight) {
            carnivore.sleep = Math.min(
                60,
                carnivore.sleep + CARNIVORE_SLEEP_RATE * deltaTime
            );
        } else {
            carnivore.sleep = Math.max(
                0,
                carnivore.sleep - CARNIVORE_SLEEP_RECOVERY * deltaTime
            );
        }

        const sizeFactor = getSizeEffectFactor(carnivore.size);

        if (!carnivore.sleeping) {
            carnivore.hunger = Math.min(
                100,
                carnivore.hunger + CARNIVORE_HUNGER_RATE * sizeFactor *
                    getSpeedEffectFactor(
                        carnivore.speed,
                        CARNIVORE_MIN_SPEED,
                        CARNIVORE_MAX_SPEED
                    ) * deltaTime
            );
        }

        if (!carnivore.sleeping) {
            carnivore.thirst = Math.min(
                100,
                carnivore.thirst + CARNIVORE_THIRST_RATE * deltaTime
            );
        }

        if (
            carnivore.physical.age >= CARNIVORE_MATURITY_AGE &&
            carnivore.reproduceCooldown <= 0
        ) {
            carnivore.reproduce = Math.min(
                75,
                carnivore.reproduce + CARNIVORE_REPRODUCE_RATE * deltaTime
            );
        }

        if (
            carnivore.mate !== null &&
            !carnivores.includes(carnivore.mate)
        ) {
            carnivore.mate = null;
        }

        // Carnivores die if they go too long without food or water.
        if (
            carnivore.hunger >= 100 ||
            carnivore.thirst >= 100 ||
            carnivore.physical.age >=
                carnivore.physical.lifespanDays * DAY_LENGTH
        ) {
            if (carnivore.mate !== null) {
                carnivore.mate.mate = null;
            }

            carnivores.splice(i, 1);
            continue;
        }

        const isThirsty =
            carnivore.thirst >= CARNIVORE_THIRST_THRESHOLD;

        const isHungry =
            carnivore.hunger >= CARNIVORE_HUNGER_THRESHOLD;

        // Count down search cooldowns and discard targets that no longer exist.
        carnivore.pondSearchTimer -= deltaTime;
        carnivore.preySearchTimer -= deltaTime;
        carnivore.mateSearchTimer = Math.max(
            0,
            carnivore.mateSearchTimer - deltaTime
        );

        if (
            carnivore.targetPond &&
            !ponds.includes(carnivore.targetPond)
        ) {
            carnivore.targetPond = null;
            carnivore.pondSearchTimer = 0;
        }

        if (
            carnivore.target &&
            !herbivores.includes(carnivore.target)
        ) {
            carnivore.target = null;
            carnivore.preySearchTimer = 0;
        }

        // Only the single highest-priority need is attempted.
        const priorities = getCarnivorePriorities(carnivore);

        const prioritizeCaretaking = priorities.prioritizeCaretaking;
        const prioritizeSleep = priorities.prioritizeSleep;
        const prioritizeThirst = priorities.prioritizeThirst;
        const prioritizeHunger = priorities.prioritizeHunger;
        const prioritizeReproduction = priorities.prioritizeReproduction;

        let targetX = null;
        let targetY = null;

        if (prioritizeCaretaking && caretakingTarget) {
            targetX = caretakingTarget.x;
            targetY = caretakingTarget.y;
        }

        if (prioritizeSleep) {
            carnivore.sleeping = true;
            carnivore.sleep = Math.max(
                0,
                carnivore.sleep - CARNIVORE_SLEEP_REST_RATE * deltaTime
            );
            carnivore.chase = Math.max(0, carnivore.chase - 15 * deltaTime);
            continue;
        }

        carnivore.sleeping = false;

        // Find water when thirst is the highest urgent need.
        if (prioritizeThirst) {
            carnivore.target = null;

            // Search for a nearby pond when thirsty and no pond is selected.
            if (
                !carnivore.targetPond &&
                carnivore.pondSearchTimer <= 0
            ) {
                carnivore.targetPond = findNearestPond(
                    carnivore.x,
                    carnivore.y,
                    CARNIVORE_THIRST_RADIUS,
                    carnivore
                );

                carnivore.pondSearchTimer = 0.5;
            }

            if (carnivore.targetPond) {
                const pondPoint = getClosestPondPoint(
                    carnivore.x,
                    carnivore.y,
                    carnivore.targetPond
                );

                if (pondPoint) {
                    const dx = pondPoint.x - carnivore.x;
                    const dy = pondPoint.y - carnivore.y;
                    const distance = Math.hypot(dx, dy);

                    if (distance <= CARNIVORE_DRINK_DISTANCE) {
                        rememberPattern(carnivore, "water", pondPoint.x, pondPoint.y);
                        carnivore.thirst = Math.max(
                            0,
                            carnivore.thirst - CARNIVORE_THIRST_REDUCTION
                        );
                        carnivore.targetPond = null;
                        carnivore.pondSearchTimer = 0.5;
                    } else {
                        targetX = pondPoint.x;
                        targetY = pondPoint.y;
                    }
                }
            }
        } else {
            carnivore.targetPond = null;
        }

        // Hunt when hunger is the highest urgent need.
        if (!prioritizeHunger) {
            carnivore.target = null;
        }

        // Search nearby herbivores when hungry and no prey is targeted.
        if (
            prioritizeHunger &&
            carnivore.target === null &&
            carnivore.preySearchTimer <= 0
        ) {
            let closestPrey = null;
            let closestPreyScore = Infinity;

            const hungerRadius = CARNIVORE_HUNGER_RADIUS * sizeFactor;
            const nearbyPrey = getNearbySpatialItems(
                herbivoreSpatialGrid,
                carnivore.x,
                carnivore.y,
                hungerRadius
            );

            for (const candidate of nearbyPrey) {
                if (!herbivores.includes(candidate)) continue;

                const distance = Math.hypot(
                    candidate.x - carnivore.x,
                    candidate.y - carnivore.y
                );
                if (distance >= hungerRadius) continue;

                // In GV mode, reject prey that are too different in hue.
                // For the remaining prey, add a color penalty to the distance score.
                // Lower scores are preferred, so closer colors are favored.
                // Outside GV mode, colorDifference is 0 and color has no effect.
                const colorDifference = geneticVariationMode
                    ? getColorHueDistance(carnivore.color, candidate.color)
                    : 0;
                if (geneticVariationMode && colorDifference > MAX_COLOR_DIFFERENCE) continue;

                const learningBonus = getLearningBonus(carnivore, "hunting", candidate.x, candidate.y);
                const score = distance + colorDifference * CARNIVORE_COLOR_PREFERENCE_WEIGHT - learningBonus;
                if (score < closestPreyScore) {
                    closestPreyScore = score;
                    closestPrey = candidate;
                }
            }

            carnivore.target = closestPrey;

            if (closestPrey === null) {
                carnivore.preySearchTimer = 0.5;
            }
        }

        if (prioritizeHunger && carnivore.target !== null) {
            const dx = carnivore.target.x - carnivore.x;
            const dy = carnivore.target.y - carnivore.y;
            const distance = Math.hypot(dx, dy);

            if (distance <= CARNIVORE_EAT_DISTANCE) {
                const preyIndex = herbivores.indexOf(carnivore.target);

                if (preyIndex !== -1) {
                    const eatenHerbivore = herbivores[preyIndex];
                    rememberPattern(carnivore, "hunting", eatenHerbivore.x, eatenHerbivore.y);
                    // Play the prey's death sound and the carnivore's eating sound together.
                    playHerbivoreSound(
                        "../../audio/sfx/Die.wav",
                        eatenHerbivore.x,
                        eatenHerbivore.y
                    );
                    playHerbivoreSound(
                        "../../audio/sfx/Eat.wav",
                        eatenHerbivore.x,
                        eatenHerbivore.y
                    );
                    herbivoreDeathCounts.predation++;
                    herbivores.splice(preyIndex, 1);
                    carnivore.hunger = Math.max(
                        0,
                        carnivore.hunger - CARNIVORE_HUNGER_REDUCTION
                    );
                }

                carnivore.target = null;
                carnivore.preySearchTimer = 0.5;
            } else if (distance > 0) {
                targetX = carnivore.target.x;
                targetY = carnivore.target.y;
            }
        }

        // Find and approach a mate when reproduction is the top priority.
        if (prioritizeReproduction) {
            if (
                carnivore.mate === null &&
                carnivore.mateSearchTimer <= 0
            ) {
                findCarnivoreMate(carnivore);
                carnivore.mateSearchTimer = CARNIVORE_MATE_SEARCH_INTERVAL;
            }

            if (carnivore.mate !== null) {
                const dx = carnivore.mate.x - carnivore.x;
                const dy = carnivore.mate.y - carnivore.y;
                const distance = Math.hypot(dx, dy);

                if (distance <= CARNIVORE_MATE_DISTANCE) {
                    reproduceCarnivores(carnivore, carnivore.mate);
                } else {
                    targetX = carnivore.mate.x;
                    targetY = carnivore.mate.y;
                }
            }
        }

        // Build chase while actively pursuing prey; let it fade otherwise.
        if (prioritizeHunger && carnivore.target !== null) {
            carnivore.chase = Math.min(100, carnivore.chase + 25 * deltaTime);
        } else {
            carnivore.chase = Math.max(0, carnivore.chase - 15 * deltaTime);
        }

        // Higher chase increases speed, up to twice the base speed.
        const movementSpeed =
            carnivore.speed * (1 + carnivore.chase / 100);

        // Move toward the current target, otherwise wander.
        if (targetX !== null && targetY !== null) {
            const dx = targetX - carnivore.x;
            const dy = targetY - carnivore.y;
            const distance = Math.hypot(dx, dy);

            if (distance > 0) {
                carnivore.direction = Math.atan2(dy, dx);
                const movement = Math.min(movementSpeed * deltaTime, distance);
                carnivore.x += Math.cos(carnivore.direction) * movement;
                carnivore.y += Math.sin(carnivore.direction) * movement;
            }
        } else {
            carnivore.turnTimer -= deltaTime;

            if (carnivore.turnTimer <= 0) {
                carnivore.direction +=
                    (Math.random() - 0.5) * CARNIVORE_TURN_AMOUNT * 2;
                carnivore.turnTimer =
                    Math.random() * CARNIVORE_TURN_INTERVAL + 1;
            }

            carnivore.x +=
                Math.cos(carnivore.direction) * movementSpeed * deltaTime;
            carnivore.y +=
                Math.sin(carnivore.direction) * movementSpeed * deltaTime;
        }

        // Keep carnivores inside the world.
        if (carnivore.x < 0) {
            carnivore.x = 0;
            carnivore.direction = Math.PI - carnivore.direction;
        }
        if (carnivore.x > WORLD_WIDTH) {
            carnivore.x = WORLD_WIDTH;
            carnivore.direction = Math.PI - carnivore.direction;
        }
        if (carnivore.y < 0) {
            carnivore.y = 0;
            carnivore.direction = -carnivore.direction;
        }
        if (carnivore.y > WORLD_HEIGHT) {
            carnivore.y = WORLD_HEIGHT;
            carnivore.direction = -carnivore.direction;
        }
    }
}

// ======================
// GENERATE HERBIVORES
// ======================

// ======================
// DRAW HERBIVORES
// ======================

// ======================
// DRAW CARNIVORES
// ======================

function drawCarnivores() {
    const left = -cameraX - 30;
    const top = -cameraY - 30;
    const right = left + canvas.width / ZOOM + 60;
    const bottom = top + canvas.height / ZOOM + 60;

    const visibleCarnivores = getSpatialItemsInBounds(
        carnivoreSpatialGrid,
        left - 50, top - 50, right + 50, bottom + 50,
        visibleCarnivoreBuffer
    );
    const showAllNames = ZOOM >= 1.25;
    ctx.font = "14px Arial";
    ctx.textAlign = "center";

    for (const carnivore of visibleCarnivores) {
        const margin = carnivore.size + 10;
        if (
            carnivore.x < left - margin ||
            carnivore.x > right + margin ||
            carnivore.y < top - margin ||
            carnivore.y > bottom + margin
        ) {
            continue;
        }

        ctx.fillStyle = geneticVariationMode
            ? colorToCSS(carnivore.color)
            : carnivore.sleeping
                ? "#663333"
                : carnivore.sex === "female"
                    ? "#FF9F43"
                    : CARNIVORE_COLOR;

        // Rounded triangular body
        const trianglePoints = [
            { x: carnivore.x, y: carnivore.y - carnivore.size },
            { x: carnivore.x - carnivore.size, y: carnivore.y + carnivore.size },
            { x: carnivore.x + carnivore.size, y: carnivore.y + carnivore.size }
        ];

        const cornerCut = 0.18;
        ctx.beginPath();

        for (let i = 0; i < trianglePoints.length; i++) {
            const previous = trianglePoints[
                (i - 1 + trianglePoints.length) % trianglePoints.length
            ];
            const current = trianglePoints[i];
            const next = trianglePoints[
                (i + 1) % trianglePoints.length
            ];

            const startX = current.x + (previous.x - current.x) * cornerCut;
            const startY = current.y + (previous.y - current.y) * cornerCut;
            const endX = current.x + (next.x - current.x) * cornerCut;
            const endY = current.y + (next.y - current.y) * cornerCut;

            if (i === 0) {
                ctx.moveTo(startX, startY);
            } else {
                ctx.lineTo(startX, startY);
            }

            ctx.quadraticCurveTo(
                current.x,
                current.y,
                endX,
                endY
            );
        }

        ctx.closePath();
        ctx.fill();

        if (showAllNames || selectedHerbivore === carnivore) {
            ctx.fillStyle = "white";
            ctx.fillText(carnivore.name, carnivore.x, carnivore.y - carnivore.size - 5);
        }
    }
}

// ======================
// CHECK WHETHER REPRODUCTION IS THE HIGHEST NEED
// ======================

// ======================
// FIND A MATE
// ======================

// ======================
// REPRODUCE
// ======================

// ======================
// UPDATE HERBIVORE MOVEMENT
// ======================

function findMate(herbivore) {
    let closestMate = null;
    let closestMateScore = HERBIVORE_MATE_RADIUS;

    const nearbyHerbivores = getNearbySpatialItems(
        herbivoreSpatialGrid, herbivore.x, herbivore.y, HERBIVORE_MATE_RADIUS
    );

    for (const candidate of nearbyHerbivores) {
        if (!herbivores.includes(candidate)) continue;
        if (candidate === herbivore) continue;
        if (candidate.sex === herbivore.sex) continue;
        if (candidate.mate !== null || herbivore.mate !== null) continue;
        if (candidate.physical.age < HERBIVORE_MATURITY_AGE) continue;
        if (herbivore.physical.age < HERBIVORE_MATURITY_AGE) continue;
        if (candidate.reproduceCooldown > 0 || herbivore.reproduceCooldown > 0) continue;
        if (
            candidate.physical.generation !==
            herbivore.physical.generation
        ) continue;

        const dx = candidate.x - herbivore.x;
        const dy = candidate.y - herbivore.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const colorPenalty = geneticVariationMode
            ? getGeneticColorDistance(herbivore.color, candidate.color) * 3
            : 0;
        const score = distance + colorPenalty;

        if (score < closestMateScore) {
            closestMateScore = score;
            closestMate = candidate;
        }
    }

    if (closestMate !== null) {
        herbivore.mate = closestMate;
        closestMate.mate = herbivore;
    }
}

function findNearestEdibleFlower(herbivore) {
    let closestFlower = null;
    let closestScore = Infinity;
    const hungerRadius = HERBIVORE_HUNGER_RADIUS *
        getSizeEffectFactor(herbivore.size);
    const nearbyFlowers = getNearbySpatialItems(
        flowerSpatialGrid, herbivore.x, herbivore.y, hungerRadius
    );

    for (const flower of nearbyFlowers) {
        if (!flower.eatable) continue;
        const dx = flower.x - herbivore.x;
        const dy = flower.y - herbivore.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= hungerRadius) continue;

        const colorDifference = geneticVariationMode
            ? getColorHueDistance(herbivore.color, flower.color)
            : 0;
        if (geneticVariationMode && colorDifference > MAX_COLOR_DIFFERENCE) continue;

        const learningBonus = getLearningBonus(herbivore, "food", flower.x, flower.y);
        const dangerPenalty = getDangerPenalty(herbivore, flower.x, flower.y);
        const score = distance + colorDifference * 2 -
            learningBonus + dangerPenalty;
        if (score < closestScore) {
            closestScore = score;
            closestFlower = flower;
        }
    }
    return closestFlower;
}

// ======================
// NEED PRIORITIES
// ======================



const CARETAKING_DISTANCE = 50;
const CARETAKING_MAX_DISTANCE = 500;

function updateCaretaking(creature, species) {
    let targetChild = null;
    let farthestDistanceSquared = CARETAKING_DISTANCE * CARETAKING_DISTANCE;

    for (const child of creature.physical.dependents) {
        if (!species.includes(child) || child.physical.age >= 30) continue;
        const dx = child.x - creature.x;
        const dy = child.y - creature.y;
        const distanceSquared = dx * dx + dy * dy;

        if (distanceSquared > farthestDistanceSquared) {
            farthestDistanceSquared = distanceSquared;
            targetChild = child;
        }
    }

    const farthestDistance = targetChild
        ? Math.sqrt(farthestDistanceSquared)
        : CARETAKING_DISTANCE;

    creature.caretaking = targetChild
        ? Math.min(100, ((farthestDistance - CARETAKING_DISTANCE) /
            (CARETAKING_MAX_DISTANCE - CARETAKING_DISTANCE)) * 100)
        : 0;
    return targetChild;
}

function getHerbivorePriorityOrder(herbivore) {
    const needs = herbivore.needs;
    const options = [
        { name: "flee", value: needs.fleePredators },
        { name: "caretaking", value: herbivore.caretaking },
        { name: "sleep", value: needs.sleep },
        { name: "thirst", value: needs.thirsty },
        { name: "hunger", value: needs.hungry }
    ];

    if (
        herbivore.physical.age >= HERBIVORE_MATURITY_AGE &&
        herbivore.reproduceCooldown <= 0
    ) {
        options.push({ name: "reproduction", value: needs.reproduce });
    }

    return options.sort((a, b) => b.value - a.value).map(option => option.name);
}

function getHerbivorePriorities(herbivore) {
    const chosen = getHerbivorePriorityOrder(herbivore)[0] || null;
    return {
        prioritizeFlee: chosen === "flee",
        prioritizeCaretaking: chosen === "caretaking",
        prioritizeSleep: chosen === "sleep",
        prioritizeThirst: chosen === "thirst",
        prioritizeHunger: chosen === "hunger",
        prioritizeReproduction: chosen === "reproduction"
    };
}

// Used to check whether BOTH parents were pursuing reproduction.
function isReproductionHighest(herbivore) {
    return getHerbivorePriorities(herbivore).prioritizeReproduction;
}

// ======================
// CREATE A HERBIVORE
// ======================

function createHerbivore(
    x,
    y,
    generation = 1,
    isBaby = false,
    inheritedSize = null,
    inheritedSpeed = null,
    inheritedColor = null
) {

    if (inheritedSize === null) {
    inheritedSize = Math.round((Math.random() * 15 + 10) * 100) / 100;
    }
    
    if (inheritedSpeed === null) {
        inheritedSpeed = Math.round(
            (Math.random() * (HERBIVORE_MAX_SPEED - HERBIVORE_MIN_SPEED) +
                HERBIVORE_MIN_SPEED) * 100
        ) / 100;
    }
    
    return {
        x: x,
        y: y,
        color: inheritedColor || createWhiteGeneticColor(),

          size: inheritedSize,
         speed: inheritedSpeed,

        physical: {
            generation: generation,
            children: [],
            dependents: [],
            age: isBaby ? 0 : HERBIVORE_MATURITY_AGE,
            lifespanDays: getCreatureLifespanDays(
                inheritedSpeed,
                HERBIVORE_MIN_SPEED,
                HERBIVORE_MAX_SPEED,
                HERBIVORE_BASE_LIFESPAN_DAYS
            )
        },

        direction: Math.random() * Math.PI * 2,
        turnTimer: Math.random() * HERBIVORE_TURN_INTERVAL,

        targetFlower: null,
        flowerSearchTimer: 0,

        targetPond: null,
        pondSearchTimer: 0,

        name: generateName(),

        sex: Math.random() < 0.5 ? "male" : "female",

        needs: {
            hungry: Math.random() * 30,
            thirsty: Math.random() * 30,
            reproduce: isBaby ? 0 : Math.random() * 30,
            fleePredators: 0,
            sleep: Math.random() * 30
        },

        caretaking: 0,
        mate: null,
        mateSearchTimer: 0,
        reproduceCooldown: 0,
        sleeping: false,
        learning: { food: [], water: [], hunting: [], danger: [] }
    };
}

// ======================
// REPRODUCE
// ======================

function reproduceHerbivores(parentA, parentB) {
    if (!herbivores.includes(parentA)) return;
    if (!herbivores.includes(parentB)) return;

    if (parentA.mate !== parentB) return;
    if (parentB.mate !== parentA) return;
    if (parentA.physical.age < HERBIVORE_MATURITY_AGE) return;
    if (parentB.physical.age < HERBIVORE_MATURITY_AGE) return;
    if (parentA.reproduceCooldown > 0 || parentB.reproduceCooldown > 0) return;

    // Check whether both parents were pursuing reproduction.
    const bothPursuing =
        isReproductionHighest(parentA) &&
        isReproductionHighest(parentB);

    // One pursuing parent = one baby.
    // Two pursuing parents = twins.
    const babyCount = bothPursuing ? 2 : 1;

    const generation =
        Math.max(
            parentA.physical.generation,
            parentB.physical.generation
        ) + 1;
    const babySize = (parentA.size + parentB.size) / 2;
    const babySpeed = (parentA.speed + parentB.speed) / 2;

    const centerX = (parentA.x + parentB.x) / 2;
    const centerY = (parentA.y + parentB.y) / 2;

    for (let i = 0; i < babyCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.random() * 15;

        const babyX = Math.max(
            0,
            Math.min(
                WORLD_WIDTH,
                centerX + Math.cos(angle) * distance
            )
        );

        const babyY = Math.max(
            0,
            Math.min(
                WORLD_HEIGHT,
                centerY + Math.sin(angle) * distance
            )
        );

        const baby = createHerbivore(
            babyX,
            babyY,
            generation,
            true,
            babySize,
            babySpeed,
            mutateGeneticColor(parentA.color, parentB.color)
        );

        baby.physical.parents = [parentA.name, parentB.name];
        herbivores.push(baby);
        parentA.physical.dependents.push(baby);
        parentB.physical.dependents.push(baby);
        parentA.physical.children.push(baby.name);
        parentB.physical.children.push(baby.name);
    }

    // Count all offspring, including twins.


    playHerbivoreSound("../../audio/sfx/Reproduce.wav", parentA.x, parentA.y);

    // Reset reproduction and release the pair.
    parentA.needs.reproduce = 0;
    parentB.needs.reproduce = 0;
    parentA.reproduceCooldown = HERBIVORE_REPRODUCE_COOLDOWN;
    parentB.reproduceCooldown = HERBIVORE_REPRODUCE_COOLDOWN;

    parentA.mate = null;
    parentB.mate = null;
}

// ======================
// GENERATE HERBIVORES
// ======================

function generateHerbivores(count = yourModeToggle.checked
    ? getStartingPopulation(yourHerbivoreCountInput, HERBIVORE_COUNT, 10000)
    : HERBIVORE_COUNT) {
    herbivores = [];

    for (let i = 0; i < count; i++) {
        herbivores.push(
            createHerbivore(
                Math.random() * WORLD_WIDTH,
                Math.random() * WORLD_HEIGHT
            )
        );
    }
}

// ======================
// DRAW HERBIVORES
// ======================

function drawHerbivores() {
    const left = -cameraX - 30;
    const top = -cameraY - 30;
    const right = left + canvas.width / ZOOM + 60;
    const bottom = top + canvas.height / ZOOM + 60;

    const visibleHerbivores = getSpatialItemsInBounds(
        herbivoreSpatialGrid,
        left - 50, top - 50, right + 50, bottom + 50,
        visibleHerbivoreBuffer
    );
    const showAllNames = ZOOM >= 1.25;
    ctx.font = "14px Arial";
    ctx.textAlign = "center";

    for (const herbivore of visibleHerbivores) {
        const margin = herbivore.size + 20;
        if (
            herbivore.x < left - margin ||
            herbivore.x > right + margin ||
            herbivore.y < top - margin ||
            herbivore.y > bottom + margin
        ) {
            continue;
        }

        ctx.fillStyle = geneticVariationMode
            ? colorToCSS(herbivore.color)
            : herbivore.sleeping
                ? "#555577"
                : herbivore.sex === "male"
                    ? "#9B59B6"
                    : "#D2A4E8";

        ctx.beginPath();
        ctx.arc(
            herbivore.x,
            herbivore.y,
            herbivore.size,
            0,
            Math.PI * 2
        );

        ctx.fill();

        if (showAllNames || selectedHerbivore === herbivore) {
            ctx.fillStyle = "white";
            ctx.fillText(herbivore.name, herbivore.x, herbivore.y - herbivore.size - 5);
        }
    }
}

// ======================
// UPDATE HERBIVORE MOVEMENT
// ======================

function updateHerbivores(deltaTime) {
    carnivoreSpatialGrid = buildSpatialGrid(carnivores);
    herbivoreSpatialGrid = buildSpatialGrid(herbivores);
    flowerSpatialGrid = buildSpatialGrid(flowers);

    for (let i = herbivores.length - 1; i >= 0; i--) {
        const herbivore = herbivores[i];
        decayLearningMemories(herbivore, deltaTime);

        // ======================
        // UPDATE NEEDS
        // ======================

        herbivore.physical.age += deltaTime;
        herbivore.reproduceCooldown = Math.max(
            0,
            herbivore.reproduceCooldown - deltaTime
        );
        const caretakingTarget = updateCaretaking(herbivore, herbivores);

        const isNight =
            timeOfDay >= 18 || timeOfDay < 6;

        const needRate = isNight ? 0.5 : 1;

        if (isNight) {
            herbivore.needs.sleep = Math.min(
                60,
                herbivore.needs.sleep + 2 * deltaTime
            );
        } else {
            herbivore.needs.sleep = Math.max(
                0,
                herbivore.needs.sleep - 0.8 * deltaTime
            );
        }

        const sizeFactor = getSizeEffectFactor(herbivore.size);

        if (!herbivore.sleeping) {
            herbivore.needs.hungry = Math.min(
                100,
                herbivore.needs.hungry +
                    HERBIVORE_HUNGER_RATE * sizeFactor *
                    getSpeedEffectFactor(
                        herbivore.speed,
                        HERBIVORE_MIN_SPEED,
                        HERBIVORE_MAX_SPEED
                    ) * needRate * deltaTime
            );
        }

        if (!herbivore.sleeping) {
            herbivore.needs.thirsty = Math.min(
                100,
                herbivore.needs.thirsty +
                    HERBIVORE_THIRST_RATE * needRate * deltaTime
            );
        }

        if (
            herbivore.physical.age >= HERBIVORE_MATURITY_AGE &&
            herbivore.reproduceCooldown <= 0
        ) {
            herbivore.needs.reproduce = Math.min(
                75,
                herbivore.needs.reproduce +
                    HERBIVORE_REPRODUCE_RATE * deltaTime
            );
        }

        // Detect nearby carnivores and trigger a fear response.
        let nearestCarnivore = null;
        let nearestCarnivoreDistanceSquared =
            HERBIVORE_FLEE_RADIUS * HERBIVORE_FLEE_RADIUS;

        const nearbyCarnivores = getNearbySpatialItems(
            carnivoreSpatialGrid, herbivore.x, herbivore.y, HERBIVORE_FLEE_RADIUS
        );

        for (const carnivore of nearbyCarnivores) {
            const dx = carnivore.x - herbivore.x;
            const dy = carnivore.y - herbivore.y;
            const distanceSquared = dx * dx + dy * dy;

            if (distanceSquared < nearestCarnivoreDistanceSquared) {
                nearestCarnivoreDistanceSquared = distanceSquared;
                nearestCarnivore = carnivore;
            }
        }

        const nearestCarnivoreDistance = nearestCarnivore
            ? Math.sqrt(nearestCarnivoreDistanceSquared)
            : HERBIVORE_FLEE_RADIUS;

        if (nearestCarnivore) {
            rememberPattern(herbivore, "danger", herbivore.x, herbivore.y);
        }

        // Predator fear fades while sleeping, like carnivore chase.
        // While awake, fear reflects the nearest carnivore's distance.
        if (herbivore.sleeping) {
            herbivore.needs.fleePredators = Math.max(
                0,
                herbivore.needs.fleePredators - 15 * deltaTime
            );
        } else {
            herbivore.needs.fleePredators = nearestCarnivore
                ? Math.max(
                    0,
                    Math.min(
                        100,
                        (1 - nearestCarnivoreDistance / HERBIVORE_FLEE_RADIUS) * 100
                    )
                )
                : 0;
        }

        // ======================
        // CHECK MATE
        // ======================

        if (
            herbivore.mate !== null &&
            !herbivores.includes(herbivore.mate)
        ) {
            herbivore.mate = null;
        }

        // ======================
        // DEATH
        // ======================

        if (
            herbivore.needs.hungry >= 100 ||
            herbivore.needs.thirsty >= 100 ||
            herbivore.physical.age >=
                herbivore.physical.lifespanDays * DAY_LENGTH
        ) {
            if (herbivore.needs.hungry >= 100) {
                herbivoreDeathCounts.hunger++;
            } else if (herbivore.needs.thirsty >= 100) {
                herbivoreDeathCounts.thirst++;
            } else {
                herbivoreDeathCounts.oldAge++;
            }

            if (herbivore.mate !== null) {
                herbivore.mate.mate = null;
            }

            if (selectedHerbivore === herbivore) {
                selectedHerbivore = null;
                herbivoreSidebar.classList.remove("open");
            }

            playHerbivoreSound("../../audio/sfx/Die.wav", herbivore.x, herbivore.y);
            herbivores.splice(i, 1);
            continue;
        }

        const hungry =
            herbivore.needs.hungry >= HERBIVORE_HUNGER_THRESHOLD;

        const thirsty =
            herbivore.needs.thirsty >= HERBIVORE_THIRST_THRESHOLD;

        // Forget targets that are no longer usable.
        if (!hungry) {
            herbivore.targetFlower = null;
        }

        if (!thirsty) {
            herbivore.targetPond = null;
        }

        if (
            herbivore.targetFlower &&
            (
                !flowers.includes(herbivore.targetFlower) ||
                !herbivore.targetFlower.eatable
            )
        ) {
            herbivore.targetFlower = null;
            herbivore.flowerSearchTimer = 0;
        }

        if (
            herbivore.targetPond &&
            !ponds.includes(herbivore.targetPond)
        ) {
            herbivore.targetPond = null;
            herbivore.pondSearchTimer = 0;
        }

        herbivore.flowerSearchTimer -= deltaTime;
        herbivore.pondSearchTimer -= deltaTime;
        herbivore.mateSearchTimer = Math.max(
            0,
            herbivore.mateSearchTimer - deltaTime
        );

        // Try needs from highest to lowest priority; skip unavailable targets.
        let selectedNeed = null;

        for (const need of getHerbivorePriorityOrder(herbivore)) {
            if (need === "flee") {
                if (nearestCarnivore && herbivore.needs.fleePredators > 0) {
                    selectedNeed = need; break;
                }
                continue;
            }
            if (need === "caretaking") {
                if (caretakingTarget && herbivore.caretaking > 0) {
                    selectedNeed = need; break;
                }
                continue;
            }
            if (need === "sleep") {
                if (herbivore.needs.sleep > 0) {
                    selectedNeed = need; break;
                }
                continue;
            }
            if (need === "thirst") {
                if (!herbivore.targetPond && herbivore.pondSearchTimer <= 0) {
                    herbivore.targetPond = findNearestPond(
                        herbivore.x, herbivore.y, HERBIVORE_THIRST_RADIUS, herbivore
                    );
                    herbivore.pondSearchTimer = 0.5;
                }
                if (herbivore.targetPond && getClosestPondPoint(
                    herbivore.x, herbivore.y, herbivore.targetPond
                )) {
                    selectedNeed = need; break;
                }
                continue;
            }
            if (need === "hunger") {
                if (!herbivore.targetFlower && herbivore.flowerSearchTimer <= 0) {
                    herbivore.targetFlower = findNearestEdibleFlower(herbivore);
                    herbivore.flowerSearchTimer = 0.5;
                }
                if (herbivore.targetFlower) {
                    selectedNeed = need; break;
                }
                continue;
            }
            if (need === "reproduction") {
                if (herbivore.mate === null && herbivore.mateSearchTimer <= 0) {
                    findMate(herbivore);
                    herbivore.mateSearchTimer = HERBIVORE_MATE_SEARCH_INTERVAL;
                }
                if (herbivore.mate && herbivores.includes(herbivore.mate)) {
                    selectedNeed = need; break;
                }
            }
        }

        const prioritizeFlee = selectedNeed === "flee";
        const prioritizeCaretaking = selectedNeed === "caretaking";
        const prioritizeSleep = selectedNeed === "sleep";
        const prioritizeThirst = selectedNeed === "thirst";
        const prioritizeHunger = selectedNeed === "hunger";
        const prioritizeReproduction = selectedNeed === "reproduction";

        // The more frightened a herbivore is, the faster it runs away.
        const movementSpeed = prioritizeFlee
            ? herbivore.speed * (1 + herbivore.needs.fleePredators / 100)
            : herbivore.speed;

        let targetX = null;
        let targetY = null;

        if (prioritizeCaretaking && caretakingTarget) {
            targetX = caretakingTarget.x;
            targetY = caretakingTarget.y;
        }

        // ======================
        // FLEE FROM PREDATORS
        // ======================

        if (prioritizeFlee && nearestCarnivore) {
            const dx = herbivore.x - nearestCarnivore.x;
            const dy = herbivore.y - nearestCarnivore.y;
            const distance = Math.hypot(dx, dy) || 1;

            targetX = herbivore.x + (dx / distance) * HERBIVORE_FLEE_DISTANCE;
            targetY = herbivore.y + (dy / distance) * HERBIVORE_FLEE_DISTANCE;
            herbivore.sleeping = false;
            herbivore.mate = null;

        // ======================
        // SLEEP
        // ======================

        } else if (prioritizeSleep) {
            herbivore.sleeping = true;

            herbivore.needs.sleep = Math.max(
                0,
                herbivore.needs.sleep - 1.5 * deltaTime
            );

            continue;
        }

        herbivore.sleeping = false;

        // ======================
        // FIND WATER
        // ======================

        if (prioritizeThirst) {
            if (
                herbivore.targetPond &&
                !ponds.includes(herbivore.targetPond)
            ) {
                herbivore.targetPond = null;
            }

            if (
                !herbivore.targetPond &&
                herbivore.pondSearchTimer <= 0
            ) {
                herbivore.targetPond = findNearestPond(
                    herbivore.x,
                    herbivore.y,
                    HERBIVORE_THIRST_RADIUS,
                    herbivore
                );

                herbivore.pondSearchTimer = 0.5;
            }

            if (herbivore.targetPond) {
                const pondPoint = getClosestPondPoint(
                    herbivore.x,
                    herbivore.y,
                    herbivore.targetPond
                );

                if (pondPoint) {
                    const dx = pondPoint.x - herbivore.x;
                    const dy = pondPoint.y - herbivore.y;
                    const distance = Math.hypot(dx, dy);

                    if (distance <= HERBIVORE_DRINK_DISTANCE) {
                        rememberPattern(herbivore, "water", pondPoint.x, pondPoint.y);
                        herbivore.needs.thirsty = Math.max(
                            0,
                            herbivore.needs.thirsty -
                                HERBIVORE_THIRST_REDUCTION
                        );

                        herbivore.targetPond = null;
                        herbivore.pondSearchTimer = 0.5;
                    } else {
                        targetX = pondPoint.x;
                        targetY = pondPoint.y;
                    }
                }
            }

        // ======================
        // FIND FOOD
        // ======================

        } else if (prioritizeHunger) {
            if (
                herbivore.targetFlower &&
                (
                    !flowers.includes(herbivore.targetFlower) ||
                    !herbivore.targetFlower.eatable
                )
            ) {
                herbivore.targetFlower = null;
            }

            if (!herbivore.targetFlower && herbivore.flowerSearchTimer <= 0) {
                herbivore.targetFlower = findNearestEdibleFlower(herbivore);
                herbivore.flowerSearchTimer = 0.5;
            }

            if (herbivore.targetFlower) {
                const flower = herbivore.targetFlower;

                const dx = flower.x - herbivore.x;
                const dy = flower.y - herbivore.y;
                const distance = Math.hypot(dx, dy);

                if (distance <= HERBIVORE_EAT_DISTANCE) {
                    const flowerIndex = flowers.indexOf(flower);

                    if (flowerIndex !== -1) {
                        rememberPattern(herbivore, "food", flower.x, flower.y);
                        flower.eatable = false;
                        flowers.splice(flowerIndex, 1);
                        playHerbivoreSound("../../audio/sfx/Eat.wav", herbivore.x, herbivore.y);
                    }

                    if (flower.type === "blue") {
                        herbivore.needs.thirsty = Math.max(
                            0,
                            herbivore.needs.thirsty -
                                BLUE_FLOWER_THIRST_REDUCTION
                        );

                        herbivore.needs.hungry = Math.max(
                            0,
                            herbivore.needs.hungry -
                                BLUE_FLOWER_HUNGER_REDUCTION
                        );

                    } else {
                        herbivore.needs.hungry = Math.max(
                            0,
                            herbivore.needs.hungry -
                                PINK_FLOWER_HUNGER_REDUCTION
                        );

                        herbivore.needs.thirsty = Math.max(
                            0,
                            herbivore.needs.thirsty -
                                PINK_FLOWER_THIRST_REDUCTION
                        );
                    }

                    herbivore.targetFlower = null;
                    herbivore.flowerSearchTimer = 0.5;

                } else {
                    targetX = flower.x;
                    targetY = flower.y;
                }
            }

        // ======================
        // FIND A MATE
        // ======================

        } else if (prioritizeReproduction) {
            if (
                herbivore.mate === null &&
                herbivore.mateSearchTimer <= 0
            ) {
                findMate(herbivore);
                herbivore.mateSearchTimer = HERBIVORE_MATE_SEARCH_INTERVAL;
            }

            if (herbivore.mate !== null) {
                const dx = herbivore.mate.x - herbivore.x;
                const dy = herbivore.mate.y - herbivore.y;
                const distance = Math.hypot(dx, dy);

                if (distance <= HERBIVORE_MATE_DISTANCE) {
                    reproduceHerbivores(
                        herbivore,
                        herbivore.mate
                    );
                } else {
                    targetX = herbivore.mate.x;
                    targetY = herbivore.mate.y;
                }
            }
        }

        // ======================
        // MOVEMENT
        // ======================

        if (targetX !== null && targetY !== null) {
            const dx = targetX - herbivore.x;
            const dy = targetY - herbivore.y;
            const distance = Math.hypot(dx, dy);

            if (distance > 0) {
                herbivore.direction = Math.atan2(dy, dx);

                const movement = Math.min(
                    movementSpeed * deltaTime,
                    distance
                );

                herbivore.x +=
                    Math.cos(herbivore.direction) * movement;

                herbivore.y +=
                    Math.sin(herbivore.direction) * movement;
            }

        } else {
            // Normal wandering.
            herbivore.turnTimer -= deltaTime;

            if (herbivore.turnTimer <= 0) {
                herbivore.direction +=
                    (Math.random() - 0.5) *
                    HERBIVORE_TURN_AMOUNT * 2;

                herbivore.turnTimer =
                    Math.random() * HERBIVORE_TURN_INTERVAL + 1;
            }

            herbivore.x +=
                Math.cos(herbivore.direction) *
                movementSpeed * deltaTime;

            herbivore.y +=
                Math.sin(herbivore.direction) *
                movementSpeed * deltaTime;
        }

        // ======================
        // KEEP INSIDE WORLD
        // ======================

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
}

// ======================
// DRAW WATER
// ======================

function drawPonds(time) {
    const pulse = 1 + Math.sin(time * 0.0015) * 0.025;
    const left = -cameraX - 1000, top = -cameraY - 1000;
    const right = left + canvas.width / ZOOM + 2000;
    const bottom = top + canvas.height / ZOOM + 2000;

    function tracePolygon(points, cx, cy, scale) {
        ctx.beginPath();
        for (let j = 0; j < points.length; j++) {
            const a = points[j], b = points[(j + 1) % points.length];
            const ax = cx + (a.x - cx) * scale;
            const ay = cy + (a.y - cy) * scale;
            const bx = cx + (b.x - cx) * scale;
            const by = cy + (b.y - cy) * scale;
            const mx = (ax + bx) / 2, my = (ay + by) / 2;
            if (j === 0) ctx.moveTo(mx, my);
            ctx.quadraticCurveTo(ax, ay, mx, my);
        }
        ctx.closePath();
    }

    const visiblePonds = getSpatialItemsInBounds(
        pondSpatialGrid, left, top, right, bottom, visiblePondBuffer
    );

    // A river may cross the viewport even when its bounding-box center does not.
    for (const pond of ponds) {
        if (!pond.path || !pond.brushRadius || visiblePonds.includes(pond)) continue;
        if (
            pond.x + pond.radius < left ||
            pond.x - pond.radius > right ||
            pond.y + pond.radius < top ||
            pond.y - pond.radius > bottom
        ) continue;
        visiblePonds.push(pond);
    }

    // Collect hand-painted paths by brush width. One Canvas stroke operation per
    // width paints their union, so overlapping strokes look like one water body.
    const paintedStrokeGroups = new Map();

    for (const pond of visiblePonds) {
        if (
            pond.x + pond.radius * 2 < left ||
            pond.x - pond.radius * 2 > right ||
            pond.y + pond.radius * 2 < top ||
            pond.y - pond.radius * 2 > bottom
        ) continue;

        if (pond.path && pond.brushRadius) {
            const key = pond.brushRadius;
            if (!paintedStrokeGroups.has(key)) paintedStrokeGroups.set(key, []);
            paintedStrokeGroups.get(key).push(pond.path);
            continue;
        }

        const scale = pulse;

        if (lowPolyMode) {
            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < pond.points.length; i++) {
                const point = pond.points[i];
                const px = pond.x + (point.x - pond.x) * scale;
                const py = pond.y + (point.y - pond.y) * scale;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();

            if (pond.holes && pond.holes.length) {
                for (const hole of pond.holes) {
                    if (!hole.length) continue;
                    ctx.moveTo(hole[0].x, hole[0].y);
                    for (let i = 1; i < hole.length; i++) ctx.lineTo(hole[i].x, hole[i].y);
                    ctx.closePath();
                }
            }
            ctx.clip("evenodd");

            const center = { x: pond.x, y: pond.y };
            for (let i = 0; i < pond.points.length; i++) {
                const a = pond.points[i];
                const b = pond.points[(i + 1) % pond.points.length];
                const shadeSeed = Math.sin((i + 1) * 127.1 + pond.x * 0.013 + pond.y * 0.017) * 43758.5453;
                const variation = (shadeSeed - Math.floor(shadeSeed) - 0.5) * 30;
                const red = Math.max(0, Math.min(255, Math.round(38 + variation * 0.35)));
                const green = Math.max(0, Math.min(255, Math.round(152 + variation)));
                const blue = Math.max(0, Math.min(255, Math.round(214 + variation * 0.8)));
                ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
                ctx.beginPath();
                ctx.moveTo(center.x, center.y);
                ctx.lineTo(pond.x + (a.x - pond.x) * scale, pond.y + (a.y - pond.y) * scale);
                ctx.lineTo(pond.x + (b.x - pond.x) * scale, pond.y + (b.y - pond.y) * scale);
                ctx.closePath();
                ctx.fill();
                ctx.lineJoin = "round";
                ctx.lineWidth = 2 / ZOOM;
                ctx.strokeStyle = ctx.fillStyle;
                ctx.stroke();
            }
            ctx.restore();
        } else {
            ctx.fillStyle = "rgba(38, 152, 214, 0.9)";
            tracePolygon(pond.points, pond.x, pond.y, scale);

            if (pond.holes && pond.holes.length) {
                for (const hole of pond.holes) {
                    if (!hole.length) continue;
                    ctx.moveTo(hole[0].x, hole[0].y);
                    for (let i = 1; i < hole.length; i++) ctx.lineTo(hole[i].x, hole[i].y);
                    ctx.closePath();
                }
            }
            ctx.fill("evenodd");
        }
    }

    // Draw each set as one combined shape in both visual modes. This keeps
    // closed loops hollow, and lets interior brush strokes fill them naturally.
    for (const [brushRadius, paths] of paintedStrokeGroups) {
        ctx.save();
        ctx.strokeStyle = "rgba(38, 152, 214, 0.9)";
        ctx.lineWidth = brushRadius * 2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();

        for (const path of paths) {
            if (!path || !path.length) continue;
            ctx.moveTo(path[0].x, path[0].y);
            for (let i = 1; i < path.length; i++) {
                ctx.lineTo(path[i].x, path[i].y);
            }
            if (path.length === 1) ctx.lineTo(path[0].x + 0.01, path[0].y);
        }

        ctx.stroke();
        ctx.restore();
    }

    if (waterStrokePoints && waterStrokePoints.length) {
        ctx.save();
        ctx.strokeStyle = "rgba(38, 152, 214, 0.9)";
        ctx.lineWidth = waterBrushSize;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(waterStrokePoints[0].x, waterStrokePoints[0].y);
        for (let i = 1; i < waterStrokePoints.length; i++) {
            ctx.lineTo(waterStrokePoints[i].x, waterStrokePoints[i].y);
        }
        if (waterStrokePoints.length === 1) {
            ctx.lineTo(waterStrokePoints[0].x + 0.01, waterStrokePoints[0].y);
        }
        ctx.stroke();
        ctx.restore();
    }
}

function getNightAmount() {
    const sunrise = 6;
    const sunset = 18;
    const transitionLength = 1;

    // Smoothly blend between day and night over two in-game hours.
    function smoothstep(value) {
        return value * value * (3 - 2 * value);
    }

    // Sunrise: darkness fades from full at 5 AM to none at 7 AM.
    const sunriseStart = sunrise - transitionLength;
    const sunriseEnd = sunrise + transitionLength;

    if (timeOfDay >= sunriseStart && timeOfDay < sunriseEnd) {
        const progress =
            (timeOfDay - sunriseStart) / (sunriseEnd - sunriseStart);

        return 1 - smoothstep(progress);
    }

    // Sunset: darkness fades from none at 5 PM to full at 7 PM.
    const sunsetStart = sunset - transitionLength;
    const sunsetEnd = sunset + transitionLength;

    if (timeOfDay >= sunsetStart && timeOfDay < sunsetEnd) {
        const progress =
            (timeOfDay - sunsetStart) / (sunsetEnd - sunsetStart);

        return smoothstep(progress);
    }

    return timeOfDay >= sunsetEnd || timeOfDay < sunriseStart ? 1 : 0;
}

function drawDayNightOverlay() {
    const darkness = getNightAmount();

    if (darkness <= 0) return;

    ctx.fillStyle = `rgba(10, 15, 45, ${darkness * 0.65})`;

    ctx.fillRect(
        0,
        0,
        canvas.width,
        canvas.height
    );
}

// ======================
// DRAW WORLD
// ======================

function drawLowPolyTerrain() {
    const cellWidth = WORLD_WIDTH / (elevationColumns - 1);
    const cellHeight = WORLD_HEIGHT / (elevationRows - 1);
    const left = Math.max(0, Math.floor((-cameraX) / cellWidth) - 1);
    const top = Math.max(0, Math.floor((-cameraY) / cellHeight) - 1);
    const right = Math.min(elevationColumns - 2, Math.ceil((-cameraX + canvas.width / ZOOM) / cellWidth));
    const bottom = Math.min(elevationRows - 2, Math.ceil((-cameraY + canvas.height / ZOOM) / cellHeight));

    // Stable coordinate-based randomness keeps every shared vertex aligned
    // and prevents the terrain from flickering as the camera moves.
    function hashGrid(x, y, salt = 0) {
        let value = Math.imul(x + 374761393, 668265263) ^
            Math.imul(y + 1274126177, 2246822519) ^ salt;
        value = Math.imul(value ^ (value >>> 13), 1274126177);
        return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
    }

    function getVertex(x, y) {
        const edge = x === 0 || y === 0 ||
            x === elevationColumns - 1 || y === elevationRows - 1;
        const jitterX = edge ? 0 : (hashGrid(x, y, 11) - 0.5) * cellWidth * 0.58;
        const jitterY = edge ? 0 : (hashGrid(x, y, 29) - 0.5) * cellHeight * 0.58;
        return {
            x: x * cellWidth + jitterX,
            y: y * cellHeight + jitterY,
            elevation: elevationMap[y][x]
        };
    }

    function drawTriangle(a, b, c, variation) {
        // Split each large terrain face into smaller faces. Their elevations
        // are linearly interpolated from the original triangle's vertices,
        // which softens abrupt color changes without blurring the terrain.
        const subdivisions = 2;
        const shade = (variation - 0.5) * 22;

        function interpolatePoint(i, j) {
            const weightB = i / subdivisions;
            const weightC = j / subdivisions;
            const weightA = 1 - weightB - weightC;

            return {
                x: a.x * weightA + b.x * weightB + c.x * weightC,
                y: a.y * weightA + b.y * weightB + c.y * weightC,
                elevation:
                    a.elevation * weightA +
                    b.elevation * weightB +
                    c.elevation * weightC
            };
        }

        function drawFacet(p1, p2, p3) {
            const averageElevation =
                (p1.elevation + p2.elevation + p3.elevation) / 3;
            const color = grassColor(averageElevation);
            const red = Math.max(0, Math.min(255, Math.round(color[0] + shade)));
            const green = Math.max(0, Math.min(255, Math.round(color[1] + shade)));
            const blue = Math.max(0, Math.min(255, Math.round(color[2] + shade)));

            ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.closePath();
            ctx.fill();

            // Cover sub-pixel anti-aliasing seams between adjacent facets.
            ctx.lineJoin = "round";
            ctx.lineWidth = 2 / ZOOM;
            ctx.strokeStyle = ctx.fillStyle;
            ctx.stroke();
        }

        for (let i = 0; i < subdivisions; i++) {
            for (let j = 0; j < subdivisions - i; j++) {
                const p1 = interpolatePoint(i, j);
                const p2 = interpolatePoint(i + 1, j);
                const p3 = interpolatePoint(i, j + 1);
                drawFacet(p1, p2, p3);

                if (i + j < subdivisions - 1) {
                    const p4 = interpolatePoint(i + 1, j + 1);
                    drawFacet(p2, p4, p3);
                }
            }
        }
    }

    for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
            const a = getVertex(x, y);
            const b = getVertex(x + 1, y);
            const c = getVertex(x + 1, y + 1);
            const d = getVertex(x, y + 1);
            const variationA = hashGrid(x, y, 43);
            const variationB = hashGrid(x, y, 71);

            // Randomly alternate the diagonal so the faces don't form a grid.
            if (hashGrid(x, y, 97) < 0.5) {
                drawTriangle(a, b, c, variationA);
                drawTriangle(a, c, d, variationB);
            } else {
                drawTriangle(a, b, d, variationA);
                drawTriangle(b, c, d, variationB);
            }
        }
    }
}

function drawWorld(time) {
    ctx.fillStyle = "rgb(25, 255, 85)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();

    ctx.scale(ZOOM, ZOOM);
    ctx.translate(cameraX, cameraY);

    if(lowPolyMode) drawLowPolyTerrain();
    else drawChunks();
    drawPonds(time);
    drawFlowers();
    if (typeof drawForestTrees === "function") drawForestTrees();
    drawSeeds();
    drawHerbivores();
    drawCarnivores();

    ctx.restore();

    drawDayNightOverlay();
    drawRainOverlay(time);
}

// ======================
// POPULATION TRACKING
// ======================

const populationPanel = document.getElementById("populationPanel");
const togglePopulation = document.getElementById("togglePopulation");
const populationContent = document.getElementById("populationContent");

const herbivoreCount = document.getElementById("herbivoreCount");
const flowerCount = document.getElementById("flowerCount");
const carnivoreCount = document.getElementById("carnivoreCount");

const populationCanvas = document.getElementById("populationChart");

populationCanvas.width = 280;
populationCanvas.height = 150;

const populationCtx = populationCanvas.getContext("2d");

const POPULATION_SAMPLE_INTERVAL = 0.25;
const POPULATION_HISTORY_LENGTH = 120;

let populationTimer = 0;

const populationHistory = {
    herbivores: [],
    flowers: [],
    carnivores: []
};

togglePopulation.addEventListener("click", () => {
    const isHidden = populationContent.style.display === "none";

    populationContent.style.display = isHidden ? "block" : "none";
    togglePopulation.textContent = isHidden
        ? "Population ▼"
        : "Population ▶";
});

function recordPopulation() {
    const herbivoresNow = herbivores.length;
    const flowersNow = flowers.length + seeds.length;

    const carnivoresNow =
        typeof carnivores !== "undefined" ? carnivores.length : 0;

    herbivoreCount.textContent = herbivoresNow;
    flowerCount.textContent = flowersNow;
    carnivoreCount.textContent = carnivoresNow;

    populationHistory.herbivores.push(herbivoresNow);
    populationHistory.flowers.push(flowersNow);
    populationHistory.carnivores.push(carnivoresNow);

    for (const population of Object.values(populationHistory)) {
        if (population.length > POPULATION_HISTORY_LENGTH) {
            population.shift();
        }
    }
}

function drawPopulationChart() {
    const width = populationCanvas.width;
    const height = populationCanvas.height;

    populationCtx.clearRect(0, 0, width, height);

    const populations = [
        {
            data: populationHistory.herbivores,
            color: "#A78BFA"
        },
        {
            data: populationHistory.flowers,
            color: "#F472B6"
        },
        {
            data: populationHistory.carnivores,
            color: "#F59E0B"
        }
    ];

    const allValues = populations.flatMap(p => p.data);
    const maxValue = Math.max(10, ...allValues);

    const padding = 10;
    const graphWidth = width - padding * 2;
    const graphHeight = height - padding * 2;

    // Grid lines
    populationCtx.strokeStyle = "rgba(255,255,255,0.15)";
    populationCtx.lineWidth = 1;

    for (let i = 0; i <= 4; i++) {
        const y = padding + graphHeight * i / 4;

        populationCtx.beginPath();
        populationCtx.moveTo(padding, y);
        populationCtx.lineTo(width - padding, y);
        populationCtx.stroke();
    }

    // Population lines
    for (const population of populations) {
        const data = population.data;

        if (data.length < 2) continue;

        populationCtx.beginPath();
        populationCtx.strokeStyle = population.color;
        populationCtx.lineWidth = 2;

        for (let i = 0; i < data.length; i++) {
            const x = padding + graphWidth * i /
                Math.max(1, data.length - 1);

            const y = height - padding -
                (data[i] / maxValue) * graphHeight;

            if (i === 0) {
                populationCtx.moveTo(x, y);
            } else {
                populationCtx.lineTo(x, y);
            }
        }

        populationCtx.stroke();
    }
}

function updatePopulationChart(deltaTime) {
    populationTimer += deltaTime;

    if (populationTimer >= POPULATION_SAMPLE_INTERVAL) {
        populationTimer %= POPULATION_SAMPLE_INTERVAL;
        recordPopulation();
        drawPopulationChart();
    }
}

// ======================

 // ======================
 // SANDBOX EDITOR
 // ======================
 let editorMode="off", editorDragging=null, editorPointerDown=false, terrainBrushSize=600, terrainNeedsRefresh=false, waterBrushSize=500, waterDepth=3, waterStrokePoints=null;
 let creativeModeEnabled=false;
 const editorPanel=document.getElementById("editorPanel");
 const immersiveButton=document.getElementById("toggleImmersiveMode");
 const creativeModeToggle=document.getElementById("creativeModeToggle");
 const creativeModeHelp=document.getElementById("creativeModeHelp");
 const weatherModeToggle=document.getElementById("weatherModeToggle");
 const weatherModeHelp=document.getElementById("weatherModeHelp");
 let weatherModeEnabled=false;
 weatherModeToggle.addEventListener("change",()=>{
   if(simulationStarted){
     weatherModeToggle.checked=weatherModeEnabled;
     return;
   }
   weatherModeEnabled=weatherModeToggle.checked;
 });
 const terrainButton=document.getElementById("toggleTerrainMode");
 const waterButton=document.getElementById("toggleWaterMode");
 function applyCreativeModeSettings(){
   creativeModeEnabled=creativeModeToggle.checked;
   immersiveButton.hidden=!creativeModeEnabled;
   terrainButton.hidden=!creativeModeEnabled;
   waterButton.hidden=!creativeModeEnabled;
   if(!creativeModeEnabled) setEditorMode("off");
 }
 creativeModeToggle.addEventListener("change",()=>{
   if(simulationStarted){
     creativeModeToggle.checked=creativeModeEnabled;
     return;
   }
   applyCreativeModeSettings();
 });
 applyCreativeModeSettings();
 const waterAction=document.getElementById("waterAction");
 const waterBrush=document.getElementById("waterBrush");
 const waterBrushValue=document.getElementById("waterBrushValue");
 const waterDepthInput=document.getElementById("waterDepth");
 const waterDepthValue=document.getElementById("waterDepthValue");
 const editorAction=document.getElementById("editorAction");
 const editorTarget=document.getElementById("editorTarget");
 const terrainAction=document.getElementById("terrainAction");
 const terrainBrush=document.getElementById("terrainBrush");
 const terrainBrushValue=document.getElementById("terrainBrushValue");
 const editorTitle=document.getElementById("editorTitle");
 const editorHelp=document.getElementById("editorHelp");

 function setEditorMode(mode){
   if(mode!=="off"&&!creativeModeEnabled)return;
   editorMode=mode; editorDragging=null; editorPointerDown=false;
   if(document.pointerLockElement) document.exitPointerLock();
   editorPanel.classList.toggle("open",mode!=="off");
   immersiveButton.classList.toggle("active",mode==="immersive");
   terrainButton.classList.toggle("active",mode==="terrain");
   waterButton.classList.toggle("active",mode==="water");
   document.body.classList.toggle("editor-active",mode!=="off");
   if(mode==="off") return;
   editorTitle.textContent=mode==="immersive"?"Immersive Mode":mode==="terrain"?"Terrain Mode":"Water Mode";
   document.getElementById("editorActionLabel").style.display=mode==="immersive"?"block":"none";
   document.getElementById("editorTargetLabel").style.display=mode==="immersive"?"block":"none";
   document.getElementById("terrainActionLabel").style.display=mode==="terrain"?"block":"none";
   document.getElementById("terrainBrushLabel").style.display=mode==="terrain"?"block":"none";
   document.getElementById("waterActionLabel").style.display=mode==="water"?"block":"none";
   document.getElementById("waterBrushLabel").style.display=mode==="water"?"block":"none";
   document.getElementById("waterDepthLabel").style.display=mode==="water"?"block":"none";
   editorHelp.textContent=mode==="immersive"?"Place: click. Move: drag an object. Remove: click an object.":mode==="terrain"?"Click or drag to sculpt the ground. Raise builds hills; Lower carves the land down.":"Paint ponds by clicking or dragging. Switch to Remove Water to erase ponds.";
 }
 immersiveButton.addEventListener("click",()=>setEditorMode(editorMode==="immersive"?"off":"immersive"));
 terrainButton.addEventListener("click",()=>setEditorMode(editorMode==="terrain"?"off":"terrain"));
 waterButton.addEventListener("click",()=>setEditorMode(editorMode==="water"?"off":"water"));
 document.getElementById("closeEditor").addEventListener("click",()=>setEditorMode("off"));
 editorAction.addEventListener("change",()=>editorDragging=null);
 editorTarget.addEventListener("change",()=>editorDragging=null);
 terrainBrush.addEventListener("input",()=>{terrainBrushSize=Number(terrainBrush.value);terrainBrushValue.textContent=terrainBrushSize;});
 waterBrush.addEventListener("input",()=>{waterBrushSize=Number(waterBrush.value);waterBrushValue.textContent=waterBrushSize;});
 waterDepthInput.addEventListener("input",()=>{waterDepth=Number(waterDepthInput.value);waterDepthValue.textContent=waterDepth;});

 function getEditorWorldPosition(event){
   const rect=canvas.getBoundingClientRect();
   const sx=(event.clientX-rect.left)*(canvas.width/rect.width);
   const sy=(event.clientY-rect.top)*(canvas.height/rect.height);
   return {x:Math.max(0,Math.min(WORLD_WIDTH,sx/ZOOM-cameraX)),y:Math.max(0,Math.min(WORLD_HEIGHT,sy/ZOOM-cameraY))};
 }
 function findEditorObject(x,y){
   const items=editorTarget.value==="flower"?flowers:editorTarget.value==="tree"?forestTrees:editorTarget.value==="herbivore"?herbivores:carnivores;
   let closest=null, best=Infinity;
   for(const item of items){
     const d=Math.hypot(item.x-x,item.y-y), radius=editorTarget.value==="flower"?22:editorTarget.value==="tree"?(item.crownRadius||70)*0.9:item.size+12;
     if(d<=radius&&d<best){closest=item;best=d;}
   }
   return closest;
 }
 function updateFlowerTerrainData(flower){
   const gx=Math.min(elevationColumns-1,Math.floor(flower.x/WORLD_WIDTH*(elevationColumns-1)));
   const gy=Math.min(elevationRows-1,Math.floor(flower.y/WORLD_HEIGHT*(elevationRows-1)));
   flower.elevation=elevationMap[gy][gx]; flower.type=flower.elevation>=.75?"blue":"pink";
 }
 function refreshEditorObjectGrid(target){
   if(target==="flower")flowerSpatialGrid=buildSpatialGrid(flowers);
   else if(target==="tree")rebuildForestTreeGrid();
   else if(target==="herbivore")herbivoreSpatialGrid=buildSpatialGrid(herbivores);
   else carnivoreSpatialGrid=buildSpatialGrid(carnivores);
 }
 function placeEditorObject(p){
   if(editorTarget.value==="flower"){
     if(!isInWater(p.x,p.y))flowers.push(createFlower(p.x,p.y));
   }else if(editorTarget.value==="tree"){
     if(!isInWater(p.x,p.y))forestTrees.push(createForestTree(p.x,p.y));
   }else if(editorTarget.value==="herbivore"){
     herbivores.push(createHerbivore(p.x,p.y));
   }else{
     carnivores.push(createCarnivore(p.x,p.y));
   }
   refreshEditorObjectGrid(editorTarget.value);
   updateForestClimateHUD();
 }
 function removeEditorObject(item){
   if(!item)return;
   const target=editorTarget.value;
   if(target==="flower"){
     const i=flowers.indexOf(item);
     if(i!==-1)flowers.splice(i,1);
     refreshEditorObjectGrid(target);
     return;
   }
   if(target==="tree"){
     const i=forestTrees.indexOf(item);
     if(i!==-1)forestTrees.splice(i,1);
     refreshEditorObjectGrid(target);
     updateForestClimateHUD();
     return;
   }
   const list=target==="herbivore"?herbivores:carnivores, i=list.indexOf(item);
   if(i!==-1)list.splice(i,1);
   if(item.mate&&item.mate.mate===item)item.mate.mate=null;
   item.mate=null;
   if(selectedHerbivore===item){selectedHerbivore=null;selectedCreatureType=null;herbivoreSidebar.classList.remove("open");}
   refreshEditorObjectGrid(target);
 }
 function moveEditorObject(item,p){
   const target=editorTarget.value;
   item.x=p.x;item.y=p.y;
   if(target==="flower"){
     updateFlowerTerrainData(item);
   }else if(target==="tree"){
     // Tree shade follows the tree when it is moved.
   }else{
     // Break both sides of the mate relationship when moving a creature.
     if(item.mate&&item.mate.mate===item)item.mate.mate=null;
     item.mate=null;
     if(target==="herbivore"){
       item.targetFlower=null;
       item.targetPond=null;
     }else{
       item.target=null;
       item.targetPond=null;
     }
   }
   refreshEditorObjectGrid(target);
   updateForestClimateHUD();
 }

 function lowerTerrainForNewPond(pond) {
    const falloffDistance = Math.max(30, pond.brushRadius ? pond.brushRadius * 3 : waterBrushSize * 1.5);
    const minMultiplier = 0.16 - ((pond.depth || 1) - 1) * 0.025;
    const points = pond.path && pond.brushRadius ? pond.path : pond.points;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    for (const point of points) {
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minY = Math.min(minY, point.y);
        maxY = Math.max(maxY, point.y);
    }

    const padding = falloffDistance + (pond.brushRadius || 0);
    const startX = Math.max(0, Math.floor((minX - padding) / WORLD_WIDTH * (elevationColumns - 1)));
    const endX = Math.min(elevationColumns - 1, Math.ceil((maxX + padding) / WORLD_WIDTH * (elevationColumns - 1)));
    const startY = Math.max(0, Math.floor((minY - padding) / WORLD_HEIGHT * (elevationRows - 1)));
    const endY = Math.min(elevationRows - 1, Math.ceil((maxY + padding) / WORLD_HEIGHT * (elevationRows - 1)));

    for (let y = startY; y <= endY; y++) {
        for (let x = startX; x <= endX; x++) {
            const wx = x / (elevationColumns - 1) * WORLD_WIDTH;
            const wy = y / (elevationRows - 1) * WORLD_HEIGHT;
            let edge = Infinity;
            let inside = false;

            if (pond.path && pond.brushRadius) {
                if (pond.path.length === 1) {
                    edge = Math.hypot(wx - pond.path[0].x, wy - pond.path[0].y);
                } else {
                    for (let i = 1; i < pond.path.length; i++) {
                        edge = Math.min(edge, distanceToSegment(wx, wy, pond.path[i - 1], pond.path[i]));
                    }
                }
                inside = edge <= pond.brushRadius;
                edge = Math.abs(edge - pond.brushRadius);
            } else {
                inside = isPointInsidePolygon(wx, wy, pond.points);
                for (let i = 0; i < pond.points.length; i++) {
                    edge = Math.min(edge, distanceToSegment(
                        wx, wy, pond.points[i], pond.points[(i + 1) % pond.points.length]
                    ));
                }
            }

            if (!inside && edge > falloffDistance) continue;
            const t = inside ? 0 : edge / falloffDistance;
            const smooth = t * t * (3 - 2 * t);
            elevationMap[y][x] = Math.min(
                elevationMap[y][x],
                minMultiplier + (1 - minMultiplier) * smooth
            );
        }
    }
}

function buildWaterStrokePolygon(path,radius){
   if(path.length===1)return Array.from({length:32},(_,i)=>{const a=i/32*Math.PI*2;return{x:Math.max(0,Math.min(WORLD_WIDTH,path[0].x+Math.cos(a)*radius)),y:Math.max(0,Math.min(WORLD_HEIGHT,path[0].y+Math.sin(a)*radius))};});
   const left=[],right=[];
   for(let i=0;i<path.length;i++){
     const prev=path[Math.max(0,i-1)],next=path[Math.min(path.length-1,i+1)],dx=next.x-prev.x,dy=next.y-prev.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
     left.push({x:Math.max(0,Math.min(WORLD_WIDTH,path[i].x+nx*radius)),y:Math.max(0,Math.min(WORLD_HEIGHT,path[i].y+ny*radius))});
     right.push({x:Math.max(0,Math.min(WORLD_WIDTH,path[i].x-nx*radius)),y:Math.max(0,Math.min(WORLD_HEIGHT,path[i].y-ny*radius))});
   }
   const result=[...left],steps=12,end=path[path.length-1],ea=Math.atan2(left[left.length-1].y-end.y,left[left.length-1].x-end.x);
   for(let i=1;i<steps;i++){const a=ea-i*Math.PI/steps;result.push({x:end.x+Math.cos(a)*radius,y:end.y+Math.sin(a)*radius});}
   result.push(...right.reverse());
   const first=path[0],sa=Math.atan2(result[result.length-1].y-first.y,result[result.length-1].x-first.x);
   for(let i=1;i<steps;i++){const a=sa-i*Math.PI/steps;result.push({x:first.x+Math.cos(a)*radius,y:first.y+Math.sin(a)*radius});}
   return result;
 }
 function createWaterStrokePond(path, brushRadius, depth) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const point of path) {
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minY = Math.min(minY, point.y);
        maxY = Math.max(maxY, point.y);
    }

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const boundsRadius = Math.hypot((maxX - minX) / 2, (maxY - minY) / 2);

    return {
        x: centerX,
        y: centerY,
        radius: boundsRadius + brushRadius,
        points: [],
        path,
        brushRadius,
        holes: [],
        depth,
        shape: "stroke"
    };
}

function finishWaterStroke() {
    if (!waterStrokePoints || !waterStrokePoints.length) return;

    // Every gesture stays a thick line. A closed loop is therefore a ring river;
    // extra strokes painted across its middle fill it in through normal overlap.
    const path = waterStrokePoints.map(point => ({ x: point.x, y: point.y }));
    const pond = createWaterStrokePond(path, waterBrushSize / 2, waterDepth);
    ponds.push(pond);

    for (let i = flowers.length - 1; i >= 0; i--) {
        if (isInWater(flowers[i].x, flowers[i].y)) flowers.splice(i, 1);
    }

    lowerTerrainForNewPond(pond);
    terrainNeedsRefresh = true;
    pondSpatialGrid = buildSpatialGrid(ponds);
}

function distanceToWaterPath(x, y, path) {
    if (!path || !path.length) return Infinity;
    if (path.length === 1) return Math.hypot(x - path[0].x, y - path[0].y);

    let closest = Infinity;
    for (let i = 1; i < path.length; i++) {
        closest = Math.min(closest, distanceToSegment(x, y, path[i - 1], path[i]));
    }
    return closest;
}

function splitWaterStrokeAroundEraser(targetPath, erasePath, clearance) {
    if (!targetPath.length) return [];

    const spacing = Math.max(2, Math.min(8, clearance * 0.5));
    const samples = [targetPath[0]];

    for (let i = 1; i < targetPath.length; i++) {
        const a = targetPath[i - 1];
        const b = targetPath[i];
        const distance = Math.hypot(b.x - a.x, b.y - a.y);
        const steps = Math.max(1, Math.ceil(distance / spacing));

        for (let step = 1; step <= steps; step++) {
            const t = step / steps;
            samples.push({
                x: a.x + (b.x - a.x) * t,
                y: a.y + (b.y - a.y) * t
            });
        }
    }

    const fragments = [];
    let current = [];

    function finishFragment() {
        if (current.length) fragments.push(current);
        current = [];
    }

    for (const point of samples) {
        const erased = distanceToWaterPath(point.x, point.y, erasePath) <= clearance;
        if (erased) {
            finishFragment();
        } else {
            current.push(point);
        }
    }
    finishFragment();

    return fragments;
}

function removeWaterStroke(path) {
    const eraseRadius = waterBrushSize / 2;
    const erase = buildWaterStrokePolygon(path, eraseRadius);

    for (let i = ponds.length - 1; i >= 0; i--) {
        const pond = ponds[i];

        if (pond.path && pond.brushRadius) {
            const fragments = splitWaterStrokeAroundEraser(
                pond.path, path, pond.brushRadius + eraseRadius
            );

            // Clear stale drinking targets before replacing this pond with fragments.
            for (const creature of herbivores) {
                if (creature.targetPond === pond) creature.targetPond = null;
            }
            for (const creature of carnivores) {
                if (creature.targetPond === pond) creature.targetPond = null;
            }

            if (!fragments.length) {
                ponds.splice(i, 1);
                continue;
            }

            const replacements = fragments.map(fragment => ({
                ...pond,
                ...createWaterStrokePond(fragment, pond.brushRadius, pond.depth),
                holes: pond.holes || []
            }));
            ponds.splice(i, 1, ...replacements);
            continue;
        }

        let touches = path.some(point => isPointInsidePolygon(point.x, point.y, pond.points));
        if (!touches) {
            touches = pond.points.some(point =>
                distanceToWaterPath(point.x, point.y, path) <= eraseRadius
            );
        }

        if (touches) {
            pond.holes = pond.holes || [];
            pond.holes.push(erase);
        }
    }

    pondSpatialGrid = buildSpatialGrid(ponds);
}

function applyWaterTool(position){
   if(!waterStrokePoints)waterStrokePoints=[position];
   else{
     const previous=waterStrokePoints[waterStrokePoints.length-1],distance=Math.hypot(position.x-previous.x,position.y-previous.y),spacing=Math.max(12,waterBrushSize*0.12),steps=Math.max(1,Math.ceil(distance/spacing));
     for(let i=1;i<=steps;i++)waterStrokePoints.push({x:previous.x+(position.x-previous.x)*i/steps,y:previous.y+(position.y-previous.y)*i/steps});
   }
 }

 function sculptTerrain(p){
   const sx=WORLD_WIDTH/(elevationColumns-1),sy=WORLD_HEIGHT/(elevationRows-1);
   const cx=p.x/sx,cy=p.y/sy,rx=terrainBrushSize/sx,ry=terrainBrushSize/sy;
   const minX=Math.max(0,Math.floor(cx-rx)),maxX=Math.min(elevationColumns-1,Math.ceil(cx+rx));
   const minY=Math.max(0,Math.floor(cy-ry)),maxY=Math.min(elevationRows-1,Math.ceil(cy+ry));
   const amount=terrainAction.value==="raise"?.045:-.045;
   for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
     const d=Math.hypot((x-cx)/rx,(y-cy)/ry);if(d>1)continue;
     const falloff=(1-d)*(1-d);
     elevationMap[y][x]=Math.max(0,Math.min(1,elevationMap[y][x]+amount*falloff));
   }
   terrainNeedsRefresh=true;
 }
 function finishTerrainStroke(){
   if(!terrainNeedsRefresh)return;
   generateTerrainImage();chunkCache.clear();
   for(const flower of flowers)updateFlowerTerrainData(flower);
   terrainNeedsRefresh=false;
 }
 canvas.addEventListener("pointerdown",event=>{
   if(editorMode==="off"||!simulationStarted)return;
   event.preventDefault();editorPointerDown=true;canvas.setPointerCapture(event.pointerId);
   const p=getEditorWorldPosition(event);
   if(editorMode==="water"){waterStrokePoints=null;applyWaterTool(p);return;}
   if(editorMode==="terrain"){sculptTerrain(p);return;}
   if(editorAction.value==="place"){placeEditorObject(p);return;}
   const item=findEditorObject(p.x,p.y);if(!item)return;
   if(editorAction.value==="remove")removeEditorObject(item);else editorDragging=item;
 });
 canvas.addEventListener("pointermove",event=>{
   if(editorMode==="off"||!editorPointerDown)return;
   const p=getEditorWorldPosition(event);
   if(editorMode==="water")applyWaterTool(p);
   else if(editorMode==="terrain")sculptTerrain(p);
   else if(editorAction.value==="move"&&editorDragging)moveEditorObject(editorDragging,p);
 });
 function endEditorPointer(){
    let changedWater = false;
    if(editorMode==="water"&&waterStrokePoints&&waterStrokePoints.length){
      if(waterAction.value==="add")finishWaterStroke();
      else removeWaterStroke(waterStrokePoints);
      waterStrokePoints=null;
      changedWater = true;
    }
    editorPointerDown=false;
    editorDragging=null;
    const changedTerrain = terrainNeedsRefresh;
    finishTerrainStroke();
    if(activeOnlineWorldId && isOnlineHost && (changedWater || changedTerrain)) {
      sendOnlineWorldTransfer(true, true, false);
    }
  }
 canvas.addEventListener("pointerup",endEditorPointer);
 canvas.addEventListener("pointercancel",endEditorPointer);
 window.addEventListener("blur",endEditorPointer);
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&editorMode!=="off")setEditorMode("off");});

// START SIMULATOR
// ======================

generatePonds();
generateMountains();
lowerElevationAroundPonds();
generateTerrainImage();
generateFlowers();
generateHerbivores();
generateCarnivores();

// Build the render grids immediately so the world is visible behind the main menu.
flowerSpatialGrid = buildSpatialGrid(flowers);
herbivoreSpatialGrid = buildSpatialGrid(herbivores);
carnivoreSpatialGrid = buildSpatialGrid(carnivores);

recordPopulation();
drawPopulationChart();

// ======================
// ANIMATION
// ======================

// ======================
// THREE LOCAL WORLD SAVE SLOTS
// ======================
const SAVE_DATABASE_NAME="ecosystemSimulatorSaves";
const SAVE_DATABASE_VERSION=1;
const SAVE_SLOT_COUNT=5;
const saveSlotsElement=document.getElementById("saveSlots");
const saveStatusElement=document.getElementById("saveStatus");

// ======================
// BIOPROJ WORLD FILES
// ======================
const BIOPROJ_FORMAT = "BIOPROJ";
const BIOPROJ_FORMAT_VERSION = 1;
const BIOPROJ_MAX_FILE_SIZE = 150 * 1024 * 1024;

const worldTransferControls = document.createElement("div");
worldTransferControls.className = "worldTransferControls";
worldTransferControls.innerHTML = `
 <button type="button" id="exportBioprojButton">Export World (.bioproj)</button>
 <button type="button" id="importBioprojButton">Import World (.bioproj)</button>
 <input type="file" id="importBioprojInput" accept=".bioproj,application/json" hidden>
`;
saveSlotsElement.parentElement.insertBefore(worldTransferControls, saveSlotsElement);

const exportBioprojButton = document.getElementById("exportBioprojButton");
const importBioprojButton = document.getElementById("importBioprojButton");
const importBioprojInput = document.getElementById("importBioprojInput");

// Convert live creature links into array indexes so the JSON file has no
// circular references. Matching references are rebuilt after import.
function createBioprojExportSnapshot() {
    const snapshot = createWorldSnapshot();
    const indexes = items => new Map(items.map((item, index) => [item, index]));
    const herbivoreIndexes = indexes(snapshot.herbivores);
    const carnivoreIndexes = indexes(snapshot.carnivores);
    const flowerIndexes = indexes(snapshot.flowers);
    const pondIndexes = indexes(snapshot.ponds);
    const indexOf = (lookup, item) =>
        item && lookup.has(item) ? lookup.get(item) : null;

    function prepareCreature(creature, species) {
        const speciesIndexes = species === "herbivore"
            ? herbivoreIndexes
            : carnivoreIndexes;
        const physical = creature.physical || {};
        const references = {
            mateIndex: indexOf(speciesIndexes, creature.mate),
            targetPondIndex: indexOf(pondIndexes, creature.targetPond),
            targetFlowerIndex: indexOf(flowerIndexes, creature.targetFlower),
            targetHerbivoreIndex: indexOf(herbivoreIndexes, creature.target),
            dependentIndexes: (physical.dependents || [])
                .map(child => indexOf(speciesIndexes, child))
                .filter(index => index !== null)
        };

        return {
            ...creature,
            mate: null,
            target: null,
            targetFlower: null,
            targetPond: null,
            physical: { ...physical, dependents: [] },
            bioprojReferences: references
        };
    }

    snapshot.herbivores = snapshot.herbivores.map(creature =>
        prepareCreature(creature, "herbivore")
    );
    snapshot.carnivores = snapshot.carnivores.map(creature =>
        prepareCreature(creature, "carnivore")
    );

    // Archived encyclopedia entries keep their profile data, but not stale
    // object links to active or previously living creatures.
    snapshot.encyclopediaRecords = (snapshot.encyclopediaRecords || []).map(record => {
        if (!record || !record.creature) return record;
        const creature = record.creature;
        return {
            ...record,
            creature: {
                ...creature,
                mate: null,
                target: null,
                targetFlower: null,
                targetPond: null,
                physical: {
                    ...(creature.physical || {}),
                    dependents: []
                }
            }
        };
    });

    return snapshot;
}

function restoreBioprojReferences(snapshot) {
    const resolve = (items, index) =>
        Number.isInteger(index) && index >= 0 ? (items[index] || null) : null;

    function restoreCreature(creature, species, speciesItems) {
        const references = creature.bioprojReferences;
        if (!references) return;

        creature.mate = resolve(speciesItems, references.mateIndex);
        creature.targetPond = resolve(snapshot.ponds, references.targetPondIndex);

        if (species === "herbivore") {
            creature.targetFlower = resolve(
                snapshot.flowers, references.targetFlowerIndex
            );
        } else {
            creature.target = resolve(
                snapshot.herbivores, references.targetHerbivoreIndex
            );
        }

        if (!creature.physical) creature.physical = {};
        creature.physical.dependents = (references.dependentIndexes || [])
            .map(index => resolve(speciesItems, index))
            .filter(Boolean);

        delete creature.bioprojReferences;
    }

    snapshot.herbivores.forEach(creature =>
        restoreCreature(creature, "herbivore", snapshot.herbivores)
    );
    snapshot.carnivores.forEach(creature =>
        restoreCreature(creature, "carnivore", snapshot.carnivores)
    );
}

function exportBioprojWorld() {
 try {
  const archive = {
   format: BIOPROJ_FORMAT,
   formatVersion: BIOPROJ_FORMAT_VERSION,
   application: "Biology-Proj",
   exportedAt: new Date().toISOString(),
   worldName: "Ecosystem World",
   data: createBioprojExportSnapshot()
  };
  const json = JSON.stringify(archive);
  const blob = new Blob([json], { type: "application/vnd.bioproj+json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  link.href = url;
  link.download = "ecosystem-" + stamp + ".bioproj";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  saveStatusElement.textContent = "World exported! Keep your .bioproj file somewhere safe.";
 } catch (error) {
  console.error("BIOPROJ export failed:", error);
  saveStatusElement.textContent = "Export failed: " + error.message;
 }
}

function validateBioprojArchive(archive) {
 if (!archive || typeof archive !== "object" || Array.isArray(archive)) {
  throw new Error("This file is not a valid BIOPROJ world.");
 }
 if (archive.format !== BIOPROJ_FORMAT) {
  throw new Error("This is not a .bioproj world file.");
 }
 if (archive.formatVersion !== BIOPROJ_FORMAT_VERSION) {
  throw new Error("Unsupported BIOPROJ version: " + archive.formatVersion);
 }

 const data = archive.data;
 if (!data || typeof data !== "object" || Array.isArray(data)) {
  throw new Error("The world data is missing.");
 }

 const requiredArrays = ["ponds", "flowers", "seeds", "herbivores", "carnivores", "elevation"];
 for (const key of requiredArrays) {
  if (!Array.isArray(data[key])) throw new Error("The world is missing its " + key + " data.");
 }
 for (const key of ["ponds", "flowers", "seeds", "herbivores", "carnivores"]) {
  if (data[key].length > 500000) throw new Error("The " + key + " population is too large to import safely.");
 }
 for (const key of ["ponds", "flowers", "seeds", "herbivores", "carnivores"]) {
  for (const organism of data[key]) {
   if (!organism || typeof organism !== "object" ||
       !Number.isFinite(organism.x) || !Number.isFinite(organism.y)) {
    throw new Error("The " + key + " data contains an invalid position.");
   }
  }
 }
 if (!data.elevation.length || !Array.isArray(data.elevation[0])) {
  throw new Error("The terrain data is incomplete.");
 }

 const width = Number(data.worldWidth);
 const height = Number(data.worldHeight);
 if (!Number.isFinite(width) || !Number.isFinite(height) ||
     width < 5000 || width > 80000 || height < 5000 || height > 80000) {
  throw new Error("The world dimensions are outside the supported range.");
 }

 const expectedColumns = Math.max(50, Math.round(width / 100));
 const expectedRows = Math.max(50, Math.round(height / 100));
 if (data.elevation.length !== expectedRows ||
     data.elevation.some(row => !Array.isArray(row) || row.length !== expectedColumns)) {
  throw new Error("The terrain grid does not match the saved world dimensions.");
 }
 if (expectedRows * expectedColumns > 650000) {
  throw new Error("The terrain grid is too large to import.");
 }
 for (const row of data.elevation) {
  for (const value of row) {
   if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error("The terrain contains invalid elevation values.");
   }
  }
 }

 if (!data.populationHistory ||
     !Array.isArray(data.populationHistory.herbivores) ||
     !Array.isArray(data.populationHistory.flowers) ||
     !Array.isArray(data.populationHistory.carnivores)) {
  throw new Error("The population history is incomplete.");
 }
 if (!data.selectedGeneticColor || typeof data.selectedGeneticColor !== "object") {
  throw new Error("The genetic color settings are missing.");
 }
 if (!Number.isFinite(Number(data.timeOfDay)) ||
     !Number.isFinite(Number(data.currentDay)) ||
     Number(data.currentDay) < 1) {
  throw new Error("The saved simulation time is invalid.");
 }
 if (!Number.isFinite(Number(data.cameraX)) ||
     !Number.isFinite(Number(data.cameraY)) ||
     !Number.isFinite(Number(data.zoom)) ||
     Number(data.zoom) <= 0 ||
     !Number.isFinite(Number(data.simulationSpeed)) ||
     Number(data.simulationSpeed) <= 0) {
  throw new Error("The saved camera or simulation settings are invalid.");
 }

 return data;
}

async function importBioprojWorld(file) {
 if (!file) return;
 if (file.size > BIOPROJ_MAX_FILE_SIZE) {
  throw new Error("This file is larger than the 150 MB import limit.");
 }

 const fileText = await file.text();
 let archive;
 try {
  archive = JSON.parse(fileText);
 } catch {
  throw new Error("The file contents aren't valid JSON. The .bioproj file may be damaged.");
 }

 const snapshot = validateBioprojArchive(archive);
 const worldName = typeof archive.worldName === "string" && archive.worldName.trim()
  ? archive.worldName.trim().slice(0, 60)
  : file.name;

 if (!confirm("Import " + worldName + "?\n\nThis replaces the world currently loaded in the simulator. Export your current world first if you want to keep it.")) {
  saveStatusElement.textContent = "Import cancelled.";
  return;
 }

 restoreBioprojReferences(snapshot);
 restoreWorldSnapshot(snapshot);
 saveStatusElement.textContent = "Imported " + worldName + " successfully! You can now save it in a local world slot.";
}

exportBioprojButton.addEventListener("click", exportBioprojWorld);
importBioprojButton.addEventListener("click", () => importBioprojInput.click());
importBioprojInput.addEventListener("change", async () => {
 const file = importBioprojInput.files && importBioprojInput.files[0];
 if (!file) return;
 saveStatusElement.textContent = "Checking world file…";
 try {
  await importBioprojWorld(file);
 } catch (error) {
  console.error("BIOPROJ import failed:", error);
  saveStatusElement.textContent = "Import failed: " + error.message;
 }
 importBioprojInput.value = "";
});


function openSaveDatabase(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(SAVE_DATABASE_NAME,SAVE_DATABASE_VERSION);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains("slots"))request.result.createObjectStore("slots",{keyPath:"slot"});};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
}
async function readSaveSlot(slot){
 const db=await openSaveDatabase();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("slots","readonly"),request=tx.objectStore("slots").get(slot);
  request.onsuccess=()=>resolve(request.result||null);
  request.onerror=()=>reject(request.error);
  tx.oncomplete=()=>db.close();
 });
}
async function writeSaveSlot(slot,record){
 const db=await openSaveDatabase();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("slots","readwrite");
  tx.objectStore("slots").put({...record,slot});
  tx.oncomplete=()=>{db.close();resolve();};
  tx.onerror=()=>{db.close();reject(tx.error);};
  tx.onabort=()=>{db.close();reject(tx.error);};
 });
}
async function removeSaveSlot(slot){
 const db=await openSaveDatabase();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("slots","readwrite");
  tx.objectStore("slots").delete(slot);
  tx.oncomplete=()=>{db.close();resolve();};
  tx.onerror=()=>{db.close();reject(tx.error);};
  tx.onabort=()=>{db.close();reject(tx.error);};
 });
}
function generateFreshWorld(){
 // Generate a completely new elevation map.
 for(let y=0;y<elevationRows;y++){
  elevationMap[y]=[];
  for(let x=0;x<elevationColumns;x++)elevationMap[y][x]=Math.random();
 }
 for(let pass=0;pass<10;pass++){
  const newMap=[];
  for(let y=0;y<elevationRows;y++){
   newMap[y]=[];
   for(let x=0;x<elevationColumns;x++){
    let total=0,count=0;
    for(let offsetY=-1;offsetY<=1;offsetY++){
     for(let offsetX=-1;offsetX<=1;offsetX++){
      const sampleX=x+offsetX,sampleY=y+offsetY;
      if(sampleX>=0&&sampleX<elevationColumns&&sampleY>=0&&sampleY<elevationRows){
       total+=elevationMap[sampleY][sampleX];count++;
      }
     }
    }
    newMap[y][x]=total/count;
   }
  }
  for(let y=0;y<elevationRows;y++)elevationMap[y]=newMap[y];
 }

 // Rebuild every part of the ecosystem from scratch.
 clearCreatureEncyclopedia();

 ponds=[];flowers=[];seeds=[];herbivores=[];carnivores=[];
 resetHerbivoreDeathCounts();
 pondSpatialGrid=new Map();flowerSpatialGrid=new Map();seedSpatialGrid=new Map();
 herbivoreSpatialGrid=new Map();carnivoreSpatialGrid=new Map();
 generatePonds();
 generateMountains();
 lowerElevationAroundPonds();
 generateTerrainImage();
 generateFlowers();
 generateHerbivores();
 generateCarnivores();
 flowerSpatialGrid=buildSpatialGrid(flowers);
 herbivoreSpatialGrid=buildSpatialGrid(herbivores);
 carnivoreSpatialGrid=buildSpatialGrid(carnivores);
 chunkCache.clear();

 // Reset time, population history, camera, and simulation speed.
 setSimulationSpeed(1);
 timeOfDay=8;currentDay=1;populationTimer=0;
 populationHistory.herbivores.length=0;
 populationHistory.flowers.length=0;
 populationHistory.carnivores.length=0;
 ZOOM=0.65;
 cameraX=(canvas.width/ZOOM-WORLD_WIDTH)/2;
 cameraY=(canvas.height/ZOOM-WORLD_HEIGHT)/2;
 clampCamera();
 zoomSlider.value=ZOOM;
 zoomValue.textContent=ZOOM.toFixed(2)+"×";
 recordPopulation();
 drawPopulationChart();
 updateTime(0);

 // Return to a fresh, not-yet-started simulation.
 selectedHerbivore=null;selectedCreatureType=null;
 herbivoreSidebar.classList.remove("open");
 simulationStarted=false;simulationPaused=false;
 document.body.classList.remove("simulation-running");
 geneticVariationToggle.disabled=false;
 document.getElementById("geneticVariationHelp").textContent=
  "Offspring inherit colors with small mutations. Animals prefer food with similar colors. This can only be changed before starting.";
 creativeModeToggle.disabled=false;
 creativeModeHelp.textContent=
  "Unlock Immersive Mode, Terrain Mode, and Water Mode. This can only be changed before starting.";
 weatherModeToggle.disabled=false;
 weatherModeHelp.textContent="Enable occasional rain and plant thirst. Plants get water from nearby ponds or rainfall. This can only be changed before starting.";
 isRaining=false;rainRemaining=0;weatherTimer=weatherModeEnabled?70+Math.random()*70:0;
 weatherDisplay.textContent=weatherModeEnabled?"Clear":"Off";
 yourModeToggle.disabled=false;
 yourModeHelp.textContent="Choose the starting populations for your world. This can only be changed before starting.";
 updateYourModeInputs();
 geneticVariationToggle.checked=geneticVariationMode;
 geneticWheelSection.style.display=geneticVariationMode?"block":"none";
 geneticLivePanel.style.display="none";
 applyCreativeModeSettings();
 setEditorMode("off");
 settingsPanel.classList.remove("open");
 mainMenu.style.display="flex";
 startSimulationButton.textContent="Start Simulation";
}

function createWorldSnapshot(){
 return structuredClone({

  worldWidth: WORLD_WIDTH,
   worldHeight: WORLD_HEIGHT,
   lowPolyMode,
  ponds,flowers,seeds,herbivores,carnivores,elevation:elevationMap,
  timeOfDay,currentDay,geneticVariationMode,selectedGeneticColor,
  creativeModeEnabled,cameraX,cameraY,zoom:ZOOM,populationHistory,populationTimer,
  encyclopediaRecords:[...encyclopediaRecords.values()].filter(record=>record.status!=="Alive"),
  nextEncyclopediaId,simulationSpeed,
  herbivoreDeathCounts,
  weatherModeEnabled,isRaining,rainRemaining,weatherTimer
 });
}
function restoreWorldSnapshot(snapshot){
 stopTitleMusic();
 WORLD_WIDTH=snapshot.worldWidth||40000;
  WORLD_HEIGHT=snapshot.worldHeight||22500;
  lowPolyMode=Boolean(snapshot.lowPolyMode);
  lowPolyToggle.checked=lowPolyMode;
 worldColumns=WORLD_WIDTH/CHUNK_SIZE;
 worldRows=Math.ceil(WORLD_HEIGHT/CHUNK_SIZE);
 elevationColumns=snapshot.elevation[0]?.length||Math.max(50,Math.round(WORLD_WIDTH/100));
 elevationRows=snapshot.elevation.length||Math.max(50,Math.round(WORLD_HEIGHT/100));
 yourWorldWidthInput.value=WORLD_WIDTH;
 yourWorldHeightInput.value=WORLD_HEIGHT;

 ponds=snapshot.ponds;flowers=snapshot.flowers;seeds=snapshot.seeds;
 herbivores=snapshot.herbivores;carnivores=snapshot.carnivores;
 herbivoreDeathCounts = {
  hunger: Number(snapshot.herbivoreDeathCounts?.hunger) || 0,
  thirst: Number(snapshot.herbivoreDeathCounts?.thirst) || 0,
  oldAge: Number(snapshot.herbivoreDeathCounts?.oldAge) || 0,
  predation: Number(snapshot.herbivoreDeathCounts?.predation) || 0
 };
 clearCreatureEncyclopedia();
 for(const record of snapshot.encyclopediaRecords||[])encyclopediaRecords.set(record.id,record);
 nextEncyclopediaId=snapshot.nextEncyclopediaId||1;
 setSimulationSpeed(snapshot.simulationSpeed||1);
 weatherModeEnabled=Boolean(snapshot.weatherModeEnabled);
 weatherModeToggle.checked=weatherModeEnabled;
 isRaining=Boolean(snapshot.isRaining)&&weatherModeEnabled;
 rainRemaining=snapshot.rainRemaining||0;
 weatherTimer=snapshot.weatherTimer??(70+Math.random()*70);
 weatherDisplay.textContent=!weatherModeEnabled?"Off":isRaining?"Raining":"Clear";
 syncCreatureEncyclopedia();
 elevationMap.splice(0,elevationMap.length,...snapshot.elevation.map(row=>row.slice()));
 timeOfDay=snapshot.timeOfDay;currentDay=snapshot.currentDay;
 geneticVariationMode=snapshot.geneticVariationMode;
 selectedGeneticColor={...snapshot.selectedGeneticColor};
 cameraX=snapshot.cameraX;cameraY=snapshot.cameraY;ZOOM=snapshot.zoom;
 populationHistory.herbivores=[...snapshot.populationHistory.herbivores];
 populationHistory.flowers=[...snapshot.populationHistory.flowers];
 populationHistory.carnivores=[...snapshot.populationHistory.carnivores];
 populationTimer=snapshot.populationTimer;
 geneticVariationToggle.checked=geneticVariationMode;
 geneticWheelSection.style.display=geneticVariationMode?"block":"none";
 creativeModeToggle.checked=snapshot.creativeModeEnabled;
 creativeModeEnabled=false;applyCreativeModeSettings();
 pondSpatialGrid=buildSpatialGrid(ponds);
 flowerSpatialGrid=buildSpatialGrid(flowers);
 seedSpatialGrid=buildSpatialGrid(seeds);
 herbivoreSpatialGrid=buildSpatialGrid(herbivores);
 carnivoreSpatialGrid=buildSpatialGrid(carnivores);
 generateTerrainImage();chunkCache.clear();
 zoomSlider.value=ZOOM;zoomValue.textContent=ZOOM.toFixed(2)+"×";clampCamera();
 selectedHerbivore=null;selectedCreatureType=null;herbivoreSidebar.classList.remove("open");
 recordPopulation();drawPopulationChart();updateTime(0);
 simulationStarted=true;simulationPaused=false;
 document.body.classList.add("simulation-running");
 geneticLivePanel.style.display=geneticVariationMode?"block":"none";
 if(geneticVariationMode)drawGeneticColorWheel(geneticLiveColorWheel,false);
 geneticVariationToggle.disabled=true;
 document.getElementById("geneticVariationHelp").textContent="Locked for this simulation. Restart the page to choose a different setting.";
 creativeModeToggle.disabled=true;
 creativeModeHelp.textContent="Locked for this simulation. Restart the page to choose a different setting.";
 weatherModeToggle.disabled=true;
 weatherModeHelp.textContent="Locked for this simulation. Restart the page to choose a different setting.";
 yourModeToggle.checked=false;
 yourModeToggle.disabled=true;
 yourFlowerCountInput.disabled=true;
 yourHerbivoreCountInput.disabled=true;
 yourCarnivoreCountInput.disabled=true;
 yourModeHelp.textContent="Locked for this simulation. Restart the page to choose a different setting.";
 setEditorMode("off");mainMenu.style.display="none";
 startSimulationButton.textContent="Resume Simulation";
}
async function refreshSaveSlots(){
 saveSlotsElement.innerHTML="";
 for(let slot=1;slot<=SAVE_SLOT_COUNT;slot++){
  const record=await readSaveSlot(slot),card=document.createElement("div");
  card.className="saveSlot";
  const title=document.createElement("strong");
  title.textContent=record?(record.name||"Save "+slot):"Save "+slot;
  card.appendChild(title);
  const details=document.createElement("small");
  details.textContent=record?"Saved "+new Date(record.savedAt).toLocaleString():"Empty slot";card.appendChild(details);
  if(record){
   const load=document.createElement("button");load.textContent="Load";
   load.addEventListener("click",async()=>{
    try{const latest=await readSaveSlot(slot);if(!latest)return;restoreWorldSnapshot(latest.data);saveStatusElement.textContent="Loaded "+(latest.name||"Save "+slot)+".";}
    catch(error){saveStatusElement.textContent="Couldn't load: "+error.message;}
   });card.appendChild(load);
   const save=document.createElement("button");save.textContent="Save";
   save.addEventListener("click",async()=>{
    try{await writeSaveSlot(slot,{...record,savedAt:Date.now(),data:createWorldSnapshot()});saveStatusElement.textContent="Updated "+(record.name||"Save "+slot)+"!";await refreshSaveSlots();}
    catch(error){saveStatusElement.textContent="Couldn't save: "+error.message;}
   });card.appendChild(save);
   const rename=document.createElement("button");rename.textContent="Rename";
   rename.addEventListener("click",async()=>{
    const newName=prompt("Enter a name for this world:",record.name||"Save "+slot);
    if(newName===null)return;
    const trimmedName=newName.trim().slice(0,30);
    if(!trimmedName){saveStatusElement.textContent="Please enter a name.";return;}
    try{await writeSaveSlot(slot,{...record,name:trimmedName});saveStatusElement.textContent="Renamed world to "+trimmedName+".";await refreshSaveSlots();}
    catch(error){saveStatusElement.textContent="Couldn't rename: "+error.message;}
   });card.appendChild(rename);
   const del=document.createElement("button");del.className="deleteSave";del.textContent="Delete";
   del.addEventListener("click",async()=>{
    if(!confirm("Delete "+(record.name||"Save "+slot)+"? This cannot be undone."))return;
    try{await removeSaveSlot(slot);saveStatusElement.textContent="Deleted "+(record.name||"Save "+slot)+".";await refreshSaveSlots();}
    catch(error){saveStatusElement.textContent="Couldn't delete: "+error.message;}
   });card.appendChild(del);
  }else{
   const create=document.createElement("button");create.textContent="Create New";
   create.addEventListener("click",async()=>{
    const enteredName=prompt("Name your new world:","My World");
    if(enteredName===null)return;
    const name=enteredName.trim().slice(0,30);
    if(!name){saveStatusElement.textContent="Please enter a name.";return;}
    try{
     generateFreshWorld();
     await writeSaveSlot(slot,{name,savedAt:Date.now(),data:createWorldSnapshot()});
     saveStatusElement.textContent="Created "+name+"!";
     await refreshSaveSlots();
    }
    catch(error){saveStatusElement.textContent="Couldn't create: "+error.message;}
   });card.appendChild(create);
  }
  saveSlotsElement.appendChild(card);
 }
}
refreshSaveSlots().catch(error=>{saveStatusElement.textContent="Save slots unavailable: "+error.message;});

let lastFrameTime = 0;


function animate(time) {
    startTitleMusic();
requestAnimationFrame(animate);

    try {
        const deltaTime = lastFrameTime === 0
            ? 0
            : (time - lastFrameTime) / 1000;

        lastFrameTime = time;

        // Camera following still works while the simulation is paused.
        followSelectedCreature(deltaTime);

        // Keep the world visible behind the main menu without advancing the simulation.
        if (!simulationStarted || simulationPaused) {
            drawWorld(time);
            return;
        }

        const simulationDeltaTime = deltaTime * simulationSpeed;

        if (!activeOnlineWorldId || isOnlineHost) {
            updateWeather(simulationDeltaTime);
            updateFlowers(simulationDeltaTime);
            updateSeeds(simulationDeltaTime);
            updateHerbivores(simulationDeltaTime);
            updateCarnivores(simulationDeltaTime);
            if (time - lastEncyclopediaSync >= 1000) {
                const encyclopediaChanged = syncCreatureEncyclopedia();
                if (encyclopediaChanged && encyclopedia.classList.contains("open")) renderCreatureEncyclopedia();
                lastEncyclopediaSync = time;
            }
            updateHerbivoreSidebar();

            if (activeOnlineWorldId && time - lastOnlineSnapshotTime >= 1000) {
                lastOnlineSnapshotTime = time;
                sendOnlineCreatureSnapshot();
            }
            if (activeOnlineWorldId && time - lastOnlinePlantSnapshotTime >= 3000) {
                lastOnlinePlantSnapshotTime = time;
                sendOnlineWorldTransfer(false, false, true);
            }
            updateTime(simulationDeltaTime);
        } else {
            updateHerbivoreSidebar();
        }

        drawWorld(time);
        updatePopulationChart(simulationDeltaTime);
        if (geneticVariationMode && time - lastGeneticWheelDraw >= 500) {
            drawGeneticColorWheel(geneticLiveColorWheel, false);
            lastGeneticWheelDraw = time;
        }

    } catch (error) {
        alert("SIMULATOR ERROR: " + error.message);
        console.error(error);
    }
}

requestAnimationFrame(animate);
