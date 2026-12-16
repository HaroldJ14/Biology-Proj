/*
 * BIOLOGY-PROJ PANEL LAYOUT
 * Keeps overlapping information panels from occupying the same space.
 */
(() => {
    "use strict";

    const byId = id => document.getElementById(id);

    const panels = {
        creature: { panel: "herbivoreSidebar", className: "open" },
        encyclopedia: { panel: "creatureEncyclopedia", className: "open" },
        legend: { panel: "worldLegend", className: "open", launcher: "toggleLegend" },
        fieldStation: { panel: "fieldStation", className: "open", launcher: "fieldStationButton", hidden: true },
        ecologySuite: { panel: "ecologySuite", className: "open", launcher: "ecologySuiteButton", hidden: true }
    };

    function closePanel(key) {
        const config = panels[key];
        if (!config) return;
        const panel = byId(config.panel);
        if (panel) {
            panel.classList.remove(config.className);
            if (config.hidden) panel.setAttribute("aria-hidden", "true");
        }
        if (config.launcher) {
            const launcher = byId(config.launcher);
            if (launcher) launcher.setAttribute("aria-expanded", "false");
        }
    }

    function closeCompetingPanels(keep, preserveLegend = false) {
        for (const key of Object.keys(panels)) {
            if (key === keep) continue;
            if (preserveLegend && key === "legend") continue;
            closePanel(key);
        }
    }

    // These listeners run after the feature's own click handler has opened
    // its panel, then close only the panels that would compete with it.
    const afterOpen = (buttonId, key, preserveLegend = false) => {
        const button = byId(buttonId);
        if (!button) return;
        button.addEventListener("click", () => {
            closeCompetingPanels(key, preserveLegend);
        });
    };

    afterOpen("fieldStationButton", "fieldStation");
    afterOpen("ecologySuiteButton", "ecologySuite");
    afterOpen("openEncyclopedia", "encyclopedia");

    const canvas = byId("world");
    const creatureSidebar = byId("herbivoreSidebar");
    if (canvas && creatureSidebar) {
        canvas.addEventListener("click", () => {
            // The main canvas listener selects the creature first.
            requestAnimationFrame(() => {
                if (creatureSidebar.classList.contains("open")) {
                    closeCompetingPanels("creature", true);
                }
            });
        });
    }

    // The return-to-menu action also clears any remaining floating panels.
    const backToMenu = byId("backToMenu");
    if (backToMenu) {
        backToMenu.addEventListener("click", () => {
            closeCompetingPanels(null);
        });
    }

    window.BIOLOGY_PROJ_PANEL_LAYOUT = {
        closeAll: () => closeCompetingPanels(null),
        closePanel
    };
})();
