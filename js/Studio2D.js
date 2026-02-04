export class Studio2D {
    constructor(containerId, dataManager) { 
        this.studio = document.getElementById(containerId);
        this.dataManager = dataManager;
        this.draggedItem = null;
        this.rotatedItem = null;
        this.selectedObj = null;
        this.cameraObj = null;
        this.modelObj = null; 
        
        this.onSceneChange = () => {}; 
        this.onSelectionChange = (obj) => {};

        this.pixelsPerMeter = 50;
        // HUD display: use higher px/m so displayed distances match real-world intuition (6m ≈ subject barely visible at 50mm)
        this.hudPixelsPerMeter = 100;

        this.setupEventListeners();
    }

    getCenter() {
        const viewport = this.studio.parentElement;
        // Use clientWidth/Height to exclude borders/scrollbars, ensuring 0,0 is VISUAL center.
        return { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 };
    }

    setupEventListeners() {
        document.addEventListener('mousemove', (e) => {
            if (this.draggedItem) this.handleDrag(e);
            if (this.rotatedItem) this.handleRotate(e);
        });
        document.addEventListener('mouseup', () => { 
            this.draggedItem = null; 
            this.rotatedItem = null; 
        });
    }

    getDist(el1, el2) {
        if(!el1 || !el2) return 0;
        const x1 = parseFloat(el1.style.left); const y1 = parseFloat(el1.style.top);
        const x2 = parseFloat(el2.style.left); const y2 = parseFloat(el2.style.top);
        return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
    }

    formatDist(px) {
        const meters = px / this.hudPixelsPerMeter;
        const totalInches = meters * 39.37;
        const feet = Math.floor(totalInches / 12);
        const inches = Math.round(totalInches % 12);
        return `<span class="hud-val">${meters.toFixed(2)}m</span> <span class="hud-sub">(${feet}'${inches}")</span>`;
    }

    updateHUD() {
        const hud = document.getElementById('hud-content');
        if(!hud) return;
        let html = '';

        if (this.cameraObj && this.modelObj) {
            const d = this.getDist(this.cameraObj, this.modelObj);
            html += `<div class="hud-row"><span class="hud-label">Cam → Subj:</span> ${this.formatDist(d)}</div>`;
        } else {
            html += `<div class="hud-row"><span class="hud-label">Cam → Subj:</span> --</div>`;
        }

        if (this.modelObj) {
            const center = this.getCenter();
            const wallY = center.y - 120; 
            const modelY = parseFloat(this.modelObj.style.top);
            const distToWall = Math.abs(modelY - wallY);
            html += `<div class="hud-row"><span class="hud-label">Subj → Wall:</span> ${this.formatDist(distToWall)}</div>`;
        }

        html += `<div style="margin:5px 0; border-bottom:1px solid #333;"></div>`;

        const lights = document.querySelectorAll('.light-wrapper');
        if(lights.length === 0) {
             html += `<div class="hud-row" style="color:#666; font-style:italic;">No lights active</div>`;
        } else {
            lights.forEach((light, index) => {
                const type = light.dataset.type === 'natural' ? 'Sun' : `Light ${index+1}`;
                let l_s = 0; if(this.modelObj) l_s = this.getDist(light, this.modelObj);
                let c_l = 0; if(this.cameraObj) c_l = this.getDist(this.cameraObj, light);

                html += `<div class="hud-row" style="color:var(--accent); margin-top:4px;">${type}</div>`;
                if(this.modelObj) html += `<div class="hud-row"><span class="hud-label"> &nbsp;↳ Subj:</span> ${this.formatDist(l_s)}</div>`;
                if(this.cameraObj) html += `<div class="hud-row"><span class="hud-label"> &nbsp;↳ Cam:</span> ${this.formatDist(c_l)}</div>`;
            });
        }
        hud.innerHTML = html;
        // update on-screen measurement lines in the 2D view
        this.updateMeasureLines();
        
        // Update camera settings HUD
        this.updateCameraSettingsHUD();
    }

    updateCameraSettingsHUD() {
        const hud = document.getElementById('camera-hud-content');
        if(!hud) return;
        let html = '';

        if (this.cameraObj) {
            const lens = this.cameraObj.dataset.lens || '50';
            const aperture = this.cameraObj.dataset.aperture || 'f/4';
            const shutter = this.cameraObj.dataset.shutter || '1/125';
            
            // Calculate effective focal length with crop factor
            const cropFactor = window.currentCropFactor || 1.0;
            const effectiveFocal = Math.round(parseInt(lens) / cropFactor);
            
            html += `<div class="hud-row"><span class="hud-label">Focal Length:</span> <span class="hud-val">${effectiveFocal}mm</span></div>`;
            html += `<div class="hud-row"><span class="hud-label">Aperture:</span> <span class="hud-val">${aperture}</span></div>`;
            html += `<div class="hud-row"><span class="hud-label">Shutter Speed:</span> <span class="hud-val">${shutter}</span></div>`;
        } else {
            html += `<div class="hud-row" style="color:#666; font-style:italic;">No camera active</div>`;
        }
        
        hud.innerHTML = html;
    }

    updateMeasureLines() {
        const containerRect = this.studio.getBoundingClientRect();

        const makeOrGetLine = (id) => {
            let el = this.studio.querySelector(`#${id}`);
            if (!el) {
                el = document.createElement('div'); el.id = id; el.className = 'measure-line';
                const lbl = document.createElement('span'); lbl.className = 'line-label'; el.appendChild(lbl);
                this.studio.appendChild(el);
            }
            return el;
        };

        const removeIfExists = (id) => { const ex = this.studio.querySelector(`#${id}`); if (ex) ex.remove(); };

        const getPoint = (el) => {
            const r = el.getBoundingClientRect();
            return { x: r.left - containerRect.left + r.width/2, y: r.top - containerRect.top + r.height/2 };
        };

        // camera -> subject
        if (this.cameraObj && this.modelObj) {
            const line = makeOrGetLine('measure-cam-subj');
            const a = getPoint(this.cameraObj); const b = getPoint(this.modelObj);
            const dx = b.x - a.x; const dy = b.y - a.y; const dist = Math.sqrt(dx*dx + dy*dy);
            const angle = Math.atan2(dy, dx) * (180/Math.PI);
            line.style.left = a.x + 'px'; line.style.top = a.y + 'px';
            line.style.width = dist + 'px';
            line.style.transform = `rotate(${angle}deg)`;
            const lbl = line.querySelector('.line-label'); if (lbl) {
                lbl.innerHTML = this.formatDist(dist);
                // Position camera->subject label at 30% from start
                lbl.style.left = '30%';
                lbl.style.top = '-16px';
                lbl.style.bottom = 'auto';
                lbl.style.transform = 'translateX(-50%)';
            }
        } else {
            removeIfExists('measure-cam-subj');
        }

        // subject -> each light
        const lights = Array.from(document.querySelectorAll('.light-wrapper'));
        if (this.modelObj && lights.length > 0) {
            lights.forEach((light, idx) => {
                const id = `measure-light-${idx+1}`;
                const line = makeOrGetLine(id);
                const a = getPoint(light); const b = getPoint(this.modelObj);
                const dx = b.x - a.x; const dy = b.y - a.y; const dist = Math.sqrt(dx*dx + dy*dy);
                const angle = Math.atan2(dy, dx) * (180/Math.PI);
                line.style.left = a.x + 'px'; line.style.top = a.y + 'px';
                line.style.width = dist + 'px';
                line.style.transform = `rotate(${angle}deg)`;
                const lbl = line.querySelector('.line-label'); if (lbl) {
                    lbl.innerHTML = this.formatDist(dist);
                    // Position labels at different points along the line to avoid overlap
                    // Use 70% for even lights, 30% for odd lights
                    const position = idx % 2 === 0 ? '70%' : '30%';
                    lbl.style.left = position;
                    lbl.style.top = '-16px';
                    lbl.style.bottom = 'auto';
                    lbl.style.transform = 'translateX(-50%)';
                }
            });
            // remove any extra old lines
            let i = lights.length + 1;
            while (true) {
                const ex = this.studio.querySelector(`#measure-light-${i}`);
                if (!ex) break; ex.remove(); i++;
            }
        } else {
            // remove all light measure lines
            let i = 1; while (true) { const ex = this.studio.querySelector(`#measure-light-${i}`); if (!ex) break; ex.remove(); i++; }
        }
    }

    addModel(x = null, y = null, rot = 0) {
        const wrapper = document.createElement('div'); wrapper.className = 'subject-obj';
        const center = this.getCenter();
        const startX = x !== null ? (center.x + x) : center.x; const startY = y !== null ? (center.y + y) : center.y;
        wrapper.style.left = startX + 'px'; wrapper.style.top = startY + 'px';
        wrapper.style.transform = `translate(-50%, -50%) rotate(${rot}deg)`;
        wrapper.dataset.rotation = rot; wrapper.dataset.kind = 'model'; 
        const nose = document.createElement('div'); nose.className = 'subject-nose'; wrapper.appendChild(nose); this.studio.appendChild(wrapper);
        this.modelObj = wrapper;
        wrapper.onmousedown = (e) => { e.stopPropagation(); this.selectObject(wrapper); this.draggedItem = wrapper; };
        nose.onmousedown = (e) => { e.stopPropagation(); this.rotatedItem = wrapper; };
        this.updateHUD(); this.onSceneChange();
    }

    addLight(type, mod, x = null, y = null, angle = 90, h = 'eye', t = '0') {
        const wrapper = document.createElement('div'); wrapper.className = `obj-wrapper light-wrapper type-${type} mod-${mod}`;
        wrapper.dataset.type = type; wrapper.dataset.kind = 'light'; wrapper.dataset.height = h; wrapper.dataset.tilt = t;
        const center = this.getCenter();
        const startX = x !== null ? (center.x + x) : (center.x); const startY = y !== null ? (center.y + y) : (center.y - 150);
        wrapper.style.left = startX + 'px'; wrapper.style.top = startY + 'px';
        const lightData = this.dataManager.getLightData(mod); const dist = lightData.distance || 600;
        const rotator = document.createElement('div'); rotator.className = 'obj-rotator light-rotator'; 
        rotator.style.transform = `rotate(${angle}deg)`;
        rotator.innerHTML = `<div class="beam" style="width:${dist}px"></div><div class="rotate-handle" title="Aim"></div>`;
        const icon = document.createElement('div'); icon.className = 'light-icon'; icon.innerHTML = type === 'natural' ? '🪟' : '⚡';
        // add a numeric badge element (updated by updateLightLabels)
        const badge = document.createElement('span'); badge.className = 'light-label'; badge.textContent = '';
        icon.appendChild(badge);
        wrapper.appendChild(rotator); wrapper.appendChild(icon); this.studio.appendChild(wrapper);
        // set default gel/filter for this light from catalog
        wrapper.dataset.gel = lightData.gel || 'none';
        icon.onmousedown = (e) => { e.stopPropagation(); this.selectObject(wrapper); this.draggedItem = wrapper; };
        rotator.querySelector('.rotate-handle').onmousedown = (e) => { e.stopPropagation(); this.rotatedItem = wrapper; };
        // refresh HUD and labels
        this.updateHUD(); this.updateLightLabels(); this.onSceneChange();
        
        return wrapper; // Return the wrapper element so it can be modified
    }

    updateLightLabels() {
        const lights = Array.from(document.querySelectorAll('.light-wrapper'));
        lights.forEach((light, idx) => {
            const badge = light.querySelector('.light-label');
            if (badge) badge.textContent = (idx + 1).toString();
            light.dataset.displayIndex = (idx + 1).toString();
        });
    }

    addCamera(x = 0, y = 300, angle = 270, lens = '50', aperture = 'f/4', shutter = '1/125') {
        if (this.cameraObj) this.cameraObj.remove();
        const wrapper = document.createElement('div'); wrapper.className = 'obj-wrapper camera-wrapper'; 
        wrapper.dataset.kind = 'camera'; 
        wrapper.dataset.lens = lens;
        wrapper.dataset.aperture = aperture;
        wrapper.dataset.shutter = shutter;
        const center = this.getCenter();
        wrapper.style.left = (center.x + x) + 'px'; wrapper.style.top = (center.y + y) + 'px';
        const rotator = document.createElement('div'); rotator.className = 'obj-rotator camera-rotator'; 
        rotator.style.transform = `rotate(${angle}deg)`;
        const width = 5000 / parseInt(lens);
        // create fov-beam but anchor origin via inline styles after DOM insertion
        rotator.innerHTML = `<div class="fov-beam" style="border-left-width:${width}px; border-right-width:${width}px;"></div><div class="rotate-handle" title="Aim"></div>`;
        const body = document.createElement('div'); body.className = 'camera-body'; body.innerHTML = '📷';
        const focalLabel = document.createElement('div'); focalLabel.className = 'camera-focal-label'; 
        const cropFactor = window.currentCropFactor || 1.0;
        const effectiveFocal = Math.round(parseInt(lens) / cropFactor);
        focalLabel.textContent = effectiveFocal + 'mm';
        wrapper.appendChild(rotator); wrapper.appendChild(body); wrapper.appendChild(focalLabel); this.studio.appendChild(wrapper); this.cameraObj = wrapper;
        // position the beam so its apex sits at the front edge of the camera body
        const beam = rotator.querySelector('.fov-beam');
        if (beam && body) {
            const front = body.offsetLeft + body.offsetWidth; // front edge relative to wrapper
            // let the CSS translateX(-50%) centering remain — just set left so center aligns with front
            beam.style.left = front + 'px';
            beam.style.removeProperty('transform');
            beam.style.removeProperty('transform-origin');
            beam.style.removeProperty('margin-left');
        }
        body.onmousedown = (e) => { e.stopPropagation(); this.selectObject(wrapper); this.draggedItem = wrapper; };
        rotator.querySelector('.rotate-handle').onmousedown = (e) => { e.stopPropagation(); this.rotatedItem = wrapper; };
        this.updateHUD(); this.onSceneChange();
    }

    selectObject(wrapper) {
        document.querySelectorAll('.obj-wrapper, .subject-obj').forEach(el => el.classList.remove('selected'));
        this.selectedObj = wrapper; 
        this.selectedObj.classList.add('selected');
        this.onSelectionChange(wrapper);
    }

    handleDrag(e) {
        if (!this.draggedItem) return;
        const viewport = this.studio.parentElement;
        const rect = viewport.getBoundingClientRect(); 
        this.draggedItem.style.left = (e.clientX - rect.left) + 'px'; 
        this.draggedItem.style.top = (e.clientY - rect.top) + 'px'; 
        this.updateHUD(); 
        this.onSceneChange();
    }

    handleRotate(e) { 
        if (!this.rotatedItem) return;
        const itemRect = this.rotatedItem.getBoundingClientRect();
        const cx = itemRect.left + itemRect.width/2;
        const cy = itemRect.top + itemRect.height/2;
        const rads = Math.atan2(e.clientY - cy, e.clientX - cx);
        const deg = rads * (180/Math.PI);

        if (this.rotatedItem.dataset.kind === 'model') {
             this.rotatedItem.style.transform = `translate(-50%, -50%) rotate(${deg}deg)`;
             this.rotatedItem.dataset.rotation = deg;
        } else {
             const rotator = this.rotatedItem.querySelector('.obj-rotator');
             if (rotator) rotator.style.transform = `rotate(${deg}deg)`;
             this.rotatedItem.dataset.rotation = deg;
        }
        this.updateHUD(); 
        this.onSceneChange();
    }

    clear() {
        document.querySelectorAll('.light-wrapper').forEach(el => el.remove());
        document.querySelectorAll('.subject-obj').forEach(el => el.remove());
        if (this.cameraObj) this.cameraObj.remove();
        this.cameraObj = null; this.modelObj = null;
        this.selectedObj = null;
        this.updateHUD();
        this.updateLightLabels();
        this.updateCameraSettingsHUD();
        this.onSceneChange();
    }

    updateModifier(newMod) {
        if (this.selectedObj && this.selectedObj.dataset.kind === 'light') {
            const c = this.selectedObj.className.split(' ');
            c.forEach(cl => { if(cl.startsWith('mod-')) this.selectedObj.classList.remove(cl); });
            this.selectedObj.classList.add(`mod-${newMod}`);
            const lightData = this.dataManager.getLightData(newMod);
            const beam = this.selectedObj.querySelector('.beam');
            if(beam) beam.style.width = (lightData.distance || 600) + 'px';
            // ensure gel defaults update when modifier changes
            this.selectedObj.dataset.gel = lightData.gel || 'none';
            this.onSceneChange();
        }
    }
    
    updateHeight(val) { if (this.selectedObj && this.selectedObj.dataset.kind === 'light') { this.selectedObj.dataset.height = val; this.onSceneChange(); } }
    updateTilt(val) { if (this.selectedObj && this.selectedObj.dataset.kind === 'light') { this.selectedObj.dataset.tilt = val; this.onSceneChange(); } }
    updateSpread(val) {
        if (this.selectedObj && this.selectedObj.dataset.kind === 'light') {
            this.selectedObj.dataset.spread = val;
            const beam = this.selectedObj.querySelector('.beam');
            if(beam) {
                const factor = (val / 100) * 0.5; 
                const topY = (0.5 - factor) * 100; const bottomY = (0.5 + factor) * 100;
                beam.style.clipPath = `polygon(0% 40%, 100% ${topY}%, 100% ${bottomY}%, 0% 60%)`;
            }
            this.onSceneChange();
        }
    }

    updateGel(val) {
        if (this.selectedObj && this.selectedObj.dataset.kind === 'light') {
            this.selectedObj.dataset.gel = val || 'none';
            this.onSceneChange();
        }
    }

    updateLens(newLens) {
        if (this.cameraObj) {
            this.cameraObj.dataset.lens = newLens;
            const width = 5000 / parseInt(newLens);
            const b = this.cameraObj.querySelector('.fov-beam');
            if (b) {
                b.style.borderLeftWidth = width + 'px'; b.style.borderRightWidth = width + 'px';
            }
            // recompute apex position so beam still starts at camera front
            const body = this.cameraObj.querySelector('.camera-body');
            if (b && body) {
                const front = body.offsetLeft + body.offsetWidth;
                b.style.left = front + 'px';
                b.style.removeProperty('transform');
                b.style.removeProperty('transform-origin');
                b.style.removeProperty('margin-left');
            }
            // update focal length label with crop factor applied
            const focalLabel = this.cameraObj.querySelector('.camera-focal-label');
            if (focalLabel) {
                const cropFactor = window.currentCropFactor || 1.0;
                const effectiveFocal = Math.round(parseInt(newLens) / cropFactor);
                focalLabel.textContent = effectiveFocal + 'mm';
            }
            
            // Camera position stays the same - only effective focal length changes
        }
        this.onSceneChange();
    }

    updateAperture(newAperture) {
        if (this.cameraObj) {
            this.cameraObj.dataset.aperture = newAperture;
            this.updateCameraSettingsHUD();
            this.onSceneChange();
        }
    }

    updateShutter(newShutter) {
        if (this.cameraObj) {
            this.cameraObj.dataset.shutter = newShutter;
            this.updateCameraSettingsHUD();
            this.onSceneChange();
        }
    }

    deleteSelected() {
        if (this.selectedObj) {
            if(this.selectedObj === this.modelObj) this.modelObj = null;
            if(this.selectedObj === this.cameraObj) this.cameraObj = null;
            this.selectedObj.remove(); this.selectedObj = null; 
            // refresh labels when a light is removed
            this.updateHUD(); this.updateLightLabels(); this.onSceneChange(); return true; 
        }
        return false;
    }
}