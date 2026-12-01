import { useEffect, useState } from 'preact/hooks';
import { gql, imgUrl } from '../../lib/api';
import { onRealtime, sinCarreras } from '../../lib/realtime';
import { formatPrecio } from '../../lib/format';
import { Button } from '../../ui/button';
import { Badge } from '../../ui/badge';
import { Skeleton } from '../../ui/skeleton';
import ProductDialog from './ProductDialog';

export type Categoria = { id: string; nombre: string };
export type AdminProducto = { id: string; nombre: string; precio: number; imagen?: string | null; stock: number; categoria?: { id: string; nombre: string } | null };

export default function AdminProducts() {
  const [productos, setProductos] = useState<AdminProducto[]>([]); const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [cargando, setCargando] = useState(true); const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false); const [editando, setEditando] = useState<AdminProducto | null>(null);

  const cargar = async (silencioso?: unknown) => {
    if (silencioso !== true) setCargando(true); setError(null);
    try {
      const d = await sinCarreras(() => gql<{ productos: AdminProducto[]; categorias: Categoria[] }>(`query { productos(limit: 500, offset: 0) { id nombre precio imagen stock categoria { id nombre } } categorias { id nombre } }`));
      setProductos(Array.isArray(d?.productos) ? d.productos : []); setCategorias(Array.isArray(d?.categorias) ? d.categorias : []);
    } catch (e: any) { setError(String(e?.message ?? 'Error')); } finally { setCargando(false); }
  };

  useEffect(() => { cargar(); }, []);
  useEffect(() => onRealtime((m) => {
    if (m.tipo === 'resync') { cargar(true); return; }
    const nuevos = m.data.productos;
    setProductos((prev) => prev.map((p) => { const n = nuevos.find((x) => x.id === p.id); return n ? { ...p, stock: n.stock } : p; }));
  }), []);

  const eliminar = async (p: AdminProducto) => {
    if (!confirm(`¿Eliminar "${p.nombre}"?`)) return;
    try { await gql(`mutation E($id: ID!) { eliminarProducto(id: $id) }`, { id: p.id }); await cargar(); } catch (e: any) { alert(String(e?.message ?? 'Error')); }
  };

  if (cargando) return <div class="space-y-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} class="flex gap-4 border border-border p-4"><Skeleton class="h-12 w-12" /><div class="flex-1 space-y-2"><Skeleton class="h-4 w-2/3" /><Skeleton class="h-3 w-1/2" /></div></div>)}</div>;
  if (error) return <div class="border border-destructive/40 bg-destructive/5 p-4 text-sm">{error}</div>;

  return (
    <div>
      <div class="mb-4 flex items-center justify-between">
        <span class="font-mono text-xs text-muted">{productos.length} productos</span>
        <Button onClick={() => { setEditando(null); setOpen(true); }} class="font-mono text-xs uppercase">+ Nuevo</Button>
      </div>
      <div class="divide-y divide-border">
        {productos.map((p) => (
          <div key={p.id} class="flex flex-col gap-3 p-4 md:grid md:grid-cols-[60px_1fr_140px_110px_80px_150px] md:items-center md:gap-4 md:py-3 md:px-0">
            
            {/* Imagen (Desktop) */}
            <div class="hidden md:block h-12 w-12 overflow-hidden border border-border bg-elevated">
              <img src={imgUrl(p.imagen)} alt={p.nombre} width={48} height={48} class="h-full w-full object-cover" loading="lazy" decoding="async" />
            </div>

            {/* Info (Mobile & Desktop Nombre) */}
            <div class="flex items-center gap-3 md:block md:gap-0 w-full">
              <div class="md:hidden h-12 w-12 shrink-0 overflow-hidden border border-border bg-elevated">
                <img src={imgUrl(p.imagen)} alt={p.nombre} width={48} height={48} class="h-full w-full object-cover" loading="lazy" decoding="async" />
              </div>
              <div class="min-w-0 flex-1 md:flex-none">
                <p class="truncate text-sm font-medium">{p.nombre}</p>
                <p class="truncate font-mono text-[10px] text-muted md:hidden">{p.categoria?.nombre ?? '—'}</p>
                <p class="mt-1 font-mono text-sm font-semibold text-primary md:hidden">{formatPrecio(p.precio)} MXN</p>
              </div>
              <Badge variant={p.stock === 0 ? 'destructive' : 'muted'} className="md:hidden">{p.stock}</Badge>
            </div>

            {/* Categoría (Desktop) */}
            <span class="hidden md:block font-mono text-xs text-muted">{p.categoria?.nombre ?? '—'}</span>

            {/* Precio (Desktop) */}
            <span class="hidden md:block font-mono text-sm font-semibold text-primary">{formatPrecio(p.precio)} MXN</span>

            {/* Stock (Desktop) */}
            <span class="hidden md:block"><Badge variant={p.stock === 0 ? 'destructive' : 'muted'}>{p.stock}</Badge></span>

            {/* Acciones */}
            <div class="flex justify-end gap-2 mt-1 md:mt-0 w-full md:w-auto">
              <Button variant="outline" size="sm" onClick={() => { setEditando(p); setOpen(true); }} className="flex-1 md:flex-none">Editar</Button>
              <Button variant="ghost" size="sm" onClick={() => eliminar(p)} aria-label={`Eliminar ${p.nombre}`} className="text-destructive">×</Button>
            </div>
          </div>
        ))}
      </div>
      <ProductDialog open={open} onClose={() => setOpen(false)} onSaved={cargar} producto={editando} categorias={categorias} />
    </div>
  );
}
