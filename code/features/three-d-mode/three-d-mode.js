/*
 * BIOLOGY-PROJ 3D VIEW
 * A separate Three.js renderer that reads the existing 2D ecosystem data.
 * It does not create a second simulation: the 2D world remains authoritative.
 */
"use strict";

(() => {
    const canvas3D = document.getElementById("world3d");
    const toggleButton = document.getElementById("toggle3DMode");
    const help = document.getElementById("threeDHelp");
    if (!canvas3D || !toggleButton) return;

    let renderer = null;
    let scene = null;
    let camera = null;
    let terrainMesh = null;
    let waterGroup = null;
    let treeGroup = null;
    const populationLayers = {
        flowers: { chunks: new Map(), lastCount: -1, lastUpdate: 0, geometry: null, material: null },
        herbivores: { chunks: new Map(), lastCount: -1, lastUpdate: 0, geometry: null, material: null },
        carnivores: { chunks: new Map(), lastCount: -1, lastUpdate: 0, geometry: null, material: null }
    };
    let populationDummy = null;
    let populationColor = null;
    let active = false;
    let lastPopulationRefresh = 0;
    let lastWorldCheck = 0;
    let sunDisc = null;
    let dragPointer = null;
    let yaw = Math.PI * 0.22;
    let pitch = 0.82;
    let distance = 15000;
    let target = null;
    let worldSignature = "";

    const THREE = window.THREE;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

    function elevationAt(x, z) {
        if (!elevationMap.length || !elevationMap[0]?.length) return 0;
        const gx = clamp(x / WORLD_WIDTH * (elevationColumns - 1), 0, elevationColumns - 1);
        const gy = clamp(z / WORLD_HEIGHT * (elevationRows - 1), 0, elevationRows - 1);
        const x0 = Math.floor(gx), y0 = Math.floor(gy);
        const x1 = Math.min(elevationColumns - 1, x0 + 1);
        const y1 = Math.min(elevationRows - 1, y0 + 1);
        const tx = gx - x0, ty = gy - y0;
        const a = elevationMap[y0]?.[x0] ?? 0.35;
        const b = elevationMap[y0]?.[x1] ?? a;
        const c = elevationMap[y1]?.[x0] ?? a;
        const d = elevationMap[y1]?.[x1] ?? a;
        return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    }

    function worldHeight(x, z) {
        return elevationAt(x, z) * 950;
    }

    function makeTerrain() {
        if (terrainMesh) {
            scene.remove(terrainMesh);
            terrainMesh.geometry.dispose();
            terrainMesh.material.dispose();
        }

        // Slightly denser than the first version, without copying the entire
        // elevation grid into an unnecessarily huge 3D mesh.
        const columns = Math.min(260, Math.max(80, Math.floor(elevationColumns * 0.62)));
        const rows = Math.min(150, Math.max(45, Math.floor(elevationRows * 0.62)));
        const geometry = new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_HEIGHT, columns - 1, rows - 1);
        geometry.rotateX(-Math.PI / 2);

        const positions = geometry.attributes.position;
        const colors = new Float32Array(positions.count * 3);
        const color = new THREE.Color();

        for (let i = 0; i < positions.count; i++) {
            const x = positions.getX(i) + WORLD_WIDTH / 2;
            const z = positions.getZ(i) + WORLD_HEIGHT / 2;
            const t = clamp(worldHeight(x, z) / 950, 0, 1);
            positions.setY(i, t * 950);

            // Stable coordinate-based color variation makes the terrain feel
            // natural without changing the actual ecosystem elevation.
            const detail = (
                Math.sin(x * 0.00115 + z * 0.00072) * 0.45 +
                Math.sin(x * 0.00039 - z * 0.00131) * 0.32 +
                Math.sin((x + z) * 0.0021) * 0.23
            );
            const light = clamp(detail * 0.045, -0.045, 0.045);

            if (t > 0.82) {
                color.setHSL(0.105, 0.13, clamp(0.62 + light, 0.54, 0.69));
            } else if (t > 0.69) {
                color.setHSL(0.17, 0.25, clamp(0.47 + light, 0.4, 0.54));
            } else if (t < 0.28) {
                color.setHSL(0.30, 0.42, clamp(0.255 + light, 0.2, 0.32));
            } else {
                color.setHSL(0.285, 0.43, clamp(0.34 + light, 0.28, 0.4));
            }

            const index = i * 3;
            colors[index] = color.r;
            colors[index + 1] = color.g;
            colors[index + 2] = color.b;
        }

        geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        geometry.computeVertexNormals();

        const material = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.96,
            metalness: 0,
            flatShading: true
        });

        terrainMesh = new THREE.Mesh(geometry, material);
        terrainMesh.receiveShadow = true;
        terrainMesh.frustumCulled = false;
        scene.add(terrainMesh);
    }

    function makeWater() {
        if (waterGroup) {
            scene.remove(waterGroup);
            waterGroup.traverse(item => {
                if (item.geometry) item.geometry.dispose();
                if (item.material) item.material.dispose();
            });
        }

        waterGroup = new THREE.Group();
        const validPonds = ponds.filter(pond =>
            pond && Number.isFinite(pond.x) && Number.isFinite(pond.y)
        );

        if (!validPonds.length) {
            scene.add(waterGroup);
            return;
        }

        const shoreGeometry = new THREE.CircleGeometry(1, 24);
        shoreGeometry.rotateX(-Math.PI / 2);
        const waterGeometry = new THREE.CircleGeometry(1, 24);
        waterGeometry.rotateX(-Math.PI / 2);

        const shoreMaterial = new THREE.MeshStandardMaterial({
            color: 0x9a9a62,
            roughness: 1
        });
        const waterMaterial = new THREE.MeshPhysicalMaterial({
            color: 0x319dcc,
            roughness: 0.2,
            metalness: 0.05,
            clearcoat: 0.72,
            clearcoatRoughness: 0.18,
            transparent: true,
            opacity: 0.94
        });

        const shores = new THREE.InstancedMesh(shoreGeometry, shoreMaterial, validPonds.length);
        const water = new THREE.InstancedMesh(waterGeometry, waterMaterial, validPonds.length);
        const dummy = new THREE.Object3D();

        validPonds.forEach((pond, index) => {
            const radius = Math.max(25, Number(pond.radius) || Number(pond.brushRadius) || 100);
            const x = pond.x - WORLD_WIDTH / 2;
            const z = pond.y - WORLD_HEIGHT / 2;
            const ground = worldHeight(pond.x, pond.y);

            dummy.position.set(x, ground + 5, z);
            dummy.scale.set(radius * 1.08, 1, radius * 1.08);
            dummy.updateMatrix();
            shores.setMatrixAt(index, dummy.matrix);

            dummy.position.y = ground + 9;
            dummy.scale.set(radius, 1, radius);
            dummy.updateMatrix();
            water.setMatrixAt(index, dummy.matrix);
        });

        shores.instanceMatrix.needsUpdate = true;
        water.instanceMatrix.needsUpdate = true;
        waterGroup.add(shores, water);
        scene.add(waterGroup);
    }

    function makeTrees() {
        if (treeGroup) {
            scene.remove(treeGroup);
            treeGroup.traverse(item => {
                if (item.geometry) item.geometry.dispose();
                if (item.material) item.material.dispose();
            });
        }

        treeGroup = new THREE.Group();
        const trees = window.BIOLOGY_PROJ_FOREST_CLIMATE?.getTrees?.() || [];
        if (!trees.length) {
            scene.add(treeGroup);
            return;
        }

        const speciesGroups = new Map();
        for (const tree of trees) {
            const species = ["pine", "birch", "willow"].includes(tree.species) ? tree.species : "oak";
            if (!speciesGroups.has(species)) speciesGroups.set(species, []);
            speciesGroups.get(species).push(tree);
        }

        const dummy = new THREE.Object3D();
        const trunkColors = { pine: 0x765034, oak: 0x765034, birch: 0xe0d7c1, willow: 0x72543a };
        const leafColors = { pine: 0x285d43, oak: 0x477e43, birch: 0x6b9c55, willow: 0x668d52 };

        for (const [species, items] of speciesGroups) {
            const trunkGeometry = new THREE.CylinderGeometry(0.78, 1, 1, 7);
            const trunkMaterial = new THREE.MeshStandardMaterial({ color: trunkColors[species], roughness: 1 });
            const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, items.length);
            trunks.instanceMatrix.setUsage(THREE.StaticDrawUsage);

            const isPine = species === "pine";
            const leafGeometry = isPine
                ? new THREE.ConeGeometry(1, 1, 9)
                : new THREE.IcosahedronGeometry(1, 1);
            const leafMaterial = new THREE.MeshStandardMaterial({
                color: leafColors[species],
                roughness: 0.94,
                flatShading: true
            });

            const canopyParts = isPine
                ? [
                    { x: 0, y: 0.68, z: 0, sx: 0.9, sy: 0.9, sz: 0.9 },
                    { x: 0, y: 0.91, z: 0, sx: 0.67, sy: 0.72, sz: 0.67 }
                ]
                : [
                    { x: 0, y: 0.78, z: 0, sx: 0.88, sy: 0.72, sz: 0.88 },
                    { x: -0.43, y: 0.77, z: 0.03, sx: 0.57, sy: 0.58, sz: 0.58 },
                    { x: 0.42, y: 0.75, z: -0.02, sx: 0.57, sy: 0.58, sz: 0.57 }
                ];

            const canopies = canopyParts.map(() =>
                new THREE.InstancedMesh(leafGeometry, leafMaterial, items.length)
            );
            canopies.forEach(mesh => mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage));

            items.forEach((tree, index) => {
                const x = tree.x - WORLD_WIDTH / 2;
                const z = tree.y - WORLD_HEIGHT / 2;
                const ground = worldHeight(tree.x, tree.y);
                const radius = clamp(Number(tree.crownRadius) || 65, 35, 120);
                const height = clamp(Number(tree.height) || 100, 65, 160);

                dummy.position.set(x, ground + height * 0.29, z);
                dummy.scale.set(radius * 0.16, height * 0.58, radius * 0.16);
                dummy.updateMatrix();
                trunks.setMatrixAt(index, dummy.matrix);

                const tint = new THREE.Color(leafColors[species]);
                const hsl = {};
                tint.getHSL(hsl);
                tint.setHSL(hsl.h, hsl.s, clamp(hsl.l + ((tree.leafVariant || 0) - 1) * 0.045, 0.18, 0.62));

                canopyParts.forEach((part, partIndex) => {
                    const canopy = canopies[partIndex];
                    dummy.position.set(
                        x + radius * part.x,
                        ground + height * part.y,
                        z + radius * part.z
                    );
                    const foliageHeight = species === "willow" ? 0.58 : part.sy;
                    dummy.scale.set(
                        radius * part.sx,
                        height * (isPine ? part.sy * 0.72 : foliageHeight),
                        radius * part.sz
                    );
                    dummy.rotation.set(0, (tree.leafVariant || 0) * 0.16, 0);
                    dummy.updateMatrix();
                    canopy.setMatrixAt(index, dummy.matrix);
                    canopy.setColorAt(index, tint);
                });
            });

            trunks.instanceMatrix.needsUpdate = true;
            treeGroup.add(trunks);
            for (const canopy of canopies) {
                canopy.instanceMatrix.needsUpdate = true;
                if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
                treeGroup.add(canopy);
            }
        }

        scene.add(treeGroup);
    }

    const POPULATION_CHUNK_SIZE = 5000;

    function nextCapacity(count) {
        let capacity = 64;
        while (capacity < count) capacity *= 2;
        return capacity;
    }

    function createPopulationLayers() {
        populationDummy = new THREE.Object3D();
        populationColor = new THREE.Color();

        populationLayers.flowers.geometry = new THREE.IcosahedronGeometry(1, 0);
        populationLayers.flowers.material = new THREE.MeshStandardMaterial({
            color: 0xffffff, roughness: 0.82, flatShading: true
        });

        populationLayers.herbivores.geometry = new THREE.SphereGeometry(1, 7, 5);
        populationLayers.herbivores.material = new THREE.MeshStandardMaterial({
            color: 0xffffff, roughness: 0.9, flatShading: true
        });

        populationLayers.carnivores.geometry = new THREE.DodecahedronGeometry(1, 0);
        populationLayers.carnivores.material = new THREE.MeshStandardMaterial({
            color: 0xffffff, roughness: 0.88, flatShading: true
        });
    }

    function updatePopulationLayer(layer, items, kind, time) {
        if (!layer.geometry || !layer.material) return;

        // Divide each population into spatial tiles. The GPU can then skip
        // whole groups of creatures and flowers outside the camera's view.
        const grouped = new Map();
        for (const item of items) {
            const x = Number(item.x);
            const z = Number(item.y);
            if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
            const column = Math.floor(x / POPULATION_CHUNK_SIZE);
            const row = Math.floor(z / POPULATION_CHUNK_SIZE);
            const key = column + ":" + row;
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key).push(item);
        }

        for (const [key, groupItems] of grouped) {
            let chunk = layer.chunks.get(key);
            if (!chunk || groupItems.length > chunk.capacity) {
                if (chunk) {
                    scene.remove(chunk.mesh);
                    chunk.mesh.dispose?.();
                }

                const capacity = nextCapacity(groupItems.length);
                const mesh = new THREE.InstancedMesh(layer.geometry, layer.material, capacity);
                mesh.frustumCulled = true;
                mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
                chunk = { mesh, capacity };
                layer.chunks.set(key, chunk);
                scene.add(mesh);
            }

            const mesh = chunk.mesh;
            mesh.count = groupItems.length;

            for (let i = 0; i < groupItems.length; i++) {
                const item = groupItems[i];
                const x = Number(item.x);
                const z = Number(item.y);
                const size = Number(item.size) || (kind === "flowers" ? 8 : kind === "herbivores" ? 10 : 12);
                const scale = kind === "flowers"
                    ? clamp(size, 4, 20) * 0.54
                    : kind === "herbivores"
                        ? clamp(size, 5, 22) * 0.9
                        : clamp(size, 6, 25) * 1.05;
                const height = worldHeight(x, z);

                populationDummy.position.set(
                    x - WORLD_WIDTH / 2,
                    height + (kind === "flowers" ? 5 : kind === "herbivores" ? scale * 0.8 : scale),
                    z - WORLD_HEIGHT / 2
                );
                if (kind === "flowers") populationDummy.scale.set(scale * 0.75, scale * 0.8, scale * 0.75);
                else if (kind === "herbivores") populationDummy.scale.set(scale * 1.35, scale * 0.78, scale);
                else populationDummy.scale.set(scale * 1.25, scale * 0.82, scale);
                populationDummy.rotation.set(0, Number(item.angle) || 0, 0);
                populationDummy.updateMatrix();
                mesh.setMatrixAt(i, populationDummy.matrix);

                const fallback = kind === "flowers" ? "#ff9fd0" :
                    kind === "herbivores" ? "#b28be5" : "#f04444";
                const chosen = typeof item.color === "string" && /^#[0-9a-f]{6}$/i.test(item.color)
                    ? item.color : fallback;
                populationColor.set(chosen);
                mesh.setColorAt(i, populationColor);
            }

            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
            mesh.computeBoundingSphere();
        }

        // Keep empty chunks around for reuse, but stop drawing them.
        for (const [key, chunk] of layer.chunks) {
            if (!grouped.has(key)) chunk.mesh.count = 0;
        }

        layer.lastCount = items.length;
        layer.lastUpdate = time;
    }

    function refreshPopulations(time = performance.now(), force = false) {
        const flowerLayer = populationLayers.flowers;
        const herbLayer = populationLayers.herbivores;
        const carnLayer = populationLayers.carnivores;

        // Flowers stay in place. A short debounce prevents repeated full uploads
        // when several seeds germinate close together.
        const flowerCountChanged = flowers.length !== flowerLayer.lastCount;
        if (
            force ||
            flowerLayer.lastCount === -1 ||
            (flowerCountChanged && time - flowerLayer.lastUpdate > 1000) ||
            time - flowerLayer.lastUpdate > 6000
        ) {
            updatePopulationLayer(flowerLayer, flowers, "flowers", time);
        }

        // Moving animals reuse their GPU buffers and update a few times per second.
        if (force || herbLayer.lastCount === -1 || time - herbLayer.lastUpdate > 360) {
            updatePopulationLayer(herbLayer, herbivores, "herbivores", time);
        }
        if (force || carnLayer.lastCount === -1 || time - carnLayer.lastUpdate > 360) {
            updatePopulationLayer(carnLayer, carnivores, "carnivores", time);
        }
    }


    function setCamera() {
        if (!camera) return;
        const horizontal = Math.cos(pitch) * distance;
        camera.position.set(
            target.x + Math.sin(yaw) * horizontal,
            target.y + Math.sin(pitch) * distance,
            target.z + Math.cos(yaw) * horizontal
        );
        camera.lookAt(target);
    }

    function initialize() {
        if (renderer) return true;
        if (!THREE || !THREE.WebGLRenderer) {
            alert("3D Mode needs WebGL and the Three.js library. Check your internet connection and try again.");
            return false;
        }
        try {
            renderer = new THREE.WebGLRenderer({ canvas: canvas3D, antialias: false, powerPreference: "high-performance" });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
            renderer.setSize(window.innerWidth, window.innerHeight);
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            scene = new THREE.Scene();
            scene.background = new THREE.Color(0xb9dce5);
            scene.fog = new THREE.Fog(0xb9dce5, 19000, 56000);
            camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 1, 90000);
            target = new THREE.Vector3(0, 360, 0);
            scene.add(new THREE.HemisphereLight(0xe8f7ff, 0x526b3e, 2.0));
            const sun = new THREE.DirectionalLight(0xfff1d4, 2.25);
            sun.position.set(-9000, 15000, 7000);
            scene.add(sun);

            sunDisc = new THREE.Mesh(
                new THREE.SphereGeometry(420, 16, 12),
                new THREE.MeshBasicMaterial({ color: 0xfff0c2 })
            );
            sunDisc.position.set(-WORLD_WIDTH * 0.34, 5200, -WORLD_HEIGHT * 0.36);
            scene.add(sunDisc);

            createPopulationLayers();
            makeTerrain();
            makeWater();
            makeTrees();
            refreshPopulations(performance.now(), true);
            setCamera();
            worldSignature = getWorldSignature();
            return true;
        } catch (error) {
            console.error("3D Mode initialization failed:", error);
            alert("3D Mode couldn't start: " + error.message);
            return false;
        }
    }

    function resize() {
        if (!renderer || !camera) return;
        renderer.setSize(window.innerWidth, window.innerHeight);
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
    }

    function getWorldSignature() {
        const sampleX = Math.max(0, Math.floor(elevationColumns / 2));
        const sampleY = Math.max(0, Math.floor(elevationRows / 2));
        const samples = [
            elevationMap[0]?.[0],
            elevationMap[0]?.[elevationColumns - 1],
            elevationMap[sampleY]?.[sampleX],
            elevationMap[elevationRows - 1]?.[elevationColumns - 1]
        ].map(value => Number.isFinite(value) ? Math.round(value * 10000) : 0);
        return WORLD_WIDTH + "x" + WORLD_HEIGHT + "|ponds:" + ponds.length + "|e:" + samples.join(",");
    }

    function refreshStaticWorld() {
        makeTerrain();
        makeWater();
        makeTrees();
        worldSignature = getWorldSignature();
    }

    function renderFrame(time) {
        if (!active || !renderer) return;

        if (time - lastPopulationRefresh > 120) {
            refreshPopulations(time, false);
            lastPopulationRefresh = time;
        }

        // Static geometry is rebuilt only after a world change, not every five
        // seconds. Ordinary frames simply render the existing scene.
        if (time - lastWorldCheck > 1800) {
            const nextSignature = getWorldSignature();
            if (nextSignature !== worldSignature) refreshStaticWorld();
            lastWorldCheck = time;
        }

        renderer.render(scene, camera);
        requestAnimationFrame(renderFrame);
    }

    function enable() {
        const wasInitialized = Boolean(renderer);
        if (!initialize()) return;
        if (wasInitialized) refreshStaticWorld();
        refreshPopulations(performance.now(), true);
        active = true;
        canvas3D.hidden = false;
        help.hidden = false;
        document.body.classList.add("viewing-3d");
        toggleButton.textContent = "🗺️ 2D Mode";
        toggleButton.setAttribute("aria-pressed", "true");
        resize();
        setCamera();
        lastPopulationRefresh = 0;
        lastWorldCheck = performance.now();
        requestAnimationFrame(renderFrame);
    }

    function disable() {
        active = false;
        canvas3D.hidden = true;
        help.hidden = true;
        document.body.classList.remove("viewing-3d");
        toggleButton.textContent = "🌐 3D Mode";
        toggleButton.setAttribute("aria-pressed", "false");
    }

    toggleButton.addEventListener("click", () => active ? disable() : enable());
    const backButton = document.getElementById("backToMenu");
    if (backButton) backButton.addEventListener("click", disable);
    window.addEventListener("resize", resize);
    canvas3D.addEventListener("pointerdown", event => {
        dragPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
        canvas3D.setPointerCapture(event.pointerId);
    });
    canvas3D.addEventListener("pointermove", event => {
        if (!dragPointer || dragPointer.id !== event.pointerId) return;
        const dx = event.clientX - dragPointer.x;
        const dy = event.clientY - dragPointer.y;
        dragPointer.x = event.clientX;
        dragPointer.y = event.clientY;
        yaw -= dx * 0.005;
        pitch = clamp(pitch + dy * 0.004, 0.12, 1.48);
        setCamera();
    });
    const stopDrag = () => { dragPointer = null; };
    canvas3D.addEventListener("pointerup", stopDrag);
    canvas3D.addEventListener("pointercancel", stopDrag);
    canvas3D.addEventListener("wheel", event => {
        event.preventDefault();
        distance = clamp(distance * (event.deltaY > 0 ? 1.09 : 0.92), 1800, 52000);
        setCamera();
    }, { passive: false });

    window.BIOLOGY_PROJ_3D = {
        enable,
        disable,
        isActive: () => active,
        refresh: () => {
            if (!scene) return;
            refreshStaticWorld();
            refreshPopulations(performance.now(), true);
        }
    };
})();
