import { canvasTexture, drawFloor, drawWood, drawLouver } from './textures';
import { MeshStandardMaterial } from 'three';

export function createMaterials() {
    const floorTexture = canvasTexture(1024, 1024, drawFloor, 7, 7);
    const woodTexture = canvasTexture(512, 512, drawWood);
    const louverTexture = canvasTexture(64, 512, drawLouver, 1, 3);
    // The same wood, turned a quarter turn so the grain runs along a rod, not around it.
    const dowelTexture = canvasTexture(256, 256, drawWood);
    dowelTexture.rotation = Math.PI / 2;
    const materials = {
        floor: new MeshStandardMaterial({ map: floorTexture, roughness: 0.62 }),
        ceil: new MeshStandardMaterial({ color: "#f9f7f5", roughness: 0.95 }),
        inner: new MeshStandardMaterial({ color: "#f6f5f1", roughness: 0.9 }),
        wall: new MeshStandardMaterial({ color: "#c8d0cc", roughness: 0.92 }),
        trim: new MeshStandardMaterial({ color: "#faf8f6", roughness: 0.55 }),   
        birch: new MeshStandardMaterial({ map: woodTexture, roughness: 0.55 }),
        white: new MeshStandardMaterial({ color: "#fbfbf9", roughness: 0.4 }),
        metal: new MeshStandardMaterial({ color: "#e6e7e9", metalness: 1, roughness: 0.28 }),
        dowel: new MeshStandardMaterial({ map: dowelTexture, roughness: 0.6 }),   // a wood rod
        cloth: ["#db9b85", "#77919f", "#f5f2ec", "#b8c4af", "#e6d16d", "#898c96",
        "#eee9e2", "#c48493", "#86adba", "#f8f6f3", "#62b0db", "#a19388"]
            .map((color) => new MeshStandardMaterial({ color, roughness: 1 })),
        bin: new MeshStandardMaterial({ color: "#e9e4db", roughness: 0.95}),
        door: new MeshStandardMaterial({ map: louverTexture, roughness: 0.6 }),
        highlight: new MeshStandardMaterial({ color: "#77b0a3", roughness: 0.5, emissive: "#5c9387", emissiveIntensity: 0.6 }),
        problem: new MeshStandardMaterial({ color: "#d9837b", roughness: 0.5, emissive: "#b3261e", emissiveIntensity: 0.45 }),
        // Blue, for the boards the piece of a build step is joined to: well away from the
        // highlight of the piece itself, and from the birch and white boards around them.
        joined: new MeshStandardMaterial({ color: "#8aa3dc", roughness: 0.5, emissive: "#4f6fc0", emissiveIntensity: 0.45 }),
        // Amber, well away from the birch boards and the wood rods it has to stand out from.
        caution: new MeshStandardMaterial({ color: "#f2a93b", roughness: 0.5, emissive: "#d97706", emissiveIntensity: 0.55 }),
    };

    return {
        ...materials,
        dispose() {
            floorTexture.dispose();
            Object.values(materials).flat().forEach((material) => material.dispose());
            woodTexture.dispose();
            louverTexture.dispose();
            dowelTexture.dispose();
        }
    }
}