import { useEffect, useRef, useState } from 'preact/hooks';
import { imgUrl, productImageSrcSet } from '../../lib/api';
import { categoriaSeleccionada, irAHome, abrirProductoModal } from '../../stores/flow';
import { formatPrecioDisplay } from '../../lib/format';
import { products, productsLoading, productsError, filterProductsByCategoria } from '../../stores/products';
import type { Producto } from '../../lib/types';
import { Button } from '../../ui/button';
import { Badge } from '../../ui/badge';
import { Skeleton } from '../../ui/skeleton';

const PAGE_SIZE = 12;

export default function CategoriaView() {
  const cat = categoriaSeleccionada.value;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const centinelaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [cat?.id]);

  const storeProducts = products.value;
  const filtered = cat ? filterProductsByCategoria(String(cat.id)) : [];
  const visible = filtered.slice(0, visibleCount);
  const hayMas = visibleCount < filtered.length;
  const cargando = storeProducts.length === 0 && productsLoading.value;
  const error = storeProducts.length === 0 && !productsLoading.value ? productsError.value : null;

  useEffect(() => {
    const el = centinelaRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && hayMas) {
        setVisibleCount(c => c + PAGE_SIZE);
      }
    }, { rootMargin: '400px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hayMas]);

  if (!cat) return null;

  return (
    <section class="pt-8">
      <div class="mb-6 border-b border-border pb-4">
        <button onClick={irAHome} class="mb-3 font-mono text-xs uppercase tracking-wider text-muted transition-colors hover:text-primary">
          ← Catálogo
        </button>
        <div class="flex items-end justify-between">
          <h2 class="text-heading font-bold">{String(cat.nombre)}</h2>
          <span class="font-mono text-xs text-muted">
            {cargando ? 'Cargando…' : `${String(filtered.length).padStart(2, '0')} productos`}
          </span>
        </div>
      </div>

      {filtered.length === 0 && cargando && (
        <div class="grid grid-cols-2 gap-px bg-border md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} class="space-y-3 bg-background p-4">
              <Skeleton class="aspect-square w-full" />
              <Skeleton class="h-3 w-3/4" />
              <Skeleton class="h-4 w-1/3" />
            </div>
          ))}
        </div>
      )}

      {error && filtered.length === 0 && (
        <div class="flex flex-col items-center justify-center border border-destructive/40 bg-destructive/5 p-8 text-center">
          <span class="mb-4 text-3xl" aria-hidden="true">📡</span>
          <p class="mb-2 font-mono text-xs uppercase tracking-wider text-destructive">Categoría no disponible</p>
          <p class="mb-6 max-w-md text-sm text-muted">{error}</p>
          <div class="flex gap-2">
            <Button variant="outline" size="sm" onClick={irAHome}>Ir al inicio</Button>
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}>Reintentar</Button>
          </div>
        </div>
      )}

      {visible.length > 0 && (
        <div class="grid grid-cols-2 gap-px bg-border md:grid-cols-3 lg:grid-cols-4">
          {visible.map((p, idx) => {
            const first = idx === 0;
            const srcSet = productImageSrcSet(String(p.imagen ?? ''));
            const price = formatPrecioDisplay(p.precio);
            return (
              <article key={p.id} onClick={() => abrirProductoModal(p)} class="group flex cursor-pointer flex-col bg-background p-4 transition-colors hover:bg-surface">
                <div class="relative mb-4 aspect-square overflow-hidden bg-elevated">
                  <img
                    src={imgUrl(p.imagen)}
                    srcset={srcSet}
                    sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    alt={String(p.nombre)}
                    width={600} height={600}
                    class="h-full w-full object-cover"
                    loading={first ? 'eager' : 'lazy'}
                    fetchpriority={first ? 'high' : 'auto'}
                    decoding="async"
                  />
                  {p.stock === 0 && (
                    <div class="absolute inset-0 grid place-items-center bg-background/90">
                      <Badge variant="destructive">Sin stock</Badge>
                    </div>
                  )}
                </div>
                <div class="flex flex-1 flex-col">
                  <p class="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted">{String(cat.nombre)}</p>
                  <h3 class="mb-3 line-clamp-2 text-sm font-medium leading-snug">{String(p.nombre)}</h3>
                  <div class="mt-auto flex items-end justify-between border-t border-border pt-3">
                    <span class="flex items-baseline gap-1">
                      <span class="font-mono text-base font-bold text-primary">{price.text}</span>
                      <span class="font-mono text-[9px] uppercase text-muted">{price.code}</span>
                    </span>
                    <span class="font-mono text-[10px] text-muted">{p.stock === 0 ? '—' : `×${String(p.stock).padStart(2, '0')}`}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!hayMas && visible.length > 0 && (
        <div class="py-8 text-center font-mono text-[10px] uppercase tracking-[0.3em] text-muted">
          — Fin de categoría — ({visible.length} productos)
        </div>
      )}
    </section>
  );
}
