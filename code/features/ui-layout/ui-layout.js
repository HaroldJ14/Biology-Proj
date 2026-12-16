/*
 * BIOLOGY-PROJ UI LAYOUT MANAGER
 * Prevents floating research panels and sidebars from stacking on top of
 * one another. Simulation state and world data are not changed.
 */
(() => {
    "use strict";

    const $ = id => document.getElementById(id);
    const panelIds = [
        "herbivoreSidebar",
        "creatureEncyclopedia",
        "fieldStation",
        "ecologySuite",
        "fieldObservatory",
        "settingsPanel"
    ];
    const majorPanelIds = [
        "creatureEncyclopedia",
        "fieldStation",
        "ecologySuite",
        "fieldObservatory",
        "settingsPanel"
    ];
    const closeButtonIds = {
        herbivoreSidebar: "closeHerbivoreSidebar",
        creatureEncyclopedia: "closeEncyclopedia",
        fieldStation: "fieldStationClose",
        ecologySuite: "ecologySuiteClose",
        fieldObservatory: "observatoryClose",
        settingsPanel: "closeSettings"
    };

    const openers = {
        fieldStationButton: "fieldStation",
        ecologySuiteButton: "ecologySuite",
        openFieldObservatory: "fieldObservatory",
        openEncyclopedia: "creatureEncyclopedia",
        openSettings: "settingsPanel",
        runningSettingsButton: "settingsPanel"
    };

    function isOpen(panel) {
        return Boolean(panel && panel.classList.contains("open"));
    }

    function closePanel(id) {
        const panel = $(id);
        if (!isOpen(panel)) return;
        const closeButton = $(closeButtonIds[id]);
        if (closeButton) {
            closeButton.click();
        } else {
            panel.classList.remove("open");
            panel.setAttribute("aria-hidden", "true");
        }
    }

    function closeLegend() {
        const legend = $("worldLegend");
        if (!isOpen(legend)) return;
        const closeButton = $("closeLegend");
        if (closeButton) closeButton.click();
        else legend.classList.remove("open");
        $("toggleLegend")?.setAttribute("aria-expanded", "false");
    }

    function closeOtherPanels(keepId) {
        for (const id of panelIds) {
            if (id !== keepId) closePanel(id);
        }
        if (keepId !== "herbivoreSidebar") closeLegend();
    }

    function syncLayoutClasses() {
        const creatureOpen = isOpen($("herbivoreSidebar"));
        const majorOpen = majorPanelIds.some(id => isOpen($(id)));

        document.body.classList.toggle("ui-has-creature-sidebar", creatureOpen);
        document.body.classList.toggle("ui-major-panel-open", majorOpen);
    }

    // Capture launch clicks before the individual feature modules open their panels.
    document.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (!button || !openers[button.id]) return;
        closeOtherPanels(openers[button.id]);
    }, true);

    const watchedPanels = panelIds.map($).filter(Boolean);
    const observer = new MutationObserver(records => {
        let newlyOpenedId = null;

        for (const record of records) {
            const panel = record.target;
            const oldClasses = String(record.oldValue || "").split(/\s+/);
            if (isOpen(panel) && !oldClasses.includes("open")) {
                newlyOpenedId = panel.id;
            }
        }

        if (newlyOpenedId) closeOtherPanels(newlyOpenedId);
        syncLayoutClasses();
    });

    for (const panel of watchedPanels) {
        observer.observe(panel, {
            attributes: true,
            attributeFilter: ["class"],
            attributeOldValue: true
        });
    }

    const legend = $("worldLegend");
    if (legend) {
        observer.observe(legend, {
            attributes: true,
            attributeFilter: ["class"],
            attributeOldValue: true
        });
    }

    syncLayoutClasses();
})();
