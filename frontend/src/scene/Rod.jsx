// A rod, given as Board is: `size` is the box around it, [along the wall, up, out from the
// wall], and `position` is its middle. It is drawn round, as thick as its box is high. A
// cylinder is made standing upright, so it is turned a quarter turn to lie along the wall.
export default function Rod({ size, position, material }) {
    const [length, thick] = size;
    return (
        <mesh position={position} rotation={[0, 0, Math.PI / 2]} material={material} castShadow receiveShadow>
            <cylinderGeometry args={[thick / 2, thick / 2, length, 20]} />
        </mesh>
    );
}