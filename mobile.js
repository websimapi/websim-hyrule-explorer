import nipplejs from 'nipplejs';

export class MobileControls {
    constructor(player) {
        this.player = player;
        this.isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        
        this.movementInput = { x: 0, z: 0 };
        this.cameraInput = { x: 0, y: 0 };
        // Boost camera look speed on mobile; higher = faster turning
        this.cameraSensitivity = 2.8;
        
        if (this.isMobile) {
            this.setupMobileControls();
        }
    }
    
    setupMobileControls() {
        // Movement joystick
        this.movementJoystick = nipplejs.create({
            zone: document.getElementById('movementJoystick'),
            mode: 'static',
            position: { left: '50%', top: '50%' },
            color: 'rgba(218, 165, 32, 0.8)',
            size: 100
        });
        
        this.movementJoystick.on('move', (evt, data) => {
            const force = Math.min(data.force, 1);
            const angle = data.angle.radian;
            
            this.movementInput.x = Math.cos(angle) * force;
            this.movementInput.z = -Math.sin(angle) * force;
        });
        
        this.movementJoystick.on('end', () => {
            this.movementInput.x = 0;
            this.movementInput.z = 0;
        });
        
        // Camera joystick
        this.cameraJoystick = nipplejs.create({
            zone: document.getElementById('cameraJoystick'),
            mode: 'static',
            position: { left: '50%', top: '50%' },
            color: 'rgba(218, 165, 32, 0.8)',
            size: 100
        });
        
        this.cameraJoystick.on('move', (evt, data) => {
            // Keep raw unit vector scaled by force; apply sensitivity in update for smoother control
            const force = Math.min(data.force, 1);
            const angle = data.angle.radian;

            // Non-linear ramp for precision near center but faster at edges
            const gain = Math.pow(force, 0.8); // slight boost while keeping fine control
            this.cameraInput.x = Math.cos(angle) * gain;
            this.cameraInput.y = Math.sin(angle) * gain;
        });
        
        this.cameraJoystick.on('end', () => {
            this.cameraInput.x = 0;
            this.cameraInput.y = 0;
        });
        
        // Touch buttons
        document.getElementById('jumpButton').addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.player.jump();
        });
        
        document.getElementById('interactButton').addEventListener('touchstart', (e) => {
            e.preventDefault();
            // Interaction logic would go here
        });
    }
    
    update(deltaTime) {
        if (!this.isMobile) return;
        
        // Apply movement input
        if (Math.abs(this.movementInput.x) > 0.1 || Math.abs(this.movementInput.z) > 0.1) {
            this.player.setMovementDirection(this.movementInput.x, this.movementInput.z);
        } else {
            // Prevent drift when joysticks are centered
            this.player.setMovementDirection(0, 0);
        }
        
        // Apply camera input (boosted sensitivity and a higher scaling to feel snappier)
        if (Math.abs(this.cameraInput.x) > 0.05 || Math.abs(this.cameraInput.y) > 0.05) {
            // Scale with frame rate normalization and sensitivity
            const scale = this.cameraSensitivity * deltaTime * 120; // previously ~60; now ~2x base plus sensitivity
            this.player.setCameraRotation(this.cameraInput.x * scale, this.cameraInput.y * scale);
        }
    }
}