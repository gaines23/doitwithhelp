// A board that is still to come, drawn faint. `size` and `position` are as Board takes
// them, and `rod` says to draw it round, as Rod does. It casts no shadow, and what is
// behind it shows through. Its material is its own, so it needs none from the view.
export default function Ghost({ size, position, rod }) {
    const [length, thick] = size;
    return (
        <mesh position={position} rotation={[0, 0, rod ? Math.PI / 2 : 0]}>
            {rod
                ? <cylinderGeometry args={[thick / 2, thick / 2, length, 20]} />
                : <boxGeometry args={size} />
            }
            {/* depthWrite off: a faint board does not hide what is drawn behind it. */}
            <meshStandardMaterial color="#6f6a60" transparent opacity={0.25} depthWrite={false} roughness={0.9} />
        </mesh>
    );
}