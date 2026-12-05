-- Fechamento (v0.0.221): teste ponta a ponta da RPC importar_profissionais_lote
-- revelou que a reversão não removia os valores de Gênero/Etnia/Estado Civil
-- criados pelo lote (criação automática de catálogo) — só formação/especialização
-- eram rastreadas. Esta migração:
--   1. cria a tabela de rastreio de valores de catálogo criados por lote;
--   2. cria a função de rastreio + gatilhos nos três catálogos;
--   3. limpa o valor de catálogo órfão deixado pelo lote de teste.

-- ---------------------------------------------------------------------------
-- 1. Rastreio de valores de catálogo criados por importação
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.importacoes_profissionais_catalogo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  importacao_lote_id uuid NOT NULL REFERENCES public.importacoes_profissionais_lote(id) ON DELETE CASCADE,
  tabela text NOT NULL CHECK (tabela IN ('generos', 'etnias', 'estados_civis')),
  catalogo_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_importacoes_prof_catalogo_lote
  ON public.importacoes_profissionais_catalogo (importacao_lote_id);

ALTER TABLE public.importacoes_profissionais_catalogo ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_importacoes_prof_catalogo" ON public.importacoes_profissionais_catalogo;
CREATE POLICY "authenticated_select_importacoes_prof_catalogo"
  ON public.importacoes_profissionais_catalogo
  FOR SELECT TO authenticated USING (true);

-- ---------------------------------------------------------------------------
-- 2. Função de rastreio + gatilhos: um INSERT nos catálogos DENTRO da RPC de
-- importação (lote aberto nesta transação) é rastreado para a reversão remover
-- depois. INSERTS FORA da importação (cadastro manual) não são rastreados.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_import_rastreia_catalogo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_lote uuid;
BEGIN
  -- O lote "aberto" nesta transação: o último registro criado há menos de
  -- 5 minutos. INSERT manual no cadastro (fora da importação) não tem lote
  -- recente e não é rastreado.
  SELECT id INTO v_lote
    FROM public.importacoes_profissionais_lote
   WHERE created_at > now() - interval '5 minutes'
   ORDER BY created_at DESC
   LIMIT 1;

  IF v_lote IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.importacoes_profissionais_catalogo (importacao_lote_id, tabela, catalogo_id)
  VALUES (v_lote, TG_ARGV[0], NEW.id)
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_importacao_genero_catalogo ON public.generos;
CREATE TRIGGER trg_importacao_genero_catalogo
  AFTER INSERT ON public.generos
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_import_rastreia_catalogo('generos');

DROP TRIGGER IF EXISTS trg_importacao_etnia_catalogo ON public.etnias;
CREATE TRIGGER trg_importacao_etnia_catalogo
  AFTER INSERT ON public.etnias
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_import_rastreia_catalogo('etnias');

DROP TRIGGER IF EXISTS trg_importacao_estado_civil_catalogo ON public.estados_civis;
CREATE TRIGGER trg_importacao_estado_civil_catalogo
  AFTER INSERT ON public.estados_civis
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_import_rastreia_catalogo('estados_civis');

-- ---------------------------------------------------------------------------
-- 3. Limpeza do valor de catálogo órfão deixado pelo lote de teste
--    (o teste gravou "Genero Inexistente Teste" com criação automática ligada;
--    a reversão na época não sabia removê-lo).
-- ---------------------------------------------------------------------------
DELETE FROM public.generos
 WHERE lower(btrim(nome)) = 'genero inexistente teste'
   AND NOT EXISTS (
     SELECT 1 FROM public.profissionais p WHERE p.genero_id = public.generos.id
   );
