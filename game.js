import * as THREE from 'three';
import { Player } from './player.js';
import { World } from './world.js';
import { LightingSystem } from './lighting.js';
import { MobileControls } from './mobile.js';

class Game {
    constructor() {
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gameCanvas'), antialias: true });
        this.clock = new THREE.Clock();
        
        this.isLoading = true;
        this.loadingProgress = 0;

        // Overlay sword element is deprecated in favor of 3D sword
        this.swordEl = null;

        // 3D sword state
        this.fpSword = null; // group attached to camera
        this.lastCamQuat = new THREE.Quaternion();
        this.swordBobTime = 0;

        // Updated base pose: sword points more inward to the left and is pushed further forward slightly smaller
        this.swordBase = {
            px: 0.36,     // a bit closer to the center
            py: -0.34,    // slightly higher
            pz: -1.5,     // push further into the scene
            rx: THREE.MathUtils.degToRad(-14),
            ry: THREE.MathUtils.degToRad(52), // more inward to the left
            rz: THREE.MathUtils.degToRad(-26),
        };
        this.swordDrag = { dx: 0, dy: 0, dr: 0, isDragging: false };
        this.swordDragInternal = { lastX: 0, lastY: 0, maxRadius: 120, accumX: 0, accumY: 0, pointerLocked: false };
        
        this.init();
    }
    
    async init() {
        // Setup renderer
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        this.renderer.physicallyCorrectLights = true;
        
        // Setup scene
        this.scene.fog = new THREE.Fog(0x87CEEB, 50, 220);
        
        // Initialize systems
        await this.loadGame();
        
        this.setupEventListeners();

        // Create 3D first-person "paper" sword using the 2D image
        this.createFirstPersonSword();
        this.lastCamQuat.copy(this.camera.quaternion);

        this.animate();
        this.hideLoadingScreen();
    }

    createFirstPersonSword() {
        // Build a flat "paper" card that uses the wooden_sword.png with transparency.
        // It is attached to the camera so it moves with the view, and it casts proper
        // shadow silhouettes by using alpha-tested depth and distance materials.
        const group = new THREE.Group();

        const loader = new THREE.TextureLoader();
        const tex = loader.load('/wooden_sword.png', (t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = this.renderer?.capabilities.getMaxAnisotropy?.() || 8;

            // Adjust plane aspect to match the image once loaded
            const img = t.image;
            if (img && img.width && img.height) {
                const aspect = img.height / img.width; // portrait > 1
                // Base width ~0.45m so it feels "hand-sized" in first person
                const baseW = 0.45;
                const baseH = baseW * aspect;
                swordPlane.scale.set(baseW, baseH, 1);
            }
        });

        // Start with a neutral 1x2 portrait proportion; updated on texture load above
        const planeGeo = new THREE.PlaneGeometry(1, 2, 1, 1);

        // Use a PBR material so it participates in lights; keep it very matte (paper-like)
        const paperMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: tex,
            transparent: true,
            alphaTest: 0.2,      // clip fully transparent pixels so shadows match silhouette
            side: THREE.DoubleSide,
            metalness: 0.0,
            roughness: 1.0
        });

        const swordPlane = new THREE.Mesh(planeGeo, paperMat);
        swordPlane.castShadow = true;
        swordPlane.receiveShadow = false;

        // Ensure the shadow map respects the cutout alpha (for both directional/spot and point lights)
        const depthMat = new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
            map: tex,
            alphaTest: 0.2
        });
        const distMat = new THREE.MeshDistanceMaterial({
            map: tex,
            alphaTest: 0.2
        });
        swordPlane.customDepthMaterial = depthMat;
        swordPlane.customDistanceMaterial = distMat;

        // PlaneGeometry faces +Z; camera looks down -Z. We'll flip it so its front faces the camera.
        swordPlane.rotation.y = Math.PI;

        // Assemble into a root so we can rotate/offset the "held" pose separately from the group offset
        const swordRoot = new THREE.Group();
        swordRoot.add(swordPlane);

        // Slight tilt to emulate a right-hand hold (keeps Paper Mario vibe while angled)
        swordRoot.rotation.set(this.swordBase.rx, this.swordBase.ry, this.swordBase.rz);

        // Scale down slightly for better on-screen composition
        swordRoot.scale.setScalar(0.9);

        group.add(swordRoot);

        // Position group in camera-local space (to the right and down, a bit further forward)
        group.position.set(this.swordBase.px, this.swordBase.py, this.swordBase.pz);

        // Attach to camera and ensure camera is in the scene graph
        this.camera.add(group);
        this.scene.add(this.camera);

        this.fpSword = { group, swordRoot };
    }
    
    async loadGame() {
        // Initialize lighting
        this.updateLoadingProgress(10, "Initializing lighting...");
        this.lightingSystem = new LightingSystem(this.scene, this.renderer);
        
        // Initialize world
        this.updateLoadingProgress(35, "Generating world...");
        this.world = new World(this.scene, this.renderer);
        await this.world.generate();
        
        // Initialize player
        this.updateLoadingProgress(65, "Creating player...");
        // Pass a ground height sampler to the player for reliable grounding
        this.player = new Player(this.scene, this.camera, (x, z) => this.world.getHeightAt(x, z));
        // Start the player safely above the actual terrain height
        const startX = 0, startZ = 0;
        const groundY = this.world.getHeightAt(startX, startZ);
        const startY = groundY + this.player.bodyHeight * 0.5 + 0.2;
        this.player.setPosition(startX, startY, startZ);
        
        // Initialize mobile controls
        this.updateLoadingProgress(80, "Setting up controls...");
        this.mobileControls = new MobileControls(this.player);
        
        this.updateLoadingProgress(100, "Ready!");
        
        // Wait a moment before hiding loading screen
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    updateLoadingProgress(percent, message) {
        this.loadingProgress = percent;
        document.getElementById('loadingProgress').style.width = percent + '%';
        document.querySelector('#loadingScreen p').textContent = message;
    }
    
    hideLoadingScreen() {
        const loadingScreen = document.getElementById('loadingScreen');
        loadingScreen.style.opacity = '0';
        setTimeout(() => {
            loadingScreen.style.display = 'none';
            this.isLoading = false;
        }, 500);
    }
    
    setupEventListeners() {
        window.addEventListener('resize', () => this.onWindowResize());
        
        // Keyboard controls
        document.addEventListener('keydown', (event) => {
            if (this.isLoading) return;
            this.player.handleKeyDown(event);
            
            if (event.code === 'KeyI') {
                this.toggleInventory();
            }
            if (event.code === 'KeyE') {
                this.tryInteract();
            }
        });
        
        document.addEventListener('keyup', (event) => {
            if (this.isLoading) return;
            this.player.handleKeyUp(event);
        });
        
        // Mouse/camera controls
        document.addEventListener('mousemove', (event) => {
            if (this.isLoading) return;

            // If mouse button is held, accumulate sword drag using relative motion as well
            const leftDown = (event.buttons & 1) === 1;
            if (leftDown) {
                const dx = event.movementX ?? 0;
                const dy = event.movementY ?? 0;

                this.swordDrag.isDragging = true;
                this.swordDragInternal.accumX = THREE.MathUtils.clamp(this.swordDragInternal.accumX + dx, -this.swordDragInternal.maxRadius, this.swordDragInternal.maxRadius);
                this.swordDragInternal.accumY = THREE.MathUtils.clamp(this.swordDragInternal.accumY + dy, -this.swordDragInternal.maxRadius, this.swordDragInternal.maxRadius);

                const ndx = this.swordDragInternal.accumX;
                const ndy = this.swordDragInternal.accumY;

                // Make roll feel natural: drag right => clockwise roll on screen (negative Z rotation)
                const dr = THREE.MathUtils.clamp(-ndx * 0.12, -22, 22);

                this.swordDrag.dx = ndx;
                this.swordDrag.dy = ndy;
                this.swordDrag.dr = dr;
            } else {
                this.swordDrag.isDragging = false;
            }

            this.player.handleMouseMove(event);
        });
        
        // Click to pointer-lock on desktop
        const canvas = this.renderer.domElement;
        canvas.addEventListener('mousedown', (e) => {
            if (this.isLoading) return;
            // Begin drag accumulation if not pointer-locked yet
            if (!document.pointerLockElement && e.button === 0) {
                this.swordDrag.isDragging = true;
                this.swordDragInternal.accumX = 0;
                this.swordDragInternal.accumY = 0;
            }
        });
        canvas.addEventListener('mouseup', (e) => {
            if (e.button === 0) {
                this.swordDrag.isDragging = false;
            }
        });

        canvas.addEventListener('click', () => {
            const isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
            if (this.isLoading || isMobile) return;
            if (!document.pointerLockElement) {
                canvas.requestPointerLock();
            }
        });

        // Touch drag for sword on right half of screen (mobile)
        const onTouch = (type) => (e) => {
            const touch = e.touches?.[0] || e.changedTouches?.[0];
            if (!touch) return;
            const vw = window.innerWidth;
            // Only consider right half to avoid fighting with left joystick
            if (touch.clientX < vw * 0.5) return;
            e.preventDefault();

            if (type === 'start') {
                this.swordDrag.isDragging = true;
                this.swordDragInternal.lastX = touch.clientX;
                this.swordDragInternal.lastY = touch.clientY;
            } else if (type === 'move' && this.swordDrag.isDragging) {
                const dx = touch.clientX - this.swordDragInternal.lastX;
                const dy = touch.clientY - this.swordDragInternal.lastY;
                this.swordDragInternal.lastX = touch.clientX;
                this.swordDragInternal.lastY = touch.clientY;

                this.swordDragInternal.accumX = THREE.MathUtils.clamp(this.swordDragInternal.accumX + dx, -this.swordDragInternal.maxRadius, this.swordDragInternal.maxRadius);
                this.swordDragInternal.accumY = THREE.MathUtils.clamp(this.swordDragInternal.accumY + dy, -this.swordDragInternal.maxRadius, this.swordDragInternal.maxRadius);

                const ndx = this.swordDragInternal.accumX;
                const ndy = this.swordDragInternal.accumY;

                // Match desktop behavior for roll
                const dr = THREE.MathUtils.clamp(-ndx * 0.12, -22, 22);

                this.swordDrag.dx = ndx;
                this.swordDrag.dy = ndy;
                this.swordDrag.dr = dr;
            } else if (type === 'end') {
                this.swordDrag.isDragging = false;
            }
        };
        canvas.addEventListener('touchstart', onTouch('start'), { passive: false });
        canvas.addEventListener('touchmove', onTouch('move'), { passive: false });
        canvas.addEventListener('touchend', onTouch('end'), { passive: false });
        canvas.addEventListener('touchcancel', onTouch('end'), { passive: false });
    }
    
    toggleInventory() {
        const inventory = document.getElementById('inventory');
        inventory.classList.toggle('hidden');
    }

    tryInteract() {
        const nearbyObjects = this.world.getNearbyInteractables(this.player.getPosition());
        if (nearbyObjects.length === 0) return;
        const target = nearbyObjects[0];
        // Simple open chest effect: toggle lid and add an item to inventory
        if (!target.userData.opened) {
            target.userData.opened = true;
            if (target.userData.lid) {
                target.userData.lid.rotation.z = Math.max(-Math.PI / 2, target.userData.lid.rotation.z - Math.PI / 2);
            }
            this.addInventoryItem('💎');
        }
    }

    addInventoryItem(symbol) {
        const grid = document.getElementById('inventoryGrid');
        const slot = document.createElement('div');
        slot.className = 'inventory-slot';
        slot.textContent = symbol;
        grid.appendChild(slot);
    }
    
    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    
    update() {
        if (this.isLoading) return;
        
        const deltaTime = Math.min(0.05, this.clock.getDelta());
        
        // Apply mobile inputs BEFORE player update
        this.mobileControls.update(deltaTime);

        // Update player and world
        this.player.update(deltaTime);
        this.lightingSystem.update(deltaTime);
        this.world.update(deltaTime, this.player.getPosition());
        
        // UI updates
        this.updateUI();

        // Animate in-scene first-person sword
        this.updateSword3D(deltaTime);
    }

    updateSword3D(dt) {
        if (!this.fpSword) return;
        const { group, swordRoot } = this.fpSword;

        // If not dragging, spring back
        if (!this.swordDrag.isDragging) {
            const k = 10;
            this.swordDrag.dx = THREE.MathUtils.damp(this.swordDrag.dx, 0, k, dt);
            this.swordDrag.dy = THREE.MathUtils.damp(this.swordDrag.dy, 0, k, dt);
            this.swordDrag.dr = THREE.MathUtils.damp(this.swordDrag.dr, 0, k, dt);
            this.swordDragInternal.accumX = this.swordDrag.dx;
            this.swordDragInternal.accumY = this.swordDrag.dy;
        }

        // Movement bobbing based on horizontal speed
        const vx = this.player.velocity.x;
        const vz = this.player.velocity.z;
        const speed = Math.hypot(vx, vz);
        const moveAmt = THREE.MathUtils.clamp(speed / this.player.speed, 0, 1);

        const bobFreq = 8.0;
        this.swordBobTime += dt * bobFreq * (0.25 + 0.75 * moveAmt);

        const dragFactor = this.swordDrag.isDragging ? 0.2 : 1.0;
        const bobX = Math.sin(this.swordBobTime) * 0.03 * moveAmt * dragFactor;
        const bobY = Math.abs(Math.cos(this.swordBobTime * 0.9)) * 0.05 * moveAmt * dragFactor;
        const rotZ = THREE.MathUtils.degToRad(Math.sin(this.swordBobTime * 0.8) * 4 * moveAmt * dragFactor);

        // Camera sway based on rotation delta
        const current = this.camera.quaternion.clone();
        const deltaQ = current.clone().multiply(this.lastCamQuat.clone().invert());
        const e = new THREE.Euler().setFromQuaternion(deltaQ, 'YXZ');
        this.lastCamQuat.copy(current);
        const yawDeg = THREE.MathUtils.radToDeg(e.y);
        const pitchDeg = THREE.MathUtils.radToDeg(e.x);
        const swayFactor = this.swordDrag.isDragging ? 0.3 : 1.0;
        const swayX = THREE.MathUtils.clamp(-yawDeg * 0.002, -0.14, 0.14) * swayFactor;
        const swayY = THREE.MathUtils.clamp(pitchDeg * 0.002, -0.10, 0.10) * swayFactor;
        const swayR = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(-yawDeg * 0.5, -10, 10)) * swayFactor;

        // Idle breathing
        const t = performance.now() * 0.001;
        const idleY = this.swordDrag.isDragging ? 0 : Math.sin(t * 1.5) * 0.01;

        // Drag offsets: positive dx => move right, positive dy (mouse down) => move down.
        // To make it feel natural, we invert dy so dragging up moves the sword up.
        const pxToM = 0.25 / 300;
        const tx = this.swordBase.px + bobX + swayX + (this.swordDrag.dx * pxToM);
        const ty = this.swordBase.py + (moveAmt > 0.02 ? bobY : idleY) + swayY + (-this.swordDrag.dy * pxToM);
        const tz = this.swordBase.pz;

        group.position.set(tx, ty, tz);

        // Compose rotations; invert dy influence so dragging up pitches the tip upward
        swordRoot.rotation.set(
            this.swordBase.rx + THREE.MathUtils.degToRad(-this.swordDrag.dy * 0.05),
            this.swordBase.ry + THREE.MathUtils.degToRad(this.swordDrag.dx * 0.05),
            this.swordBase.rz + rotZ + swayR + THREE.MathUtils.degToRad(this.swordDrag.dr)
        );
    }
    
    updateUI() {
        // Update health bar
        const healthPercent = (this.player.health / this.player.maxHealth) * 100;
        document.getElementById('healthFill').style.width = Math.max(0, Math.min(100, healthPercent)) + '%';
        
        // Check for interactions
        const nearbyObjects = this.world.getNearbyInteractables(this.player.getPosition());
        const interactPrompt = document.getElementById('interactPrompt');
        
        if (nearbyObjects.length > 0) {
            interactPrompt.classList.remove('hidden');
        } else {
            interactPrompt.classList.add('hidden');
        }
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        this.update();
        this.renderer.render(this.scene, this.camera);
    }
}

// Start the game
new Game();