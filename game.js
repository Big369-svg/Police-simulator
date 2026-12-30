// game.js - Driving Physics, AI Traffic & Pursuits, Siren Audio, and Game Loop

class PoliceSimulator {
    constructor() {
        this.container = document.getElementById('game-container');
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 600);
        
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.container.appendChild(this.renderer.domElement);

        this.world = new PoliceWorld(this.scene);
        this.player = this.world.createVehicle(true, 0x0f172a);
        this.player.position.set(0, 0, 0);

        // Vehicle Physics State
        this.speed = 0;
        this.maxSpeed = 1.45;
        this.acceleration = 0.025;
        this.friction = 0.982;
        this.turnSpeed = 0.036;

        // Controls & Camera
        this.keys = {};
        this.cameraMode = 0; // 0 = Third-Person Chase, 1 = Hood Cam
        this.isRunning = false;

        // Siren & Audio
        this.sirenOn = false;
        this.audioCtx = null;
        this.sirenOsc = null;
        this.sirenGain = null;

        // Gameplay & AI Traffic
        this.score = 0;
        this.stops = 0;
        this.traffic = [];
        this.activeSuspect = null;
        this.clock = new THREE.Clock();

        this.spawnTraffic(14);
        this.bindEvents();
        this.animate();
    }

    initAudio() {
        if (!this.audioCtx) {
            this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            this.sirenOsc = this.audioCtx.createOscillator();
            this.sirenGain = this.audioCtx.createGain();
            
            this.sirenOsc.type = 'sawtooth';
            this.sirenOsc.frequency.value = 650;
            this.sirenGain.gain.value = 0;

            this.sirenOsc.connect(this.sirenGain);
            this.sirenGain.connect(this.audioCtx.destination);
            this.sirenOsc.start();
        }
    }

    toggleSiren() {
        this.initAudio();
        this.sirenOn = !this.sirenOn;
        const statusEl = document.getElementById('siren-status');
        
        if (this.sirenOn) {
            statusEl.textContent = 'ACTIVE';
            statusEl.className = 'on';
            this.sirenGain.gain.setTargetAtTime(0.06, this.audioCtx.currentTime, 0.05);
        } else {
            statusEl.textContent = 'OFF';
            statusEl.className = 'off';
            this.sirenGain.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.05);
            const em = this.player.userData.emergency;
            em.redLight.intensity = 0;
            em.blueLight.intensity = 0;
            em.redMesh.material.color.setHex(0x330000);
            em.blueMesh.material.color.setHex(0x000033);
        }
    }

    spawnTraffic(count) {
        const colors = [0xdc2626, 0x2563eb, 0xd97706, 0x4b5563, 0xe2e8f0, 0x059669];
        const roads = [-150, -100, -50, 0, 50, 100, 150];

        for (let i = 0; i < count; i++) {
            const color = colors[Math.floor(Math.random() * colors.length)];
            const car = this.world.createVehicle(false, color);
            const isZAxis = Math.random() > 0.5;
            const roadCoord = roads[Math.floor(Math.random() * roads.length)];
            const posAlong = (Math.random() - 0.5) * 300;

            if (isZAxis) {
                car.position.set(roadCoord + 3.2, 0, posAlong);
                car.rotation.y = 0;
            } else {
                car.position.set(posAlong, 0, roadCoord - 3.2);
                car.rotation.y = Math.PI / 2;
            }

            this.traffic.push({
                mesh: car,
                speed: 0.35 + Math.random() * 0.25,
                isSuspect: false,
                pulledOver: false
            });
        }
        this.assignNewSuspect();
    }

    assignNewSuspect() {
        const candidates = this.traffic.filter(v => !v.pulledOver);
        if (candidates.length === 0) return;

        const target = candidates[Math.floor(Math.random() * candidates.length)];
        target.isSuspect = true;
        target.speed = 0.85;
        this.activeSuspect = target;

        const beacon = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.6, 0),
            new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: true })
        );
        beacon.position.set(0, 2.8, 0);
        target.mesh.add(beacon);
        target.beacon = beacon;

        document.getElementById('dispatch-text').textContent =
            'APB ALERT: Reckless driver spotted speeding in the grid. Intercept and press [F] with sirens active!';
        const status = document.getElementById('mission-status');
        status.textContent = 'STATUS: ACTIVE PURSUIT';
        status.className = 'status-pursuit';
    }

    attemptTrafficStop() {
        if (!this.activeSuspect) return;
        const dist = this.player.position.distanceTo(this.activeSuspect.mesh.position);

        if (dist < 18 && this.sirenOn) {
            this.activeSuspect.speed = 0;
            this.activeSuspect.isSuspect = false;
            this.activeSuspect.pulledOver = true;
            if (this.activeSuspect.beacon) {
                this.activeSuspect.mesh.remove(this.activeSuspect.beacon);
            }

            this.score += 250;
            this.stops += 1;
            document.getElementById('score-val').textContent = this.score;
            document.getElementById('stops-val').textContent = this.stops;

            document.getElementById('dispatch-text').textContent =
                'Suspect vehicle pulled over safely! +250 PTS. Stand by for next dispatch...';
            const status = document.getElementById('mission-status');
            status.textContent = 'STATUS: ON PATROL';
            status.className = 'status-patrol';

            this.activeSuspect = null;
            setTimeout(() => this.assignNewSuspect(), 4000);
        } else if (dist >= 18) {
            document.getElementById('dispatch-text').textContent =
                'Too far from suspect vehicle! Close the distance before initiating a stop.';
        } else if (!this.sirenOn) {
            document.getElementById('dispatch-text').textContent =
                'Activate emergency lights and siren [E] to pull over the suspect!';
        }
    }
    bindEvents() {
        window.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;
            if (!this.isRunning) return;

            if (e.code === 'KeyE') this.toggleSiren();
            if (e.code === 'KeyF') this.attemptTrafficStop();
            if (e.code === 'KeyC') this.cameraMode = (this.cameraMode + 1) % 2;
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });

        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });

        document.getElementById('start-btn').addEventListener('click', () => {
            document.getElementById('overlay').style.display = 'none';
            this.isRunning = true;
            this.initAudio();
        });
    }

    checkBuildingCollision(nextX, nextZ) {
        const margin = 1.6;
        for (const box of this.world.colliders) {
            if (
                nextX + margin > box.minX &&
                nextX - margin < box.maxX &&
                nextZ + margin > box.minZ &&
                nextZ - margin < box.maxZ
            ) {
                return true;
            }
        }
        return false;
    }

    updatePlayer(time) {
        if (!this.isRunning) return;

        if (this.keys['KeyW'] || this.keys['ArrowUp']) {
            this.speed = Math.min(this.speed + this.acceleration, this.maxSpeed);
        } else if (this.keys['KeyS'] || this.keys['ArrowDown']) {
            this.speed = Math.max(this.speed - this.acceleration * 1.2, -this.maxSpeed * 0.45);
        } else {
            this.speed *= this.friction;
        }

        if (this.keys['Space']) {
            this.speed *= 0.9;
        }

        if (Math.abs(this.speed) > 0.02) {
            const reverseFactor = this.speed >= 0 ? 1 : -1;
            if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
                this.player.rotation.y += this.turnSpeed * reverseFactor;
            }
            if (this.keys['KeyD'] || this.keys['ArrowRight']) {
                this.player.rotation.y -= this.turnSpeed * reverseFactor;
            }
        }

        const nextX = this.player.position.x + Math.sin(this.player.rotation.y) * this.speed;
        const nextZ = this.player.position.z + Math.cos(this.player.rotation.y) * this.speed;

        if (!this.checkBuildingCollision(nextX, nextZ)) {
            this.player.position.x = THREE.MathUtils.clamp(nextX, -380, 380);
            this.player.position.z = THREE.MathUtils.clamp(nextZ, -380, 380);
        } else {
            this.speed = -this.speed * 0.35;
        }

        const kmh = Math.round(Math.abs(this.speed) * 110);
        document.getElementById('speed-val').textContent = kmh;

        if (this.sirenOn) {
            const flash = Math.sin(time * 16) > 0;
            const em = this.player.userData.emergency;

            em.redLight.intensity = flash ? 3.5 : 0;
            em.blueLight.intensity = flash ? 0 : 3.5;
            em.redMesh.material.color.setHex(flash ? 0xff1e1e : 0x330000);
            em.blueMesh.material.color.setHex(flash ? 0x000033 : 0x1e90ff);

            if (this.sirenOsc && this.audioCtx) {
                const freq = 680 + Math.sin(time * 5) * 240;
                this.sirenOsc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
            }
        }
    }

    updateTraffic(time) {
        this.traffic.forEach(car => {
            if (car.beacon) {
                car.beacon.rotation.y += 0.05;
                car.beacon.position.y = 2.8 + Math.sin(time * 5) * 0.25;
            }

            if (car.speed === 0) return;

            car.mesh.position.x += Math.sin(car.mesh.rotation.y) * car.speed;
            car.mesh.position.z += Math.cos(car.mesh.rotation.y) * car.speed;

            if (car.mesh.position.x > 360) car.mesh.position.x = -360;
            if (car.mesh.position.x < -360) car.mesh.position.x = 360;
            if (car.mesh.position.z > 360) car.mesh.position.z = -360;
            if (car.mesh.position.z < -360) car.mesh.position.z = 360;
        });
    }

    updateCamera() {
        if (this.cameraMode === 0) {
            const offset = new THREE.Vector3(0, 4.8, -10.5);
            offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.player.rotation.y);
            const targetPos = this.player.position.clone().add(offset);
            this.camera.position.lerp(targetPos, 0.14);

            const lookTarget = this.player.position.clone().add(new THREE.Vector3(0, 1.5, 0));
            this.camera.lookAt(lookTarget);
        } else {
            const hoodOffset = new THREE.Vector3(0, 1.85, 0.6);
            hoodOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.player.rotation.y);
            this.camera.position.copy(this.player.position).add(hoodOffset);

            const forward = new THREE.Vector3(0, 1.6, 20);
            forward.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.player.rotation.y);
            this.camera.lookAt(this.player.position.clone().add(forward));
        }
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        const time = this.clock.getElapsedTime();

        this.updatePlayer(time);
        this.updateTraffic(time);
        this.updateCamera();

        this.renderer.render(this.scene, this.camera);
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new PoliceSimulator();
});
