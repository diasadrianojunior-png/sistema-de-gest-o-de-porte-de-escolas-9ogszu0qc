-- Informações Complementares do Profissional (todos os campos opcionais).
-- genero_id e etnia_id já existem (v0.0.214 / v0.0.215) e não são recriados aqui.

ALTER TABLE public.profissionais
  ADD COLUMN IF NOT EXISTS estado_civil_id uuid NULL,
  ADD COLUMN IF NOT EXISTS fone_residencial text NULL,
  ADD COLUMN IF NOT EXISTS fone_celular text NULL,
  ADD COLUMN IF NOT EXISTS fone_recados text NULL;

-- Integridade referencial: id inexistente no catálogo é recusado; catálogo em uso não é excluído.
ALTER TABLE public.profissionais
  DROP CONSTRAINT IF EXISTS profissionais_estado_civil_id_fkey;
ALTER TABLE public.profissionais
  ADD CONSTRAINT profissionais_estado_civil_id_fkey
  FOREIGN KEY (estado_civil_id) REFERENCES public.estados_civis(id) ON DELETE RESTRICT;

ALTER TABLE public.profissionais
  DROP CONSTRAINT IF EXISTS profissionais_genero_id_fkey;
ALTER TABLE public.profissionais
  ADD CONSTRAINT profissionais_genero_id_fkey
  FOREIGN KEY (genero_id) REFERENCES public.generos(id) ON DELETE RESTRICT;

ALTER TABLE public.profissionais
  DROP CONSTRAINT IF EXISTS profissionais_etnia_id_fkey;
ALTER TABLE public.profissionais
  ADD CONSTRAINT profissionais_etnia_id_fkey
  FOREIGN KEY (etnia_id) REFERENCES public.etnias(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_profissionais_estado_civil ON public.profissionais (estado_civil_id);
