/* ================================
   FIELD OBSERVATORY — ECOLOGY HUD
   Additive extension: leaves the core simulation untouched.
================================ */

(() => {
    "use strict";

    const root = document.getElementById("ecosystem");
    if (!root) return;

    const panel = document.createElement("section");
    panel.id = "fieldObservatory";
    panel.setAttribute("aria-label", "Field Observatory");
    panel.innerHTML = `
        <header class="observatoryHeader">
            <div>
                <span class="observatoryEyebrow">LIVE ECOLOGY DATA</span>
                <h2>Field Observatory</h2>
            </div>
            <button type="button" id="observatoryClose" aria-label="Close Field Observatory">×</button>
        </header>
        <div class="observatoryWorldLine">
            <span id="obsDay">Day 1</span>
            <span id="obsTime">8:00 AM</span>
            <span id="obsWeather">Clear</span>
        </div>
        <div class="observatoryGrid">
            <article class="obsMetric"><span>Herbivores</span><strong id="obsHerbivores">—</strong><small id="obsHerbivoreTrend">Waiting for data</small></article>
            <article class="obsMetric"><span>Carnivores</span><strong id="obsCarnivores">—</strong><small id="obsCarnivoreTrend">Waiting for data</small></article>
            <article class="obsMetric"><span>Flowers + seeds</span><strong id="obsPlants">—</strong><small id="obsPlantTrend">Waiting for data</small></article>
            <article class="obsMetric"><span>Predators per 100 herbivores</span><strong id="obsPredatorRatio">—</strong><small>Current population ratio</small></article>
        </div>
        <div class="obsSectionTitle"><strong>Population history</strong><span>Recent samples</span></div>
        <canvas id="obsPopulationGraph" width="520" height="150" aria-label="Population history graph"></canvas>
        <div class="obsSectionTitle"><strong>Animal needs</strong><span>Population averages</span></div>
        <div class="obsNeed"><label for="obsHerbHunger">Herbivore hunger</label><div class="obsTrack"><i id="obsHerbHunger"></i></div><b id="obsHerbHungerValue">—</b></div>
        <div class="obsNeed"><label for="obsHerbThirst">Herbivore thirst</label><div class="obsTrack"><i id="obsHerbThirst"></i></div><b id="obsHerbThirstValue">—</b></div>
        <div class="obsNeed"><label for="obsCarnHunger">Carnivore hunger</label><div class="obsTrack"><i id="obsCarnHunger"></i></div><b id="obsCarnHungerValue">—</b></div>
        <div class="obsInsight" id="obsInsight" role="status">Collecting ecosystem observations…</div>
        <footer class="observatoryFooter">
            <span id="obsUpdated">Updates automatically</span>
            <button type="button" id="obsExport">Export data (.csv)</button>
        </footer>
    `;
    root.appendChild(panel);

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.id = "openFieldObservatory";
    toggle.textContent = "Field Observatory";
    toggle.setAttribute("aria-controls", "fieldObservatory");
    toggle.setAttribute("aria-expanded", "false");
    root.appendChild(toggle);

    const $ = id => document.getElementById(id);
    const history = [];
    const MAX_HISTORY = 180;
    let lastUpdate = 0;

    function average(items, getter) {
        if (!items.length) return null;
        return items.reduce((sum, item) => sum + Number(getter(item) || 0), 0) / items.length;
    }

    function formatNumber(value) {
        return Number(value || 0).toLocaleString();
    }

    function setNeed(id, value) {
        const fill = $(id);
        const label = $(id + "Value");
        if (value === null || !Number.isFinite(value)) {
            fill.style.width = "0%";
            label.textContent = "N/A";
            return;
        }
        const safe = Math.max(0, Math.min(100, value));
        fill.style.width = safe + "%";
        label.textContent = Math.round(safe) + "%";
        fill.dataset.level = safe >= 75 ? "high" : safe >= 45 ? "medium" : "low";
    }

    function trendText(current, previous) {
        if (previous === undefined) return "First observation";
        if (current > previous) return "▲ " + formatNumber(current - previous) + " since last sample";
        if (current < previous) return "▼ " + formatNumber(previous - current) + " since last sample";
        return "— No change";
    }

    function drawGraph() {
        const graph = $("obsPopulationGraph");
        const g = graph.getContext("2d");
        const w = graph.width, h = graph.height, pad = 12;
        g.clearRect(0, 0, w, h);
        g.strokeStyle = "rgba(255,255,255,.12)";
        g.lineWidth = 1;
        for (let i = 0; i < 4; i++) {
            const y = pad + (h - pad * 2) * i / 3;
            g.beginPath(); g.moveTo(pad, y); g.lineTo(w - pad, y); g.stroke();
        }
        const sets = [
            { key: "herbivores", color: "#b9a0ff" },
            { key: "carnivores", color: "#ff7777" },
            { key: "plants", color: "#83d69b" }
        ];
        const max = Math.max(10, ...history.flatMap(row => [row.herbivores, row.carnivores, row.plants]));
        for (const set of sets) {
            if (history.length < 2) continue;
            g.beginPath();
            g.strokeStyle = set.color;
            g.lineWidth = 2.5;
            history.forEach((row, index) => {
                const x = pad + (w - pad * 2) * index / (MAX_HISTORY - 1);
                const y = h - pad - (row[set.key] / max) * (h - pad * 2);
                if (index === 0) g.moveTo(x, y); else g.lineTo(x, y);
            });
            g.stroke();
        }
    }

    function collectObservation() {
        const herbivoreCount = herbivores.length;
        const carnivoreCount = carnivores.length;
        const plantCount = flowers.length + seeds.length;
        const herbHunger = average(herbivores, animal => animal.needs?.hungry);
        const herbThirst = average(herbivores, animal => animal.needs?.thirsty);
        const carnHunger = average(carnivores, animal => animal.hunger);

        const previous = history[history.length - 1];
        const row = {
            realTime: new Date().toISOString(),
            day: currentDay,
            time: timeOfDay,
            weather: weatherModeEnabled ? (isRaining ? "Raining" : "Clear") : "Off",
            herbivores: herbivoreCount,
            carnivores: carnivoreCount,
            plants: plantCount,
            herbivoreHunger: herbHunger,
            herbivoreThirst: herbThirst,
            carnivoreHunger: carnHunger
        };
        history.push(row);
        if (history.length > MAX_HISTORY) history.shift();

        $("obsDay").textContent = "Day " + currentDay;
        $("obsTime").textContent = $("timeDisplay").textContent || "—";
        $("obsWeather").textContent = row.weather;
        $("obsHerbivores").textContent = formatNumber(herbivoreCount);
        $("obsCarnivores").textContent = formatNumber(carnivoreCount);
        $("obsPlants").textContent = formatNumber(plantCount);
        $("obsPredatorRatio").textContent = herbivoreCount
            ? (carnivoreCount / herbivoreCount * 100).toFixed(1)
            : "—";
        $("obsHerbivoreTrend").textContent = trendText(herbivoreCount, previous?.herbivores);
        $("obsCarnivoreTrend").textContent = trendText(carnivoreCount, previous?.carnivores);
        $("obsPlantTrend").textContent = trendText(plantCount, previous?.plants);

        setNeed("obsHerbHunger", herbHunger);
        setNeed("obsHerbThirst", herbThirst);
        setNeed("obsCarnHunger", carnHunger);

        const insight = $("obsInsight");
        const ratio = herbivoreCount ? carnivoreCount / herbivoreCount : 0;
        if (!herbivoreCount && !carnivoreCount) {
            insight.textContent = "No animals are currently living in this world. Try adding some in Creative Mode.";
        } else if (!herbivoreCount) {
            insight.textContent = "There are no herbivores left. Carnivores may struggle to find prey.";
        } else if (plantCount < herbivoreCount * 0.7) {
            insight.textContent = "Plant resources are low compared with the herbivore population. Watch the food supply.";
        } else if (ratio > 0.18) {
            insight.textContent = "Predators make up a relatively large share of the animal population. Keep an eye on herbivore numbers.";
        } else if (herbHunger !== null && herbHunger > 65) {
            insight.textContent = "Average herbivore hunger is elevated. Food availability may be becoming a pressure.";
        } else if (herbThirst !== null && herbThirst > 65) {
            insight.textContent = "Average herbivore thirst is elevated. Nearby water access may be important.";
        } else {
            insight.textContent = "The ecosystem is being observed. Population balance can change as organisms reproduce, feed, and age.";
        }
        $("obsUpdated").textContent = "Updated " + new Date().toLocaleTimeString();
        drawGraph();
    }

    function exportCSV() {
        const columns = ["realTime","day","time","weather","herbivores","carnivores","plants","herbivoreHunger","herbivoreThirst","carnivoreHunger"];
        const escape = value => {
            const text = value === null || value === undefined ? "" : String(value);
            return '"' + text.replace(/"/g, '""') + '"';
        };
        const csv = [columns.join(","), ...history.map(row => columns.map(key => escape(row[key])).join(","))].join("\r\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "ecosystem-observations.csv";
        link.click();
        URL.revokeObjectURL(url);
    }

    toggle.addEventListener("click", () => {
        const open = panel.classList.toggle("open");
        toggle.setAttribute("aria-expanded", String(open));
        if (open) collectObservation();
    });
    $("observatoryClose").addEventListener("click", () => {
        panel.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
    });
    $("obsExport").addEventListener("click", exportCSV);

    function frame(timestamp) {
        if (timestamp - lastUpdate >= 1200) {
            try {
                if (typeof herbivores !== "undefined" && typeof carnivores !== "undefined" &&
                    typeof flowers !== "undefined" && typeof seeds !== "undefined") {
                    collectObservation();
                }
            } catch (error) {
                console.warn("Field Observatory update skipped:", error);
            }
            lastUpdate = timestamp;
        }
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
