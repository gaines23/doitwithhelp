export default function Board({ size, position, material }) {
    return (
        <mesh position={position} material={material} castShadow receiveShadow>
            <boxGeometry args={size} />
        </mesh>
    );
}