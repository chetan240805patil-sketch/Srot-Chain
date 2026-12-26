export function getDevicePosition() {
  if (!navigator.geolocation) {
    return Promise.reject(new Error('Location is unavailable in this browser. Enter coordinates manually.'));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
          source: 'device',
        }),
      (error) => {
        const reason =
          error.code === error.PERMISSION_DENIED
            ? 'Location permission was denied.'
            : error.code === error.POSITION_UNAVAILABLE
              ? 'Your device could not determine its location.'
              : 'Location request timed out.';
        reject(new Error(`${reason} Enter coordinates manually; they will be marked Unverified location.`));
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    );
  });
}

function loadImage(file) {
  if (typeof globalThis.createImageBitmap === 'function') return globalThis.createImageBitmap(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read the selected photo.'));
    };
    image.src = url;
  });
}

export async function compressAndHashImage(file) {
  const image = await loadImage(file);
  const factor = Math.min(1, 1280 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * factor));
  canvas.height = Math.max(1, Math.round(image.height * factor));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Photo compression is unavailable in this browser.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.7));
  if (!blob) throw new Error('Could not compress the selected photo.');
  if (!globalThis.crypto?.subtle)
    throw new Error('Secure SHA-256 hashing is unavailable. Use HTTPS or localhost.');
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return {
    blob,
    hash: `0x${hash}`,
    url: URL.createObjectURL(blob),
    at: new Date().toISOString(),
    name: file.name,
  };
}
