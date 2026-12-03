export default function Room({ shell, materials }) {
    return shell.items.map((x) => (
        <mesh 
            key={x.key}
            position={x.position}
            rotation={[x.rotationX ?? 0, 0, 0]}
            castShadow={x.shape === "box"}
            receiveShadow={x.wall !== "ceiling"}
            material={materials[x.material]}
        >
            {x.shape === "plane"
                ? <planeGeometry args={x.size} />
                : <boxGeometry args={x.size} />
            }
        </mesh>
    ));
}