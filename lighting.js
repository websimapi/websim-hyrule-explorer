import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export class LightingSystem {
    constructor(scene) {
        this.scene = scene;
        this.timeOfDay = 12; // Start at noon
        this.dayDuration = 120; // 2 minutes per day
        this.sun = new THREE.Vector3();

        this.createLights();
    }
    
    createLights() {
        // Use HemisphereLight for more natural ambient
        this.hemiLight = new THREE.HemisphereLight(0xb1e1ff, 0x1b3a1a, 0.35);
        this.scene.add(this.hemiLight);
        
        // Directional light (sun)
        this.directionalLight = new THREE.DirectionalLight(0xffffff, 1);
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
        this.directionalLight.shadow.bias = -0.00015;
        this.directionalLight.shadow.normalBias = 0.02;
        
        this.scene.add(this.directionalLight);
        
        // Point lights for atmospheric effect
        this.createAtmosphericLights();
        
        // Procedural Sky
        this.sky = new Sky();
        this.sky.scale.setScalar(450000);
        this.scene.add(this.sky);
        this.sky.material.uniforms['turbidity'].value = 10;
        this.sky.material.uniforms['rayleigh'].value = 1.5;
        this.sky.material.uniforms['mieCoefficient'].value = 0.005;
        this.sky.material.uniforms['mieDirectionalG'].value = 0.7;
        
        // Initial setup
        this.updateLighting();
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
                opacity: 0.7
            });
            const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
            sphere.position.copy(light.position);
            
            this.mysticalLights.push({ light, sphere, baseY: light.position.y });
            this.scene.add(light);
            this.scene.add(sphere);
        }
    }
    
    update(deltaTime) {
        // Update time of day
        this.timeOfDay += (24 / this.dayDuration) * deltaTime;
        if (this.timeOfDay >= 24) this.timeOfDay -= 24;
        
        this.updateLighting();
        this.animateMysticalLights(deltaTime);
    }
    
    updateLighting() {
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
        // Update sky sun position
        this.sun.setFromSphericalCoords(1, Math.acos(Math.max(-1, Math.min(1, sunHeight))), sunAngle);
        this.sky.material.uniforms['sunPosition'].value.copy(this.sun);
        
        // Update light intensity and color based on time
        let intensity, color, hemiSky, hemiGround, fogColor;
        
        if (hour >= 6 && hour <= 18) {
            // Daytime
            const dayProgress = (hour - 6) / 12;
            intensity = 0.8 + 0.4 * Math.sin(dayProgress * Math.PI);
            color = new THREE.Color().setHSL(0.12, 0.25, 0.95);
            hemiSky = new THREE.Color(0xb1e1ff);
            hemiGround = new THREE.Color(0x1b3a1a);
            fogColor = new THREE.Color(0x87CEEB);
        } else {
            // Nighttime
            intensity = 0.12;
            color = new THREE.Color(0x9bb0ff);
            hemiSky = new THREE.Color(0x0b1d3a);
            hemiGround = new THREE.Color(0x0a1a0f);
            fogColor = new THREE.Color(0x0b1d3a);
        }
        
        this.directionalLight.intensity = intensity;
        this.directionalLight.color = color;
        this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, hour >= 6 && hour <= 18 ? 0.5 : 0.2, 0.1);
        this.hemiLight.color.copy(hemiSky);
        this.hemiLight.groundColor.copy(hemiGround);
        
        // Update fog
        this.scene.fog.color.lerp(fogColor, 0.2);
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