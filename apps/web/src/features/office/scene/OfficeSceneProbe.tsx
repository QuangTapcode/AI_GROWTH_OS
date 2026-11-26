'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Debug only (/office?debug3d=1): exposes window.__office3d() with mesh, shadow-caster, light and
 * material counts per top-level scene group, so render cost can be measured instead of guessed.
 */
export function OfficeSceneProbe() {
  const { scene, gl } = useThree();
  useEffect(() => {
    const w = window as unknown as { __office3d?: () => unknown };
    w.__office3d = () => {
      const root = scene.children.find((c) => c.type === 'Group') ?? scene;
      const groups = root.children.map((child, index) => {
        let meshes = 0, casters = 0, skinned = 0, tris = 0, lights = 0, pointLights = 0;
        const materials = new Set<string>();
        child.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) {
            meshes++;
            if (mesh.castShadow) casters++;
            if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned++;
            const g = mesh.geometry as THREE.BufferGeometry;
            tris += (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3;
            (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => materials.add(m.uuid));
          }
          if ((o as THREE.Light).isLight) { lights++; if ((o as THREE.PointLight).isPointLight) pointLights++; }
        });
        return { index, name: child.name || child.type, meshes, casters, skinned, tris: Math.round(tris), materials: materials.size, lights, pointLights };
      });
      return { groups, info: { calls: gl.info.render.calls, triangles: gl.info.render.triangles, programs: gl.info.programs?.length, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries }, shadowMapSize: (() => { let s = 0; scene.traverse((o) => { const l = o as THREE.DirectionalLight; if (l.isDirectionalLight && l.castShadow) s = Math.max(s, l.shadow.mapSize.x); }); return s; })() };
    };
    return () => { delete w.__office3d; };
  }, [scene, gl]);
  return null;
}
