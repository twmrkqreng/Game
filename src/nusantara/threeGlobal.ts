// Three.js r128 global accessor (loaded via CDN in standalone index.html)
// Using explicit helper avoids version mismatch against @types/three r188.
export const T: any = (typeof window !== 'undefined' && (window as any).THREE)
  ? (window as any).THREE
  : null;

export function getTHREE(): any {
  const g = typeof window !== 'undefined' ? (window as any).THREE : null;
  if (!g) throw new Error('Three.js r128 belum dimuat.');
  return g;
}
