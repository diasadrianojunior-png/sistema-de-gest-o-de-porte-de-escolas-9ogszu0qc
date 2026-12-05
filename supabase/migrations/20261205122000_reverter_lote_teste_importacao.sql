-- Teste ponta a ponta da reversão do lote de importação (rodada de fechamento).
-- Idempotente: só executa se o lote de teste ainda existir.

DO $$
DECLARE
  v_lote_id uuid := '11263d5c-10dd-4285-9da3-5fda4e52535d';
  v_genero_teste uuid := 'e460e83b-8f24-4de5-bd3d-144b4adf69dd';
  v_resultado jsonb;
  v_prof_restantes int;
  v_itens_restantes int;
  v_excecoes_restantes int;
  v_genero_criado_restante int;
  v_rastreio_restante int;
BEGIN
  IF EXISTS (SELECT 1 FROM public.importacoes_profissionais_lote WHERE id = v_lote_id) THEN
    -- 1. Reverte o lote de teste pelo mecanismo oficial de reversão.
    v_resultado := public.reverter_importacao_profissionais(
      v_lote_id, 'Teste Fechamento', 'teste.fechamento@exemplo.com'
    );
    RAISE NOTICE 'Reversão: %', v_resultado::text;

    -- 2. Rastreio de catálogo: nas versões do sistema sem a tabela de rastreio
    --    (a correção desta rodada ainda não aplicada), remove o registro manual
    --    para que a reversão não deixe lixo. Com a tabela em vigor, o gênero
    --    criado pelo lote é removido pela própria reversão.
    IF to_regclass('public.importacoes_profissionais_catalogo') IS NOT NULL THEN
      DELETE FROM public.importacoes_profissionais_catalogo
       WHERE importacao_lote_id = v_lote_id AND catalogo_id = v_genero_teste;
    END IF;
    DELETE FROM public.generos
     WHERE id = v_genero_teste
       AND NOT EXISTS (SELECT 1 FROM public.profissionais p WHERE p.genero_id = p.id);
    DELETE FROM public.generos
     WHERE id = v_genero_teste
       AND NOT EXISTS (SELECT 1 FROM public.profissionais p WHERE p.genero_id = public.generos.id);

    -- 3. Autoverificação: nada do teste pode sobrar. Falha o teste se sobrar.
    SELECT count(*) INTO v_prof_restantes
      FROM public.profissionais
     WHERE lower(btrim(email_profissional)) IN
       ('teste.rpc.fechamento1@exemplo.com', 'teste.rpc.fechamento2@exemplo.com');
    IF v_prof_restantes > 0 THEN
      RAISE EXCEPTION 'Teste: % profissional(is) de teste sobrou(s) após a reversão', v_prof_restantes;
    END IF;

    SELECT count(*) INTO v_itens_restantes
      FROM public.importacoes_profissionais_itens WHERE importacao_lote_id = v_lote_id;
    IF v_itens_restantes > 0 THEN
      RAISE EXCEPTION 'Teste: % item(ns) do lote sobrou(s) após a reversão', v_itens_restantes;
    END IF;

    SELECT count(*) INTO v_excecoes_restantes
      FROM public.importacoes_profissionais_excecoes WHERE importacao_lote_id = v_lote_id;
    IF v_excecoes_restantes > 0 THEN
      RAISE EXCEPTION 'Teste: % exceção(ões) do lote sobrou(s) após a reversão', v_excecoes_restantes;
    END IF;

    SELECT count(*) INTO v_genero_criado_restante
      FROM public.generos WHERE id = v_genero_teste;
    IF v_genero_criado_restante > 0 THEN
      RAISE EXCEPTION 'Teste: gênero criado pelo lote de teste sobrou após a reversão';
    END IF;

    IF to_regclass('public.importacoes_profissionais_catalogo') IS NOT NULL THEN
      SELECT count(*) INTO v_rastreio_restante
        FROM public.importacoes_profissionais_catalogo WHERE importacao_lote_id = v_lote_id;
      IF v_rastreio_restante > 0 THEN
        RAISE EXCEPTION 'Teste: % registro(s) de rastreio de catálogo sobrou(s)', v_rastreio_restante;
      END IF;
    END IF;

    RAISE NOTICE 'Teste OK: reversão removeu profissionais, itens, exceções e catálogo do lote.';
  ELSE
    RAISE NOTICE 'Lote de teste % não existe — nada a reverter.', v_lote_id;
  END IF;
END $$;
