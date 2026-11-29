-- Cadastro de Vagas: remove o atributo Nº Sequencial do sistema.
-- A coluna numero_sequencial era NOT NULL sem default; o atributo sai do
-- formulário, serviço, listagem, detalhe, exportação e auditoria. O código
-- da vaga (VAG-XXXX) permanece como identificador no padrão do sistema.
alter table public.vaga drop column if exists numero_sequencial;
