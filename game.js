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

        // Sword overlay refs/state
        this.swordEl = null;
        this.lastCamQuat = new THREE.Quaternion();
        this.swordBobTime = 0;

        // New: sword resting pose and drag state
        this.swordBase = { tx: -18, ty: -6, rz: -12 }; // push towards screen center and tilt forward a bit
        this.swordDrag = { dx: 0, dy: 0, dr: 0, isDragging: false };
        this.swordDragInternal = {
            startX: 0, startY: 0,
            lastX: 0, lastY: 0,
            maxRadius: 120
        };
        
        this.init();
    }
    
    async init() {
        // Setup renderer
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0; // slightly lower to reduce blown highlights/flicker
        this.renderer.physicallyCorrectLights = true;
        
        // Setup scene
        this.scene.fog = new THREE.Fog(0x87CEEB, 50, 220);
        
        // Initialize systems
        await this.loadGame();
        
        this.setupEventListeners();

        // Cache sword element after DOM is ready
        this.swordEl = document.getElementById('handSword');
        this.lastCamQuat.copy(this.camera.quaternion);
        this.setupSwordInput();

        this.animate();
        
        this.hideLoadingScreen();
    }

    setupSwordInput() {
        if (!this.swordEl) return;

        // Prevent gestures from bubbling to the canvas/pointer lock
        const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
        
        const onPointerDown = (e) => {
            stop(e);
            this.swordDrag.isDragging = true;
            this.swordEl.setPointerCapture?.(e.pointerId);
            this.swordEl.classList.add('dragging');
            this.swordEl.style.transition = 'none';
            const x = e.clientX ?? (e.touches?.[0]?.clientX || 0);
            const y = e.clientY ?? (e.touches?.[0]?.clientY || 0);
            this.swordDragInternal.startX = this.swordDragInternal.lastX = x;
            this.swordDragInternal.startY = this.swordDragInternal.lastY = y;
        };

        const onPointerMove = (e) => {
            if (!this.swordDrag.isDragging) return;
            stop(e);
            const x = e.clientX ?? (e.touches?.[0]?.clientX || 0);
            const y = e.clientY ?? (e.touches?.[0]?.clientY || 0);

            const dx = x - this.swordDragInternal.startX;
            const dy = y - this.swordDragInternal.startY;

            // Clamp drag radius
            const r = Math.hypot(dx, dy);
            const maxR = this.swordDragInternal.maxRadius;
            let ndx = dx, ndy = dy;
            if (r > maxR) {
                const s = maxR / r;
                ndx *= s; ndy *= s;
            }

            // Map drag to rotation a bit (horizontal drag twists wrist)
            const dr = THREE.MathUtils.clamp(ndx * 0.08, -18, 18);

            this.swordDrag.dx = ndx;
            this.swordDrag.dy = ndy;
            this.swordDrag.dr = dr;

            this.swordDragInternal.lastX = x;
            this.swordDragInternal.lastY = y;
        };

        const onPointerUp = (e) => {
            if (!this.swordDrag.isDragging) return;
            stop(e);
            this.swordDrag.isDragging = false;
            this.swordEl.classList.remove('dragging');
            // Let update loop spring it back; keep transition none for responsive feel
        };

        // Pointer events (covers mouse + touch on modern browsers)
        this.swordEl.addEventListener('pointerdown', onPointerDown, { passive: false });
        window.addEventListener('pointermove', onPointerMove, { passive: false });
        window.addEventListener('pointerup', onPointerUp, { passive: false });
        window.addEventListener('pointercancel', onPointerUp, { passive: false });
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
        
        // Mouse controls
        document.addEventListener('mousemove', (event) => {
            if (this.isLoading) return;
            this.player.handleMouseMove(event);
        });
        
        // Only lock pointer when clicking the canvas, and skip on mobile
        const canvas = this.renderer.domElement;
        canvas.addEventListener('click', () => {
            const isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
            if (this.isLoading || isMobile) return;
            if (!document.pointerLockElement) {
                canvas.requestPointerLock();
            }
        });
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

        // Animate first-person sword overlay
        this.updateSwordOverlay(deltaTime);
    }

    updateSwordOverlay(dt) {
        if (!this.swordEl) return;

        // If not dragging, spring the offsets back to rest
        if (!this.swordDrag.isDragging) {
            const k = 10; // spring strength
            this.swordDrag.dx = THREE.MathUtils.damp(this.swordDrag.dx, 0, k, dt);
            this.swordDrag.dy = THREE.MathUtils.damp(this.swordDrag.dy, 0, k, dt);
            this.swordDrag.dr = THREE.MathUtils.damp(this.swordDrag.dr, 0, k, dt);
        }

        // Movement bobbing based on horizontal speed
        const vx = this.player.velocity.x;
        const vz = this.player.velocity.z;
        const speed = Math.hypot(vx, vz);

        // Advance bob timer when moving
        const bobFreq = 8.0; // Hz
        const moveAmt = THREE.MathUtils.clamp(speed / this.player.speed, 0, 1);
        this.swordBobTime += dt * bobFreq * (0.25 + 0.75 * moveAmt);

        // Bob amplitudes (reduced while dragging)
        const dragFactor = this.swordDrag.isDragging ? 0.2 : 1.0;
        const bobX = Math.sin(this.swordBobTime) * 6 * moveAmt * dragFactor;   // px
        const bobY = Math.abs(Math.cos(this.swordBobTime * 0.9)) * 10 * moveAmt * dragFactor; // px
        const rotZ = Math.sin(this.swordBobTime * 0.8) * 4 * moveAmt * dragFactor; // deg

        // Camera sway based on rotation delta (reduced while dragging)
        const current = this.camera.quaternion.clone();
        const deltaQ = current.clone().multiply(this.lastCamQuat.clone().invert());
        const e = new THREE.Euler().setFromQuaternion(deltaQ, 'YXZ');
        this.lastCamQuat.copy(current);

        const yawDeg = THREE.MathUtils.radToDeg(e.y);   // left/right turn
        const pitchDeg = THREE.MathUtils.radToDeg(e.x); // up/down look

        const swayFactor = this.swordDrag.isDragging ? 0.3 : 1.0;
        const swayX = THREE.MathUtils.clamp(-yawDeg * 0.6, -14, 14) * swayFactor;
        const swayY = THREE.MathUtils.clamp(pitchDeg * 0.5, -10, 10) * swayFactor;
        const swayR = THREE.MathUtils.clamp(-yawDeg * 0.5, -10, 10) * swayFactor;

        // Idle breathing when not moving (disabled while dragging)
        const t = performance.now() * 0.001;
        const idleY = this.swordDrag.isDragging ? 0 : Math.sin(t * 1.5) * 2;

        // Compose final transform
        const tx = this.swordBase.tx + bobX + swayX + this.swordDrag.dx;
        const ty = this.swordBase.ty + (moveAmt > 0.02 ? bobY : idleY) + swayY + this.swordDrag.dy;
        const rz = this.swordBase.rz + rotZ + swayR + this.swordDrag.dr;

        this.swordEl.style.transform = `translate(${tx}px, ${ty}px) rotate(${rz}deg)`;
        this.swordEl.style.opacity = 0.98;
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