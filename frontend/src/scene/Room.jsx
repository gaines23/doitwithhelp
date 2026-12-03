const COLORS = {
    floor: "#b08d62",
    ceil: "#f9f7f5",
    inner: "#f6f5f1",
    wall: "#c8d0cc",
    trim: "#faf8f6",
};

export default function Room({ shell }) {
    return shell.items.map((x) => (
        <mesh 
            key={x.key}
            position={x.position}
            rotation={[x.rotationX ?? 0, 0, 0]}
            castShadow={x.shape === "box"}
            receiveShadow={x.wall !== "ceiling"}
        >
            {x.shape === "plane"
                ? <planeGeometry args={x.size} />
                : <boxGeometry args={x.size} />
            }
            <meshStandardMaterial color={COLORS[x.material]} />
        </mesh>
    ));
}