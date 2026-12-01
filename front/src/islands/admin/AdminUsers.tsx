import { useEffect, useState } from 'preact/hooks';
import { ApiError, gql } from '../../lib/api';
import { currentUser } from '../../stores/auth';
import type { AdminUser } from '../../lib/types';
import { Button } from '../../ui/button';
import { Badge } from '../../ui/badge';
import { Skeleton } from '../../ui/skeleton';
import PasswordDialog from './PasswordDialog';
import RoleDialog from './RoleDialog';
import UserDialog from './UserDialog';

export default function AdminUsers() {
  const me = currentUser.value;
  const [usuarios, setUsuarios] = useState<AdminUser[]>([]); const [cargando, setCargando] = useState(true); const [error, setError] = useState<string | null>(null);
  const [pwdUser, setPwdUser] = useState<AdminUser | null>(null); const [roleUser, setRoleUser] = useState<AdminUser | null>(null); const [newOpen, setNewOpen] = useState(false);

  const cargar = async () => {
    setCargando(true); setError(null);
    try { const d = await gql<any>(`query { usuarios { id nombre email rol pedidos { id } } }`); setUsuarios(Array.isArray(d?.usuarios) ? d.usuarios : []); }
    catch (e: any) { setError(String(e?.message ?? 'Error')); } finally { setCargando(false); }
  };

  useEffect(() => { cargar(); }, []);

  const eliminar = async (u: AdminUser) => {
    if (me?.id === u.id) return alert('No puedes eliminarte');
    if (!confirm(`¿Eliminar a ${u.nombre}?`)) return;
    try { await gql(`mutation D($id: ID!) { eliminarUsuario(id: $id) }`, { id: u.id }); await cargar(); } catch (e: any) { alert(e instanceof ApiError ? e.errors[0]?.message : e.message); }
  };

  if (cargando) return <div class="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} class="h-12 w-full" />)}</div>;
  if (error) return <div class="border border-destructive/40 bg-destructive/5 p-4 text-sm">{error}</div>;

  return (
    <div>
      <div class="mb-4 flex items-center justify-between gap-4">
        <span class="font-mono text-xs text-muted">{usuarios.length} usuarios</span>
        <Button onClick={() => setNewOpen(true)} class="font-mono text-xs uppercase tracking-wider">+ Nuevo usuario</Button>
      </div>
      <div class="divide-y divide-border">
        {usuarios.map((u) => (
          <div key={u.id} class="flex flex-col gap-2 p-4 md:grid md:grid-cols-[1fr_1fr_90px_70px_320px] md:items-center md:gap-4 md:py-3 md:px-0">
            
            {/* Nombre & Rol (Mobile) */}
            <div class="flex items-center justify-between md:block w-full">
              <div class="truncate text-sm font-medium">{u.nombre} {me?.id === u.id && <span class="text-primary text-[10px]">(tú)</span>}</div>
              <Badge variant={u.rol === 'ADMIN' ? 'default' : 'muted'} className="md:hidden">{u.rol}</Badge>
            </div>

            {/* Email */}
            <span class="truncate font-mono text-xs text-muted md:block">{u.email}</span>

            {/* Rol (Desktop) */}
            <Badge variant={u.rol === 'ADMIN' ? 'default' : 'muted'} className="hidden md:inline-flex">{u.rol}</Badge>

            {/* Pedidos */}
            <div class="flex items-center justify-between md:block text-xs font-mono text-muted mt-1 md:mt-0">
              <span className="md:hidden text-[10px] uppercase">Pedidos</span>
              <span>{u.pedidos?.length ?? 0}</span>
            </div>

            {/* Acciones */}
            <div class="flex flex-wrap justify-end gap-2 mt-1 md:mt-0 w-full md:w-auto">
              <Button variant="outline" size="sm" onClick={() => setRoleUser(u)} disabled={me?.id === u.id} className="flex-1 md:flex-none">Rol</Button>
              <Button variant="outline" size="sm" onClick={() => setPwdUser(u)} className="flex-1 md:flex-none">Contraseña</Button>
              <Button variant="ghost" size="sm" onClick={() => eliminar(u)} disabled={me?.id === u.id} aria-label={`Eliminar ${u.nombre}`} className="text-destructive">×</Button>
            </div>
          </div>
        ))}
      </div>
      <PasswordDialog user={pwdUser} onClose={() => setPwdUser(null)} />
      <RoleDialog user={roleUser} onClose={() => setRoleUser(null)} onSaved={cargar} />
      <UserDialog open={newOpen} onClose={() => setNewOpen(false)} onSaved={cargar} />
    </div>
  );
}
