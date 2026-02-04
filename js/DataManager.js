export class DataManager {
    constructor() {
        this.lightCatalog = { artificial: [], natural: [] };
        this.lightDataLookup = {};
        this.presets = {};
    }

    async loadLights(url = 'lights.xml') {
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error("Could not load lights.xml");
            const text = await response.text();
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(text, "text/xml");

            const categories = xmlDoc.getElementsByTagName("category");
            
            for (let i = 0; i < categories.length; i++) {
                const catType = categories[i].getAttribute("type");
                const mods = categories[i].getElementsByTagName("modifier");
                
                for (let j = 0; j < mods.length; j++) {
                    const m = mods[j];
                    const id = m.getAttribute("id");
                    const data = {
                        val: id,
                        name: m.getAttribute("name"),
                        angle: parseFloat(m.getAttribute("angle") || 45),
                        penumbra: parseFloat(m.getAttribute("penumbra") || 0.1),
                        distance: parseFloat(m.getAttribute("distance") || 1000),
                        intensity: parseFloat(m.getAttribute("intensity") || 1.0),
                        size: parseFloat(m.getAttribute("size") || 1.0),
                        gel: (m.getAttribute("gel") || 'none')
                    };
                    
                    if (this.lightCatalog[catType]) {
                        this.lightCatalog[catType].push(data);
                    }
                    this.lightDataLookup[id] = data;
                }
            }
            console.log("Light inventory loaded.");
            return this.lightCatalog; // Return for UI to use
        } catch (error) {
            console.error("Error loading Lights XML:", error);
            return null;
        }
    }

    async loadPresets(url = 'presets.xml') {
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error("Could not load presets.xml");
            
            const text = await response.text();
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(text, "text/xml");
            
            const presetNodes = xmlDoc.getElementsByTagName("preset");
            const categories = {};

            for (let i = 0; i < presetNodes.length; i++) {
                const node = presetNodes[i];
                const id = node.getAttribute("id");
                const category = node.getElementsByTagName("category")[0]?.textContent || "Other";
                const title = node.getElementsByTagName("title")[0]?.textContent || id;
                const showWall = node.getElementsByTagName("showWall")[0]?.textContent === 'false' ? false : true;

                if (!categories[category]) { categories[category] = []; }
                
                const camNode = node.getElementsByTagName("camera")[0];
                const cameraData = camNode ? {
                    x: parseInt(camNode.getAttribute("x") || "0"),
                    y: parseInt(camNode.getAttribute("y") || "300"),
                    angle: parseInt(camNode.getAttribute("angle") || "270"),
                    lens: camNode.getAttribute("lens") || "50",
                    aperture: camNode.getAttribute("aperture") || "f/4",
                    shutter: camNode.getAttribute("shutter") || "1/125"
                } : null;

                const lightNodes = node.getElementsByTagName("light");
                const lightsData = [];
                for (let j = 0; j < lightNodes.length; j++) {
                    const l = lightNodes[j];
                    lightsData.push({
                        type: l.getAttribute("type"),
                        mod: l.getAttribute("mod"),
                        x: parseInt(l.getAttribute("x")),
                        y: parseInt(l.getAttribute("y")),
                        angle: parseInt(l.getAttribute("angle")),
                        h: l.getAttribute("h"),
                        t: l.getAttribute("t"),
                        intensity: parseFloat(l.getAttribute("intensity") || "1.0"),
                        size: parseFloat(l.getAttribute("size") || "1.0"),
                        color: l.getAttribute("color") || null,
                        polarized: l.getAttribute("polarized") === "true"
                    });
                }

                this.presets[id] = {
                    title: title,
                    desc: node.getElementsByTagName("description")[0].textContent,
                    subjRot: parseInt(node.getElementsByTagName("subjectRotation")[0].textContent),
                    showWall: showWall,
                    camera: cameraData,
                    lights: lightsData
                };

                categories[category].push({ id: id, title: title });
            }
            console.log("Presets loaded.");
            return categories; // Return structure for Dropdown generation
        } catch (error) {
            console.error("Error loading XML:", error);
            return null;
        }
    }

    getPreset(id) {
        return this.presets[id];
    }

    getLightData(modId) {
        return this.lightDataLookup[modId] || { angle: 45, penumbra: 0.1, gel: 'none' };
    }
}