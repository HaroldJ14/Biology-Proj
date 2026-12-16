/*
 * BIOLOGY-PROJ FIELD STATION
 * An add-on layer for research, observations, trends, achievements and exports.
 * It intentionally reads the simulator's existing state without changing its
 * creature behavior, world generation, online sync, or save format.
 */
(() => {
    "use strict";

    const $ = id => document.getElementById(id);
    const panel = $("fieldStation");
    const launcher = $("fieldStationButton");
    if (!panel || !launcher) return;

    const STORAGE = {
        notes: "bioproj-field-notes-v1",
        samples: "bioproj-field-samples-v1",
        achievements: "bioproj-field-achievements-v1"
    };

    function loadArray(key) {
        try {
            const value = JSON.parse(localStorage.getItem(key) || "[]");
            return Array.isArray(value) ? value : [];
        } catch (_) {
            return [];
        }
    }

    function saveArray(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            console.warn("Field Station could not save local research data:", error);
        }
    }

    let notes = loadArray(STORAGE.notes);
    let samples = loadArray(STORAGE.samples);
    let unlocked = new Set(loadArray(STORAGE.achievements));
    let events = [];
    let trendHistory = [];
    let previousCounts = null;
    let previousDay = null;
    let previousWeather = null;
    let lastTrendSample = 0;
    let activePage = "overview";

    const achievementInfo = [
        { id: "first-life", icon: "🌱", name: "Life Finds a Way", description: "Start a living ecosystem." },
        { id: "blooming", icon: "🌸", name: "A Blooming World", description: "Have at least 100 flowers." },
        { id: "herd", icon: "🐾", name: "Growing Community", description: "Have at least 100 herbivores." },
        { id: "predators", icon: "🦊", name: "The Food Web", description: "Have at least 10 carnivores." },
        { id: "generation", icon: "🧬", name: "Next Generation", description: "See a creature from generation 2 or later." },
        { id: "day-ten", icon: "🌞", name: "Long-Term Study", description: "Reach day 10 in your ecosystem." },
        { id: "rain", icon: "🌧️", name: "Rain Watcher", description: "Observe a rain event with Weather Mode." },
        { id: "architect", icon: "🛠️", name: "World Builder", description: "Enable Creative Mode." },
        { id: "genetics", icon: "🎨", name: "Colorful Genetics", description: "Enable Genetic Variation Mode." },
        { id: "researcher", icon: "📋", name: "Field Researcher", description: "Collect 5 research samples." }
    ];

    function safeRead(read, fallback) {
        try {
            const value = read();
            return value === undefined || value === null ? fallback : value;
        } catch (_) {
            return fallback;
        }
    }

    function getWorld() {
        return {
            flowers: safeRead(() => flowers, []),
            seeds: safeRead(() => seeds, []),
            ponds: safeRead(() => ponds, []),
            trees: safeRead(() => forestTrees, []),
            temperature: safeRead(() => getForestAmbientTemperature(), null),
            herbivores: safeRead(() => herbivores, []),
            carnivores: safeRead(() => carnivores, []),
            day: safeRead(() => currentDay, 1),
            time: safeRead(() => timeOfDay, 8),
            raining: safeRead(() => isRaining, false),
            weatherEnabled: safeRead(() => weatherModeEnabled, false),
            started: safeRead(() => simulationStarted, false),
            paused: safeRead(() => simulationPaused, false),
            speed: safeRead(() => simulationSpeed, 1),
            creative: safeRead(() => creativeModeEnabled, false),
            genetics: safeRead(() => geneticVariationMode, false),
            lowPoly: safeRead(() => lowPolyMode, false),
            deaths: safeRead(() => herbivoreDeathCounts, { hunger: 0, thirst: 0, oldAge: 0, predation: 0 })
        };
    }

    function average(values) {
        const clean = values.filter(value => Number.isFinite(value));
        if (!clean.length) return null;
        return clean.reduce((sum, value) => sum + value, 0) / clean.length;
    }

    function percent(value) {
        return value === null ? "—" : Math.round(value) + "%";
    }

    function clockLabel(hours) {
        const safeHours = Number(hours) || 0;
        const hour24 = Math.floor(safeHours) % 24;
        const minutes = Math.floor((safeHours - Math.floor(safeHours)) * 60);
        const suffix = hour24 >= 12 ? "PM" : "AM";
        const hour12 = hour24 % 12 || 12;
        return hour12 + ":" + String(minutes).padStart(2, "0") + " " + suffix;
    }

    function setText(id, value) {
        const element = $(id);
        if (element) element.textContent = String(value);
    }

    function makeEvent(message, icon) {
        events.unshift({
            id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
            message: message,
            icon: icon || "•",
            time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
            day: safeRead(() => currentDay, 1)
        });
        events = events.slice(0, 35);
        renderEvents();
    }

    function renderEvents() {
        const list = $("fieldEventList");
        if (!list) return;
        list.replaceChildren();
        if (!events.length) {
            const empty = document.createElement("li");
            empty.className = "field-empty";
            empty.textContent = "Your ecosystem events will appear here.";
            list.appendChild(empty);
            return;
        }
        events.slice(0, 8).forEach(event => {
            const item = document.createElement("li");
            const icon = document.createElement("span");
            icon.className = "field-event-icon";
            icon.textContent = event.icon;
            const body = document.createElement("span");
            body.className = "field-event-body";
            const message = document.createElement("strong");
            message.textContent = event.message;
            const meta = document.createElement("small");
            meta.textContent = "Day " + event.day + " · " + event.time;
            body.append(message, meta);
            item.append(icon, body);
            list.appendChild(item);
        });
    }

    function renderAchievements() {
        const container = $("fieldAchievements");
        if (!container) return;
        container.replaceChildren();
        const earned = achievementInfo.filter(item => unlocked.has(item.id));
        setText("fieldAchievementCount", earned.length + " / " + achievementInfo.length);
        achievementInfo.forEach(item => {
            const card = document.createElement("div");
            card.className = "field-achievement" + (unlocked.has(item.id) ? " earned" : " locked");
            const icon = document.createElement("span");
            icon.className = "field-achievement-icon";
            icon.textContent = unlocked.has(item.id) ? item.icon : "🔒";
            const content = document.createElement("span");
            const name = document.createElement("strong");
            name.textContent = item.name;
            const description = document.createElement("small");
            description.textContent = item.description;
            content.append(name, description);
            card.append(icon, content);
            container.appendChild(card);
        });
    }

    function unlock(id, message) {
        if (unlocked.has(id)) return;
        unlocked.add(id);
        saveArray(STORAGE.achievements, Array.from(unlocked));
        const item = achievementInfo.find(entry => entry.id === id);
        makeEvent("Achievement unlocked: " + (item ? item.name : id), "🏆");
        if (message) makeEvent(message, "✨");
        renderAchievements();
    }

    function getAverageNeed(creatures, getter) {
        return average(creatures.map(creature => Number(getter(creature))).filter(Number.isFinite));
    }

    function currentMetrics() {
        const world = getWorld();
        const herbivoreHunger = getAverageNeed(world.herbivores, creature => creature.needs && creature.needs.hungry);
        const herbivoreThirst = getAverageNeed(world.herbivores, creature => creature.needs && creature.needs.thirsty);
        const carnivoreHunger = getAverageNeed(world.carnivores, creature => creature.hunger);
        const carnivoreThirst = getAverageNeed(world.carnivores, creature => creature.thirst);
        const flowerThirst = getAverageNeed(world.flowers, flower => flower.thirst);
        const generations = world.herbivores.concat(world.carnivores)
            .map(creature => Number(creature.physical && creature.physical.generation) || 1);
        const stages = {};
        world.flowers.forEach(flower => {
            const stage = String(flower.phase || "unknown");
            stages[stage] = (stages[stage] || 0) + 1;
        });
        return {
            world: world,
            herbivoreHunger: herbivoreHunger,
            herbivoreThirst: herbivoreThirst,
            carnivoreHunger: carnivoreHunger,
            carnivoreThirst: carnivoreThirst,
            flowerThirst: flowerThirst,
            maxGeneration: generations.length ? Math.max.apply(null, generations) : 0,
            flowerStages: stages
        };
    }

    function countVisible(items) {
        const canvas = $("world");
        if (!canvas) return items.length;
        const zoom = Math.max(0.05, Number(safeRead(() => ZOOM, 0.65)) || 0.65);
        const left = -Number(safeRead(() => cameraX, 0));
        const top = -Number(safeRead(() => cameraY, 0));
        const right = canvas.width / zoom - Number(safeRead(() => cameraX, 0));
        const bottom = canvas.height / zoom - Number(safeRead(() => cameraY, 0));
        let count = 0;
        for (const item of items) {
            if (item && item.x >= left && item.x <= right && item.y >= top && item.y <= bottom) count++;
        }
        return count;
    }

    function updateOverview() {
        const metrics = currentMetrics();
        const world = metrics.world;
        const totalLiving = world.herbivores.length + world.carnivores.length;
        const visibleHerbivores = countVisible(world.herbivores);
        const visibleCarnivores = countVisible(world.carnivores);
        const visibleFlowers = countVisible(world.flowers);
        const flowerStages = Object.entries(metrics.flowerStages)
            .map(entry => entry[0] + ": " + entry[1])
            .join(" · ") || "No flowers";

        setText("fieldStatus", !world.started ? "Not started" : world.paused ? "Paused" : "Running");
        setText("fieldDayTime", "Day " + world.day + " · " + clockLabel(world.time));
        setText("fieldWeather", !world.weatherEnabled ? "Weather mode off" : world.raining ? "Rain" : "Clear");
        setText("fieldTemperature", world.temperature === null ? "Temperature unavailable" : (typeof window.formatForestTemperature === "function" ? window.formatForestTemperature(world.temperature) : world.temperature.toFixed(1) + "°C") + " ambient");
        setText("fieldHerbivores", world.herbivores.length.toLocaleString());
        setText("fieldCarnivores", world.carnivores.length.toLocaleString());
        setText("fieldFlowers", world.flowers.length.toLocaleString());
        setText("fieldSeeds", world.seeds.length.toLocaleString());
        setText("fieldPonds", world.ponds.length.toLocaleString());
        setText("fieldTrees", world.trees.length.toLocaleString());
        setText("fieldLivingTotal", totalLiving.toLocaleString());
        setText("fieldVisible", visibleHerbivores + " herbivores · " + visibleCarnivores + " carnivores · " + visibleFlowers + " flowers");
        setText("fieldHerbivoreNeeds", "Hunger " + percent(metrics.herbivoreHunger) + " · thirst " + percent(metrics.herbivoreThirst));
        setText("fieldCarnivoreNeeds", "Hunger " + percent(metrics.carnivoreHunger) + " · thirst " + percent(metrics.carnivoreThirst));
        setText("fieldFlowerHealth", "Average thirst: " + percent(metrics.flowerThirst));
        setText("fieldFlowerStages", flowerStages);
        setText("fieldGeneration", metrics.maxGeneration ? "Generation " + metrics.maxGeneration : "No animal records");
        setText("fieldDeaths", "Hunger " + (world.deaths.hunger || 0) + " · thirst " + (world.deaths.thirst || 0) + " · old age " + (world.deaths.oldAge || 0) + " · predation " + (world.deaths.predation || 0));
        setText("fieldSpeed", world.speed + "×");
        setText("fieldMode", (world.creative ? "Creative" : "Natural") + (world.genetics ? " · Genetics" : "") + (world.lowPoly ? " · Low poly" : ""));
        const pauseButton = $("fieldPauseButton");
        if (pauseButton) pauseButton.textContent = world.paused ? "▶ Resume simulation" : "Ⅱ Pause simulation";
        const encyclopediaButton = $("fieldOpenEncyclopedia");
        if (encyclopediaButton) encyclopediaButton.disabled = !world.started;

        if (!world.started) {
            setText("fieldWelcome", "Start a simulation to begin collecting live ecosystem data.");
        } else {
            setText("fieldWelcome", "The field station is observing your active world. Research notes and samples are saved on this device.");
        }
    }

    function renderNotes() {
        const list = $("fieldNotesList");
        if (!list) return;
        list.replaceChildren();
        setText("fieldNoteCount", notes.length + " saved");
        setText("fieldNoteCountTools", notes.length);
        if (!notes.length) {
            const empty = document.createElement("p");
            empty.className = "field-empty";
            empty.textContent = "No notes yet. Record your first observation above!";
            list.appendChild(empty);
            return;
        }
        notes.slice().reverse().forEach(note => {
            const card = document.createElement("article");
            card.className = "field-note-card";
            const header = document.createElement("div");
            header.className = "field-note-header";
            const meta = document.createElement("small");
            meta.textContent = note.date || "Saved observation";
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "field-delete-note";
            remove.textContent = "Delete";
            remove.setAttribute("aria-label", "Delete observation");
            remove.addEventListener("click", () => {
                notes = notes.filter(item => item.id !== note.id);
                saveArray(STORAGE.notes, notes);
                renderNotes();
            });
            header.append(meta, remove);
            const content = document.createElement("p");
            content.textContent = note.text;
            card.append(header, content);
            list.appendChild(card);
        });
    }

    function addNote(text) {
        const value = String(text || "").trim().slice(0, 1200);
        if (!value) return false;
        const world = getWorld();
        notes.push({
            id: Date.now() + "-" + Math.random().toString(36).slice(2, 8),
            date: new Date().toLocaleString() + (world.started ? " · Day " + world.day : ""),
            text: value
        });
        notes = notes.slice(-100);
        saveArray(STORAGE.notes, notes);
        renderNotes();
        makeEvent("A field note was recorded.", "📝");
        return true;
    }

    function takeSample() {
        const metrics = currentMetrics();
        const world = metrics.world;
        const sample = {
            id: Date.now(),
            recordedAt: new Date().toISOString(),
            day: world.day,
            ecosystemTime: clockLabel(world.time),
            herbivores: world.herbivores.length,
            carnivores: world.carnivores.length,
            flowers: world.flowers.length,
            seeds: world.seeds.length,
            ponds: world.ponds.length,
            averageHerbivoreHunger: metrics.herbivoreHunger,
            averageHerbivoreThirst: metrics.herbivoreThirst,
            averageCarnivoreHunger: metrics.carnivoreHunger,
            averageCarnivoreThirst: metrics.carnivoreThirst,
            averageFlowerThirst: metrics.flowerThirst,
            raining: world.raining
        };
        samples.push(sample);
        samples = samples.slice(-250);
        saveArray(STORAGE.samples, samples);
        setText("fieldSampleCount", samples.length + " collected");
    setText("fieldSampleCountTools", samples.length);
    setText("fieldNoteCountTools", notes.length);
        setText("fieldSampleCountTools", samples.length);
        makeEvent("Research sample #" + samples.length + " collected.", "🧪");
        addNote("Research sample #" + samples.length + " — Day " + sample.day + ", " + sample.ecosystemTime + ". Populations: " + sample.herbivores + " herbivores, " + sample.carnivores + " carnivores, " + sample.flowers + " flowers, " + sample.seeds + " seeds.");
        checkAchievements(metrics);
    }

    function checkAchievements(metrics) {
        const world = metrics.world;
        const total = world.herbivores.length + world.carnivores.length;
        if (world.started && total > 0) unlock("first-life");
        if (world.flowers.length >= 100) unlock("blooming");
        if (world.herbivores.length >= 100) unlock("herd");
        if (world.carnivores.length >= 10) unlock("predators");
        if (metrics.maxGeneration >= 2) unlock("generation");
        if (Number(world.day) >= 10) unlock("day-ten");
        if (world.weatherEnabled && world.raining) unlock("rain");
        if (world.creative) unlock("architect");
        if (world.genetics) unlock("genetics");
        if (samples.length >= 5) unlock("researcher");
    }

    function pollWorld() {
        const metrics = currentMetrics();
        const world = metrics.world;
        const counts = {
            herbivores: world.herbivores.length,
            carnivores: world.carnivores.length,
            flowers: world.flowers.length,
            seeds: world.seeds.length
        };

        if (previousCounts) {
            Object.keys(counts).forEach(key => {
                const difference = counts[key] - previousCounts[key];
                if (difference !== 0) {
                    const label = key.charAt(0).toUpperCase() + key.slice(1);
                    makeEvent(label + " population " + (difference > 0 ? "increased" : "decreased") + " by " + Math.abs(difference) + ".", difference > 0 ? "📈" : "📉");
                }
            });
        } else {
            makeEvent("Field Station connected to the current ecosystem.", "🔭");
        }

        if (previousDay !== null && world.day !== previousDay) {
            makeEvent("A new ecosystem day began: day " + world.day + ".", "🌅");
        }
        if (previousWeather !== null && world.weatherEnabled && world.raining !== previousWeather) {
            makeEvent(world.raining ? "Rain started falling." : "The rain stopped.", world.raining ? "🌧️" : "☀️");
        }

        previousCounts = counts;
        previousDay = world.day;
        previousWeather = world.raining;

        const now = Date.now();
        if (now - lastTrendSample >= 3000 && world.started) {
            lastTrendSample = now;
            trendHistory.push({
                time: now,
                herbivores: counts.herbivores,
                carnivores: counts.carnivores,
                flowers: counts.flowers
            });
            trendHistory = trendHistory.slice(-80);
            if (activePage === "trends") drawTrends();
        }

        updateOverview();
        checkAchievements(metrics);
    }

    function drawTrends() {
        const canvas = $("fieldTrendChart");
        if (!canvas) return;
        const width = Math.max(300, canvas.clientWidth || 340);
        const height = 205;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        canvas.style.height = height + "px";
        const context = canvas.getContext("2d");
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);
        context.fillStyle = "#0e1b1a";
        context.fillRect(0, 0, width, height);

        context.strokeStyle = "rgba(255,255,255,.10)";
        context.lineWidth = 1;
        for (let i = 1; i <= 4; i++) {
            const y = 12 + (height - 34) * i / 5;
            context.beginPath();
            context.moveTo(32, y);
            context.lineTo(width - 10, y);
            context.stroke();
        }

        if (trendHistory.length < 2) {
            context.fillStyle = "#c8d8d1";
            context.font = "13px sans-serif";
            context.textAlign = "center";
            context.fillText("Trend data will appear after the simulation runs.", width / 2, height / 2);
            return;
        }

        const series = [
            { key: "herbivores", color: "#b58be5" },
            { key: "carnivores", color: "#ef7777" },
            { key: "flowers", color: "#73d79b" }
        ];
        const left = 32;
        const right = width - 10;
        const top = 12;
        const bottom = height - 22;

        series.forEach(item => {
            const max = Math.max(1, ...trendHistory.map(entry => entry[item.key]));
            context.strokeStyle = item.color;
            context.lineWidth = 2.4;
            context.beginPath();
            trendHistory.forEach((entry, index) => {
                const x = left + (right - left) * index / Math.max(1, trendHistory.length - 1);
                const y = bottom - (entry[item.key] / max) * (bottom - top);
                if (index === 0) context.moveTo(x, y);
                else context.lineTo(x, y);
            });
            context.stroke();
        });

        context.fillStyle = "#aebdb7";
        context.font = "10px sans-serif";
        context.textAlign = "left";
        context.fillText("Recent samples · each line scaled independently", 8, height - 5);
    }

    function switchPage(page) {
        activePage = page;
        panel.querySelectorAll("[data-field-page]").forEach(section => {
            section.hidden = section.dataset.fieldPage !== page;
        });
        panel.querySelectorAll("[data-field-tab]").forEach(button => {
            const active = button.dataset.fieldTab === page;
            button.classList.toggle("active", active);
            button.setAttribute("aria-selected", String(active));
        });
        if (page === "trends") drawTrends();
        if (page === "journal") renderNotes();
        if (page === "overview") renderAchievements();
    }

    function downloadFile(filename, contents, type) {
        const blob = new Blob([contents], { type: type || "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function exportJSON() {
        try {
            const snapshot = safeRead(() => typeof createWorldSnapshot === "function" ? createWorldSnapshot() : null, null);
            const payload = {
                application: "Biology-Proj Field Station",
                exportedAt: new Date().toISOString(),
                worldSnapshot: snapshot,
                fieldResearch: {
                    notes: notes,
                    samples: samples,
                    achievements: Array.from(unlocked),
                    recentEvents: events
                }
            };
            downloadFile("biology-proj-research-" + Date.now() + ".json", JSON.stringify(payload, null, 2), "application/json");
            makeEvent("World and research data exported as JSON.", "💾");
        } catch (error) {
            alert("Couldn't export the world data: " + error.message);
        }
    }

    function exportCSV() {
        if (!samples.length) {
            alert("Collect at least one research sample before exporting CSV.");
            return;
        }
        const columns = [
            "recordedAt", "day", "ecosystemTime", "herbivores", "carnivores",
            "flowers", "seeds", "ponds", "averageHerbivoreHunger",
            "averageHerbivoreThirst", "averageCarnivoreHunger",
            "averageCarnivoreThirst", "averageFlowerThirst", "raining"
        ];
        const quote = value => '"' + String(value === null || value === undefined ? "" : value).replace(/"/g, '""') + '"';
        const rows = [columns.join(",")].concat(samples.map(sample => columns.map(column => quote(sample[column])).join(",")));
        downloadFile("biology-proj-samples-" + Date.now() + ".csv", rows.join("\n"), "text/csv;charset=utf-8");
        makeEvent("Research samples exported as CSV.", "📄");
    }

    function pauseOrResume() {
        const paused = safeRead(() => simulationPaused, false);
        safeRead(() => {
            simulationPaused = !paused;
            return true;
        }, false);
        updateOverview();
        makeEvent(paused ? "Simulation resumed from the Field Station." : "Simulation paused from the Field Station.", paused ? "▶️" : "⏸️");
    }

    $("fieldStationButton").addEventListener("click", () => {
        panel.classList.add("open");
        panel.setAttribute("aria-hidden", "false");
        launcher.setAttribute("aria-expanded", "true");
        updateOverview();
        renderEvents();
        renderAchievements();
        if (activePage === "trends") drawTrends();
    });
    $("fieldStationClose").addEventListener("click", () => {
        panel.classList.remove("open");
        panel.setAttribute("aria-hidden", "true");
        launcher.setAttribute("aria-expanded", "false");
    });

    panel.querySelectorAll("[data-field-tab]").forEach(button => {
        button.addEventListener("click", () => switchPage(button.dataset.fieldTab));
    });

    $("fieldNoteForm").addEventListener("submit", event => {
        event.preventDefault();
        const input = $("fieldNoteInput");
        if (addNote(input.value)) input.value = "";
    });

    $("fieldQuickNote").addEventListener("click", () => {
        const metrics = currentMetrics();
        const world = metrics.world;
        addNote("Quick observation — Day " + world.day + ", " + clockLabel(world.time) + ". I counted " + world.herbivores.length + " herbivores, " + world.carnivores.length + " carnivores, " + world.flowers.length + " flowers, " + world.seeds.length + " seeds, and " + world.ponds.length + " ponds. Weather: " + (!world.weatherEnabled ? "off" : world.raining ? "rain" : "clear") + ".");
        switchPage("journal");
    });

    $("fieldTakeSample").addEventListener("click", takeSample);
    $("fieldExportJSON").addEventListener("click", exportJSON);
    $("fieldExportCSV").addEventListener("click", exportCSV);
    $("fieldPauseButton").addEventListener("click", pauseOrResume);
    $("fieldOpenEncyclopedia").addEventListener("click", () => {
        const button = $("openEncyclopedia");
        if (button) button.click();
        panel.classList.remove("open");
        panel.setAttribute("aria-hidden", "true");
    });
    $("fieldOpenSaveManager").addEventListener("click", () => {
        const button = $("backToMenu");
        if (!safeRead(() => simulationStarted, false)) return;
        if (button) button.click();
        panel.classList.remove("open");
        panel.setAttribute("aria-hidden", "true");
        launcher.setAttribute("aria-expanded", "false");
    });

    $("fieldTakeSampleTrends").addEventListener("click", takeSample);

    $("fieldClearNotes").addEventListener("click", () => {
        if (!notes.length || !confirm("Delete all Field Station notes from this browser?")) return;
        notes = [];
        saveArray(STORAGE.notes, notes);
        renderNotes();
    });

    renderNotes();
    renderAchievements();
    setText("fieldSampleCount", samples.length + " collected");
    setText("fieldSampleCountTools", samples.length);
    setText("fieldNoteCount", notes.length + " saved");
    setText("fieldNoteCountTools", notes.length);
    switchPage("overview");
    pollWorld();
    window.setInterval(pollWorld, 1800);
    window.addEventListener("resize", () => {
        if (activePage === "trends" && panel.classList.contains("open")) drawTrends();
    });

    window.BIOLOGY_PROJ_FIELD_STATION = {
        version: 1,
        takeSample: takeSample,
        addNote: addNote,
        exportJSON: exportJSON
    };
})();