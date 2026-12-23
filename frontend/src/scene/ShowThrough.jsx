// A box drawn faintly over whatever is in front of it, so what is selected can be found
// behind the door header, a shelf or the clothes. size and position are as Board takes
// them. renderOrder 11 draws it after the tape guide (10).
export default function ShowThrough({ size, position }) {
    return (
        <mesh position={position} renderOrder={11}>
            <boxGeometry args={size} />
            <meshBasicMaterial color="#77b0a3" transparent opacity={0.5} depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
    );
}
