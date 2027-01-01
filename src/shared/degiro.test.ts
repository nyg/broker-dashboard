import { describe, expect, it } from 'vitest'

import { parseAmount, portfolioRiskPct } from './degiro.ts'

describe('parseAmount', () => {
   it.each([
      ['CHF 20.000,50', 20_000.5],
      ['CHF\u00A020.000,50', 20_000.5],
      ['  20.000,50 ', 20_000.5],
      ['€ 1.234.567,89', 1_234_567.89],
      ['CHF 20,000.50', 20_000.5],
      ['20’000.50', 20_000.5],
      ['20 000,50', 20_000.5],
      ['20000.5', 20_000.5],
      ['20.000', 20_000],
      ['999,99', 999.99],
      ['CHF 0,00', 0],
   ])('reads %j as %d', (text, expected) => {
      // When
      const result = parseAmount(text)

      // Then
      expect(result).toBe(expected)
   })

   it.each(['', 'CHF', 'Portfolio Risk', '1234.567', '20.00,00', '-5.000,00', '25%'])('refuses %j', text => {
      // When
      const result = parseAmount(text)

      // Then
      expect(result).toBeNull()
   })
})

describe('portfolioRiskPct', () => {
   it.each([
      [5_000, 20_000, 25],
      [1_000, 3_000, 33.33],
      [0, 20_000, 0],
      [5_000, 0, null],
      [null, 20_000, null],
      [5_000, null, null],
   ])('makes a risk of %s on a portfolio of %s %s%%', (risk, value, expected) => {
      // When
      const result = portfolioRiskPct(risk, value)

      // Then
      expect(result).toBe(expected)
   })
})
