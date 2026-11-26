'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import type { QualityPreset } from '../types';

/** Objects smaller than this (bounding-sphere radius, metres) do not cast shadows: cups, legs, keyboards… */
const MIN_SHADOW_RADIUS = 0.75;
/** The office barely moves; redrawing shadows every 3rd frame (~20 Hz) is not visible. */
const SHADOW_EVERY_N_FRAMES = 3;

const sphere = new THREE.Sphere();
const scale = new THREE.Vector3();

function isSeeThrough(material: THREE.Material | THREE.Material[]) {
  return (Array.isArray(material) ? material : [material]).every((m) => m.transparent && m.opacity < 0.6);
}

/**
 * Keeps the 3D office affordable on ordinary laptops (measured 2026-11-27: ~2,250 draw calls and ~900k
 * triangles per frame, 532 of 999 meshes casting shadows):
 * - small and see-through meshes stop casting shadows (skinned agents keep theirs);
 * - the shadow map is redrawn every few frames instead of every frame;
 * - a sustained low frame rate asks the shell to switch to the "Tiết Kiệm" preset.
 */
export function OfficeRenderBudget({ qualityPreset, onLowFps }: { qualityPreset: QualityPreset; onLowFps?: () => void }) {
  // The renderer is read through get()/useFrame state: R3F's store, not a React value to mutate.
  const get = useThree((state) => state.get);
  const scene = useThree((state) => state.scene);
  const frame = useRef(0);

  // Meshes keep arriving (GLB agents load late), so prune casters until the scene stops growing.
  useEffect(() => {
    let lastCount = -1;
    let stableChecks = 0;
    const prune = () => {
      let count = 0;
      scene.updateMatrixWorld();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        count++;
        if (!mesh.castShadow || mesh.userData.__shadowBudgeted) return;
        mesh.userData.__shadowBudgeted = true;
        if ((o as THREE.SkinnedMesh).isSkinnedMesh) return;
        const geometry = mesh.geometry as THREE.BufferGeometry;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        if (!geometry.boundingSphere) return;
        sphere.copy(geometry.boundingSphere);
        mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
        const radius = sphere.radius * Math.max(scale.x, scale.y, scale.z);
        if (radius < MIN_SHADOW_RADIUS || isSeeThrough(mesh.material)) mesh.castShadow = false;
      });
      stableChecks = count === lastCount ? stableChecks + 1 : 0;
      lastCount = count;
      return stableChecks >= 3;
    };
    prune();
    const timer = window.setInterval(() => {
      if (prune()) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [scene]);

  useEffect(() => {
    const { shadowMap } = get().gl;
    shadowMap.autoUpdate = false;
    shadowMap.needsUpdate = true;
    return () => {
      shadowMap.autoUpdate = true;
    };
  }, [get, qualityPreset]);

  useFrame((state) => {
    frame.current = (frame.current + 1) % SHADOW_EVERY_N_FRAMES;
    if (frame.current === 0) state.gl.shadowMap.needsUpdate = true;
  });

  if (!onLowFps || qualityPreset === 'performance') return null;
  // Below ~40 fps for a sustained stretch: ask once for the lighter preset.
  return <PerformanceMonitor bounds={() => [40, 120]} flipflops={1} onDecline={onLowFps} />;
}
