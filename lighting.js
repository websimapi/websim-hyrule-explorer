import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export class LightingSystem {
    constructor(scene, renderer) {
        this.scene = scene;
        this.renderer = renderer;
        this.timeOfDay = 12; // Start at noon
        this.dayDuration = 120; // 2 minutes per day
        this.lastEnvUpdate = -Infinity;
        // We will generate the environment map once at init to avoid flashing
        this.envUpdateInterval = Infinity;

        // Set a stable background color to match fog (helps visibility if sky fails to render)
        this.scene.background = new THREE.Color(0x87CEEB);
        this.renderer.setClearColor(0x87CEEB, 1);

        this.pmremGen = new THREE.PMREMGenerator(this.renderer);
        this.currentEnvTarget = null;
        
        this.createLights();
        this.createSky();
        this.updateLighting(true);
        // Bake a single environment map once to avoid GPU thrash/flicker
        this.bakeEnvironment();
    }
    
    createLights() {
        // Ambient light
        this.ambientLight = new THREE.AmbientLight(0x404040, 0.25);
        this.scene.add(this.ambientLight);
        
        // Hemisphere light for natural sky/ground bounce
        this.hemisphereLight = new THREE.HemisphereLight(0xb1e1ff, 0x3d2f1b, 0.45);
        this.scene.add(this.hemisphereLight);
        
        // Directional light (sun)
        this.directionalLight = new THREE.DirectionalLight(0xffffff, 1.15);
        this.directionalLight.position.set(50, 50, 0);
        this.directionalLight.castShadow = true;
        
        // Shadow settings
        this.directionalLight.shadow.mapSize.width = 2048;
        this.directionalLight.shadow.mapSize.height = 2048;
        this.directionalLight.shadow.camera.near = 0.5;
        this.directionalLight.shadow.camera.far = 200;
        this.directionalLight.shadow.camera.left = -50;
        this.directionalLight.shadow.camera.right = 50;
        this.directionalLight.shadow.camera.top = 50;
        this.directionalLight.shadow.camera.bottom = -50;
        // Tweak to reduce shadow acne/flicker on terrain
        this.directionalLight.shadow.bias = -0.0005;
        this.directionalLight.shadow.normalBias = 0.02;
        
        this.scene.add(this.directionalLight);
        
        // Point lights for atmospheric effect
        this.createAtmosphericLights();
        
        // Initial setup
        this.updateLighting(true);
    }
    
    createSky() {
        this.sky = new Sky();
        this.sky.scale.setScalar(450000);
        this.scene.add(this.sky);
        
        // Default sky params
        this.sky.material.uniforms['turbidity'].value = 8;
        this.sky.material.uniforms['rayleigh'].value = 2.5;
        this.sky.material.uniforms['mieCoefficient'].value = 0.005;
        this.sky.material.uniforms['mieDirectionalG'].value = 0.8;
    }
    
    createAtmosphericLights() {
        // Create some mystical floating lights
        this.mysticalLights = [];
        
        for (let i = 0; i < 8; i++) {
            const light = new THREE.PointLight(0x87CEEB, 0.5, 10);
            light.position.set(
                (Math.random() - 0.5) * 100,
                3 + Math.random() * 5,
                (Math.random() - 0.5) * 100
            );
            
            // Create a visual representation
            const sphereGeometry = new THREE.SphereGeometry(0.2, 8, 8);
            const sphereMaterial = new THREE.MeshBasicMaterial({
                color: 0x87CEEB,
                transparent: true,
                opacity: 0.6,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            });
            const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
            sphere.position.copy(light.position);
            
            this.mysticalLights.push({ light, sphere, baseY: light.position.y });
            this.scene.add(light);
            this.scene.add(sphere);
        }
    }
    
    update(deltaTime) {
        // Update time of day (lights, sky uniforms, fog), but do NOT rebake env to avoid flashing
        this.timeOfDay += (24 / this.dayDuration) * deltaTime;
        if (this.timeOfDay >= 24) this.timeOfDay -= 24;
        
        this.updateLighting();
        this.animateMysticalLights(deltaTime);
    }
    
    updateLighting(forceEnvUpdate = false) {
        const hour = this.timeOfDay;
        
        // Calculate sun position
        const sunAngle = (hour / 24) * Math.PI * 2 - Math.PI / 2;
        const sunHeight = Math.sin(sunAngle);
        const sunDistance = Math.cos(sunAngle);
        
        this.directionalLight.position.set(
            sunDistance * 50,
            sunHeight * 50 + 10,
            0
        );
        
        // Update light intensity and color based on time
        let intensity, color, ambientIntensity, ambientColor;
        let hemiSky = new THREE.Color(), hemiGround = new THREE.Color();
        let fogNear = 50, fogFar = 220;
        
        if (hour >= 6 && hour <= 18) {
            // Daytime
            const dayProgress = (hour - 6) / 12;
            intensity = 0.8 + 0.4 * Math.sin(dayProgress * Math.PI);
            color = new THREE.Color().setHSL(0.1, 0.1, 1);
            ambientIntensity = 0.3 + 0.2 * Math.sin(dayProgress * Math.PI);
            ambientColor = new THREE.Color(0x87CEEB);
            hemiSky.set(0xb1e1ff);
            hemiGround.set(0x3d2f1b);
            fogNear = 60; fogFar = 260;
            // Keep background bright during day
            this.scene.background.setHex(0x87CEEB);
        } else {
            // Nighttime
            intensity = 0.2; // slightly brighter for visibility
            color = new THREE.Color(0x9bb3ff);
            ambientIntensity = 0.18; // slightly brighter for visibility
            ambientColor = new THREE.Color(0x0b1a3a);
            hemiSky.set(0x2a3b5f);
            hemiGround.set(0x0d0a07);
            fogNear = 40; fogFar = 180;
            // Dark blue background at night
            this.scene.background.setHex(0x191970);
        }
        
        this.directionalLight.intensity = intensity;
        this.directionalLight.color = color;
        this.ambientLight.intensity = ambientIntensity;
        this.ambientLight.color = ambientColor;
        this.hemisphereLight.color.copy(hemiSky);
        this.hemisphereLight.groundColor.copy(hemiGround);
        
        // Update fog
        if (this.scene.fog) {
            if (hour >= 6 && hour <= 18) {
                this.scene.fog.color.setHex(0x87CEEB);
            } else {
                this.scene.fog.color.setHex(0x191970);
            }
            this.scene.fog.near = fogNear;
            this.scene.fog.far = fogFar;
        }
        
        // Update procedural sky sun position (no env rebake here)
        if (this.sky) {
            const elevation = THREE.MathUtils.clamp(sunHeight * 90, -10, 88);
            const azimuth = ((sunDistance + 1) * 0.5) * 360;
            const phi = THREE.MathUtils.degToRad(90 - elevation);
            const theta = THREE.MathUtils.degToRad(azimuth);
            const sun = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
            this.sky.material.uniforms['sunPosition'].value.copy(sun);
        }
    }

    bakeEnvironment() {
        if (!this.sky) return;
        // Dispose previous target if any
        if (this.currentEnvTarget) {
            this.currentEnvTarget.dispose();
            this.currentEnvTarget = null;
        }
        // Create a new PMREM from the sky and KEEP it (do not dispose immediately)
        this.currentEnvTarget = this.pmremGen.fromScene(this.sky);
        this.scene.environment = this.currentEnvTarget.texture;
    }
    
    animateMysticalLights(deltaTime) {
        const time = Date.now() * 0.001;
        
        this.mysticalLights.forEach((lightObj, index) => {
            const offset = index * 2;
            
            // Gentle floating motion
            lightObj.light.position.y = lightObj.baseY + Math.sin(time + offset) * 0.5;
            lightObj.sphere.position.copy(lightObj.light.position);
            
            // Pulsing intensity
            lightObj.light.intensity = 0.3 + Math.sin(time * 2 + offset) * 0.2;
            lightObj.sphere.material.opacity = 0.5 + Math.sin(time * 2 + offset) * 0.2;
        });
    }
}