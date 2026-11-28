-- Novo atributo "Permite Migração de Profissionais deste Cargo" no módulo Cargos.
-- Booleano com default true ('Sim') para registros novos; registros existentes
-- são preenchidos com true para que nunca apareçam como null na exibição.

ALTER TABLE public.cargos
  ADD COLUMN IF NOT EXISTS permite_migracao_profissionais boolean NOT NULL DEFAULT true;

-- Backfill defensivo (caso a coluna já existisse com valores null)
UPDATE public.cargos
SET permite_migracao_profissionais = true
WHERE permite_migracao_profissionais IS NULL;
