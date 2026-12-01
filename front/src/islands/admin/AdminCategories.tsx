import { useEffect, useState } from 'preact/hooks';
import { ApiError, gql } from '../../lib/api';
import { Button } from '../../ui/button';
import { Badge } from '../../ui/badge';
import { Skeleton } from '../../ui/skeleton';
import CategoryDialog from './CategoryDialog';

export type AdminCategoria = { id: string; nombre: string; totalProductos: number };

export default function AdminCategories() {
  const [categorias, setCategorias] = useState<AdminCategoria[]>([]); const [cargando, setCargando] = useState(true); const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false); const [editando, setEditando] = useState<AdminCategoria | null>(null);

  const cargar = async () => {
    setCargando(true); setError(null);
    try { const d = await gql<any>(`query { categorias { id nombre totalProductos } }`); setCategorias(Array.isArray(d?.categorias) ? d.categorias : []); }
    catch (e: any) { setError(String(e?.message ?? 'Error')); } finally { setCargando(false); }
  };

  useEffect(() => { cargar(); }, []);

  const eliminar = async (c: AdminCategoria) => {
    if (c.totalProductos > 0) return alert('Tiene productos asignados');
    if (!confirm(`¿Eliminar "${c.nombre}"?`)) return;
    try { await gql(`mutation D($id: ID!) { eliminarCategoria(id: $id) }`, { id: c.id }); await cargar(); } catch (e: any) { alert(e instanceof ApiError ? e.errors[0]?.message : e.message); }
  };

  if (cargando) return <div class="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} class="h-12 w-full" />)}</div>;
  if (error) return <div class="border border-destructive/40 bg-destructive/5 p-4 text-sm">{error}</div>;

  return (
    <div>
      <div class="mb-4 flex items-center justify-between">
        <span class="font-mono text-xs text-muted">{categorias.length} categorías</span>
        <Button onClick={() => { setEditando(null); setOpen(true); }} class="font-mono text-xs uppercase">+ Nueva</Button>
      </div>
      <div class="divide-y divide-border">
        {categorias.map((c) => (
          <div key={c.id} class="flex flex-col gap-2 p-4 md:grid md:grid-cols-[60px_1fr_140px_200px] md:items-center md:gap-4 md:py-3 md:px-0">
            
            {/* ID & Badge (Mobile) */}
            <div class="flex items-center justify-between w-full md:w-auto">
              <span class="font-mono text-sm text-muted">#{String(c.id).padStart(2, '0')}</span>
              <Badge variant={c.totalProductos > 0 ? 'solid' : 'muted'} className="md:hidden">{c.totalProductos} productos</Badge>
            </div>

            {/* Nombre */}
            <span class="text-sm font-medium md:font-normal">{c.nombre}</span>

            {/* Badge (Desktop) */}
            <Badge variant={c.totalProductos > 0 ? 'solid' : 'muted'} className="hidden md:inline-flex">{c.totalProductos} productos</Badge>

            {/* Acciones */}
            <div class="flex justify-end gap-2 mt-1 md:mt-0 w-full md:w-auto">
              <Button variant="outline" size="sm" onClick={() => { setEditando(c); setOpen(true); }} className="flex-1 md:flex-none">Editar</Button>
              <Button variant="ghost" size="sm" onClick={() => eliminar(c)} disabled={c.totalProductos > 0} aria-label={`Eliminar ${c.nombre}`} className="text-destructive">×</Button>
            </div>
          </div>
        ))}
      </div>
      <CategoryDialog open={open} onClose={() => setOpen(false)} onSaved={cargar} categoria={editando} />
    </div>
  );
}
