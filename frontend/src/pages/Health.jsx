import { useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'

export default function Health() {
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    // StrictMode runs effects twice in dev, so the first request is aborted on cleanup.
    const controller = new AbortController()

    fetch('/api/health/', { signal: controller.signal })
      .then(async (response) => {
        setResult({ status: response.status, body: await response.json() })
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message)
      })

    return () => controller.abort()
  }, [])

  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: 24 }}>
      <h1>DIWH</h1>
      <pre style={{ padding: 12, background: '#fff', border: '1px solid #ddd' }}>
        {error
          ? `Error: ${error}`
          : result
            ? `HTTP ${result.status}\n${JSON.stringify(result.body, null, 2)}`
            : 'Loading...'}
      </pre>
      <div style={{ height: 320, border: '1px solid #ddd', background: '#fff' }}>
        <Canvas>
          <ambientLight intensity={0.6} />
          <directionalLight position={[3, 4, 5]} intensity={1.5} />
          <mesh>
            <boxGeometry />
            <meshStandardMaterial color="#2f6f5e" />
          </mesh>
          <OrbitControls />
        </Canvas>
      </div>
    </main>
  )
}
