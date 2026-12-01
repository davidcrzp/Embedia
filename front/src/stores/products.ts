import { signal } from '@preact/signals';
import { gql, imgUrl } from '../lib/api';
import type { Producto } from '../lib/types';

const STORAGE_KEY = 'embedia-products-v2';
const FETCH_LIMIT = 500;

function loadFromStorage(): Producto[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(p => p && typeof p.id === 'string' && typeof p.nombre === 'string');
  } catch { return []; }
}

function persistToStorage(list: Producto[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.warn('[products] No se pudo persistir en localStorage:', e);
  }
}

export const products = signal<Producto[]>(loadFromStorage());
export const productsLoading = signal(false);
export const productsError = signal<string | null>(null);
export const productsUpdatedAt = signal<number>(0);

let inFlight: Promise<void> | null = null;
let bootstrapped = false;

const QUERY = `query AllProducts {
  productos(limit: ${FETCH_LIMIT}, offset: 0) {
    id nombre precio imagen stock
    categoria { id nombre }
  }
}`;

async function fetchFromNetwork(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  productsLoading.value = true;
  productsError.value = null;

  try {
    const data = await gql<{ productos: Producto[] }>(QUERY);
    const list = Array.isArray(data?.productos) ? data.productos : [];
    products.value = list;
    productsUpdatedAt.value = Date.now();
    persistToStorage(list);
    prewarmImages(list);
  } catch (e: any) {
    productsError.value = String(e?.message ?? 'Error al cargar productos');
    console.warn('[products] Fetch falló:', e);
  } finally {
    productsLoading.value = false;
  }
}

function prewarmImages(list: Producto[]) {
  if (typeof window === 'undefined') return;
  const urls = list
    .map(p => p.imagen)
    .filter((x): x is string => typeof x === 'string' && x.length > 0)
    .map(imgUrl);
  if (urls.length === 0) return;

  const start = () => {
    urls.forEach((url, i) => {
      setTimeout(() => {
        const img = new Image();
        img.src = url;
      }, i * 50);
    });
  };

  if ('requestIdleCallback' in window) {
    (window as any).requestIdleCallback(start, { timeout: 3000 });
  } else {
    setTimeout(start, 500);
  }
}

export async function fetchAllProducts(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = fetchFromNetwork().finally(() => { inFlight = null; });
  return inFlight;
}

export function seedProducts(initial: Producto[]) {
  if (initial.length > 0 && products.value.length === 0) {
    products.value = initial;
    persistToStorage(initial);
  }
}

export function bootstrapProducts() {
  if (bootstrapped) return;
  bootstrapped = true;

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      console.info('[products] Conexión restaurada, refrescando productos…');
      void fetchAllProducts();
    });
    window.addEventListener('offline', () => {
      console.info('[products] Sin conexión, usando datos cacheados.');
    });
  }

  void fetchAllProducts();
}

export function filterProductsByCategoria(catId: string | null): Producto[] {
  if (!catId) return products.value;
  return products.value.filter(p => String(p.categoria?.id) === String(catId));
}
