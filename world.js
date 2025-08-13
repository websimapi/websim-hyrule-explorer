import * as THREE from 'three';

export class World {
    constructor(scene) {
        this.scene = scene;
        this.interactables = [];
        this.loadingManager = new THREE.LoadingManager();
        this.textureLoader = new THREE.TextureLoader(this.loadingManager);
        
        // Preload textures
        this.textures = {};
        this.textures.grass = this.textureLoader.load('grass_texture.png', (tex) => {
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(16, 16);
            tex.colorSpace = THREE.SRGBColorSpace;
        });
        this.textures.wood = this.textureLoader.load('wood_texture.png', (tex) => {
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.colorSpace = THREE.SRGBColorSpace;
        });
        this.textures.stone = this.textureLoader.load('stone_texture.png', (tex) => {
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.colorSpace = THREE.SRGBColorSpace;
        });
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
        const groundGeometry = new THREE.PlaneGeometry(200, 200, 128, 128);
        
        // Add some noise to create hills
        const pos = groundGeometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            const h = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 3 + Math.sin((x + z) * 0.03) * 1.5;
            pos.setY(i, h);
        }
        pos.needsUpdate = true;
        groundGeometry.computeVertexNormals();
        
        const groundMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x7ab36b,
            map: this.textures.grass,
            roughness: 1.0,
            metalness: 0.0
        });
        
        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        ground.userData.isGround = true;
        ground.userData.isCollider = true;
        this.scene.add(ground);
        this.ground = ground;
    }
    
    createTrees() {
        for (let i = 0; i < 50; i++) {
            const tree = this.createTree();
            const x = (Math.random() - 0.5) * 180;
            const z = (Math.random() - 0.5) * 180;
            const y = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 3 + Math.sin((x + z) * 0.03) * 1.5;
            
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
        // Create some ruins/structures
        for (let i = 0; i < 8; i++) {
            const structure = this.createRuin();
            const x = (Math.random() - 0.5) * 150;
            const z = (Math.random() - 0.5) * 150;
            const y = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 3 + Math.sin((x + z) * 0.03) * 1.5;
            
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
        // Create a small pond
        const waterGeometry = new THREE.CircleGeometry(8, 48);
        const waterMaterial = new THREE.MeshPhysicalMaterial({ 
            color: 0x4169E1,
            transparent: true,
            opacity: 0.7,
            roughness: 0.2,
            transmission: 0.6,
            thickness: 0.2,
            metalness: 0.0
        });
        
        const water = new THREE.Mesh(waterGeometry, waterMaterial);
        water.rotation.x = -Math.PI / 2;
        water.position.set(20, 0.1, 30);
        water.receiveShadow = false;
        this.scene.add(water);
        this.water = water;
    }
    
    createInteractables() {
        // Create treasure chests
        for (let i = 0; i < 5; i++) {
            const chest = this.createTreasureChest();
            const x = (Math.random() - 0.5) * 100;
            const z = (Math.random() - 0.5) * 100;
            const y = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 3 + Math.sin((x + z) * 0.03) * 1.5;
            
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
        // Animate water gentle bob
        if (this.water) {
            this.water.position.y = 0.1 + Math.sin(Date.now() * 0.001) * 0.05;
        }
        
        // Animate treasure chests (gentle bob)
        this.interactables.forEach((chest, index) => {
            const time = Date.now() * 0.001 + index;
            chest.position.y = (chest.userData.baseY || chest.position.y) + Math.sin(time) * 0.05;
        });
    }
}