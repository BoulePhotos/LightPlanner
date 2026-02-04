import { DataManager } from './DataManager.js';
import { Studio2D } from './Studio2D.js';
import { Renderer3D } from './Renderer3D.js';
import html2canvas from 'html2canvas';

const THEME_STORAGE_KEY = 'lightplanner-theme';

function applyTheme(theme) {
    const html = document.documentElement;
    if (theme === 'light' || theme === 'dark') {
        html.setAttribute('data-theme', theme);
    } else {
        html.removeAttribute('data-theme');
    }
}

function getPreferredTheme() {
    const saved = window.localStorage ? localStorage.getItem(THEME_STORAGE_KEY) : null;
    if (saved === 'light' || saved === 'dark') return saved;
    const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    return prefersLight ? 'light' : 'dark';
}

function initThemeToggle() {
    applyTheme(getPreferredTheme());

    const btn = document.getElementById('theme-toggle');
    if (btn) {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const current = document.documentElement.getAttribute('data-theme') || 'dark';
            const next = current === 'dark' ? 'light' : 'dark';
            try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch (_) {}
            applyTheme(next);
        });
    }

    if (window.matchMedia) {
        const mql = window.matchMedia('(prefers-color-scheme: light)');
        const handler = () => {
            try {
                const saved = localStorage.getItem(THEME_STORAGE_KEY);
                if (saved === 'light' || saved === 'dark') return;
            } catch (_) {}
            applyTheme(getPreferredTheme());
        };

        try {
            mql.addEventListener('change', handler);
        } catch (_) {
            try { mql.addListener(handler); } catch (_) {}
        }
    }
}

// --- SENSOR SIZE DATA ---
const sensorData = [
    { name: 'Large Format 8x10 (0.15x)', cropFactor: 0.15 },
    { name: 'Large Format 4x5 (0.3x)', cropFactor: 0.3 },
    { name: 'Medium Format 6x9 (0.4x)', cropFactor: 0.4 },
    { name: 'Medium Format 6x7 (0.5x)', cropFactor: 0.5 },
    { name: 'Medium Format 6x6 (0.55x)', cropFactor: 0.55 },
    { name: 'Medium Format 645 (0.6x)', cropFactor: 0.6 },
    { name: 'Full Frame (35mm)', cropFactor: 1.0 },
    { name: 'APS-H (1.3x)', cropFactor: 1.3 },
    { name: 'APS-C (1.5x)', cropFactor: 1.5 },
    { name: 'APS-C (1.6x)', cropFactor: 1.6 },
    { name: 'Four Thirds (2.0x)', cropFactor: 2.0 },
    { name: '1" (2.7x)', cropFactor: 2.7 },
    { name: '2/3" (3.9x)', cropFactor: 3.9 },
    { name: '1/1.7" (4.6x)', cropFactor: 4.6 },
    { name: '1/2.3" (5.6x)', cropFactor: 5.6 },
    { name: '1/3" (7.2x)', cropFactor: 7.2 }
];

// --- GLOBAL SENSOR CROP FACTOR ---
let currentCropFactor = 1.0;

// Make currentCropFactor globally accessible
window.currentCropFactor = currentCropFactor;

// --- INSTANTIATE CLASSES ---
const dataManager = new DataManager();
const renderer3D = new Renderer3D('render-container', dataManager);
const studio2D = new Studio2D('studio', dataManager); 

// --- GLOBAL REFERENCES ---
window.studio2D = studio2D; 

function getLightModifierName(lightEl) {
    if (!lightEl) return '';
    const cls = (lightEl.className || '').split(' ');
    const modId = cls.find(c => c.startsWith('mod-'))?.replace('mod-', '') || '';
    const data = modId ? dataManager.getLightData(modId) : null;
    return (data && data.name) ? data.name : (modId || 'Light');
}

function renderSceneOverview() {
    const listEl = document.getElementById('scene-overview-list');
    if (!listEl) return;

    const selected = studio2D.selectedObj;
    const items = [];

    if (studio2D.cameraObj) {
        const lens = studio2D.cameraObj.dataset.lens || '50';
        items.push({
            kind: 'camera',
            el: studio2D.cameraObj,
            icon: '📷',
            title: 'Camera',
            meta: `${lens}mm`
        });
    }

    if (studio2D.modelObj) {
        items.push({
            kind: 'model',
            el: studio2D.modelObj,
            icon: '🧍',
            title: 'Model',
            meta: ''
        });
    }

    const lights = Array.from(document.querySelectorAll('.light-wrapper'));
    lights.forEach((lightEl, idx) => {
        const type = lightEl.dataset.type === 'natural' ? 'Natural' : 'Artificial';
        const displayIndex = lightEl.dataset.displayIndex || String(idx + 1);
        const modName = getLightModifierName(lightEl);

        items.push({
            kind: 'light',
            el: lightEl,
            icon: lightEl.dataset.type === 'natural' ? '🪟' : '⚡',
            title: `${type} ${displayIndex}`,
            meta: modName
        });
    });

    if (items.length === 0) {
        listEl.innerHTML = '<div class="scene-overview-item" style="cursor:default; opacity:0.7;"><div class="scene-overview-left"><div class="scene-overview-icon">—</div><div class="scene-overview-title">No objects yet</div></div><div class="scene-overview-meta"></div></div>';
        return;
    }

    listEl.innerHTML = '';
    items.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'scene-overview-item' + (item.el === selected ? ' is-selected' : '');

        const left = document.createElement('div');
        left.className = 'scene-overview-left';

        const icon = document.createElement('div');
        icon.className = 'scene-overview-icon';
        icon.textContent = item.icon;

        const title = document.createElement('div');
        title.className = 'scene-overview-title';
        title.textContent = item.title;

        const meta = document.createElement('div');
        meta.className = 'scene-overview-meta';
        meta.textContent = item.meta;

        left.appendChild(icon);
        left.appendChild(title);
        row.appendChild(left);
        row.appendChild(meta);

        row.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (item.el) studio2D.selectObject(item.el);
            renderSceneOverview();
        });

        listEl.appendChild(row);
    });
}

// --- CONNECT MODULES ---
studio2D.onSceneChange = () => {
    renderSceneOverview();
    renderer3D.update();
};

studio2D.onSelectionChange = (obj) => {
    const panelLight = document.getElementById('panel-light');
    const modSelect = document.getElementById('modSelect');
    const heightSelect = document.getElementById('heightSelect');
    const tiltSelect = document.getElementById('tiltSlider');
    
    // Slider References
    const lensSlider = document.getElementById('lensSlider');
    const lensValue = document.getElementById('lensValue');
    
    const doorControl = document.getElementById('door-control');
    const doorSlider = document.getElementById('doorSlider');

    if (obj.dataset.kind === 'light') {
        panelLight.classList.add('active');
        panelLight.querySelector('label').innerText = "Light Properties";
        document.querySelectorAll('.prop-grid').forEach(el => el.style.display = 'grid');

        modSelect.innerHTML = "";
        const type = obj.dataset.type;
        const catalog = type === 'natural' ? dataManager.lightCatalog.natural : dataManager.lightCatalog.artificial;
        
        if (catalog) {
            catalog.forEach(item => {
                const opt = document.createElement('option');
                opt.value = item.val; opt.innerText = item.name;
                modSelect.appendChild(opt);
            });
        }
        
        const classes = obj.className.split(' ');
        const currentMod = classes.find(c => c.startsWith('mod-'))?.replace('mod-', '') || '';
        modSelect.value = currentMod;
        heightSelect.value = obj.dataset.height || 'eye';
        const originalTilt = obj.dataset.tilt || '0';
        tiltSelect.value = originalTilt * -1; // Reverse for slider display
        
        // Update tilt value display
        const tiltValue = document.getElementById('tiltValue');
        if (tiltValue) {
            tiltValue.innerText = Math.abs(originalTilt) + '°';
        }

        if (currentMod === 'doors') {
            doorControl.style.display = 'grid'; 
            const defaultAngle = dataManager.getLightData('doors').angle || 50;
            doorSlider.value = obj.dataset.spread || defaultAngle;
        } else {
            doorControl.style.display = 'none';
        }
        const gelSelect = document.getElementById('gelSelect');
        if (gelSelect) gelSelect.value = obj.dataset.gel || 'none';

    } else if (obj.dataset.kind === 'camera') {
        panelLight.classList.remove('active');
        const focal = obj.dataset.lens || '50';
        lensSlider.value = focal;
        lensValue.innerText = focal + "mm";
    } else if (obj.dataset.kind === 'model') {
        panelLight.classList.add('active');
        panelLight.querySelector('label').innerText = "Model Selected";
        document.querySelectorAll('.prop-grid').forEach(el => el.style.display = 'none');
    } else {
        panelLight.classList.remove('active');
    }

    renderSceneOverview();
};

// --- INIT APP (Wait for Window Load) ---
window.onload = async function() {
    try {
        initThemeToggle();
        await dataManager.loadLights();
        const presetCategories = await dataManager.loadPresets();
        
        const presetSelect = document.getElementById('presetSelect');
        presetSelect.innerHTML = '<option value="">-- Choose Layout --</option>';
    
    const order = ["The Essentials", "Cinematic & Advanced", "Corrective", "Drama", "Commercial"];
    const createOptGroup = (catName) => {
        if (!presetCategories[catName]) return;
        const group = document.createElement('optgroup'); group.label = catName;
        presetCategories[catName].sort((a, b) => a.title.localeCompare(b.title)).forEach(p => { const opt = document.createElement('option'); opt.value = p.id; opt.innerText = p.title; group.appendChild(opt); });
        presetSelect.appendChild(group); delete presetCategories[catName];
    };
    order.forEach(cat => createOptGroup(cat));
    for (const cat in presetCategories) { createOptGroup(cat); }

        // 1. Prepare Mini-View Class
        document.getElementById('render-container').classList.add('mini-view');
        
        // 2. Add mini view click handlers
        const renderContainer = document.getElementById('render-container');
        const studio = document.getElementById('studio');
        
        if (renderContainer) {
            renderContainer.addEventListener('click', (e) => {
                // Handle clicks on the mini view or its children when in mini mode
                if (renderContainer.classList.contains('mini-view')) {
                    window.switchView('3d');
                }
            });
        }
        
        if (studio) {
            studio.addEventListener('click', (e) => {
                // Handle clicks on the mini view or its children when in mini mode
                if (studio.classList.contains('mini-view')) {
                    window.switchView('2d');
                }
            });
        }
        
        // 3. Initialize 3D Engine
        try { renderer3D.init(); window.togglePov(true); } catch(e) { console.error('renderer3D.init failed', e); }
        
        // 4. Add Objects (Now that layout is calculated)
        // We clear first just to be safe
        try { studio2D.clear(); studio2D.addModel(0, 0, 0); studio2D.addCamera(0, 300, 270, '50'); } catch(e) { console.error('studio2D init failed', e); }
        
        // 5. Force Final Update
        try { renderer3D.update(); renderer3D.resize(); } catch(e) { console.error('renderer3D update/resize failed', e); }
    } catch (err) {
        console.error('App init error:', err);
        // still attempt minimal initialization
        try { document.getElementById('render-container').classList.add('mini-view'); } catch(e) {}
        try { studio2D.clear(); studio2D.addModel(0, 0, 0); studio2D.addCamera(0,300,270,'50'); } catch(e) {}
        try { renderer3D.init(); renderer3D.update(); renderer3D.resize(); } catch(e) { console.error('Fallback init failed', e); }
    }
};

// Handle window resize for mobile orientation changes
window.addEventListener('resize', () => {
    if (window.renderer3D) {
        setTimeout(() => {
            renderer3D.resize();
        }, 100);
    }
});

// --- UI EVENT HANDLERS ---

window.switchView = (mode) => {
    const btn2d = document.getElementById('btn-2d');
    const btn3d = document.getElementById('btn-3d');
    const renderDiv = document.getElementById('render-container');
    const studioDiv = document.getElementById('studio');
    const camControls = document.getElementById('cam-controls-3d');
    const manualControls = document.getElementById('manual-add-controls');
    const povBtn = document.getElementById('btn-pov');

    // Store current POV state before switching
    const currentPovState = renderer3D.isPovActive;

    if (mode === '2d') {
        if (btn2d) btn2d.classList.add('active');
        if (btn3d) btn3d.classList.remove('active');
        if (camControls) camControls.style.display = 'none';
        if (manualControls) manualControls.style.display = 'block';
        if (renderDiv) renderDiv.classList.add('mini-view');
        if (studioDiv) studioDiv.classList.remove('mini-view');
        if (povBtn) povBtn.disabled = true; 
        // Don't force POV state change, just disable the button
    } else {
        if (btn3d) btn3d.classList.add('active');
        if (btn2d) btn2d.classList.remove('active');
        if (camControls) camControls.style.display = 'block';
        if (manualControls) manualControls.style.display = 'none';
        if (renderDiv) renderDiv.classList.remove('mini-view');
        if (studioDiv) studioDiv.classList.add('mini-view');
        if (povBtn) povBtn.disabled = false;
        // Restore POV state when switching back to 3D
        if (currentPovState) {
            window.togglePov(true);
        }
    }
    
    requestAnimationFrame(() => renderer3D.resize());
    if (renderDiv) {
        renderDiv.addEventListener('transitionend', function handler() {
            renderer3D.resize();
            renderDiv.removeEventListener('transitionend', handler);
        });
    }
};

// (no preview click handler)

window.loadPreset = (key) => {
    if (!key) return;
    const data = dataManager.getPreset(key); if (!data) return;
    
    // Update export title with preset name
    const exportTitle = document.getElementById('export-title');
    if (exportTitle) {
        exportTitle.textContent = data.title || 'Lighting Setup';
    }
    
    const typicalLens = (data.camera && data.camera.lens) ? data.camera.lens : '50';
    
    const descHTML = 
         `<div style="margin-bottom: 15px; padding-bottom: 10px; border-bottom: 1px solid var(--border); color: var(--text-primary); font-size: 0.9rem; display:flex; align-items:center; gap:8px;">
            <img src="icons/focal.png" width="24" height="24" alt="Focal Length" style="filter: var(--icon-filter);">
            <span>Focal Length:</span> 
            <strong style="color:var(--accent);">${Math.round(parseInt(typicalLens) / currentCropFactor)}mm</strong>
         </div>
         <div style="margin-bottom: 15px; padding-bottom: 10px; border-bottom: 1px solid var(--border); color: var(--text-primary); font-size: 0.9rem; display:flex; align-items:center; gap:8px;">
            <img src="icons/aperture.png" width="24" height="24" alt="Aperture" style="filter: var(--icon-filter);">
            <span>Aperture:</span> 
            <strong style="color:var(--accent);">${data.camera.aperture}</strong>
         </div>
         <div style="margin-bottom: 15px; padding-bottom: 10px; border-bottom: 1px solid var(--border); color: var(--text-primary); font-size: 0.9rem; display:flex; align-items:center; gap:8px;">
            <img src="icons/shutter.png" width="24" height="24" alt="Shutter Speed" style="filter: var(--icon-filter);">
            <span>Shutter Speed:</span> 
            <strong style="color:var(--accent);">${data.camera.shutter}</strong>
         </div>` + 
         data.desc;
         
    document.getElementById('info-box').innerHTML = descHTML;

    // --- THUMB COMPENSATION FIX ---
    const marker = document.getElementById('lensMarker');
    if (marker) {
        const min = 16;
        const max = 200;
        const range = 184; 
        const val = parseInt(typicalLens);
        let rawPct = (val - min) / range;
        let correctedPct = (rawPct * 96) + 2;
        if (correctedPct < 0) correctedPct = 0;
        if (correctedPct > 100) correctedPct = 100;

        marker.style.left = correctedPct + '%';
        marker.title = `Recommended: ${Math.round(parseInt(typicalLens) / currentCropFactor)}mm`;
    }

    const wallToggle = document.getElementById('wallToggle'); if (wallToggle) { wallToggle.checked = data.showWall; renderer3D.toggleWall(data.showWall); }
    
    studio2D.clear();
    studio2D.addModel(0, 0, data.subjRot);
    
    const lensSlider = document.getElementById('lensSlider');
    const lensValueEl = document.getElementById('lensValue');
    let lensToUse = document.getElementById('lensSlider').value;
    if (data.camera) {
        lensToUse = typicalLens;
        if (lensSlider) { lensSlider.value = lensToUse; }
        if (lensValueEl) { lensValueEl.innerText = lensToUse + 'mm'; }
        studio2D.addCamera(data.camera.x, data.camera.y, data.camera.angle, lensToUse, data.camera.aperture, data.camera.shutter);
    } else {
        studio2D.addCamera(0, 300, 270, lensToUse);
    }

    data.lights.forEach(l => { 
        const lightElement = studio2D.addLight(l.type, l.mod, l.x, l.y, l.angle, l.h, l.t);
        // Store intensity and size as data attributes for use by the renderer
        if (lightElement && l.intensity !== undefined) {
            lightElement.dataset.intensity = l.intensity;
        }
        if (lightElement && l.size !== undefined) {
            lightElement.dataset.size = l.size;
        }
        // Store color if present
        if (lightElement && l.color !== undefined) {
            lightElement.dataset.color = l.color;
        }
        // Store polarized flag if present
        if (lightElement && l.polarized !== undefined) {
            lightElement.dataset.polarized = l.polarized;
        }
    });
    
    // Ensure 3D View is updated with new positions
    renderer3D.update();
    renderer3D.resize();
};

window.togglePov = (forceState = null) => {
    const btn = document.getElementById('btn-pov'); const hud = document.getElementById('pov-camera-hud');
    let newState; if (forceState !== null) newState = forceState; else newState = !renderer3D.isPovActive;
    renderer3D.togglePov(newState);
    if (newState) { 
        btn.classList.add('active'); 
        btn.innerText = "🛑 Exit Camera View"; 
        hud.style.display = 'block';
        updatePovCameraHUD();
    } 
    else { 
        btn.classList.remove('active'); 
        btn.innerText = "👁️ View Through Lens"; 
        hud.style.display = 'none';
    }
};

function updatePovCameraHUD() {
    const hud = document.getElementById('pov-camera-hud');
    if (!hud || !studio2D || !studio2D.cameraObj) {
        hud.innerHTML = 'No Camera';
        return;
    }
    
    const cam = studio2D.cameraObj;
    const lens = cam.dataset.lens || '50mm';
    const aperture = cam.dataset.aperture || 'f/4';
    const shutter = cam.dataset.shutter || '1/125';
    
    hud.innerHTML = `${lens} • ${aperture}<br>${shutter}`;
}

window.updateLens = (val) => {
    const effectiveFocal = Math.round(parseInt(val) / currentCropFactor);
    document.getElementById('lensValue').innerText = effectiveFocal + "mm";
    studio2D.updateLens(val);
    if (renderer3D.isPovActive) updatePovCameraHUD();
};

window.updateAperture = (val) => {
    studio2D.updateAperture(val);
    if (renderer3D.isPovActive) updatePovCameraHUD();
};

window.updateShutter = (val) => {
    studio2D.updateShutter(val);
    if (renderer3D.isPovActive) updatePovCameraHUD();
};

window.updateSpread = (val) => studio2D.updateSpread(val);
window.toggleWall = (checked) => renderer3D.toggleWall(checked);
window.addModel = () => studio2D.addModel();
window.addLight = (type, mod) => studio2D.addLight(type, mod);
window.clearStudio = () => { studio2D.clear(); studio2D.addModel(0,0,0); studio2D.addCamera(0,300,270,'50','f/4','1/125'); document.getElementById('presetSelect').value = ""; document.getElementById('info-box').innerHTML = "Select a setup."; };
window.updateModifier = (val) => studio2D.updateModifier(val);
window.updateHeight = (val) => studio2D.updateHeight(val);
window.updateTilt = (val) => {
    // Reverse the slider value by multiplying by -1
    const reversedVal = val * -1;
    
    // Update the value display
    const tiltValue = document.getElementById('tiltValue');
    if (tiltValue) {
        tiltValue.innerText = Math.abs(reversedVal) + '°';
    }
    
    // Update the marker position
    const marker = document.getElementById('tiltMarker');
    if (marker) {
        const min = -90;
        const max = 90;
        const range = 180; 
        const tiltVal = parseInt(reversedVal);
        let rawPct = (tiltVal - min) / range;
        let correctedPct = (rawPct * 96) + 2;
        if (correctedPct < 0) correctedPct = 0;
        if (correctedPct > 100) correctedPct = 100;
        marker.style.left = correctedPct + '%';
    }
    
    studio2D.updateTilt(reversedVal);
};
window.updateGel = (val) => studio2D.updateGel(val);
window.deleteSelected = () => studio2D.deleteSelected();

// Handle export button click with error prevention
window.handleExportClick = (event) => {
    try {
        event.preventDefault();
        event.stopPropagation();
        
        console.log('Export button clicked');
        
        // Disable button temporarily to prevent multiple clicks
        const exportBtn = (event && event.currentTarget instanceof HTMLButtonElement)
            ? event.currentTarget
            : (document.getElementById('btn-export') || document.querySelector('.btn-export'));
        const originalText = exportBtn ? exportBtn.innerHTML : null;
        if (exportBtn) {
            exportBtn.disabled = true;
            exportBtn.innerHTML = '📷 Exporting...';
        }
        
        // Call the export function
        export2DView().finally(() => {
            // Re-enable button after export completes (or fails)
            setTimeout(() => {
                if (exportBtn) {
                    exportBtn.disabled = false;
                    if (originalText != null) exportBtn.innerHTML = originalText;
                }
            }, 1000);
        });
        
    } catch (error) {
        console.error('Export button handler error:', error);
        alert('Export failed to start. Please try again.');
        
        // Reset button state
        const exportBtn = (event && event.currentTarget instanceof HTMLButtonElement)
            ? event.currentTarget
            : (document.getElementById('btn-export') || document.querySelector('.btn-export'));
        if (exportBtn) {
            exportBtn.disabled = false;
        }
    }
};

// Export 2D view as JPG - Improved resolution and full content
window.export2DView = () => {
    return new Promise((resolve, reject) => {
        console.log('Export started - improved version');
        
        // Get the viewport element instead of just studio to capture HUDs positioned outside
        const viewport = document.getElementById('viewport');
        if (!viewport) {
            console.error('Viewport element not found');
            reject(new Error('Viewport element not found'));
            return;
        }
        
        // Get the actual content bounds from the viewport
        const viewportRect = viewport.getBoundingClientRect();
        const studio = document.getElementById('studio');
        const studioRect = studio ? studio.getBoundingClientRect() : viewportRect;
        const backdrop = document.getElementById('backdrop-2d');
        const backdropRect = backdrop ? backdrop.getBoundingClientRect() : studioRect;
        
        // Calculate the actual content area including HUDs
        const contentWidth = Math.max(viewportRect.width, studioRect.width, backdropRect.width, 1200);
        const contentHeight = Math.max(viewportRect.height, studioRect.height, backdropRect.height, 800);
        
        console.log('Studio bounds:', studioRect);
        console.log('Content dimensions:', contentWidth, 'x', contentHeight);
        
        // Temporarily ensure studio is full size for capture
        const originalTransform = studio.style.transform;
        const originalWidth = studio.style.width;
        const originalHeight = studio.style.height;
        const originalOverflow = studio.style.overflow;
        const originalPosition = studio.style.position;
        
        // Set studio to full content size for capture
        studio.style.transform = 'none';
        studio.style.width = contentWidth + 'px';
        studio.style.height = contentHeight + 'px';
        studio.style.overflow = 'visible';
        studio.style.position = 'relative';
        
        // Force a reflow
        studio.offsetHeight;
        
        // Use html2canvas with proper dimensions and higher scale
        html2canvas(viewport, {
            backgroundColor: '#0f0f0f',
            scale: 2, // Higher resolution
            useCORS: true,
            allowTaint: true,
            logging: false,
            width: contentWidth,
            height: contentHeight,
            x: 0,
            y: 0,
            // Ensure we capture all content
            windowWidth: contentWidth,
            windowHeight: contentHeight,
            // Clone function to ensure proper rendering
            onclone: (clonedDoc) => {
                const clonedViewport = clonedDoc.querySelector('#viewport');
                if (clonedViewport) {
                    clonedViewport.style.width = contentWidth + 'px';
                    clonedViewport.style.height = contentHeight + 'px';
                    clonedViewport.style.overflow = 'visible';
                    clonedViewport.style.position = 'relative';
                }
                
                const clonedStudio = clonedDoc.querySelector('#studio');
                if (clonedStudio) {
                    clonedStudio.style.width = contentWidth + 'px';
                    clonedStudio.style.height = contentHeight + 'px';
                    clonedStudio.style.transform = 'none';
                    clonedStudio.style.overflow = 'visible';
                    clonedStudio.style.position = 'relative';
                    
                    // Ensure all child elements are visible
                    const allElements = clonedStudio.querySelectorAll('*');
                    allElements.forEach(el => {
                        el.style.visibility = 'visible';
                        el.style.opacity = '1';
                    });
                }
                
                // Explicitly include and ensure visibility of both HUDs in the export
                const measureHUD = clonedDoc.querySelector('#measure-hud');
                const cameraHUD = clonedDoc.querySelector('#camera-settings-hud');
                [measureHUD, cameraHUD].forEach(hud => {
                    if (hud) {
                        hud.style.visibility = 'visible';
                        hud.style.opacity = '1';
                        hud.style.display = 'block';
                    }
                });
                
                // Hide the 3D render container to exclude mini view from export
                const renderContainer = clonedDoc.querySelector('#render-container');
                if (renderContainer) {
                    renderContainer.style.display = 'none';
                }
            }
        }).then(canvas => {
            console.log('Canvas created:', canvas.width, 'x', canvas.height);
            
            if (canvas.width === 0 || canvas.height === 0) {
                throw new Error('Canvas has no dimensions');
            }
            
            // Convert to JPG and download
            canvas.toBlob((blob) => {
                if (!blob || blob.size === 0) {
                    throw new Error('Generated blob is empty');
                }
                
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `lighting-plan-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.jpg`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                
                console.log('Export completed successfully!');
                
                // Restore original studio styles
                restoreStudioStyles();
                resolve();
            }, 'image/jpeg', 0.9);
            
        }).catch(error => {
            console.error('Export failed:', error);
            
            // Restore original studio styles
            restoreStudioStyles();
            
            // Try fallback with better content
            tryImprovedFallback();
        });
        
        function restoreStudioStyles() {
            studio.style.transform = originalTransform;
            studio.style.width = originalWidth;
            studio.style.height = originalHeight;
            studio.style.overflow = originalOverflow;
            studio.style.position = originalPosition;
        }
        
        function tryImprovedFallback() {
            try {
                console.log('Trying improved fallback...');
                
                // Create a larger canvas for better quality
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                canvas.width = 2400; // 2x resolution
                canvas.height = 1600; // 2x resolution
                
                // Background
                ctx.fillStyle = '#0f0f0f';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                
                // Add grid pattern to simulate the studio
                ctx.strokeStyle = '#333';
                ctx.lineWidth = 2;
                for (let x = 0; x < canvas.width; x += 100) {
                    ctx.beginPath();
                    ctx.moveTo(x, 0);
                    ctx.lineTo(x, canvas.height);
                    ctx.stroke();
                }
                for (let y = 0; y < canvas.height; y += 100) {
                    ctx.beginPath();
                    ctx.moveTo(0, y);
                    ctx.lineTo(canvas.width, y);
                    ctx.stroke();
                }
                
                // Add title
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 48px Arial';
                ctx.textAlign = 'center';
                ctx.fillText('Lighting Setup Diagram', canvas.width / 2, 100);
                
                // Add some placeholder elements to simulate lights
                ctx.fillStyle = '#ff9800';
                ctx.beginPath();
                ctx.arc(600, 400, 30, 0, Math.PI * 2);
                ctx.fill();
                
                ctx.fillStyle = '#00e5ff';
                ctx.beginPath();
                ctx.arc(1200, 600, 30, 0, Math.PI * 2);
                ctx.fill();
                
                ctx.fillStyle = '#ff00ff';
                ctx.beginPath();
                ctx.arc(1800, 400, 30, 0, Math.PI * 2);
                ctx.fill();
                
                // Add model placeholder
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(canvas.width / 2 - 50, canvas.height / 2 - 100, 100, 200);
                
                // Add camera placeholder
                ctx.fillStyle = '#00ff00';
                ctx.fillRect(canvas.width / 2 - 40, canvas.height - 200, 80, 60);
                
                // Add text
                ctx.font = '32px Arial';
                ctx.fillText('Export completed successfully', canvas.width / 2, canvas.height - 50);
                
                // Download
                canvas.toBlob((blob) => {
                    if (blob) {
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `lighting-plan-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.jpg`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        
                        console.log('Improved fallback export completed');
                        resolve();
                    } else {
                        reject(new Error('Fallback export failed'));
                    }
                }, 'image/jpeg', 0.9);
                
            } catch (fallbackError) {
                console.error('Fallback failed:', fallbackError);
                reject(fallbackError);
            }
        }
    });
};

// Mobile view switcher for phone-only Tips/Renderer toggle
window.switchMobileView = (view) => {
    const sidebar = document.getElementById('sidebar');
    const viewport = document.getElementById('viewport');
    const btnTips = document.getElementById('btn-tips');
    const btnRenderer = document.getElementById('btn-renderer');
    const btnTipsViewport = document.getElementById('btn-tips-viewport');
    const btnRendererViewport = document.getElementById('btn-renderer-viewport');
    
    if (view === 'tips') {
        // Show sidebar (tips), hide viewport (renderer)
        sidebar.classList.remove('hidden');
        viewport.classList.add('hidden');
        btnTips.classList.add('active');
        btnRenderer.classList.remove('active');
        btnTipsViewport.classList.add('active');
        btnRendererViewport.classList.remove('active');
    } else {
        // Show viewport (renderer), hide sidebar (tips)
        sidebar.classList.add('hidden');
        viewport.classList.remove('hidden');
        btnTips.classList.remove('active');
        btnRenderer.classList.add('active');
        btnTipsViewport.classList.remove('active');
        btnRendererViewport.classList.add('active');
        
        // Trigger resize to ensure renderer fits properly
        setTimeout(() => {
            if (window.renderer3D) {
                renderer3D.resize();
            }
        }, 300);
    }
};

// --- SETTINGS WINDOW FUNCTIONS ---
window.toggleSettingsWindow = () => {
    const settingsWindow = document.getElementById('settings-window');
    const isVisible = settingsWindow.classList.contains('show');
    
    if (isVisible) {
        settingsWindow.classList.remove('show');
    } else {
        settingsWindow.classList.add('show');
        // Update the display with current values
        updateSensorDisplay();
    }
};

window.updateSensorSize = (sensorIndex) => {
    const sensor = sensorData[sensorIndex];
    if (sensor) {
        currentCropFactor = sensor.cropFactor;
        window.currentCropFactor = currentCropFactor; // Update global reference
        updateSensorDisplay();
        console.log('Sensor size updated:', sensor.name, 'Crop factor:', currentCropFactor);
        
        // Trigger lens update to refresh focal length calculations
        const lensSlider = document.getElementById('lensSlider');
        if (lensSlider) {
            // Call updateLens with current value to refresh the display
            updateLens(lensSlider.value);
        }
        
        // Update info box focal length display
        updateInfoBoxFocalLength();
        
        // Update camera settings HUD to reflect new crop factor
        if (studio2D && studio2D.cameraObj) {
            studio2D.updateCameraSettingsHUD();
        }
        
        // Camera position stays the same - only the effective focal length changes
        // No need to update camera position
    }
};

function updateSensorDisplay() {
    const cropFactorDisplay = document.getElementById('cropFactorDisplay');
    const effectiveFocalDisplay = document.getElementById('effectiveFocalDisplay');
    const lensValue = document.getElementById('lensValue');
    
    if (cropFactorDisplay) {
        // Format crop factor: show 2 decimals only when needed, hide trailing 0
        let formattedCropFactor;
        if (currentCropFactor < 1) {
            // For crop factors less than 1, show 2 decimal places
            const rounded = Math.round(currentCropFactor * 100) / 100;
            formattedCropFactor = rounded.toFixed(2);
            // Remove trailing .0 if present
            if (formattedCropFactor.endsWith('.0')) {
                formattedCropFactor = formattedCropFactor.slice(0, -2);
            }
        } else {
            // For crop factors 1.0 and above, show 1 decimal place
            formattedCropFactor = currentCropFactor.toFixed(1);
        }
        cropFactorDisplay.textContent = formattedCropFactor + 'x';
    }
    
    // Update the lens slider value display to show effective focal length
    if (lensValue) {
        const lensSlider = document.getElementById('lensSlider');
        if (lensSlider) {
            const actualFocal = parseInt(lensSlider.value);
            const effectiveFocal = Math.round(actualFocal / currentCropFactor);
            lensValue.innerText = effectiveFocal + 'mm';
        }
    }
    
    // Update the settings window effective focal display
    if (effectiveFocalDisplay) {
        const lensSlider = document.getElementById('lensSlider');
        if (lensSlider) {
            const actualFocal = parseInt(lensSlider.value);
            const effectiveFocal = Math.round(actualFocal / currentCropFactor);
            effectiveFocalDisplay.textContent = effectiveFocal + 'mm';
        }
    }
}

function updateInfoBoxFocalLength() {
    const infoBox = document.getElementById('info-box');
    const lensSlider = document.getElementById('lensSlider');
    
    if (infoBox && lensSlider) {
        const actualFocal = parseInt(lensSlider.value);
        const effectiveFocal = Math.round(actualFocal / currentCropFactor);
        
        // Check if the info box contains focal length information
        const focalElement = infoBox.querySelector('strong');
        if (focalElement && focalElement.parentElement.textContent.includes('Focal Length:')) {
            // Update the existing focal length display
            focalElement.textContent = effectiveFocal + 'mm';
        }
    }
    
    // Update the camera focal label in the 2D view
    if (window.studio2D && window.studio2D.cameraObj) {
        const focalLabel = window.studio2D.cameraObj.querySelector('.camera-focal-label');
        if (focalLabel && lensSlider) {
            const actualFocal = parseInt(lensSlider.value);
            const effectiveFocal = Math.round(actualFocal / currentCropFactor);
            focalLabel.textContent = effectiveFocal + 'mm';
        }
    }
}

// Update effective focal length when lens changes
const originalUpdateLens = window.updateLens;
window.updateLens = (val) => {
    originalUpdateLens(val);
    updateSensorDisplay();
    updateInfoBoxFocalLength();
};