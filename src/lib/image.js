// 홍보물 이미지를 업로드 전에 줄이기 (긴 변 1400px, 약 1MB 이하 JPEG)
export async function compressImage(file, { maxSide = 1400, maxBytes = 1_200_000 } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('이미지 파일만 올릴 수 있습니다.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('이미지를 읽을 수 없습니다.'));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.86, 0.78, 0.68, 0.56, 0.45]) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length * 0.75 <= maxBytes) return dataUrl;
    }
    throw new Error('이미지가 너무 큽니다. 더 작은 이미지를 사용하세요.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 로고: 긴 변 512px로 줄이고 투명 배경 유지(PNG). 크면 WEBP로
export async function compressLogo(file, { maxSide = 512, maxBytes = 380_000 } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('이미지 파일만 올릴 수 있습니다.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('이미지를 읽을 수 없습니다.'));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL('image/png');
    if (png.length * 0.75 <= maxBytes) return png;
    for (const q of [0.92, 0.82, 0.7]) {
      const webp = canvas.toDataURL('image/webp', q);
      if (webp.startsWith('data:image/webp') && webp.length * 0.75 <= maxBytes) return webp;
    }
    throw new Error('로고 이미지가 너무 큽니다. 더 단순한 이미지를 사용하세요.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
