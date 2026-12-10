// ======================
// DISTANCE BETWEEN POINTS
// ======================

export function getDistance(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;

    return Math.sqrt(dx * dx + dy * dy);
}

// ======================
// POINT INSIDE POLYGON
// ======================

export function isPointInsidePolygon(x, y, points) {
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

// ======================
// DISTANCE TO LINE SEGMENT
// ======================

export function distanceToSegment(px, py, a, b) {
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
// CLOSEST POINT ON POND
// ======================

export function getClosestPondPoint(x, y, pond) {
    if (isPointInsidePolygon(x, y, pond.points)) {
        return {
            x: x,
            y: y,
            distance: 0
        };
    }

    let closestPoint = null;
    let closestDistance = Infinity;

    for (let i = 0; i < pond.points.length; i++) {
        const a = pond.points[i];
        const b = pond.points[(i + 1) % pond.points.length];

        const dx = b.x - a.x;
        const dy = b.y - a.y;

        const lengthSquared = dx * dx + dy * dy;

        let t = 0;

        if (lengthSquared > 0) {
            t = (
                (x - a.x) * dx +
                (y - a.y) * dy
            ) / lengthSquared;

            t = Math.max(0, Math.min(1, t));
        }

        const pointX = a.x + t * dx;
        const pointY = a.y + t * dy;

        const distance = getDistance(
            x,
            y,
            pointX,
            pointY
        );

        if (distance < closestDistance) {
            closestDistance = distance;

            closestPoint = {
                x: pointX,
                y: pointY,
                distance: distance
            };
        }
    }

    return closestPoint;
}

// ======================
// FIND NEAREST POND
// ======================

export function findNearestPond(x, y, radius, ponds) {
    let closestPond = null;
    let closestDistance = radius;

    for (const pond of ponds) {
        const point = getClosestPondPoint(x, y, pond);

        if (point && point.distance < closestDistance) {
            closestDistance = point.distance;
            closestPond = pond;
        }
    }

    return closestPond;
}
