
import {
    WORLD_WIDTH,
    WORLD_HEIGHT
} from "./config.js";

import { ponds } from "./state.js";

// ======================
// GENERATE PONDS
// ======================

export function generatePonds() {
    ponds.length = 0;

    const pondCount = 300;
    const maxAttempts = 5000;

    let attempts = 0;

    while (
        ponds.length < pondCount &&
        attempts < maxAttempts
    ) {
        attempts++;

        const pond = {
            x: Math.random() * WORLD_WIDTH,
            y: Math.random() * WORLD_HEIGHT,
            radius: Math.random() * 120 + 80,
            points: []
        };

        // Check for overlap
        let overlaps = false;

        for (const other of ponds) {
            const dx = pond.x - other.x;
            const dy = pond.y - other.y;

            const distance = Math.sqrt(dx * dx + dy * dy);

            if (
                distance <
                pond.radius + other.radius + 100
            ) {
                overlaps = true;
                break;
            }
        }

        if (overlaps) continue;

        // Generate irregular pond shape
        const pointCount = 16;
        const angleStep = (Math.PI * 2) / pointCount;

        for (let i = 0; i < pointCount; i++) {
            const angle = i * angleStep;

            const variation =
                0.75 + Math.random() * 0.5;

            const distance = pond.radius * variation;

            pond.points.push({
                x: pond.x + Math.cos(angle) * distance,
                y: pond.y + Math.sin(angle) * distance
            });
        }

        ponds.push(pond);
    }

    console.log(`Generated ${ponds.length} ponds.`);
}

// ======================
// DRAW PONDS
// ======================

export function drawPonds(ctx) {
    for (const pond of ponds) {
        const points = pond.points;

        if (points.length < 3) continue;

        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);

        for (let i = 1; i < points.length; i++) {
            ctx.lineTo(points[i].x, points[i].y);
        }

        ctx.closePath();

        ctx.fillStyle = "#2698D6";
        ctx.fill();

        // Subtle water highlight
        ctx.strokeStyle = "rgba(150, 220, 255, 0.35)";
        ctx.lineWidth = 3;
        ctx.stroke();
    }
}
