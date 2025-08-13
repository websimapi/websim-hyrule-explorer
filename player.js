import * as THREE from 'three';

export class Player {
    constructor(scene, camera, getHeightAt = null) {
        this.scene = scene;
        this.camera = camera;
        this.getHeightAt = getHeightAt;
        
        this.position = new THREE.Vector3();
        this.velocity = new THREE.Vector3();
        this.direction = new THREE.Vector3();
        this.mobileDirection = new THREE.Vector2(0, 0);
        
        this.health = 100;
        this.maxHealth = 100;
        
        this.speed = 8;
        this.acceleration = 40;
        this.deceleration = 20;
        this.jumpSpeed = 9.5;
        this.mouseSensitivity = 0.002;
        
        this.keys = {};
        this.isGrounded = false;
        this.canJump = true;
        
        // Player collider params
        this.bodyHeight = 1.8;   // standing height
        this.bodyRadius = 0.4;   // approx capsule radius
        this.eyeHeight = 1.6;    // camera offset
        
        // Camera rotation
        this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
        this.PI_2 = Math.PI / 2;
        
        this.raycaster = new THREE.Raycaster();
        this.groundCheckOffset = new THREE.Vector3(0, this.bodyHeight * 0.5, 0);
        
        this.createPlayerMesh();
        this.setupCamera();
    }
    
    createPlayerMesh() {
        // Simple capsule as a collider proxy (we'll ignore it in raycasts)
        const geometry = new THREE.CapsuleGeometry(this.bodyRadius, Math.max(0.2, this.bodyHeight - 2 * this.bodyRadius), 4, 8);
        const material = new THREE.MeshLambertMaterial({ color: 0x4CAF50 });
        material.visible = false; // hide in first person
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.userData.isPlayer = true;
        this.mesh.position.copy(this.position);
        this.mesh.castShadow = true;
        this.scene.add(this.mesh);
    }
    
    setupCamera() {
        this.camera.position.set(0, this.eyeHeight, 0);
    }
    
    setPosition(x, y, z) {
        this.position.set(x, y, z);
        this.mesh.position.copy(this.position);
        this.camera.position.copy(this.position).add(new THREE.Vector3(0, this.eyeHeight, 0));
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
        // Respond to movement while any element is pointer-locked (we request lock on the canvas)
        if (document.pointerLockElement) {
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
    
    checkGroundedWithSampler() {
        if (!this.getHeightAt) return false;
        const groundY = this.getHeightAt(this.position.x, this.position.z);
        const desiredY = groundY + this.bodyHeight * 0.5;
        const dist = this.position.y - desiredY;

        // If we're at or below the ground (with a small tolerance), snap and mark grounded
        if (dist <= 0.08) {
            this.isGrounded = true;
            if (this.velocity.y < 0) this.velocity.y = 0;
            this.position.y = desiredY;
            return true;
        }

        // Close to ground and descending: consider grounded to avoid tunneling
        if (dist < 0.3 && this.velocity.y <= 0) {
            this.isGrounded = true;
            this.position.y = desiredY;
            this.velocity.y = 0;
            return true;
        }

        this.isGrounded = false;
        return false;
    }

    checkGroundedWithRay() {
        // Cast a ray from above the player's center downward
        const origin = this.position.clone().add(this.groundCheckOffset);
        this.raycaster.set(origin, new THREE.Vector3(0, -1, 0));
        this.raycaster.far = Math.max(10, this.bodyHeight + 20.0); // ensure we reach sloped/low terrain
        
        // Intersect against all, but ignore the player mesh
        const intersects = this.raycaster.intersectObjects(this.scene.children, true)
            .filter(i => i.object && !i.object.userData.isPlayer);
        
        if (intersects.length > 0) {
            const hit = intersects[0];
            const groundY = hit.point.y;
            const desiredY = groundY + this.bodyHeight * 0.5;
            const dist = this.position.y - desiredY;

            if (dist <= 0.08) {
                this.isGrounded = true;
                if (this.velocity.y < 0) this.velocity.y = 0;
                this.position.y = desiredY;
            } else {
                this.isGrounded = false;
            }
        } else {
            this.isGrounded = false;
        }
    }
    
    checkGrounded() {
        // Prefer deterministic sampler when available
        if (this.checkGroundedWithSampler()) return;
        // Fallback to raycast
        this.checkGroundedWithRay();
    }
    
    update(deltaTime) {
        this.handleMovement(deltaTime);
        this.applyGravity(deltaTime);

        // Grounding before integrating too far
        this.checkGrounded();
        
        // Integrate velocity
        this.position.addScaledVector(this.velocity, deltaTime);

        // Clamp to ground after integration to avoid tunneling on steep slopes
        if (this.getHeightAt) {
            const groundY = this.getHeightAt(this.position.x, this.position.z);
            const desiredY = groundY + this.bodyHeight * 0.5;
            if (this.position.y < desiredY) {
                this.position.y = desiredY;
                this.velocity.y = Math.max(0, this.velocity.y);
                this.isGrounded = true;
            }
        }

        // Sync mesh
        this.mesh.position.copy(this.position);
        
        // Camera follows head
        const camPos = this.position.clone();
        camPos.y += this.eyeHeight;
        this.camera.position.copy(camPos);
        
        // Prevent falling through world: reset to local ground instead of a magic number
        if (this.position.y < -50) {
            const groundY = this.getHeightAt ? this.getHeightAt(this.position.x, this.position.z) : 0;
            this.setPosition(this.position.x, groundY + this.bodyHeight * 0.5 + 0.5, this.position.z);
            this.health = Math.max(0, this.health - 10);
            this.velocity.set(0, 0, 0);
        }
    }
    
    handleMovement(deltaTime) {
        // Aggregate input
        const input = new THREE.Vector2(0, 0); // x: right, y: forward

        // Keyboard input (WASD/Arrows)
        if (this.keys['KeyW'] || this.keys['ArrowUp']) input.y += 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) input.y -= 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) input.x -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) input.x += 1;

        // Merge with mobile analog (already in screen space right/forward)
        input.x += this.mobileDirection.x;
        input.y += this.mobileDirection.y;

        // Deadzone to prevent drift
        const deadzone = 0.08;
        if (Math.abs(input.x) < deadzone) input.x = 0;
        if (Math.abs(input.y) < deadzone) input.y = 0;

        if (input.lengthSq() > 0) {
            // Normalize input to keep speed consistent diagonally
            input.normalize();

            // Build camera-relative basis on the XZ plane
            const camForward = new THREE.Vector3();
            this.camera.getWorldDirection(camForward);
            camForward.y = 0;
            if (camForward.lengthSq() < 1e-6) {
                camForward.set(0, 0, -1); // fallback
            }
            camForward.normalize();

            const camRight = new THREE.Vector3().crossVectors(camForward, new THREE.Vector3(0, 1, 0)).normalize();

            // Desired world-space movement based on current camera orientation
            const moveDir = new THREE.Vector3()
                .addScaledVector(camRight, input.x)
                .addScaledVector(camForward, input.y);

            // Ensure horizontal only and normalize
            moveDir.y = 0;
            if (moveDir.lengthSq() > 0) moveDir.normalize();

            // Accelerate towards target velocity
            const targetVx = moveDir.x * this.speed;
            const targetVz = moveDir.z * this.speed;
            this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, this.acceleration, deltaTime);
            this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, this.acceleration, deltaTime);
        } else {
            // Decelerate when no input
            this.velocity.x = THREE.MathUtils.damp(this.velocity.x, 0, this.deceleration, deltaTime);
            this.velocity.z = THREE.MathUtils.damp(this.velocity.z, 0, this.deceleration, deltaTime);
        }
    }
    
    applyGravity(deltaTime) {
        if (!this.isGrounded) {
            this.velocity.y -= 25 * deltaTime;
        }
    }
    
    // Mobile control methods
    setMovementDirection(x, z) {
        // x: right, z: forward (screen space)
        this.mobileDirection.set(x, z);
    }
    
    setCameraRotation(deltaX, deltaY) {
        this.euler.setFromQuaternion(this.camera.quaternion);
        
        this.euler.y -= deltaX * this.mouseSensitivity;
        this.euler.x -= deltaY * this.mouseSensitivity;
        
        this.euler.x = Math.max(-this.PI_2, Math.min(this.PI_2, this.euler.x));
        
        this.camera.quaternion.setFromEuler(this.euler);
    }
}