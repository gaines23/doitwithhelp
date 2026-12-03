import { canvasTexture, drawFloor, drawWood } from './textures';
import { MeshStandardMaterial } from 'three';

export function createMaterials() {
    const floorTexture = canvasTexture(1024, 1024, drawFloor, 7, 7);
    const woodTexture = canvasTexture(512, 512, drawWood);
    const materials = {
        floor: new MeshStandardMaterial({ map: floorTexture, roughness: 0.62 }),
        ceil: new MeshStandardMaterial({ color: "#f9f7f5", roughness: 0.95 }),
        inner: new MeshStandardMaterial({ color: "#f6f5f1", roughness: 0.9 }),
        wall: new MeshStandardMaterial({ color: "#c8d0cc", roughness: 0.92 }),
        trim: new MeshStandardMaterial({ color: "#faf8f6", roughness: 0.55 }),   
        birch: new MeshStandardMaterial({ map: woodTexture, roughness: 0.55 }),
        white: new MeshStandardMaterial({ color: "#fbfbf9", roughness: 0.4 }),
    };

    return {
        ...materials,
        dispose() {
            floorTexture.dispose();
            Object.values(materials).forEach((material) => material.dispose());
            woodTexture.dispose();
        }
    }
}