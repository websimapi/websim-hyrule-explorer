import * as THREE from 'three';

export class World {
    constructor(scene) {
        this.scene = scene;
        this.interactables = [];
        this.loadingManager = new THREE.LoadingManager();
        this.textureLoader = new THREE.TextureLoader(this.loadingManager);
    }
    
    async generate() {
        this.createTerrain();
        this.createTrees();
        this.createStructures();
        this.createWater();
        this.createInteractables();
    }
    
    createTerrain() {
        // Create ground plane
        const groundGeometry = new THREE.PlaneGeometry(200, 200, 64, 64);
        
        // Add some noise to create hills
        const vertices = groundGeometry.attributes.position.array;
        for (let i = 0; i < vertices.length; i += 3) {
            const x = vertices[i];
            const z = vertices[i + 2];
            vertices[i + 1] = Math.sin(x * 0.1) * Math.cos(z * 0.1) * 3 + Math.random() * 0.5;
        }
        groundGeometry.attributes.position.needsUpdate = true;
        groundGeometry.computeVertexNormals();
        
        const groundMaterial = new THREE.MeshLambertMaterial({ 
            color: 0x3A5F3A,
            wireframe: false 
        });
        
        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);
    }
    
    createTrees() {
        for (let i = 0; i < 50; i++) {
            const tree = this.createTree();
            const x = (Math.random() - 0.5) * 180;
            const z = (Math.random() - 0.5) * 180;
            const y = Math.sin(x * 0.1) * Math.cos(z * 0.1) * 3;
            
            tree.position.set(x, y, z);
            this.scene.add(tree);
        }
    }
    
    createTree() {
        const group = new THREE.Group();
        
        // Trunk
        const trunkGeometry = new THREE.CylinderGeometry(0.3, 0.5, 4);
        const trunkMaterial = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
        trunk.position.y = 2;
        trunk.castShadow = true;
        group.add(trunk);
        
        // Leaves
        const leavesGeometry = new THREE.SphereGeometry(3, 8, 8);
        const leavesMaterial = new THREE.MeshLambertMaterial({ color: 0x228B22 });
        const leaves = new THREE.Mesh(leavesGeometry, leavesMaterial);
        leaves.position.y = 5;
        leaves.castShadow = true;
        group.add(leaves);
        
        return group;
    }
    
    createStructures() {
        // Create some ruins/structures
        for (let i = 0; i < 8; i++) {
            const structure = this.createRuin();
            const x = (Math.random() - 0.5) * 150;
            const z = (Math.random() - 0.5) * 150;
            const y = Math.sin(x * 0.1) * Math.cos(z * 0.1) * 3;
            
            structure.position.set(x, y, z);
            this.scene.add(structure);
        }
    }
    
    createRuin() {
        const group = new THREE.Group();
        const stoneMaterial = new THREE.MeshLambertMaterial({ color: 0x808080 });
        
        // Create pillars
        for (let i = 0; i < 4; i++) {
            const pillarGeometry = new THREE.CylinderGeometry(0.8, 1, 6);
            const pillar = new THREE.Mesh(pillarGeometry, stoneMaterial);
            
            const angle = (i / 4) * Math.PI * 2;
            pillar.position.x = Math.cos(angle) * 4;
            pillar.position.z = Math.sin(angle) * 4;
            pillar.position.y = 3;
            pillar.castShadow = true;
            
            group.add(pillar);
        }
        
        // Central platform
        const platformGeometry = new THREE.CylinderGeometry(5, 5, 0.5);
        const platform = new THREE.Mesh(platformGeometry, stoneMaterial);
        platform.position.y = 0.25;
        platform.receiveShadow = true;
        group.add(platform);
        
        return group;
    }
    
    createWater() {
        // Create a small pond
        const waterGeometry = new THREE.CircleGeometry(8, 32);
        const waterMaterial = new THREE.MeshLambertMaterial({ 
            color: 0x4169E1,
            transparent: true,
            opacity: 0.8
        });
        
        const water = new THREE.Mesh(waterGeometry, waterMaterial);
        water.rotation.x = -Math.PI / 2;
        water.position.set(20, 0.1, 30);
        this.scene.add(water);
    }
    
    createInteractables() {
        // Create treasure chests
        for (let i = 0; i < 5; i++) {
            const chest = this.createTreasureChest();
            const x = (Math.random() - 0.5) * 100;
            const z = (Math.random() - 0.5) * 100;
            const y = Math.sin(x * 0.1) * Math.cos(z * 0.1) * 3;
            
            chest.position.set(x, y + 1, z);
            chest.userData = { type: 'chest', interactable: true };
            
            this.interactables.push(chest);
            this.scene.add(chest);
        }
    }
    
    createTreasureChest() {
        const group = new THREE.Group();
        
        // Chest body
        const bodyGeometry = new THREE.BoxGeometry(2, 1, 1);
        const bodyMaterial = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
        const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
        body.castShadow = true;
        group.add(body);
        
        // Chest lid
        const lidGeometry = new THREE.BoxGeometry(2.1, 0.2, 1.1);
        const lid = new THREE.Mesh(lidGeometry, bodyMaterial);
        lid.position.y = 0.6;
        lid.castShadow = true;
        group.add(lid);
        
        // Gold trim
        const trimGeometry = new THREE.BoxGeometry(2.2, 0.1, 1.2);
        const trimMaterial = new THREE.MeshLambertMaterial({ color: 0xDAA520 });
        const trim = new THREE.Mesh(trimGeometry, trimMaterial);
        trim.position.y = 0.55;
        group.add(trim);
        
        return group;
    }
    
    getNearbyInteractables(playerPosition, radius = 3) {
        return this.interactables.filter(obj => {
            const distance = obj.position.distanceTo(playerPosition);
            return distance <= radius;
        });
    }
    
    update(deltaTime, playerPosition) {
        // Animate water
        this.scene.traverse((child) => {
            if (child.material && child.material.color && 
                child.material.color.getHex() === 0x4169E1) {
                child.position.y = 0.1 + Math.sin(Date.now() * 0.001) * 0.1;
            }
        });
        
        // Animate treasure chests (gentle bob)
        this.interactables.forEach((chest, index) => {
            const time = Date.now() * 0.001 + index;
            chest.position.y = chest.userData.baseY || chest.position.y;
            chest.userData.baseY = chest.userData.baseY || chest.position.y;
            chest.position.y = chest.userData.baseY + Math.sin(time) * 0.1;
        });
    }
}

