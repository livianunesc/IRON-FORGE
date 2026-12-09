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
  return [...shapes.values()];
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

function stencilSize(mask, size, offsetY, width, height, circular) {
  const bounds = new THREE.Box2();
  for (const ring of silhouette(mask)) bounds.union(ring.bounds);
  if (bounds.isEmpty() || Math.abs(offsetY) >= height * 0.49) return 0;

  const halfWidth = width * 0.49;
  const halfHeight = height * 0.49;
  if (!circular) {
    return Math.min(
      size,
      halfWidth / Math.max(-bounds.min.x, bounds.max.x),
      bounds.min.y < 0 ? (halfHeight + offsetY) / -bounds.min.y : Infinity,
      bounds.max.y > 0 ? (halfHeight - offsetY) / bounds.max.y : Infinity,
    );
  }

  let fitted = size;
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      const squaredRadius = x * x + y * y;
      if (!squaredRadius) continue;
      const offset = y * offsetY;
      const limit = (Math.sqrt(offset ** 2 + squaredRadius * (halfWidth ** 2 - offsetY ** 2)) - offset) / squaredRadius;
      fitted = Math.min(fitted, limit);
    }
  }
  return fitted;
}

function screwHead(radius, height, metal) {
  const baseHeight = height * 0.29;
  const base = new THREE.CylinderGeometry(radius, radius * 0.88, baseHeight, 40);
  base.rotateX(Math.PI / 2).translate(0, 0, baseHeight / 2);

  // A split crown leaves the straight screwdriver channel open down to its floor.
  const slotAngle = Math.asin(0.18);
  const slotX = Math.cos(slotAngle) * radius;
  const slotY = Math.sin(slotAngle) * radius;
  const halves = [0, Math.PI].map(angle => {
    const half = new THREE.Shape();
    const sign = Math.cos(angle);
    half.absarc(0, 0, radius, angle + slotAngle, angle + Math.PI - slotAngle);
    for (let step = 1; step < 8; step++) half.lineTo(sign * slotX * (step / 4 - 1), sign * slotY);
    half.closePath();
    return half;
  });
  const crownHeight = height - baseHeight;
  const crown = new THREE.ExtrudeGeometry(halves, { depth: crownHeight, bevelEnabled: false, curveSegments: 20 });
  const vertices = crown.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getZ(i) <= 0) continue;
    const radiusFractionSquared = (vertices.getX(i) ** 2 + vertices.getY(i) ** 2) / radius ** 2;
    vertices.setZ(i, crownHeight * (1 - radiusFractionSquared * 0.46));
  }
  crown.translate(0, 0, baseHeight);
  crown.computeVertexNormals();

  const slot = new THREE.Shape();
  slot.absarc(0, 0, radius, -slotAngle, slotAngle);
  slot.absarc(0, 0, radius, Math.PI - slotAngle, Math.PI + slotAngle);
  slot.closePath();
  const slotFloor = new THREE.ShapeGeometry(slot, 12).translate(0, 0, baseHeight + height * 0.005);
  const slotMaterial = new THREE.MeshStandardMaterial({ color: 0x363539, metalness: 0.58, roughness: 0.58 });
  const screw = new THREE.Group();
  screw.add(new THREE.Mesh(base, metal), new THREE.Mesh(crown, metal), new THREE.Mesh(slotFloor, slotMaterial));
  return screw;
}

export function validateLogoMask(mask) {
  if (!silhouette(mask).length) {
    throw new Error('Os traços ficaram finos demais na área de 4 × 4 cm. Use uma logo com traços mais grossos.');
  }
}

export function raisedLogo(mask, size, material) {
  if (!mask) return new THREE.Group();
  const height = 0.014;
  const bevelThickness = height * 0.23;
  const geometry = new THREE.ExtrudeGeometry(logoShapes(mask, size, 0), {
    depth: height - 2 * bevelThickness,
    bevelEnabled: true,
    bevelSize: height * 0.26,
    bevelOffset: -height * 0.07,
    bevelThickness,
    bevelSegments: 2,
  });
  geometry.translate(0, 0, bevelThickness);
  return new THREE.Mesh(geometry, material);
}

export function cutoutPlate(mask, {
  size, color, radius, width, height, metal, faceMaterial, offsetY = 0, weightMask, weightSize, weightOffsetY = 0,
}) {
  const group = new THREE.Group();
  const circular = radius !== undefined;
  const plateWidth = circular ? 2 * radius : width;
  const plateHeight = circular ? 2 * radius : height;
  const narrowestDimension = Math.min(plateWidth, plateHeight);
  const faceWidth = plateWidth - narrowestDimension * 0.08;
  const faceHeight = plateHeight - narrowestDimension * 0.08;
  const depth = narrowestDimension * 0.05;
  const backingDepth = depth * 0.42;
  const backingMaterial = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.86,
    specularIntensity: 0.22,
    envMapIntensity: 0.35,
    toneMapped: false,
  });

  const rim = outline(new THREE.Shape(), plateWidth, plateHeight, circular);
  rim.holes.push(outline(new THREE.Path(), faceWidth, faceHeight, circular));
  group.add(extrude(rim, depth, metal));
  group.add(extrude(outline(new THREE.Shape(), faceWidth, faceHeight, circular), backingDepth, backingMaterial));

  const face = outline(new THREE.Shape(), faceWidth, faceHeight, circular);
  const faceShapes = [face];
  for (const [stencil, desired, offset] of [[mask, size, offsetY], [weightMask, weightSize, weightOffsetY]]) {
    if (!stencil) continue;
    const fitted = stencilSize(stencil, desired, offset, faceWidth, faceHeight, circular);
    if (fitted > 0) faceShapes.push(...logoShapes(stencil, fitted, offset, face));
  }
  const finish = faceMaterial ?? new THREE.MeshStandardMaterial({ color: 0x252529, metalness: 0.68, roughness: 0.54 });
  const plate = extrude(faceShapes, depth - backingDepth, finish);
  plate.position.z = backingDepth;
  group.add(plate);

  const screw = screwHead(narrowestDimension * 0.036, depth * 0.38, metal);
  const mountingPoints = circular
    ? [[0, 0.83 * radius, 0.15], [-0.60 * radius, -0.59 * radius, -0.55], [0.60 * radius, -0.59 * radius, 0.49]]
    : [[-0.42, -0.39, -0.55], [0.42, -0.39, 0.49], [-0.42, 0.39, 0.47], [0.42, 0.39, -0.58]]
      .map(([x, y, angle]) => [x * plateWidth, y * plateHeight, angle]);
  for (const [x, y, angle] of mountingPoints) {
    const head = screw.clone();
    head.position.set(x, y, depth);
    head.rotation.z = angle;
    group.add(head);
  }
  return group;
}
