import * as THREE from 'three';

export class Player {
    constructor(scene, camera) {
        this.scene = scene;
        this.camera = camera;
        
        this.position = new THREE.Vector3();
        this.velocity = new THREE.Vector3();
        this.direction = new THREE.Vector3();
        
        this.health = 100;
        this.maxHealth = 100;
        
        this.speed = 8;
        this.jumpSpeed = 10;
        this.mouseSensitivity = 0.002;
        
        this.keys = {};
        this.isGrounded = false;
        this.canJump = true;
        
        // Camera rotation
        this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
        this.PI_2 = Math.PI / 2;
        
        this.raycaster = new THREE.Raycaster();
        
        this.createPlayerMesh();
        this.setupCamera();
    }
    
    createPlayerMesh() {
        // Create a simple player representation (not visible in first person)
        const geometry = new THREE.CapsuleGeometry(0.5, 1.8);
        const material = new THREE.MeshLambertMaterial({ color: 0x4CAF50 });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.position.copy(this.position);
        this.mesh.castShadow = true;
        this.scene.add(this.mesh);
    }
    
    setupCamera() {
        this.camera.position.set(0, 1.8, 0);
    }
    
    setPosition(x, y, z) {
        this.position.set(x, y, z);
        this.mesh.position.copy(this.position);
        this.camera.position.copy(this.position);
        this.camera.position.y += 1.8;
    }
    
    getPosition() {
        return this.position.clone();
    }
    
    handleKeyDown(event) {
        this.keys[event.code] = true;
        
        if (event.code === 'Space' && this.isGrounded && this.canJump) {
            this.jump();
        }
    }
    
    handleKeyUp(event) {
        this.keys[event.code] = false;
    }
    
    handleMouseMove(event) {
        if (document.pointerLockElement === document.body) {
            this.euler.setFromQuaternion(this.camera.quaternion);
            
            this.euler.y -= event.movementX * this.mouseSensitivity;
            this.euler.x -= event.movementY * this.mouseSensitivity;
            
            // Clamp vertical rotation to prevent over-rotation
            this.euler.x = Math.max(-this.PI_2, Math.min(this.PI_2, this.euler.x));
            
            this.camera.quaternion.setFromEuler(this.euler);
        }
    }
    
    jump() {
        this.velocity.y = this.jumpSpeed;
        this.isGrounded = false;
        this.canJump = false;
        
        setTimeout(() => {
            this.canJump = true;
        }, 200);
    }
    
    checkGrounded() {
        this.raycaster.set(this.position, new THREE.Vector3(0, -1, 0));
        const intersects = this.raycaster.intersectObjects(this.scene.children, true);
        
        if (intersects.length > 0 && intersects[0].distance < 1.1) {
            this.isGrounded = true;
            if (this.velocity.y < 0) {
                this.velocity.y = 0;
                this.position.y = intersects[0].point.y + 1;
            }
        } else {
            this.isGrounded = false;
        }
    }
    
    update(deltaTime) {
        this.handleMovement(deltaTime);
        this.checkGrounded();
        this.applyGravity(deltaTime);
        
        // Update positions
        this.position.add(this.velocity.clone().multiplyScalar(deltaTime));
        this.mesh.position.copy(this.position);
        
        this.camera.position.copy(this.position);
        this.camera.position.y += 1.8;
        
        // Prevent falling through world
        if (this.position.y < -10) {
            this.setPosition(0, 5, 0);
            this.health -= 10;
        }
    }
    
    handleMovement(deltaTime) {
        this.direction.set(0, 0, 0);
        
        if (this.keys['KeyW'] || this.keys['ArrowUp']) {
            this.direction.z -= 1;
        }
        if (this.keys['KeyS'] || this.keys['ArrowDown']) {
            this.direction.z += 1;
        }
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
            this.direction.x -= 1;
        }
        if (this.keys['KeyD'] || this.keys['ArrowRight']) {
            this.direction.x += 1;
        }
        
        if (this.direction.length() > 0) {
            this.direction.normalize();
            this.direction.applyQuaternion(this.camera.quaternion);
            this.direction.y = 0;
            this.direction.normalize();
            
            this.velocity.x = this.direction.x * this.speed;
            this.velocity.z = this.direction.z * this.speed;
        } else {
            this.velocity.x *= 0.8;
            this.velocity.z *= 0.8;
        }
    }
    
    applyGravity(deltaTime) {
        if (!this.isGrounded) {
            this.velocity.y -= 25 * deltaTime;
        }
    }
    
    // Mobile control methods
    setMovementDirection(x, z) {
        this.direction.set(x, 0, z);
    }
    
    setCameraRotation(deltaX, deltaY) {
        this.euler.setFromQuaternion(this.camera.quaternion);
        
        this.euler.y -= deltaX * this.mouseSensitivity * 2;
        this.euler.x -= deltaY * this.mouseSensitivity * 2;
        
        this.euler.x = Math.max(-this.PI_2, Math.min(this.PI_2, this.euler.x));
        
        this.camera.quaternion.setFromEuler(this.euler);
    }
}

