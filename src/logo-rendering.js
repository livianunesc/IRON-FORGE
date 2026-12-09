import * as THREE from 'three';

// The same sampled silhouette supplies the front and the walls of each piece.
const maskResolution = 160;
const curveSegments = 48;
const maxEdges = 5000;
const maxContours = 180;
const complexityMessage = 'A logo tem detalhes demais para esta prévia. Use uma versão simplificada com traços mais grossos.';
const silhouettes = new WeakMap();

function silhouette(mask) {
  if (!silhouettes.has(mask)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = maskResolution;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = 'high';
    context.fillStyle = 'white';
    context.fillRect(0, 0, maskResolution, maskResolution);
    context.drawImage(mask, 0, 0, maskResolution, maskResolution);
    const rgba = context.getImageData(0, 0, maskResolution, maskResolution).data;
    silhouettes.set(mask, traceContours(rgba));
  }
  return silhouettes.get(mask);
}

function traceContours(rgba) {
  const edges = new Map();
  let edgeCount = 0;
  const stride = maskResolution + 1;
  const filled = (column, row) => (
    column >= 0 && column < maskResolution && row >= 0 && row < maskResolution
    && rgba[(row * maskResolution + column) * 4 + 1] < 128
  );
  function edge(start, end, direction) {
    if (++edgeCount > maxEdges) throw new Error(complexityMessage);
    if (!edges.has(start)) edges.set(start, []);
    edges.get(start).push({ start, end, direction, used: false });
  }

  for (let row = 0; row < maskResolution; row++) {
    for (let column = 0; column < maskResolution; column++) {
      if (!filled(column, row)) continue;
      const corner = row * stride + column;
      if (!filled(column, row - 1)) edge(corner, corner + 1, 0);
      if (!filled(column + 1, row)) edge(corner + 1, corner + stride + 1, 1);
      if (!filled(column, row + 1)) edge(corner + stride + 1, corner + stride, 2);
      if (!filled(column - 1, row)) edge(corner + stride, corner, 3);
    }
  }

  const rings = [];
  const point = index => new THREE.Vector2(
    index % stride / maskResolution - 0.5,
    0.5 - Math.floor(index / stride) / maskResolution,
  );
  // At a corner shared by two dark pixels, turn right to leave them separate.
  const turnPriority = [1, 0, 3, 2];
  for (const outgoing of edges.values()) {
    for (const first of outgoing) {
      if (first.used) continue;
      const points = [];
      let current = first;
      do {
        current.used = true;
        const next = edges.get(current.end).reduce((best, candidate) => {
          if (!best) return candidate;
          const preference = edge => turnPriority[(edge.direction - current.direction + 4) % 4];
          return preference(candidate) < preference(best) ? candidate : best;
        }, null);
        if (current.direction !== next.direction) points.push(point(current.end));
        current = next;
      } while (!current.used);
      const area = THREE.ShapeUtils.area(points);
      if (!area) continue;
      if (rings.length >= maxContours) throw new Error(complexityMessage);
      const middle = points[0].clone().add(points[1]).multiplyScalar(0.5);
      const direction = points[1].clone().sub(points[0]).normalize();
      const probe = middle.addScaledVector(new THREE.Vector2(-direction.y, direction.x), Math.sign(area) / (maskResolution * 4));
      rings.push({ points, area, probe, bounds: new THREE.Box2().setFromPoints(points) });
    }
  }
  return rings.sort((a, b) => Math.abs(a.area) - Math.abs(b.area));
}

function encloses(ring, point) {
  if (!ring.bounds.containsPoint(point)) return false;
  let inside = false;
  for (let i = 0, j = ring.points.length - 1; i < ring.points.length; j = i++) {
    const a = ring.points[i];
    const b = ring.points[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function logoShapes(mask, size, offsetY, containingFace = null) {
  const rings = silhouette(mask);
  const pathPoints = ring => ring.points.map(({ x, y }) => new THREE.Vector2(x * size, y * size + offsetY));
  // Clockwise rings surround the logo. In a cutout they become voids, and
  // counterclockwise rings are metal islands supported by the backing.
  const exterior = ring => containingFace ? ring.area > 0 : ring.area < 0;
  const shapes = new Map();
  for (const ring of rings) {
    if (exterior(ring)) shapes.set(ring, new THREE.Shape(pathPoints(ring)));
  }
  const owners = [...shapes.keys()];
  for (const ring of rings) {
    if (exterior(ring)) continue;
    const owner = owners.find(candidate => Math.abs(candidate.area) > Math.abs(ring.area)
      && encloses(candidate, ring.probe));
    const shape = shapes.get(owner) ?? containingFace;
    if (shape) shape.holes.push(new THREE.Path(pathPoints(ring)));
  }
  return containingFace ? [containingFace, ...shapes.values()] : [...shapes.values()];
}

function outline(path, width, height, circular, offsetY = 0) {
  if (circular) {
    path.absarc(0, offsetY, width / 2, 0, Math.PI * 2, false);
  } else {
    path.moveTo(-width / 2, offsetY - height / 2);
    path.lineTo(width / 2, offsetY - height / 2);
    path.lineTo(width / 2, offsetY + height / 2);
    path.lineTo(-width / 2, offsetY + height / 2);
    path.closePath();
  }
  return path;
}

function extrude(shape, depth, material) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, curveSegments, bevelEnabled: false });
  return new THREE.Mesh(geometry, material);
}

export function validateLogoMask(mask) {
  if (!silhouette(mask).length) {
    throw new Error('Os traços ficaram finos demais na área de 4 × 4 cm. Use uma logo com traços mais grossos.');
  }
}

export function raisedLogo(mask, size, material) {
  if (!mask) return new THREE.Group();
  const bevelThickness = size * 0.014;
  const geometry = new THREE.ExtrudeGeometry(logoShapes(mask, size, 0), {
    depth: size * 0.037,
    bevelEnabled: true,
    bevelSize: size * 0.007,
    bevelOffset: -size * 0.002,
    bevelThickness,
    bevelSegments: 2,
  });
  geometry.translate(0, 0, bevelThickness);
  return new THREE.Mesh(geometry, material);
}

export function cutoutPlate(mask, { size, color, radius, width, height, metal, offsetY = 0 }) {
  const group = new THREE.Group();
  const circular = radius !== undefined;
  const plateWidth = circular ? 2 * radius : width;
  const plateHeight = circular ? 2 * radius : height;
  const narrowestDimension = Math.min(plateWidth, plateHeight);
  const faceWidth = plateWidth - narrowestDimension * 0.08;
  const faceHeight = plateHeight - narrowestDimension * 0.08;
  const depth = narrowestDimension * 0.05;
  const backingDepth = depth * 0.42;
  const faceMaterial = new THREE.MeshStandardMaterial({ color: 0x252529, metalness: 0.68, roughness: 0.54 });
  const backingMaterial = new THREE.MeshStandardMaterial({ color, metalness: 0.10, roughness: 0.52 });

  const rim = outline(new THREE.Shape(), plateWidth, plateHeight, circular);
  rim.holes.push(outline(new THREE.Path(), faceWidth, faceHeight, circular));
  group.add(extrude(rim, depth, metal));
  group.add(extrude(outline(new THREE.Shape(), faceWidth, faceHeight, circular), backingDepth, backingMaterial));

  const face = outline(new THREE.Shape(), faceWidth, faceHeight, circular);
  const offsetDistance = Math.abs(offsetY);
  const maxSquare = circular
    ? Math.sqrt(Math.max(0, faceWidth ** 2 / 2 - offsetDistance ** 2)) - offsetDistance
    : Math.min(faceWidth, faceHeight - 2 * offsetDistance);
  const apertureSize = Math.min(size, maxSquare * 0.98);
  const faceShapes = mask && apertureSize > 0 ? logoShapes(mask, apertureSize, offsetY, face) : face;
  const plate = extrude(faceShapes, depth - backingDepth, faceMaterial);
  plate.position.z = backingDepth;
  group.add(plate);

  const boltDepth = depth * 0.19;
  const boltRadius = narrowestDimension * 0.028;
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(boltRadius, boltRadius, boltDepth, 6), metal);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(x * plateWidth * (circular ? 0.31 : 0.42), y * plateHeight * (circular ? 0.31 : 0.39), depth + boltDepth / 2);
      group.add(bolt);
    }
  }
  return group;
}
