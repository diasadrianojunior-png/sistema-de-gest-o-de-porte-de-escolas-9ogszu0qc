-- NO-OP: esta versão foi substituída. O teste sintético da gravação parcial
-- vive agora em 20261212000003 (roda DEPOIS da RPC corrigida em 20261212000002).
-- A 1ª tentativa deste arquivo falhava porque executava contra a RPC v1
-- (migração 20261212000000), que gravava campo 'GERAL' rejeitado pelo check
-- importacoes_vagas_excecoes_campo_check.
SELECT 1;
