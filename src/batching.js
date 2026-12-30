import * as THREE from 'three';

// Geometry batching helpers. Every separate mesh costs a draw call (plus matrix, culling and
// sorting work on the CPU), so meshes that share a material and never move relative to each
// other are baked into a single geometry.

const _v = new THREE.Vector3();
const _normalMatrix = new THREE.Matrix3();
const _inverse = new THREE.Matrix4();

function hasTexture(material) {
  for (const key in material) {
    if (material[key] && material[key].isTexture) return true;
  }
  return false;
}

// Only keep the vertex attributes the material can actually read
function neededAttributes(geometry, material) {
  const attrs = geometry.attributes;
  const names = ['position'];
  if (attrs.normal) names.push('normal');
  if (hasTexture(material) || material.userData.textured) {
    if (attrs.uv) names.push('uv');
    if (attrs.uv1) names.push('uv1');
    if (attrs.tangent && material.normalMap) names.push('tangent');
  }
  if (attrs.color && material.vertexColors) names.push('color');
  return names;
}

// Bake parts ([{ geometry, matrix }]) that share the same attribute list into one geometry
function mergeParts(parts, names) {
  let vertexCount = 0;
  let indexCount = 0;
  for (const { geometry } of parts) {
    const count = geometry.attributes.position.count;
    vertexCount += count;
    indexCount += geometry.index ? geometry.index.count : count;
  }

  const out = {};
  for (const name of names) {
    const itemSize = parts[0].geometry.attributes[name].itemSize;
    out[name] = { itemSize, array: new Float32Array(vertexCount * itemSize) };
  }
  const indices = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);

  let vOffset = 0;
  let iOffset = 0;
  for (const { geometry, matrix } of parts) {
    const count = geometry.attributes.position.count;
    _normalMatrix.getNormalMatrix(matrix);

    for (const name of names) {
      const src = geometry.attributes[name];
      const { itemSize, array } = out[name];
      for (let i = 0; i < count; i++) {
        const o = (vOffset + i) * itemSize;
        if (name === 'position' || name === 'normal' || name === 'tangent') {
          _v.fromBufferAttribute(src, i);
          if (name === 'position') _v.applyMatrix4(matrix);
          else if (name === 'normal') _v.applyNormalMatrix(_normalMatrix);
          else _v.transformDirection(matrix);
          array[o] = _v.x;
          array[o + 1] = _v.y;
          array[o + 2] = _v.z;
          if (itemSize === 4) array[o + 3] = src.getW(i);
        } else {
          for (let c = 0; c < itemSize; c++) array[o + c] = src.getComponent(i, c);
        }
      }
    }

    const n = geometry.index ? geometry.index.count : count;
    const flip = matrix.determinant() < 0; // mirrored parts need their winding reversed
    for (let i = 0; i < n; i++) {
      const k = flip ? i - (i % 3) + (2 - (i % 3)) : i;
      indices[iOffset + i] = vOffset + (geometry.index ? geometry.index.getX(k) : k);
    }
    vOffset += count;
    iOffset += n;
  }

  const merged = new THREE.BufferGeometry();
  for (const name of names) {
    merged.setAttribute(name, new THREE.BufferAttribute(out[name].array, out[name].itemSize));
  }
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

// Merge a list of meshes into [{ material, geometry }] in the local space of `root`
export function mergeMeshes(meshes, root) {
  root.updateWorldMatrix(true, true);
  _inverse.copy(root.matrixWorld).invert();
  const groups = new Map();
  for (const mesh of meshes) {
    const names = neededAttributes(mesh.geometry, mesh.material);
    const key = `${mesh.material.uuid}|${names.join()}`;
    if (!groups.has(key)) groups.set(key, { material: mesh.material, names, parts: [] });
    groups.get(key).parts.push({
      geometry: mesh.geometry,
      matrix: new THREE.Matrix4().multiplyMatrices(_inverse, mesh.matrixWorld),
    });
  }
  return [...groups.values()].map(({ material, names, parts }) => ({
    material,
    geometry: mergeParts(parts, names),
  }));
}

// Replace the many small static meshes in a scenery group with a few merged ones. The world is
// split into square cells so off-screen scenery is still frustum culled.
export function batchStaticGroup(group, { dynamic = [], cellSize = 170 } = {}) {
  const keep = new Set(dynamic);
  group.updateMatrixWorld(true);

  const buckets = new Map();
  const visit = (obj) => {
    if (keep.has(obj)) return;
    if (obj.isMesh && !obj.isInstancedMesh && !obj.geometry.isInstancedBufferGeometry && !Array.isArray(obj.material) && obj.children.length === 0) {
      const g = obj.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const isLarge = g.boundingSphere.radius > cellSize;
      if (!isLarge) {
        _v.copy(g.boundingSphere.center).applyMatrix4(obj.matrixWorld);
        const cell = `${Math.floor(_v.x / cellSize)},${Math.floor(_v.z / cellSize)}`;
        const key = `${cell}|${obj.castShadow}|${obj.receiveShadow}|${obj.renderOrder}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(obj);
      }
    }
    for (const child of obj.children) visit(child);
  };
  visit(group);

  for (const meshes of buckets.values()) {
    const { castShadow, receiveShadow, renderOrder } = meshes[0];
    for (const { material, geometry } of mergeMeshes(meshes, group)) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.renderOrder = renderOrder;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }

  // Drop wrapper groups that are now empty
  const prune = (obj) => {
    if (keep.has(obj)) return;
    for (const child of [...obj.children]) prune(child);
    if (obj !== group && obj.type === 'Group' && obj.children.length === 0) obj.removeFromParent();
  };
  prune(group);
}
