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
        this.animate();
        
        this.hideLoadingScreen();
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
        
        // Apply mobile inputs BEFORE player update so the latest camera yaw and movement
        // affect this frame's movement direction. This fixes "left analog while rotating" issues.
        this.mobileControls.update(deltaTime);

        // Now update player using inputs already applied
        this.player.update(deltaTime);

        this.lightingSystem.update(deltaTime);
        this.world.update(deltaTime, this.player.getPosition());
        
        this.updateUI();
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