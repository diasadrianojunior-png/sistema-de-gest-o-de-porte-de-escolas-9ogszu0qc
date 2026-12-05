import { describe, it, expect } from 'vitest'
// Normalizador + resolução de colunas (os únicos símbolos puros do serviço —
// a prévia completa depende de DOM/SheetJS e é exercitada na tela).
import {
  normalizarChaveColuna,
  resolverColuna,
  resolverColunas,
  MENSAGENS_CAMPO_VIA_CONTAINS,
  CAMPO,
} from './profissionais-importacao'

describe('normalizarChaveColuna', () => {
  it('remove acentos, underscores, hífens e pontos e compara em minúsculas', () => {
    expect(normalizarChaveColuna('DT_NASCIMENTO')).toBe('dt nascimento')
    expect(normalizarChaveColuna('Dt Nasc.')).toBe('dt nasc')
    expect(normalizarChaveColuna('dt-nascimento')).toBe('dt nascimento')
    expect(normalizarChaveColuna('DATA DE NASCIMENTO')).toBe('data de nascimento')
    expect(normalizarChaveColuna('  NOME__COMPLETO  ')).toBe('nome completo')
    expect(normalizarChaveColuna('e-mail')).toBe('e mail')
  })
})

describe('resolverColuna (exato com o normalizador)', () => {
  const mapa = {
    DT_NASCIMENTO: 'A',
    'Dt Nasc.': 'A',
    Nascimento: 'A',
    'DATA DE NASCIMENTO': 'A',
    STATUS: 'S',
    Situação: 'S',
    COD_SAMA: 'C',
    'Código Sama': 'C',
    PERIODO_FIXACAO: 'P',
    Período: 'P',
    MATRICULA: 'M',
    Matrícula: 'M',
    DATA_ADMISSAO: 'D',
    'Data de Admissão': 'D',
    DT_ADM: 'D',
    ADM: 'D',
  }

  it('casa "DT_NASCIMENTO" com nascimento', () => {
    expect(resolverColuna(mapa, CAMPO.NASCIMENTO)).toBe('DT_NASCIMENTO')
  })
  it('casa "Dt Nasc." (ponto) e "DATA DE NASCIMENTO"', () => {
    expect(resolverColuna({ 'Dt Nasc.': 'A' }, CAMPO.NASCIMENTO)).toBe('Dt Nasc.')
    expect(resolverColuna({ 'DATA DE NASCIMENTO': 'A' }, CAMPO.NASCIMENTO)).toBe(
      'DATA DE NASCIMENTO',
    )
  })
  it('casa STATUS, COD_SAMA, PERIODO_FIXACAO e MATRICULA', () => {
    expect(resolverColuna(mapa, CAMPO.STATUS)).toBe('STATUS')
    expect(resolverColuna(mapa, CAMPO.CODIGO_SAMA)).toBe('COD_SAMA')
    expect(resolverColuna(mapa, CAMPO.PERIODO_FIXACAO)).toBe('PERIODO_FIXACAO')
    expect(resolverColuna(mapa, CAMPO.MATRICULA)).toBe('MATRICULA')
  })
  it('casa a data de admissão (DATA_ADMISSAO / DT_ADM) sem colidir com nascimento', () => {
    expect(resolverColuna(mapa, CAMPO.DATA_ADMISSAO)).toBe('DATA_ADMISSAO')
    expect(resolverColuna({ DT_ADM: 'D' }, CAMPO.DATA_ADMISSAO)).toBe('DT_ADM')
    expect(resolverColuna({ ADM: 'D' }, CAMPO.DATA_ADMISSAO)).toBe('ADM')
  })
  it('não casa nascimento com DT_ADM (especificidade)', () => {
    expect(resolverColuna({ DT_ADM: 'D' }, CAMPO.NASCIMENTO)).toBeUndefined()
    expect(resolverColuna({ DT_ADM: 'D' }, CAMPO.DATA_ADMISSAO)).toBe('DT_ADM')
  })
})

describe('resolverColunas (todos os campos, ordem específica → geral)', () => {
  it('resolve um cabeçalho underscore completo', () => {
    const linha = {
      NOME: 'Fulana',
      EMAIL: 'fulana@teste',
      UNIDADE: 'UE Creche',
      CPF: '000',
      CARGOS: 'Prof',
      COD_SAMA: '123',
      STATUS: 'Fixado',
      PERIODO_FIXACAO: 'Manhã',
      MATRICULA: '10',
      DATA_ADMISSAO: '01/03/2020',
      DT_NASCIMENTO: '10/05/1990',
    }
    const r = resolverColunas(linha)
    expect(r.nome).toBe('NOME')
    expect(r.email).toBe('EMAIL')
    expect(r.unidade).toBe('UNIDADE')
    expect(r.cpf).toBe('CPF')
    expect(r.cargos[0]).toBe('CARGOS')
    expect(r.codigosSama[0]).toBe('COD_SAMA')
    expect(r.status).toBe('STATUS')
    expect(r.periodo).toBe('PERIODO_FIXACAO')
    expect(r.matriculas[0]).toBe('MATRICULA')
    expect(r.datasMatriculas[0]).toBe('DATA_ADMISSAO')
    expect(r.nascimento).toBe('DT_NASCIMENTO')
    expect(r.especialidades).toEqual([])
  })
  it('não classifica "Data de Admissão" como nascimento', () => {
    const r = resolverColunas({ 'Data de Admissão': 'x' })
    expect(r.nascimento).toBeUndefined()
    expect(r.datasMatriculas).toContain('Data de Admissão')
  })
})

describe('mensagens por "contém"', () => {
  it('cada campo tem mensagem e nascimento é o mais específico', () => {
    expect(MENSAGENS_CAMPO_VIA_CONTAINS[CAMPO.NASCIMENTO]).toBe(
      'Coluna de nascimento não reconhecida',
    )
    expect(MENSAGENS_CAMPO_VIA_CONTAINS[CAMPO.DATA_ADMISSAO]).toBe(
      'Coluna de admissão/ingresso não reconhecida',
    )
  })
})
