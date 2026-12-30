// world.js - 3D City Environment, Lighting, and Vehicle Models

class PoliceWorld {
    constructor(scene) {
        this.scene = scene;
        this.colliders = []; // Bounding boxes for buildings
        this.citySize = 400;
        this.blockSize = 50;
        this.roadWidth = 14;

        this.setupAtmosphereAndLights();
        this.buildCityGrid();
    }

    setupAtmosphereAndLights() {
        // Dusk / Golden-hour sky and atmospheric distance fog
        const skyColor = 0x1a2639;
        this.scene.background = new THREE.Color(skyColor);
        this.scene.fog = new THREE.FogExp2(skyColor, 0.0045);

        // Ambient hemisphere light (sky vs ground bounce)
        const hemiLight = new THREE.HemisphereLight(0x60a5fa, 0x1e293b, 0.75);
        hemiLight.position.set(0, 100, 0);
        this.scene.add(hemiLight);

        // Main Directional Sunlight with realistic shadows
        const dirLight = new THREE.DirectionalLight(0xffedd5, 1.1);
        dirLight.position.set(120, 180, 90);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        dirLight.shadow.camera.near = 10;
        dirLight.shadow.camera.far = 500;
        const d = 160;
        dirLight.shadow.camera.left = -d;
        dirLight.shadow.camera.right = d;
        dirLight.shadow.camera.top = d;
        dirLight.shadow.camera.bottom = -d;
        this.scene.add(dirLight);
    }

    createWindowTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');

        // Building facade base
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, 128, 256);

        // Grid of lit and unlit windows
        for (let y = 12; y < 244; y += 24) {
            for (let x = 12; x < 116; x += 26) {
                const isLit = Math.random() > 0.45;
                ctx.fillStyle = isLit ? '#fef08a' : '#0f172a';
                ctx.fillRect(x, y, 14, 14);
            }
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    buildCityGrid() {
        // Asphalt Ground Plane
        const groundGeo = new THREE.PlaneGeometry(this.citySize * 2, this.citySize * 2);
        const groundMat = new THREE.MeshStandardMaterial({
            color: 0x18181b,
            roughness: 0.85,
            metalness: 0.1
        });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);

        const buildingTex = this.createWindowTexture();
        const buildingMat = new THREE.MeshStandardMaterial({
            map: buildingTex,
            roughness: 0.4,
            metalness: 0.3
        });

        const sidewalkMat = new THREE.MeshStandardMaterial({
            color: 0x475569,
            roughness: 0.9
        });

        const lineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

        // Generate City Blocks & Road Markings
        for (let x = -this.citySize; x < this.citySize; x += this.blockSize) {
            // Dashed yellow center lines along Z roads
            for (let zLine = -this.citySize; zLine < this.citySize; zLine += 10) {
                const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 4), lineMat);
                dash.rotation.x = -Math.PI / 2;
                dash.position.set(x, 0.02, zLine);
                this.scene.add(dash);
            }

            for (let z = -this.citySize; z < this.citySize; z += this.blockSize) {
                // Dashed yellow center lines along X roads
                if (x === -this.citySize) {
                    for (let xLine = -this.citySize; xLine < this.citySize; xLine += 10) {
                        const dash = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.35), lineMat);
                        dash.rotation.x = -Math.PI / 2;
                        dash.position.set(xLine, 0.02, z);
                        this.scene.add(dash);
                    }
                }

                // Sidewalk Island
                const blockCenterX = x + this.blockSize / 2;
                const blockCenterZ = z + this.blockSize / 2;
                const islandSize = this.blockSize - this.roadWidth;

                const sidewalk = new THREE.Mesh(
                    new THREE.BoxGeometry(islandSize, 0.3, islandSize),
                    sidewalkMat
                );
                sidewalk.position.set(blockCenterX, 0.15, blockCenterZ);
                sidewalk.receiveShadow = true;
                this.scene.add(sidewalk);

                // Skyscraper inside the block
                const bWidth = islandSize - 4;
                const bDepth = islandSize - 4;
                const bHeight = 18 + Math.random() * 55;

                const building = new THREE.Mesh(
                    new THREE.BoxGeometry(bWidth, bHeight, bDepth),
                    buildingMat
                );
                building.position.set(blockCenterX, bHeight / 2 + 0.3, blockCenterZ);
                building.castShadow = true;
                building.receiveShadow = true;
                this.scene.add(building);

                // Register bounding box for collision detection
                this.colliders.push({
                    minX: blockCenterX - bWidth / 2,
                    maxX: blockCenterX + bWidth / 2,
                    minZ: blockCenterZ - bDepth / 2,
                    maxZ: blockCenterZ + bDepth / 2
                });
            }
        }
    }

    createVehicle(isPolice = true, bodyColor = 0x111827) {
        const carGroup = new THREE.Group();

        // Main Chassis
        const chassisMat = new THREE.MeshStandardMaterial({
            color: bodyColor,
            roughness: 0.25,
            metalness: 0.6
        });
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 4.6), chassisMat);
        chassis.position.y = 0.65;
        chassis.castShadow = true;
        carGroup.add(chassis);

        // Cabin / Roof (White for police cruiser doors/roof contrast)
        const cabinMat = new THREE.MeshStandardMaterial({
            color: isPolice ? 0xf8fafc : bodyColor,
            roughness: 0.2,
            metalness: 0.5
        });
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 2.3), cabinMat);
        cabin.position.set(0, 1.3, -0.2);
        cabin.castShadow = true;
        carGroup.add(cabin);

        // Tinted Windshield & Windows
        const glassMat = new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            roughness: 0.1,
            metalness: 0.9
        });
        const glass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.52, 2.36), glassMat);
        glass.position.set(0, 1.28, -0.2);
        carGroup.add(glass);

        // 4 Wheels
        const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 16);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.8 });
        const wheelPositions = [
            [-1.05, 0.4, 1.45],
            [1.05, 0.4, 1.45],
            [-1.05, 0.4, -1.45],
            [1.05, 0.4, -1.45]
        ];
        wheelPositions.forEach(pos => {
            const wheel = new THREE.Mesh(wheelGeo, wheelMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(...pos);
            carGroup.add(wheel);
        });

        // Headlights
        const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
        [-0.7, 0.7].forEach(xPos => {
            const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.1), headMat);
            hl.position.set(xPos, 0.7, 2.31);
            carGroup.add(hl);
        });

        // Taillights
        const tailMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
        [-0.7, 0.7].forEach(xPos => {
            const tl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.1), tailMat);
            tl.position.set(xPos, 0.72, -2.31);
            carGroup.add(tl);
        });

        // Police Lightbar & Dynamic Emergency PointLights
        if (isPolice) {
            const barBase = new THREE.Mesh(
                new THREE.BoxGeometry(1.3, 0.1, 0.25),
                new THREE.MeshStandardMaterial({ color: 0x1e293b })
            );
            barBase.position.set(0, 1.66, -0.2);
            carGroup.add(barBase);

            const redMesh = new THREE.Mesh(
                new THREE.BoxGeometry(0.55, 0.14, 0.22),
                new THREE.MeshBasicMaterial({ color: 0x330000 })
            );
            redMesh.position.set(-0.35, 1.72, -0.2);
            carGroup.add(redMesh);

            const blueMesh = new THREE.Mesh(
                new THREE.BoxGeometry(0.55, 0.14, 0.22),
                new THREE.MeshBasicMaterial({ color: 0x000033 })
            );
            blueMesh.position.set(0.35, 1.72, -0.2);
            carGroup.add(blueMesh);

            const redLight = new THREE.PointLight(0xff0000, 0, 22);
            redLight.position.set(-0.5, 2.1, -0.2);
            carGroup.add(redLight);

            const blueLight = new THREE.PointLight(0x0066ff, 0, 22);
            blueLight.position.set(0.5, 2.1, -0.2);
            carGroup.add(blueLight);

            carGroup.userData.emergency = { redMesh, blueMesh, redLight, blueLight };
        }

        this.scene.add(carGroup);
        return carGroup;
    }
}
