-- Novos atributos do Cadastro de Profissionais (versão 0.0.132):
-- a) "Período de Fixação" — OBRIGATÓRIO, opções exatas: Manhã | Tarde | Integral | Noite
-- b) "Número de dias afastado sem remuneração" — OPCIONAL, numérico, não negativo (nulo = sem valor)
-- Nota: profissionais legados podem ficar com periodo_fixacao nulo até serem editados;
-- a exigência é aplicada na aplicação (formulário/serviço), sem backfill destrutivo.

alter table public.profissionais
  add column if not exists periodo_fixacao text null
    check (periodo_fixacao is null or periodo_fixacao in ('Manhã', 'Tarde', 'Integral', 'Noite'));

alter table public.profissionais
  add column if not exists dias_afastado_sem_remuneracao numeric(10, 1) null
    check (dias_afastado_sem_remuneracao is null or dias_afastado_sem_remuneracao >= 0);

comment on column public.profissionais.periodo_fixacao is
  'Período de Fixação do profissional (obrigatório na aplicação): Manhã | Tarde | Integral | Noite';
comment on column public.profissionais.dias_afastado_sem_remuneracao is
  'Número de dias afastado sem remuneração (opcional, numérico, não negativo; nulo = sem valor)';
