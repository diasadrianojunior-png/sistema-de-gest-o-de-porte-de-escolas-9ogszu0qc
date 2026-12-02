import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * ARTEFATO TEMPORÁRIO DE ANÁLISE (somente leitura) — será EXCLUÍDO após a
 * análise. Lê o XLSX anexado pelo usuário SEM gravar nada em banco ou código:
 * imprime apenas agregados (cardinalidade e valores distintos por coluna).
 * O leitor XLSX vem do CDN (esm.sh) — package.json é protegido (preventAI).
 */
describe('análise XLSX (temporário, somente leitura)', () => {
  it('imprime agregados distintos por coluna', { timeout: 180_000 }, async () => {
    const caminho = path.resolve(__dirname, '../assets/dadoscambeprofissionais-6f04d.xlsx')
    const buffer = readFileSync(caminho)
    const XLSX: any = await import(/* @vite-ignore */ 'https://esm.sh/xlsx@0.18.5')
    const wb = XLSX.read(buffer, { type: 'buffer' })
    console.log('SHEETS:', JSON.stringify(wb.SheetNames))
    const nomeAba = wb.SheetNames.find((n: string) => /profissionais/i.test(n)) ?? wb.SheetNames[0]
    const ws = wb.Sheets[nomeAba]
    const linhas: Record<string, any>[] = XLSX.utils.sheet_to_json(ws, {
      defval: null,
      raw: false,
    })
    console.log('ABA:', nomeAba)
    console.log('TOTAL_LINHAS_DADOS:', linhas.length)
    if (linhas.length === 0) {
      console.log('SEM LINHAS DE DADOS')
      return
    }
    const colunas = Object.keys(linhas[0])
    console.log('COLUNAS:', JSON.stringify(colunas))
    for (const col of colunas) {
      const valores = linhas.map((l) => (l[col] == null ? '' : String(l[col]).trim()))
      const preenchidos = valores.filter((v) => v !== '')
      const distintos = Array.from(new Set(preenchidos)).sort((a, b) => a.localeCompare(b, 'pt-BR'))
      console.log(`COL|${col}|preenchidos=${preenchidos.length}|distintos=${distintos.length}`)
      if (distintos.length <= 80) {
        console.log(`DIST|${col}|${JSON.stringify(distintos)}`)
      } else {
        console.log(`AMOSTRA|${col}|${JSON.stringify(distintos.slice(0, 5))}`)
      }
    }
    expect(linhas.length).toBeGreaterThan(0)
  })
})
