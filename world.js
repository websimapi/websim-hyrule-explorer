import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';

export class World {
    constructor(scene, renderer) {
        this.scene = scene;
        this.renderer = renderer;
        this.interactables = [];
        this.loadingManager = new THREE.LoadingManager();
        this.textureLoader = new THREE.TextureLoader(this.loadingManager);

        // Terrain config
        this.size = 400;           // world size (width/height)
        this.segments = 256;       // grid resolution
        this.heightScale = 10;     // overall height amplification
        this.pondCenter = new THREE.Vector2(40, 70);
        this.pondRadius = 16;
        this.pondDepth = 3;

        // Seeded noise (simple, deterministic PRNG)
        const seed = 'hyrule-seed-001';
        const xfnv1a = (str) => {
            let h = 2166136261 >>> 0;
            for (let i = 0; i < str.length; i++) {
                h ^= str.charCodeAt(i);
                h = Math.imul(h, 16777619);
            }
            return h >>> 0;
        };
        const mulberry32 = (a) => {
            return function() {
                let t = a += 0x6D2B79F5;
                t = Math.imul(t ^ (t >>> 15), t | 1);
                t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
            };
        };
        const prng = mulberry32(xfnv1a(seed));
        this.noise2D = createNoise2D(prng);

        // Preload textures
        this.textures = {};
        this.textures.grass = this.textureLoader.load('/grass_texture.png', (tex) => {
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(96, 96);
            tex.colorSpace = THREE.SRGBColorSpace;
            if (this.renderer) {
                tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy?.() || 8;
            }
        });
        this.textures.wood = this.textureLoader.load('/wood_texture.png', (tex) => {
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.colorSpace = THREE.SRGBColorSpace;
            if (this.renderer) {
                tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy?.() || 8;
            }
        });
        this.textures.stone = this.textureLoader.load('/stone_texture.png', (tex) => {
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.colorSpace = THREE.SRGBColorSpace;
            if (this.renderer) {
                tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy?.() || 8;
            }
        });
    }

    async generate() {
        this.createTerrain();
        this.createTrees();
        this.createStructures();
        this.createWater();
        this.createInteractables();
    }

    // Height function used everywhere to ensure consistent placements
    sampleHeight(x, z) {
        // Convert world x,z to noise space (centered)
        const nx = (x + this.size * 0.5) / this.size;
        const nz = (z + this.size * 0.5) / this.size;

        // Fractal noise (FBM)
        let e = 0;
        let amp = 1;
        let freq = 1.2;
        for (let o = 0; o < 5; o++) {
            e += amp * this.noise2D(nx * freq, nz * freq);
            amp *= 0.5;
            freq *= 2.0;
        }
        // Gentle rolling base
        const base = Math.sin(nx * Math.PI * 2.0) * Math.cos(nz * Math.PI * 2.0) * 0.5;

        // Combine and scale
        let h = (e * 0.7 + base * 0.3) * this.heightScale;

        // Carve pond depression
        const d = Math.hypot(x - this.pondCenter.x, z - this.pondCenter.y);
        if (d < this.pondRadius) {
            const t = 1.0 - (d / this.pondRadius);
            h -= this.pondDepth * (t * t); // smooth bowl
        }

        return h;
    }

    createTerrain() {
        // Build geometry in world space XZ from the start so our height sampling uses x,z correctly.
        const groundGeometry = new THREE.PlaneGeometry(this.size, this.size, this.segments, this.segments);
        // Rotate the geometry itself so its grid lies on the XZ plane (up is +Y)
        groundGeometry.rotateX(-Math.PI / 2);

        // Displace vertices based on our height function using the geometry's actual x,z
        const pos = groundGeometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            const h = this.sampleHeight(x, z);
            pos.setY(i, h);
        }
        pos.needsUpdate = true;
        groundGeometry.computeVertexNormals();

        // Optional vertex color variation for subtle grass tone changes
        const colors = new Float32Array(pos.count * 3);
        const normal = groundGeometry.attributes.normal;
        for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            const nY = THREE.MathUtils.clamp(normal.getY(i), 0, 1);
            // Height-based tint with a touch of slope darkening, kept gentle for visibility
            const hNorm = THREE.MathUtils.smoothstep((y + this.heightScale) / (this.heightScale * 2), 0, 1);
            let r = 0.28 + hNorm * 0.05;
            let g = 0.55 + hNorm * 0.12;
            let b = 0.30 + hNorm * 0.05;
            const slopeDarken = 1.0 - (1.0 - nY) * 0.15;
            r *= slopeDarken; g *= slopeDarken; b *= slopeDarken;
            colors[i * 3 + 0] = r;
            colors[i * 3 + 1] = g;
            colors[i * 3 + 2] = b;
        }
        groundGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        // Ensure grass texture tiles at a sensible density relative to world size
        if (this.textures.grass) {
            const tilesPerUnit = 0.25; // 1 tile every 4 world units
            const repeats = this.size * tilesPerUnit;
            this.textures.grass.wrapS = this.textures.grass.wrapT = THREE.RepeatWrapping;
            this.textures.grass.repeat.set(repeats, repeats);
        }

        const groundMaterial = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: this.textures.grass || null,
            vertexColors: true,
            roughness: 0.9,
            metalness: 0.0
        });

        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.receiveShadow = true;
        ground.userData.isGround = true;
        ground.userData.isCollider = true;
        ground.frustumCulled = false; // avoid accidental culling on low-precision devices
        this.scene.add(ground);
        this.ground = ground;
    }

    // Helper to get world height at arbitrary position (matches rotated plane)
    getHeightAt(x, z) {
        return this.sampleHeight(x, z);
    }

    createTrees() {
        for (let i = 0; i < 120; i++) {
            const tree = this.createTree();

            // Distribute on terrain avoiding pond
            let x, z, y;
            for (let tries = 0; tries < 10; tries++) {
                x = (Math.random() - 0.5) * (this.size - 20);
                z = (Math.random() - 0.5) * (this.size - 20);
                const distToPond = Math.hypot(x - this.pondCenter.x, z - this.pondCenter.y);
                if (distToPond > this.pondRadius + 3) break;
            }

            y = this.getHeightAt(x, z);
            tree.position.set(x, y, z);
            this.scene.add(tree);
        }
    }

    createTree() {
        const group = new THREE.Group();

        // Trunk
        const trunkGeometry = new THREE.CylinderGeometry(0.3, 0.5, 4);
        const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.wood, roughness: 0.9, metalness: 0.0 });
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
        trunk.position.y = 2;
        trunk.castShadow = true;
        trunk.userData.isCollider = true;
        group.add(trunk);

        // Leaves
        const leavesGeometry = new THREE.SphereGeometry(3, 12, 12);
        const leavesMaterial = new THREE.MeshStandardMaterial({ color: 0x2a9d3f, roughness: 0.8, metalness: 0.0 });
        const leaves = new THREE.Mesh(leavesGeometry, leavesMaterial);
        leaves.position.y = 5;
        leaves.castShadow = true;
        group.add(leaves);

        return group;
    }

    createStructures() {
        for (let i = 0; i < 12; i++) {
            const structure = this.createRuin();
            let x = (Math.random() - 0.5) * (this.size - 80);
            let z = (Math.random() - 0.5) * (this.size - 80);
            const y = this.getHeightAt(x, z);

            structure.position.set(x, y, z);
            this.scene.add(structure);
        }
    }

    createRuin() {
        const group = new THREE.Group();
        const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.stone, roughness: 0.95, metalness: 0.0 });

        // Create pillars
        for (let i = 0; i < 4; i++) {
            const pillarGeometry = new THREE.CylinderGeometry(0.8, 1, 6, 12);
            const pillar = new THREE.Mesh(pillarGeometry, stoneMaterial);

            const angle = (i / 4) * Math.PI * 2;
            pillar.position.x = Math.cos(angle) * 4;
            pillar.position.z = Math.sin(angle) * 4;
            pillar.position.y = 3;
            pillar.castShadow = true;
            pillar.userData.isCollider = true;

            group.add(pillar);
        }

        // Central platform
        const platformGeometry = new THREE.CylinderGeometry(5, 5, 0.5, 24);
        const platform = new THREE.Mesh(platformGeometry, stoneMaterial);
        platform.position.y = 0.25;
        platform.castShadow = true;
        platform.receiveShadow = true;
        platform.userData.isCollider = true;
        group.add(platform);

        return group;
    }

    createWater() {
        // Place water to fill pond bowl at a fixed level slightly above the lowest point
        const waterLevel = this.sampleHeight(this.pondCenter.x, this.pondCenter.y) - this.pondDepth + 1.0;

        const waterGeometry = new THREE.CircleGeometry(this.pondRadius - 0.5, 64);
        // Use a simpler transparent material to avoid mobile/transmission flicker and sorting pops
        const waterMaterial = new THREE.MeshStandardMaterial({
            color: 0x3a78ff,
            transparent: true,
            opacity: 0.6,
            roughness: 0.35,
            metalness: 0.0,
            depthWrite: false
        });

        const water = new THREE.Mesh(waterGeometry, waterMaterial);
        water.rotation.x = -Math.PI / 2;
        water.position.set(this.pondCenter.x, waterLevel, this.pondCenter.y);
        water.receiveShadow = false;
        water.renderOrder = 1; // render after terrain to reduce z-sorting artifacts
        this.scene.add(water);
        this.water = water;
        this.waterBaseY = waterLevel;
    }

    createInteractables() {
        // Create treasure chests
        for (let i = 0; i < 6; i++) {
            const chest = this.createTreasureChest();
            let x = (Math.random() - 0.5) * (this.size - 100);
            let z = (Math.random() - 0.5) * (this.size - 100);
            const y = this.getHeightAt(x, z);

            chest.position.set(x, y + 0.5, z);
            chest.userData = { type: 'chest', interactable: true, opened: false, baseY: chest.position.y, lid: chest.userData.lid || null };

            this.interactables.push(chest);
            this.scene.add(chest);
        }
    }

    createTreasureChest() {
        const group = new THREE.Group();

        // Chest body
        const bodyGeometry = new THREE.BoxGeometry(2, 1, 1);
        const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.wood, roughness: 0.8, metalness: 0.05 });
        const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        // Chest lid (as a separate mesh so we can animate)
        const lidGeometry = new THREE.BoxGeometry(2.1, 0.2, 1.1);
        const lid = new THREE.Mesh(lidGeometry, bodyMaterial);
        lid.position.y = 0.6;
        lid.castShadow = true;
        // pivot for lid
        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 0.5, -0.55);
        lid.position.sub(lidPivot.position);
        lidPivot.add(lid);
        group.add(lidPivot);

        // Gold trim
        const trimGeometry = new THREE.BoxGeometry(2.2, 0.1, 1.2);
        const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xDAA520, roughness: 0.4, metalness: 0.8, emissive: 0x4a3b00, emissiveIntensity: 0.1 });
        const trim = new THREE.Mesh(trimGeometry, trimMaterial);
        trim.position.y = 0.55;
        group.add(trim);

        group.userData.lid = lidPivot;
        group.userData.isCollider = true;
        return group;
    }

    getNearbyInteractables(playerPosition, radius = 2.5) {
        return this.interactables.filter(obj => obj.position.distanceTo(playerPosition) <= radius);
    }

    update(deltaTime, playerPosition) {
        // Animate water gentle bob (very subtle)
        if (this.water) {
            this.water.position.y = this.waterBaseY + Math.sin(Date.now() * 0.001) * 0.03;
        }

        // Animate treasure chests (gentle bob)
        this.interactables.forEach((chest, index) => {
            const time = Date.now() * 0.001 + index;
            chest.position.y = (chest.userData.baseY || chest.position.y) + Math.sin(time) * 0.05;
        });
    }
}