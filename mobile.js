import nipplejs from 'nipplejs';

export class MobileControls {
    constructor(player) {
        this.player = player;
        this.isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        
        this.movementInput = { x: 0, z: 0 };
        this.cameraInput = { x: 0, y: 0 };
        // Increased camera look sensitivity for right analog
        this.cameraSensitivity = 5.0;
        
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
            size: 100,
            multitouch: true,          // allow simultaneous control with right stick
            maxNumberOfNipples: 2
        });
        
        this.movementJoystick.on('move', (evt, data) => {
            const force = Math.min(data.force ?? 0, 1);
            const angle = data.angle?.radian ?? 0;
            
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
            size: 100,
            multitouch: true,          // allow simultaneous control with left stick
            maxNumberOfNipples: 2
        });
        
        this.cameraJoystick.on('move', (evt, data) => {
            const force = Math.min(data.force ?? 0, 1);
            const angle = data.angle?.radian ?? 0;

            // Slightly stronger non-linear ramp for faster edge turns
            const gain = Math.pow(force, 0.75);
            this.cameraInput.x = Math.cos(angle) * gain;
            // Up should look up (non-inverted)
            this.cameraInput.y = -Math.sin(angle) * gain;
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
            // Interaction logic handled in game for consistency
            const keyEvent = new KeyboardEvent('keydown', { code: 'KeyE' });
            document.dispatchEvent(keyEvent);
        });
    }
    
    update(deltaTime) {
        if (!this.isMobile) return;
        
        // Apply movement input every frame (with a small deadzone)
        const mx = Math.abs(this.movementInput.x) > 0.05 ? this.movementInput.x : 0;
        const mz = Math.abs(this.movementInput.z) > 0.05 ? this.movementInput.z : 0;
        this.player.setMovementDirection(mx, mz);
        
        // Apply camera input with higher sensitivity and lower deadzone
        if (Math.abs(this.cameraInput.x) > 0.03 || Math.abs(this.cameraInput.y) > 0.03) {
            const scale = this.cameraSensitivity * deltaTime * 180;
            this.player.setCameraRotation(this.cameraInput.x * scale, this.cameraInput.y * scale);
        }
    }
}