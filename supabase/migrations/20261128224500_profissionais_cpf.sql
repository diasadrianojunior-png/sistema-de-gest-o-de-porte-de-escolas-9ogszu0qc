-- CPF do profissional: obrigatório na tela/serviço, único no banco (rede de segurança).
-- Coluna aceita nulo para preservar os registros já cadastrados sem CPF;
-- a unicidade vale para os CPFs preenchidos (índice único parcial).
ALTER TABLE public.profissionais
  ADD COLUMN IF NOT EXISTS cpf text;

CREATE UNIQUE INDEX IF NOT EXISTS profissionais_cpf_unico_idx
  ON public.profissionais (cpf)
  WHERE cpf IS NOT NULL;
