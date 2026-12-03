import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { rng } from './rng';

export function canvasTexture(w, h, draw, rx=1, ry=1) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'), w, h);

    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(rx, ry);
    texture.anisotropy = 16; // keeps the floor sharp at a low angle; three lowers it to what the device supports
    return texture;
}

export function drawFloor(g, w, h) {
    const r = rng(3);
    const rows = 8;
    const rh = h / rows;
    for (let j = 0; j < rows; j++) {
        let x = -r() * 400;
        while (x < w) {
            const len = 300 + r() * 300;
            g.fillStyle = `hsl(${28 + r() * 6},${30 + r() * 8}%,${40 + r() * 9}%)`;
            g.fillRect(x, j * rh, len, rh);
            for (let k=0; k < 14; k++) {
                g.strokeStyle = `rgba(60,35,15,${0.04 + r() * 0.08})`;
                g.lineWidth = 0.6 + r();
                const y = j * rh + r() * rh;
                g.beginPath();
                g.moveTo(x, y);
                g.lineTo(x + len, y + (r() - 0.5) * 4);
                g.stroke();
            }
            g.fillStyle = "rgba(30,18,8,0.55)";
            g.fillRect(x + len - 1.5, j * rh, 1.5, rh);
            x += len;
        }
        g.fillStyle = "rgba(30,18,8,0.5)";
        g.fillRect(0, j * rh, w, 1.5);
    }
}

export function drawWood(g, w, h) {
    g.fillStyle = "#dcc198";
    g.fillRect(0, 0, w, h);
    const r = rng(7);
    for (let i = 0; i < 260; i++) {
        const y = r() * h;
        g.strokeStyle = `rgba(${(120 + r() * 40) | 0},${(85 + r() * 30) | 0},${(45 + r() * 20) | 0},${0.05 + r() * 0.12})`;
        g.lineWidth = 0.5 + r() * 1.6;
        g.beginPath();
        g.moveTo(0, y);
        let yy = y;
        for (let x = 0; x <= w; x += 32) {
            yy += (r() - 0.5) * 3;
            g.lineTo(x, yy);
        }
        g.stroke();
    }
}

export function drawLouver(g, w, h) {
    const slat = 26;
    for (let y = 0; y < h; y += slat) {
        const shade = g.createLinearGradient(0, y, 0, y + slat);
        shade.addColorStop(0, "#f7f4ee");
        shade.addColorStop(0.8, "#d6d1c7");
        shade.addColorStop(1, "#a8a39a");
        g.fillStyle = shade;
        g.fillRect(0, y, w, slat);
    }
}