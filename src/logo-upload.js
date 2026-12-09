const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_SIDE = 4096;
const ANALYSIS_SIDE = 1024;
const MASK_SIDE = 512;
const MASK_MARGIN = 42;
const EDGE_COLOR_TOLERANCE = 18;

async function readPngSize(file) {
  if (!file || file.size === 0) {
    throw new Error('Selecione um arquivo PNG com a sua logo.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('O PNG deve ter até 8 MB. Reduza o arquivo e tente novamente.');
  }

  const header = new DataView(await file.slice(0, 33).arrayBuffer());
  if (
    header.byteLength < 33 ||
    header.getUint32(0) !== 0x89504e47 ||
    header.getUint32(4) !== 0x0d0a1a0a ||
    header.getUint32(8) !== 13 ||
    header.getUint32(12) !== 0x49484452
  ) {
    throw new Error('O arquivo não é um PNG válido. Exporte a logo no formato PNG.');
  }

  const width = header.getUint32(16);
  const height = header.getUint32(20);
  if (width === 0 || height === 0 || width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE) {
    throw new Error('Use um PNG com largura e altura entre 1 e 4096 pixels.');
  }
  return { width, height };
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function readPixels(file, size) {
  const png = file.type === 'image/png' ? file : new Blob([file], { type: 'image/png' });
  const url = URL.createObjectURL(png);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error('Não foi possível abrir a imagem. Exporte um novo PNG e tente novamente.');
    }

    const scale = Math.min(1, ANALYSIS_SIDE / Math.max(size.width, size.height));
    const canvas = makeCanvas(
      Math.max(1, Math.round(image.naturalWidth * scale)),
      Math.max(1, Math.round(image.naturalHeight * scale)),
    );
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      throw new Error('Seu navegador não conseguiu processar o PNG. Tente em outro navegador.');
    }
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    return {
      canvas,
      context,
      imageData: context.getImageData(0, 0, canvas.width, canvas.height),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function colorDistance(data, position, color) {
  return Math.max(
    Math.abs(data[position] - color[0]),
    Math.abs(data[position + 1] - color[1]),
    Math.abs(data[position + 2] - color[2]),
  );
}

function detectBackground(data, width, height) {
  const edges = [[], [], [], []];
  const horizontalSamples = Math.min(width, 64);
  const verticalSamples = Math.min(height, 64);

  for (let index = 0; index < horizontalSamples; index += 1) {
    const x = Math.round(index * (width - 1) / Math.max(1, horizontalSamples - 1));
    edges[0].push(x * 4);
    edges[1].push(((height - 1) * width + x) * 4);
  }
  for (let index = 0; index < verticalSamples; index += 1) {
    const y = Math.round(index * (height - 1) / Math.max(1, verticalSamples - 1));
    edges[2].push(y * width * 4);
    edges[3].push((y * width + width - 1) * 4);
  }

  const edgePositions = edges.flat();
  const color = [0, 1, 2].map((channel) => {
    const samples = edgePositions.map((position) => data[position + channel]).sort((a, b) => a - b);
    return samples[Math.floor(samples.length / 2)];
  });
  const uniform = edges.every((edge) => {
    const matched = edge.filter((position) => colorDistance(data, position, color) <= EDGE_COLOR_TOLERANCE);
    return matched.length >= edge.length * .82;
  });
  if (!uniform) {
    throw new Error('O fundo varia nas bordas da imagem. Exporte a logo com fundo transparente ou uma cor uniforme ao redor.');
  }

  const distances = edgePositions.map((position) => colorDistance(data, position, color)).sort((a, b) => a - b);
  const variation = distances[Math.floor(distances.length * .8)];
  return { color, tolerance: Math.max(8, variation + 4) };
}

function logoOpacity(image) {
  const { data, width, height } = image;
  let minAlpha = 255;
  let maxAlpha = 0;
  for (let position = 3; position < data.length; position += 4) {
    minAlpha = Math.min(minAlpha, data[position]);
    maxAlpha = Math.max(maxAlpha, data[position]);
  }
  if (maxAlpha === 0) return () => 0;

  if (minAlpha < maxAlpha * .9) {
    return (position) => Math.min(255, Math.max(0, (data[position + 3] / maxAlpha - .03) * 340));
  }

  const { color, tolerance } = detectBackground(data, width, height);
  return (position) => Math.min(255, Math.max(0, (colorDistance(data, position, color) - tolerance) * 14));
}

function isolateLogo(image) {
  const { data, width, height } = image;
  const opacityAt = logoOpacity(image);
  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;
  let hasVisiblePixels = false;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const position = (y * width + x) * 4;
      const opacity = opacityAt(position);
      data[position] = 0;
      data[position + 1] = 0;
      data[position + 2] = 0;
      data[position + 3] = opacity;

      if (opacity >= 8) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      if (opacity >= 128) hasVisiblePixels = true;
    }
  }

  if (!hasVisiblePixels) {
    throw new Error('Não foi possível identificar a silhueta da logo. Use uma logo visível com fundo transparente ou de alto contraste.');
  }
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

export async function prepareLogo(file) {
  const size = await readPngSize(file);
  const { canvas, context, imageData } = await readPixels(file, size);
  const bounds = isolateLogo(imageData);
  context.putImageData(imageData, 0, 0);

  const mask = makeCanvas(MASK_SIDE, MASK_SIDE);
  const maskContext = mask.getContext('2d');
  const available = MASK_SIDE - MASK_MARGIN * 2;
  const scale = available / Math.max(bounds.width, bounds.height);
  const width = bounds.width * scale;
  const height = bounds.height * scale;

  maskContext.fillStyle = '#fff';
  maskContext.fillRect(0, 0, MASK_SIDE, MASK_SIDE);
  maskContext.imageSmoothingQuality = 'high';
  maskContext.drawImage(
    canvas, bounds.left, bounds.top, bounds.width, bounds.height,
    (MASK_SIDE - width) / 2, (MASK_SIDE - height) / 2, width, height,
  );
  return { name: file.name || 'logo.png', mask };
}
