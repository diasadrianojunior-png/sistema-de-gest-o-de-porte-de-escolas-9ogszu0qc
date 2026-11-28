-- Vínculo Usuário ↔ Unidade Escolar: um registro por vínculo (usuário + unidade)
create table if not exists public.usuario_unidade_escolar (
  id uuid primary key default gen_random_uuid(),
  identificador text not null unique,
  usuario_id uuid not null references public.usuarios_sistema(id) on delete cascade,
  unidade_escolar_id uuid not null references public.unidades_escolares(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (usuario_id, unidade_escolar_id)
);

-- Identificador automático VUU-0001
create sequence if not exists seq_usuario_unidade_codigo start 1 increment 1;

create or replace function public.fn_generate_usuario_unidade_codigo()
returns trigger as $$
begin
  if new.identificador is null or new.identificador = '' then
    new.identificador := 'VUU-' || lpad(nextval('seq_usuario_unidade_codigo')::text, 4, '0');
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_generate_usuario_unidade_codigo on public.usuario_unidade_escolar;
create trigger trg_generate_usuario_unidade_codigo
  before insert on public.usuario_unidade_escolar
  for each row
  execute function public.fn_generate_usuario_unidade_codigo();

alter table public.usuario_unidade_escolar enable row level security;

-- Mesmo padrão de leitura dos demais cadastros: qualquer usuário autenticado lê
drop policy if exists "authenticated_select_usuario_unidade" on public.usuario_unidade_escolar;
create policy "authenticated_select_usuario_unidade" on public.usuario_unidade_escolar
  for select to authenticated using (true);

-- Escrita: apenas Administrador ativo (mesma política usada em permissoes_usuario)
drop policy if exists "admin_insert_usuario_unidade" on public.usuario_unidade_escolar;
create policy "admin_insert_usuario_unidade" on public.usuario_unidade_escolar
  for insert to authenticated
  with check (
    exists (
      select 1 from public.usuarios_sistema u
      where (u.user_id = auth.uid() or u.email = auth.jwt()->>'email')
        and u.perfil = 'Administrador'
        and u.estado = 'Ativo'
    )
  );

drop policy if exists "admin_update_usuario_unidade" on public.usuario_unidade_escolar;
create policy "admin_update_usuario_unidade" on public.usuario_unidade_escolar
  for update to authenticated
  using (
    exists (
      select 1 from public.usuarios_sistema u
      where (u.user_id = auth.uid() or u.email = auth.jwt()->>'email')
        and u.perfil = 'Administrador'
        and u.estado = 'Ativo'
    )
  )
  with check (
    exists (
      select 1 from public.usuarios_sistema u
      where (u.user_id = auth.uid() or u.email = auth.jwt()->>'email')
        and u.perfil = 'Administrador'
        and u.estado = 'Ativo'
    )
  );

drop policy if exists "admin_delete_usuario_unidade" on public.usuario_unidade_escolar;
create policy "admin_delete_usuario_unidade" on public.usuario_unidade_escolar
  for delete to authenticated
  using (
    exists (
      select 1 from public.usuarios_sistema u
      where (u.user_id = auth.uid() or u.email = auth.jwt()->>'email')
        and u.perfil = 'Administrador'
        and u.estado = 'Ativo'
    )
  );

-- Permissões: nova ordenação dentro de Administração do Sistema
-- 12: usuarios, 13: contas_email, 14: vinculo_usuario_unidade (NOVO), 15: auditoria, 16: limpeza_banco, 17: central_ajuda
update public.permissoes_perfil set ordem = 17 where menu_key = 'central_ajuda';
update public.permissoes_perfil set ordem = 16 where menu_key = 'limpeza_banco';
update public.permissoes_perfil set ordem = 15 where menu_key = 'auditoria';
update public.permissoes_perfil set ordem = 14 where menu_key = 'contas_email';
update public.permissoes_perfil set ordem = 13 where menu_key = 'usuarios';

insert into public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
values ('Operador', 'vinculo_usuario_unidade', 'Vincula Usuário a Unidade Escolar', true, true, true, 14)
on conflict (perfil, menu_key) do update
  set menu_label = excluded.menu_label,
      pode_ver = true,
      suporta_edicao = true,
      ordem = 14;

-- Liberar também para operadores já existentes
update public.permissoes_usuario
  set ordem = 17 where menu_key = 'central_ajuda';
update public.permissoes_usuario
  set ordem = 16 where menu_key = 'limpeza_banco';
update public.permissoes_usuario
  set ordem = 15 where menu_key = 'auditoria';
update public.permissoes_usuario
  set ordem = 14 where menu_key = 'contas_email';
update public.permissoes_usuario
  set ordem = 13 where menu_key = 'usuarios';

insert into public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
select u.id, 'vinculo_usuario_unidade', 'Vincula Usuário a Unidade Escolar', true, true, true, 14
from public.usuarios_sistema u
where not exists (
  select 1 from public.permissoes_usuario p
  where p.usuario_id = u.id and p.menu_key = 'vinculo_usuario_unidade'
);
