import { forwardRef, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

export const DroneModel = forwardRef<THREE.Group, { flying?: boolean; selected?: boolean; paused?: boolean }>(function DroneModel({ flying = true, selected = false, paused = false }, ref) {
  const rotors = useRef<(THREE.Group | null)[]>([])
  const blade = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(0, -0.08); shape.bezierCurveTo(0.8, -0.15, 1.55, -0.12, 1.85, 0.02); shape.lineTo(1.88, 0.13); shape.bezierCurveTo(1.5, 0.22, 0.6, 0.2, 0, 0.08); shape.closePath()
    return new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false })
  }, [])
  useFrame((_, dt) => { if (flying && !paused) rotors.current.forEach((r, i) => { if (r) r.rotation.y += Math.min(dt, 0.05) * 76 * (i % 2 ? 1 : -1) }) })
  return <group ref={ref}>
    <RoundedBox args={[1.48, 0.57, 2.35]} radius={0.22} smoothness={4} castShadow userData={{ temperature: 38 }}><meshStandardMaterial color="#465252" metalness={0.72} roughness={0.32} /></RoundedBox>
    <RoundedBox args={[1.12, 0.28, 1.84]} radius={0.14} smoothness={4} position={[0, 0.35, 0.14]} castShadow userData={{ temperature: 39 }}><meshStandardMaterial color="#68716e" metalness={0.56} roughness={0.3} /></RoundedBox>
    <RoundedBox args={[0.77, 0.05, 1.45]} radius={0.02} smoothness={2} position={[0, 0.51, 0.15]}><meshStandardMaterial color="#303b3b" metalness={0.7} roughness={0.4} /></RoundedBox>
    {[-0.3, 0.3].map(x => <mesh key={x} position={[x, 0.54, 0.15]}><boxGeometry args={[0.035, 0.016, 1.1]} /><meshStandardMaterial color="#808986" metalness={0.65} roughness={0.25} /></mesh>)}
    {[-1, 1].flatMap(x => [-1, 1].map(z => {
      const i = (x + 1) + (z + 1) / 2
      return <group key={`${x}${z}`}>
        <RoundedBox args={[0.35, 0.3, 2.95]} radius={0.1} smoothness={3} position={[x * 1.55, 0, z * 1.62]} rotation={[0, x * z * Math.PI / 4, 0]} castShadow userData={{ temperature: 28 }}><meshStandardMaterial color="#354242" metalness={0.7} roughness={0.35} /></RoundedBox>
        <mesh position={[x * 2.5, 0.16, z * 2.55]} castShadow userData={{ temperature: flying ? 56 : 26 }}><cylinderGeometry args={[0.36, 0.3, 0.46, 24]} /><meshStandardMaterial color="#202a2b" metalness={0.7} roughness={0.35} /></mesh>
        <mesh position={[x * 2.5, 0.33, z * 2.55]}><cylinderGeometry args={[0.37, 0.37, 0.055, 24]} /><meshStandardMaterial color="#bb794f" metalness={0.72} roughness={0.3} /></mesh>
        <group position={[x * 2.5, 0.43, z * 2.55]} ref={el => { rotors.current[i] = el }}>
          {[0, Math.PI].map(angle => <mesh key={angle} rotation={[-Math.PI / 2, 0, angle]} geometry={blade} userData={{ temperature: 27 }}><meshStandardMaterial color="#a2a7a0" metalness={0.5} roughness={0.4} transparent opacity={flying ? 0.72 : 1} /></mesh>)}
          <mesh position={[0, 0.05, 0]}><sphereGeometry args={[0.2, 16, 8]} /><meshStandardMaterial color="#606c68" metalness={0.75} roughness={0.23} /></mesh>
        </group>
        {flying && <mesh position={[x * 2.5, 0.43, z * 2.55]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.5, 1.9, 48]} /><meshBasicMaterial color="#c0c3b4" transparent opacity={0.055} depthWrite={false} side={THREE.DoubleSide} /></mesh>}
        <mesh position={[x * 2.5, -0.1, z * 2.55]}><sphereGeometry args={[0.085, 12, 8]} /><meshBasicMaterial color={z < 0 ? '#e9a36b' : '#91d19b'} /></mesh>
      </group>
    }))}
    {[-0.62, 0.62].map(x => <group key={x}>
      <mesh position={[x, -0.7, 0.2]} rotation={[0, 0, x * 0.3]} castShadow><cylinderGeometry args={[0.06, 0.055, 0.8, 12]} /><meshStandardMaterial color="#586561" metalness={0.65} /></mesh>
      <RoundedBox args={[0.14, 0.13, 1.8]} radius={0.055} smoothness={3} position={[x * 1.2, -1.03, 0.2]}><meshStandardMaterial color="#485751" metalness={0.5} roughness={0.45} /></RoundedBox>
    </group>)}
    <mesh position={[0, -0.55, -0.9]} rotation={[Math.PI / 2, 0, 0]} userData={{ temperature: 36 }}><cylinderGeometry args={[0.31, 0.29, 0.4, 24]} /><meshStandardMaterial color="#75807a" metalness={0.75} roughness={0.3} /></mesh>
    <mesh position={[0, -0.55, -1.14]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.22, 0.22, 0.12, 24]} /><meshStandardMaterial color="#151f20" metalness={0.8} roughness={0.16} /></mesh>
    <mesh position={[0, -0.55, -1.21]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.14, 0.14, 0.014, 24]} /><meshStandardMaterial color="#426773" metalness={0.85} roughness={0.08} /></mesh>
    <mesh position={[0, 0.48, -0.6]}><boxGeometry args={[0.44, 0.03, 0.08]} /><meshBasicMaterial color={selected ? '#efb17e' : '#8a9e95'} /></mesh>
  </group>
})
