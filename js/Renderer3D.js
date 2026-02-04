import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { SkeletonUtils } from 'three/examples/jsm/utils/SkeletonUtils.js';

export class Renderer3D {
    constructor(containerId, dataManager) {
        this.container = document.getElementById(containerId);
        this.dataManager = dataManager;
        this.scene = null;
        this.camera = null;
        this.cameraPOV = null;
        this.renderer = null;
        this.sceneObjects = [];
        this.wallMesh = null;
        this.isPovActive = false;
        this.clock = new THREE.Clock();
        this.mixers = [];
        this.humanClips = [];
        
        // Loaders
        this.humanModel = null; 
        this.gltfLoader = new GLTFLoader();
        this.fbxLoader = new FBXLoader();
        this.texLoader = new THREE.TextureLoader();
        this.texLoader.setCrossOrigin('anonymous');
        
        this.skinMat = new THREE.MeshStandardMaterial({ color: 0xe0c0a0, roughness: 0.4, metalness: 0.1 });
        // test offset (normally 0) - revert to 0 for proper scene layout
        this.yOffset = 0;

        this.giIntensity = 0.2;

    }

    init() {
        if (this.scene) return;
        const width = this.container.offsetWidth;
        const height = this.container.offsetHeight;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x111111);
        
        // Main Overview Camera
        this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        this.camera.position.set(0, 100, 200);
        this.camera.lookAt(0, 0, 0);
        
        // POV Camera
        this.cameraPOV = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.outputEncoding = THREE.sRGBEncoding;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.setSize(width, height);
        this.container.appendChild(this.renderer.domElement);

        // Floor
        const floorGeo = new THREE.PlaneGeometry(500, 500);
        const floorMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
        const floor = new THREE.Mesh(floorGeo, floorMat);
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -26; 
        floor.receiveShadow = true;
        this.scene.add(floor);

        // Wall
        const wallGeo = new THREE.PlaneGeometry(300, 200); 
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x444444, roughness: 0.9 });
        this.wallMesh = new THREE.Mesh(wallGeo, wallMat);
        this.wallMesh.position.set(0, 60, -60);
        this.wallMesh.receiveShadow = true;
        this.scene.add(this.wallMesh);

        const ambient = new THREE.AmbientLight(0xffffff, this.giIntensity * 0.45);
        this.scene.add(ambient);

        const hemi = new THREE.HemisphereLight(0xffffff, 0x1a1a1a, this.giIntensity);
        this.scene.add(hemi);

        this.loadModel('model-standing.fbx'); 

        this.animate();
        this.resize();
    }

    loadModel(filename) {
        const ext = filename.split('.').pop().toLowerCase();
        const loader = ext === 'fbx' ? this.fbxLoader : this.gltfLoader;
        loader.load(
            filename,
            (object) => {
                let rawModel = object.scene || object; 
                const wrapper = new THREE.Group();
                wrapper.add(rawModel);
                rawModel.traverse((node) => {
                    if (node.isMesh) {
                        node.castShadow = true; node.receiveShadow = true; node.frustumCulled = false; 
                    }
                });
                const box = new THREE.Box3().setFromObject(rawModel);
                const size = new THREE.Vector3(); box.getSize(size);
                const scaleFactor = size.y > 0.1 ? (52 / size.y) : 10;
                rawModel.scale.set(scaleFactor, scaleFactor, scaleFactor);
                const box2 = new THREE.Box3().setFromObject(rawModel);
                const center = new THREE.Vector3(); box2.getCenter(center);
                rawModel.position.x = -center.x; rawModel.position.z = -center.z; rawModel.position.y = -box2.min.y;
                this.humanModel = wrapper;
                // store animation clips (FBX/GLTF) for playing on clones
                this.humanClips = object.animations && object.animations.length ? object.animations : [];
                try {
                    const bb = new THREE.Box3().setFromObject(wrapper);
                    console.log('Renderer3D: loaded model', filename, 'bbox', bb.min, bb.max);
                } catch (e) { console.warn('Renderer3D: loaded model but failed to compute bbox', e); }
                this.update(); 
            },
            undefined,
            (error) => {
                console.warn('Renderer3D: model load failed for ' + filename + '. Using procedural fallback.', error);
                this.update(); 
            }
        );
    }

    resize() {
        if (!this.renderer || !this.camera) return;
        const width = this.container.offsetWidth;
        const height = this.container.offsetHeight;
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.cameraPOV.aspect = width / height;
        this.cameraPOV.updateProjectionMatrix();
    }

    toggleWall(show) {
        if (this.wallMesh) this.wallMesh.visible = show;
        this.update(); 
    }

    togglePov(active) {
        this.isPovActive = active;
    }

    getCenter() {
        // MATCH STUDIO2D EXACTLY: Use the Viewport (parent) dimensions
        const studio = document.getElementById('studio');
        const viewport = studio.parentElement;
        return { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 };
    }

    createMannequin() {
        const group = new THREE.Group();
        const mat = this.skinMat;
        const body = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 15, 32), mat);
        body.position.y = 8; body.castShadow = true; group.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(6, 32, 32), mat);
        head.position.y = 22; head.castShadow = true; group.add(head);
        const wrapper = new THREE.Group();
        wrapper.add(group);
        group.position.y = 0; 
        return wrapper;
    }

    update() {
        try {
            if (!this.scene) return;
        
        // remove previous objects
        this.sceneObjects.forEach(o => this.scene.remove(o));
        this.sceneObjects = [];
        // stop and clear mixers
        if (this.mixers && this.mixers.length) {
            this.mixers.forEach(m => { try { m.stopAllAction(); } catch (e) {} });
            this.mixers = [];
        }
        
        const center = this.getCenter();
        // compute subject head world Y to aim lights at the correct height
        let subjectHeadY = null;
        // combined subject bounding box for shadow-frustum tuning
        let combinedSubjectBox = new THREE.Box3();
        let hasSubjectBox = false;

        // 1. MODELS
        const subjectEls = document.querySelectorAll('.subject-obj');
        if (!subjectEls || subjectEls.length === 0) {
            try {
                const fallback = this.createMannequin();
                fallback.position.set(0, -26, 0);
                this.scene.add(fallback);
                this.sceneObjects.push(fallback);
                try {
                    const fbBox = new THREE.Box3().setFromObject(fallback);
                    if (fbBox && !isNaN(fbBox.max.y)) subjectHeadY = fbBox.max.y;
                } catch (e) { console.warn('Renderer3D: failed to compute bbox for fallback mannequin', e); }
                console.log('Renderer3D: added fallback mannequin');
            } catch (e) { console.warn('Renderer3D: failed to add fallback mannequin', e); }
        }

        subjectEls.forEach(subjEl => {
            const rot = parseFloat(subjEl.dataset.rotation || 0);
            const left = parseFloat(subjEl.style.left);
            const top = parseFloat(subjEl.style.top);
            const x = left - center.x;
            const z = top - center.y;
            
            let man;
            if (this.humanModel) {
                man = SkeletonUtils.clone(this.humanModel);
                // attach animations to this clone
                if (this.humanClips && this.humanClips.length) {
                    try {
                        const mixer = new THREE.AnimationMixer(man);
                        this.humanClips.forEach(clip => {
                            const action = mixer.clipAction(clip, man);
                            action.reset();
                            action.play();
                        });
                        this.mixers.push(mixer);
                    } catch (e) {
                        console.warn('Animation setup failed for cloned model', e);
                    }
                }
            } else {
                man = this.createMannequin();
            }

            // ensure cloned meshes cast and receive shadows
            try {
                man.traverse((node) => {
                    if (node.isMesh || node.isSkinnedMesh) {
                        node.castShadow = true;
                        node.receiveShadow = true;
                        node.frustumCulled = false;
                    }
                });
            } catch (e) {}

            man.position.set(x * 0.5, -26, z * 0.5); 
            man.rotation.y = -(rot * (Math.PI / 180)) + (Math.PI / 2); 
            
            this.scene.add(man);
            this.sceneObjects.push(man);
            try {
                const b = new THREE.Box3().setFromObject(man);
                if (b && !isNaN(b.max.y)) subjectHeadY = (subjectHeadY === null) ? b.max.y : Math.max(subjectHeadY, b.max.y);
                // accumulate combined subject bounds
                if (b && !b.isEmpty()) {
                    if (!hasSubjectBox) { combinedSubjectBox.copy(b); hasSubjectBox = true; }
                    else combinedSubjectBox.union(b);
                }
            } catch (e) { console.warn('Renderer3D: failed to compute subject bbox', e); }
        });

        // 2. CAMERA
        const cameraObj = document.querySelector('.camera-wrapper');
        const lensVal = document.getElementById('lensSlider') ? parseInt(document.getElementById('lensSlider').value) : 50;
        
        
        if (cameraObj && this.cameraPOV) {
            const camLeft = parseFloat(cameraObj.style.left) - center.x;
            const camTop = parseFloat(cameraObj.style.top) - center.y;
            
            this.cameraPOV.position.set(camLeft * 0.5, 26, camTop * 0.5);

            const fov = 2 * Math.atan(24 / (2 * lensVal)) * (180 / Math.PI);
            this.cameraPOV.fov = fov; 
            
            const rotator = cameraObj.querySelector('.obj-rotator');
            let angleDeg = 270; 
            if (rotator && rotator.style.transform) {
                const match = rotator.style.transform.match(/rotate\((-?[\d.]+)deg\)/);
                if (match) angleDeg = parseFloat(match[1]);
            }
            const angleRad = angleDeg * (Math.PI / 180);
            
            const dirX = Math.cos(angleRad);
            const dirZ = Math.sin(angleRad);
            
            const targetX = this.cameraPOV.position.x + (dirX * 100);
            const targetZ = this.cameraPOV.position.z + (dirZ * 100);

            this.cameraPOV.lookAt(targetX, 26, targetZ);
            this.cameraPOV.updateProjectionMatrix();
        }

        // 3. LIGHTS
        document.querySelectorAll('.light-wrapper').forEach(el => {
            try {
            const left = parseFloat(el.style.left); const top = parseFloat(el.style.top);
            const x = left - center.x; const z = top - center.y;
            const type = el.dataset.type; const mod = el.className.split(' ').find(c => c.startsWith('mod-'))?.replace('mod-', '') || 'standard';
            const heightStr = el.dataset.height || 'eye'; const tiltStr = el.dataset.tilt || '0';

            const rotator = el.querySelector('.obj-rotator');
            let angleDeg = 0; if (rotator && rotator.style.transform) { const match = rotator.style.transform.match(/rotate\((-?[\d.]+)deg\)/); if (match) angleDeg = parseFloat(match[1]); }
            const angleRad = angleDeg * (Math.PI / 180);

            let y = 20; 
            if (heightStr === 'floor') y = -25;
            if (heightStr === 'waist') y = 0;
            if (heightStr === 'eye') y = 20;
            if (heightStr === 'high') y = 60;
            if (heightStr === 'overhead') y = 100;

            const props = this.dataManager.getLightData(mod);
            // resolve intensity/size: DOM dataset overrides catalog props
            const intensity = (el.dataset.intensity !== undefined) ? parseFloat(el.dataset.intensity) : (props.intensity || 1.0);
            const size = (el.dataset.size !== undefined) ? parseFloat(el.dataset.size) : (props.size || 1.0);
            const gel = (el.dataset.gel !== undefined) ? el.dataset.gel : (props.gel || 'none');

            const gelMap = {
                'none': null,
                'red': 0xff4444,
                'orange': 0xff8c2b,
                'yellow': 0xffe066,
                'green': 0x66ff88,
                'blue': 0x66b2ff,
                'purple': 0xd89cff
            };

            let light;
            if (type === 'natural' && mod === 'sun') {
                // do not apply gels to the sun by default
                light = new THREE.DirectionalLight(0xffeedd, intensity);
                const sunDist = Math.max(200, (props.distance || 2000) / 10);
                light.position.set(x + Math.cos(angleRad) * sunDist, 100, z + Math.sin(angleRad) * sunDist);
                light.target.position.set(x, 0, z);
            } else {
                const rawAngle = el.dataset.spread ? parseFloat(el.dataset.spread) : props.angle;
                // Don't divide snoot angle by 2 - it's already the full cone angle
                const finalAngle = (mod === 'snoot') ? (rawAngle * (Math.PI / 180)) : ((rawAngle / 2) * (Math.PI / 180));
                let baseColor = (type === 'natural') ? 0xffddaa : 0xffffff;
                let useColor = baseColor;
                if (gel && gel !== 'none' && gelMap[gel]) useColor = gelMap[gel];

                light = new THREE.SpotLight(useColor, intensity, props.distance, finalAngle, 
                    (mod === 'snoot') ? props.penumbra : (props.penumbra * Math.max(0.1, size)), 1.5);
                // debug log for spot creation
                try { console.log('Created SpotLight', { mod, type, intensity, size, distance: props.distance, rawAngle, finalAngle }); } catch(e) {}
                light.position.set(x * 0.5, y, z * 0.5);

                const dirX = Math.cos(angleRad);
                const dirZ = Math.sin(angleRad);
                const targetDist = 100;

                let targetX = (x * 0.5) + (dirX * targetDist);
                let targetZ = (z * 0.5) + (dirZ * targetDist);
                let targetY = y;

                const tVal = parseInt(tiltStr);
                
                // Handle continuous tilt values
                if (!isNaN(tVal)) {
                    // Calculate vertical offset based on tilt angle
                    // -90° (straight up) should aim high, +90° (straight down) should aim low
                    const tiltRadians = (tVal * Math.PI) / 180;
                    const verticalOffset = Math.sin(tiltRadians) * 100; // Scale the effect
                    
                    if (tVal === 90) { 
                        // Special case for straight down - aim at floor
                        targetX = x * 0.5; 
                        targetZ = z * 0.5; 
                        targetY = y - 100; 
                    } else if (tVal === -90) { 
                        // Special case for straight up - aim high
                        targetY = y + 100; 
                    } else {
                        // Continuous tilt calculation
                        targetY = y - verticalOffset;
                        
                        // If height is around subject level and tilt is relatively flat, aim toward subject center
                        if ((heightStr === 'eye' || heightStr === 'waist') && Math.abs(tVal) <= 15) {
                            targetY = (subjectHeadY !== null) ? subjectHeadY : -4;
                        }
                    }
                }

                light.target.position.set(targetX, targetY, targetZ);
            }
            // enable shadows and configure shadow map for quality
            light.castShadow = true;
                if (light.shadow) {
                    // compute optimized shadow map size per-light using subject bounds and distance
                    const base = (light.isDirectionalLight) ? 2048 : 1024;
                    try {
                        let mapScale = (size || 1);
                        if (hasSubjectBox) {
                            const subjSize = new THREE.Vector3(); combinedSubjectBox.getSize(subjSize);
                            const subjCenter = new THREE.Vector3(); combinedSubjectBox.getCenter(subjCenter);
                            const subjExtent = Math.max(subjSize.x, subjSize.y, subjSize.z, 1);
                            const distToSubj = light.position.distanceTo(subjCenter) || 1;
                            // scale map size up when subject is large or close
                            mapScale *= Math.min(4, Math.max(0.5, (subjExtent / Math.max(1, distToSubj / 50))));
                        }
                        const mapSize = Math.min(4096, Math.max(256, Math.round(base * mapScale)));
                        light.shadow.mapSize.width = mapSize;
                        light.shadow.mapSize.height = mapSize;
                    } catch (e) {
                        const mapSize = Math.min(4096, Math.max(256, Math.round(base * (size || 1))));
                        light.shadow.mapSize.width = mapSize;
                        light.shadow.mapSize.height = mapSize;
                    }
                    // bias and normalBias to reduce acne and peter-panning
                    light.shadow.bias = -0.0005;
                    light.shadow.normalBias = 0.04;

                    if (light.isSpotLight) {
                        // widen shadow camera fov to cover cone; use finalAngle if available
                        try {
                            const coneDeg = (finalAngle || 0.35) * (180 / Math.PI);
                            // make sure fov is larger than cone to capture edges
                            const fov = Math.max(30, coneDeg * 2.0);
                            light.shadow.camera.fov = fov;
                        } catch (e) {}

                        // reasonable near/far defaults
                        light.shadow.camera.near = 0.05;
                        light.shadow.camera.far = Math.max(200, props.distance || 500);

                        // expand far to include subject bounds if available
                        try {
                            const distToTarget = light.position.distanceTo(light.target.position);
                            light.shadow.camera.far = Math.max(light.shadow.camera.far, distToTarget + 200);
                            // if we have subject bbox, ensure far covers subject center
                            if (hasSubjectBox) {
                                const subjCenter = new THREE.Vector3(); combinedSubjectBox.getCenter(subjCenter);
                                const distToSubj = light.position.distanceTo(subjCenter);
                                light.shadow.camera.far = Math.max(light.shadow.camera.far, distToSubj + 200);
                            }
                            // set near small but proportional to distance to avoid clipping
                            light.shadow.camera.near = Math.max(0.05, Math.min(1, distToTarget * 0.01));
                            light.shadow.camera.updateProjectionMatrix();
                        } catch (e) {}

                        // shadow softness
                        light.shadow.radius = Math.max(1, (size || 1) * 3);
                        // Don't override penumbra for snoot lights - keep them focused
                        if (mod !== 'snoot') {
                            light.penumbra = Math.min(1, (light.penumbra || 0.3) + (size - 1) * 0.2);
                        }
                        // ensure the light is enabled and intensity applied (snoot debug)
                        if (mod === 'snoot') {
                            try {
                                console.log('Snoot debug:', { pos: light.position.clone(), target: light.target.position.clone(), intensity, size, finalAngle, mapSize: light.shadow.mapSize.width, penumbra: light.penumbra });
                                if (!light.visible) light.visible = true;
                                if (!light.intensity || light.intensity <= 0) light.intensity = intensity || 1.0;
                            } catch (e) {}
                        }
                    }

                    if (light.isDirectionalLight) {
                        // tune orthographic shadow camera to cover subject bbox if available
                        light.shadow.camera.near = 0.1;
                        light.shadow.camera.far = Math.max(500, props.distance || 1000);
                        try {
                            if (hasSubjectBox) {
                                const subjSize = new THREE.Vector3(); combinedSubjectBox.getSize(subjSize);
                                const subjCenter = new THREE.Vector3(); combinedSubjectBox.getCenter(subjCenter);
                                const margin = Math.max(subjSize.x, subjSize.z) * 0.6 + 50;
                                const halfX = (subjSize.x / 2) + margin;
                                const halfZ = (subjSize.z / 2) + margin;
                                light.shadow.camera.left = -halfX;
                                light.shadow.camera.right = halfX;
                                light.shadow.camera.top = halfZ;
                                light.shadow.camera.bottom = -halfZ;
                                // reposition shadow camera to subject center area
                                light.shadow.camera.updateProjectionMatrix();
                            }
                        } catch (e) {}
                    }
                }
            this.scene.add(light);
            this.scene.add(light.target);
            this.sceneObjects.push(light);
            const bulbColor = (gel && gel !== 'none' && gelMap[gel]) ? gelMap[gel] : 0xffff00;
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(2), new THREE.MeshBasicMaterial({ color: bulbColor }));
            bulb.position.copy(light.position);
            bulb.scale.set(size || 1, size || 1, size || 1);
            // prevent the bulb mesh from casting additional shadows
            bulb.castShadow = false; bulb.receiveShadow = false;
            this.scene.add(bulb); this.sceneObjects.push(bulb);
            // Add a simple box representing the light source/modifier. Orient it toward the light target.
            try {
                const boxW = 18 * (size || 1);
                const boxH = 12 * (size || 1);
                const boxD = 6 * (size || 1);
                const boxGeo = new THREE.BoxGeometry(boxW, boxH, boxD);
                const boxMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.5, metalness: 0.0, opacity: 0.9, transparent: true });
                const box = new THREE.Mesh(boxGeo, boxMat);
                box.position.copy(light.position);
                // make the box face the light target
                box.lookAt(light.target.position);
                // nudge the box outward slightly so it's not overlapping the bulb
                const forward = new THREE.Vector3();
                forward.subVectors(light.target.position, light.position).normalize();
                box.position.add(forward.multiplyScalar(4 * (size || 1)));
                // Do not let the box cast shadows (it represents the emitting surface)
                box.castShadow = false; box.receiveShadow = true;
                // Make the box appear emissive based on the light/gel color
                try {
                    const emissiveColor = new THREE.Color(bulbColor);
                    box.material.emissive = emissiveColor;
                    box.material.emissiveIntensity = Math.min(2, intensity * 1.5);
                } catch (e) {}
                this.scene.add(box); this.sceneObjects.push(box);

                // Move the actual light and bulb to the box position so the box emits the light
                try {
                    if (light.isSpotLight || light.isPointLight) {
                        light.position.copy(box.position);
                        if (light.target) {
                            // keep target as previously computed
                            light.target.position.copy(light.target.position);
                        }
                    }
                    bulb.position.copy(box.position);
                    // extra debug / safeguards for snoot
                    if (mod === 'snoot') {
                        try {
                            console.log('Snoot after reposition', { pos: light.position.clone(), target: light.target.position.clone(), intensity: light.intensity, angle: light.angle });
                            light.visible = true; light.intensity = intensity || 1.0;
                            // ensure angle isn't vanishingly small
                            if (light.angle < 0.02) light.angle = Math.max(light.angle, 0.05);
                        } catch (e) {}
                    }
                } catch (e) {}

                // If the light is at waist or eye height add a simple C-Stand model supporting the box
                if (heightStr === 'waist' || heightStr === 'eye') {
                    const standGroup = new THREE.Group();
                    const floorY = -26;
                    const poleTopY = light.position.y;
                    const poleHeight = Math.max(8, poleTopY - floorY);
                    const poleGeo = new THREE.CylinderGeometry(0.6, 0.8, poleHeight, 12);
                    const poleMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.6 });
                    const pole = new THREE.Mesh(poleGeo, poleMat);
                    pole.position.set(light.position.x, floorY + (poleHeight / 2), light.position.z);
                    pole.castShadow = true; pole.receiveShadow = true;
                    standGroup.add(pole);

                    // tripod legs (simple boxes) at the base
                    const legLen = 12;
                    const legGeo = new THREE.BoxGeometry(legLen, 0.6, 0.6);
                    const legMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 });
                    for (let li = 0; li < 3; li++) {
                        const leg = new THREE.Mesh(legGeo, legMat);
                        const ang = (li / 3) * Math.PI * 2;
                        leg.position.set(pole.position.x + Math.cos(ang) * 4, floorY - 0.6, pole.position.z + Math.sin(ang) * 4);
                        leg.rotation.y = -ang;
                        leg.castShadow = true; leg.receiveShadow = false;
                        standGroup.add(leg);
                    }

                    // boom arm from pole top toward the light/box
                    const boomDir = new THREE.Vector3().subVectors(box.position, new THREE.Vector3(pole.position.x, pole.position.y + (poleHeight/2), pole.position.z));
                    const boomLen = boomDir.length();
                    if (boomLen > 1) {
                        const boomGeo = new THREE.CylinderGeometry(0.4, 0.4, boomLen, 8);
                        const boom = new THREE.Mesh(boomGeo, poleMat);
                        // position boom midpoint
                        const poleTop = new THREE.Vector3(pole.position.x, pole.position.y + (poleHeight/2), pole.position.z);
                        const mid = new THREE.Vector3().addVectors(poleTop, box.position).multiplyScalar(0.5);
                        boom.position.copy(mid);
                        // align boom to direction
                        boom.lookAt(box.position);
                        boom.rotateX(Math.PI / 2);
                        boom.castShadow = true; boom.receiveShadow = true;
                        standGroup.add(boom);
                    }

                    this.scene.add(standGroup); this.sceneObjects.push(standGroup);
                }
            } catch (e) {
                console.warn('Failed to add light box / stand', e);
            }
            if (mod === 'blinds') {
                const blindGroup = new THREE.Group(); const barGeo = new THREE.BoxGeometry(40, 2, 0.5); const barMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
                for(let b=0; b<12; b++) { const bar = new THREE.Mesh(barGeo, barMat); bar.position.y = (b - 6) * 3; bar.castShadow = true; blindGroup.add(bar); }
                blindGroup.position.copy(light.position); blindGroup.lookAt(light.target.position); blindGroup.translateZ(20); this.scene.add(blindGroup); this.sceneObjects.push(blindGroup);
            }
            } catch (perr) {
                console.error('Renderer3D: error rendering a light', perr, el);
            }
        });
        } catch (err) {
            console.error('Renderer3D.update error:', err);
        }
    }

    animate() {
        try {
            requestAnimationFrame(() => this.animate());
            if (this.renderer && this.scene) {
                const delta = this.clock.getDelta();
                if (this.mixers && this.mixers.length) this.mixers.forEach(m => m.update(delta));
                const activeCam = this.isPovActive && this.cameraPOV ? this.cameraPOV : this.camera;
                this.renderer.render(this.scene, activeCam);
            }
        } catch (err) {
            console.error('Renderer3D.animate error:', err);
        }
    }
}