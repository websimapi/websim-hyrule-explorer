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
        this.renderer.toneMappingExposure = 1.2;
        
        // Setup scene
        this.scene.fog = new THREE.Fog(0x87CEEB, 50, 200);
        
        // Initialize systems
        await this.loadGame();
        
        this.setupEventListeners();
        this.animate();
        
        this.hideLoadingScreen();
    }
    
    async loadGame() {
        // Initialize lighting
        this.updateLoadingProgress(10, "Initializing lighting...");
        this.lightingSystem = new LightingSystem(this.scene);
        
        // Initialize world
        this.updateLoadingProgress(30, "Generating world...");
        this.world = new World(this.scene);
        await this.world.generate();
        
        // Initialize player
        this.updateLoadingProgress(60, "Creating player...");
        this.player = new Player(this.scene, this.camera);
        this.player.setPosition(0, 2, 0);
        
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
        
        document.addEventListener('click', () => {
            if (this.isLoading) return;
            document.body.requestPointerLock();
        });
    }
    
    toggleInventory() {
        const inventory = document.getElementById('inventory');
        inventory.classList.toggle('hidden');
    }
    
    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    
    update() {
        if (this.isLoading) return;
        
        const deltaTime = this.clock.getDelta();
        
        this.player.update(deltaTime);
        this.lightingSystem.update(deltaTime);
        this.world.update(deltaTime, this.player.getPosition());
        this.mobileControls.update(deltaTime);
        
        this.updateUI();
    }
    
    updateUI() {
        // Update health bar
        const healthPercent = (this.player.health / this.player.maxHealth) * 100;
        document.getElementById('healthFill').style.width = healthPercent + '%';
        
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

