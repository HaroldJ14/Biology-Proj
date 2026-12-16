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
    let flowerMesh = null;
    let herbivoreMesh = null;
    let carnivoreMesh = null;
    let active = false;
    let lastPopulationRefresh = 0;
    let lastTerrainRefresh = 0;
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
        const columns = Math.min(220, Math.max(60, Math.floor(elevationColumns / 2)));
        const rows = Math.min(150, Math.max(45, Math.floor(elevationRows / 2)));
        const geometry = new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_HEIGHT, columns - 1, rows - 1);
        geometry.rotateX(-Math.PI / 2);
        const positions = geometry.attributes.position;
        const colors = [];
        const color = new THREE.Color();
        for (let i = 0; i < positions.count; i++) {
            const x = positions.getX(i) + WORLD_WIDTH / 2;
            const z = positions.getZ(i) + WORLD_HEIGHT / 2;
            const h = worldHeight(x, z);
            positions.setY(i, h);
            const t = clamp(h / 950, 0, 1);
            if (t < 0.42) color.setRGB(0.22 + t * 0.08, 0.48 + t * 0.24, 0.20);
            else if (t < 0.78) color.setRGB(0.38 + t * 0.12, 0.53 + t * 0.13, 0.28);
            else color.setRGB(0.68 + t * 0.12, 0.68 + t * 0.12, 0.62 + t * 0.12);
            colors.push(color.r, color.g, color.b);
        }
        geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        geometry.computeVertexNormals();
        const material = new THREE.MeshStandardMaterial({
            vertexColors: true, roughness: 1, metalness: 0, flatShading: true
        });
        terrainMesh = new THREE.Mesh(geometry, material);
        terrainMesh.position.set(0, 0, 0);
        terrainMesh.receiveShadow = true;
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
        const validPonds = ponds.filter(pond => pond && Number.isFinite(pond.x) && Number.isFinite(pond.y));
        if (!validPonds.length) { scene.add(waterGroup); return; }
        const geometry = new THREE.CircleGeometry(1, 16);
        geometry.rotateX(-Math.PI / 2);
        const material = new THREE.MeshStandardMaterial({
            color: 0x299bd4, roughness: 0.28, metalness: 0.08,
            transparent: true, opacity: 0.88
        });
        const mesh = new THREE.InstancedMesh(geometry, material, validPonds.length);
        const dummy = new THREE.Object3D();
        validPonds.forEach((pond, index) => {
            const radius = Math.max(25, Number(pond.radius) || Number(pond.brushRadius) || 100);
            dummy.position.set(pond.x - WORLD_WIDTH / 2, worldHeight(pond.x, pond.y) + 8, pond.y - WORLD_HEIGHT / 2);
            dummy.scale.set(radius, 1, radius);
            dummy.updateMatrix();
            mesh.setMatrixAt(index, dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        waterGroup.add(mesh);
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
        if (!trees.length) { scene.add(treeGroup); return; }

        const trunkGeometry = new THREE.CylinderGeometry(0.12, 0.16, 1, 7);
        const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x765034, roughness: 1 });
        const trunkMesh = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, trees.length);
        const speciesGroups = new Map();
        const dummy = new THREE.Object3D();

        trees.forEach((tree, index) => {
            const x = tree.x - WORLD_WIDTH / 2;
            const z = tree.y - WORLD_HEIGHT / 2;
            const ground = worldHeight(tree.x, tree.y);
            const radius = clamp(Number(tree.crownRadius) || 65, 35, 120);
            const height = clamp(Number(tree.height) || 100, 65, 160);
            dummy.position.set(x, ground + height * 0.29, z);
            dummy.scale.set(radius * 0.18, height * 0.58, radius * 0.18);
            dummy.updateMatrix();
            trunkMesh.setMatrixAt(index, dummy.matrix);

            const species = tree.species === "pine" ? "pine" :
                (tree.species === "birch" ? "birch" : (tree.species === "willow" ? "willow" : "oak"));
            if (!speciesGroups.has(species)) speciesGroups.set(species, []);
            speciesGroups.get(species).push({ x, z, ground, radius, height });
        });
        trunkMesh.instanceMatrix.needsUpdate = true;
        treeGroup.add(trunkMesh);

        const palettes = { pine: 0x285d43, oak: 0x477e43, birch: 0x6b9c55, willow: 0x668d52 };
        for (const [species, items] of speciesGroups) {
            const isPine = species === "pine";
            const geometry = isPine
                ? new THREE.ConeGeometry(1, 1, 8)
                : new THREE.IcosahedronGeometry(1, 1);
            const material = new THREE.MeshStandardMaterial({
                color: palettes[species], roughness: 1, flatShading: true
            });
            const mesh = new THREE.InstancedMesh(geometry, material, items.length);
            items.forEach((item, index) => {
                dummy.position.set(item.x, item.ground + item.height * 0.77, item.z);
                dummy.scale.set(
                    item.radius * (isPine ? 0.86 : 1.02),
                    item.height * (isPine ? 0.92 : 0.72),
                    item.radius * (isPine ? 0.86 : 0.94)
                );
                dummy.updateMatrix();
                mesh.setMatrixAt(index, dummy.matrix);
            });
            mesh.instanceMatrix.needsUpdate = true;
            treeGroup.add(mesh);
        }
        scene.add(treeGroup);
    }

    function replaceInstances(oldMesh, items, geometry, material, scaleFn, heightOffset) {
        if (oldMesh) {
            scene.remove(oldMesh);
            oldMesh.geometry?.dispose();
            oldMesh.material?.dispose();
        }
        if (!items?.length) return null;
        const mesh = new THREE.InstancedMesh(geometry, material, items.length);
        const dummy = new THREE.Object3D();
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const x = Number(item.x), z = Number(item.y);
            if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
            const scale = scaleFn(item);
            dummy.position.set(x - WORLD_WIDTH / 2, worldHeight(x, z) + heightOffset, z - WORLD_HEIGHT / 2);
            dummy.scale.set(scale, scale, scale);
            dummy.rotation.set(0, item.angle || 0, 0);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
            if (item.color && typeof item.color === "string" && /^#[0-9a-f]{6}$/i.test(item.color)) {
                mesh.setColorAt(i, new THREE.Color(item.color));
            }
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        scene.add(mesh);
        return mesh;
    }

    function refreshPopulations() {
        const flowerGeometry = new THREE.SphereGeometry(1, 5, 4);
        const flowerMaterial = new THREE.MeshStandardMaterial({ color: 0xffa8d7, roughness: 0.8 });
        const animalGeometry = new THREE.SphereGeometry(1, 7, 5);
        const herbMaterial = new THREE.MeshStandardMaterial({ color: 0xb48be8, roughness: 0.8 });
        const carnGeometry = new THREE.ConeGeometry(1, 2.4, 5);
        const carnMaterial = new THREE.MeshStandardMaterial({ color: 0xf04444, roughness: 0.8 });
        flowerMesh = replaceInstances(flowerMesh, flowers, flowerGeometry, flowerMaterial,
            item => clamp(Number(item.size) || 8, 4, 20) * 0.75, 8);
        herbivoreMesh = replaceInstances(herbivoreMesh, herbivores, animalGeometry, herbMaterial,
            item => clamp(Number(item.size) || 10, 5, 22) * 1.15, 13);
        carnivoreMesh = replaceInstances(carnivoreMesh, carnivores, carnGeometry, carnMaterial,
            item => clamp(Number(item.size) || 12, 6, 25) * 1.2, 16);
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
            renderer = new THREE.WebGLRenderer({ canvas: canvas3D, antialias: true, powerPreference: "high-performance" });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
            renderer.setSize(window.innerWidth, window.innerHeight);
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            scene = new THREE.Scene();
            scene.background = new THREE.Color(0xa9d4e0);
            scene.fog = new THREE.Fog(0xa9d4e0, 18000, 52000);
            camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 1, 90000);
            target = new THREE.Vector3(0, 360, 0);
            scene.add(new THREE.HemisphereLight(0xe8f7ff, 0x526b3e, 2.0));
            const sun = new THREE.DirectionalLight(0xfff1d4, 2.2);
            sun.position.set(-9000, 15000, 7000);
            scene.add(sun);
            makeTerrain();
            makeWater();
            makeTrees();
            refreshPopulations();
            setCamera();
            worldSignature = WORLD_WIDTH + "x" + WORLD_HEIGHT;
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

    function renderFrame(time) {
        if (!active || !renderer) return;
        if (time - lastPopulationRefresh > 900) {
            refreshPopulations();
            lastPopulationRefresh = time;
        }
        if (time - lastTerrainRefresh > 5000 || worldSignature !== WORLD_WIDTH + "x" + WORLD_HEIGHT) {
            makeTerrain();
            makeWater();
            makeTrees();
            lastTerrainRefresh = time;
            worldSignature = WORLD_WIDTH + "x" + WORLD_HEIGHT;
        }
        renderer.render(scene, camera);
        requestAnimationFrame(renderFrame);
    }

    function enable() {
        if (!initialize()) return;
        active = true;
        canvas3D.hidden = false;
        help.hidden = false;
        document.body.classList.add("viewing-3d");
        toggleButton.textContent = "🗺️ 2D Mode";
        toggleButton.setAttribute("aria-pressed", "true");
        resize();
        setCamera();
        lastPopulationRefresh = 0;
        lastTerrainRefresh = performance.now();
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
            makeTerrain();
            makeWater();
            makeTrees();
            refreshPopulations();
        }
    };
})();
