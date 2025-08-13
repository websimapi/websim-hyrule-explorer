import * as THREE from 'three';

export class LightingSystem {
    constructor(scene) {
        this.scene = scene;
        this.timeOfDay = 12; // Start at noon
        this.dayDuration = 120; // 2 minutes per day
        
        this.createLights();
    }
    
    createLights() {
        // Ambient light
        this.ambientLight = new THREE.AmbientLight(0x404040, 0.3);
        this.scene.add(this.ambientLight);
        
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
        this.directionalLight.shadow.bias = -0.0001;
        
        this.scene.add(this.directionalLight);
        
        // Point lights for atmospheric effect
        this.createAtmosphericLights();
        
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
        
        // Update light intensity and color based on time
        let intensity, color, ambientIntensity, ambientColor;
        
        if (hour >= 6 && hour <= 18) {
            // Daytime
            const dayProgress = (hour - 6) / 12;
            intensity = 0.8 + 0.4 * Math.sin(dayProgress * Math.PI);
            color = new THREE.Color().setHSL(0.1, 0.1, 1);
            ambientIntensity = 0.3 + 0.2 * Math.sin(dayProgress * Math.PI);
            ambientColor = new THREE.Color(0x87CEEB);
        } else {
            // Nighttime
            intensity = 0.1;
            color = new THREE.Color(0x4169E1);
            ambientIntensity = 0.1;
            ambientColor = new THREE.Color(0x191970);
        }
        
        this.directionalLight.intensity = intensity;
        this.directionalLight.color = color;
        this.ambientLight.intensity = ambientIntensity;
        this.ambientLight.color = ambientColor;
        
        // Update fog
        if (hour >= 6 && hour <= 18) {
            this.scene.fog.color.setHex(0x87CEEB);
        } else {
            this.scene.fog.color.setHex(0x191970);
        }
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

