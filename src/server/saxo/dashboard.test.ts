import { describe, expect, it } from 'vitest'

import { type SaxoSnapshot, toDashboard } from './dashboard.ts'
import type { SaxoBalance } from './saxo-types.ts'

function snapshot(balance: SaxoBalance): SaxoSnapshot {
   return {
      user: { Name: 'Test Client' },
      client: { ClientId: '1', ClientKey: 'key', DefaultCurrency: 'CHF' },
      balance: { Currency: 'CHF', CurrencyDecimals: 2, ...balance },
      accounts: [],
      positions: [
         { NetPositionView: { ProfitLossOnTradeInBaseCurrency: 120.5 } },
         { NetPositionView: { ProfitLossOnTradeInBaseCurrency: -20.5 } },
         { NetPositionView: {} },
      ],
      marginOverview: { ok: false, error: 'unavailable (HTTP 404)' },
      performance: { ok: true, value: { AccumulatedProfitLoss: 900, InceptionDay: '2025-03-17T00:00:00Z', Thru: '2026-11-22T00:00:00Z' } },
      keyFigures: { ok: true, value: { KeyFigures: { ReturnFraction: -0.0424 } } },
      orders: [],
   }
}

describe('toDashboard', () => {
   it('uses the combined margin and loan utilisation Saxo returns', () => {
      // When
      const { margin } = toDashboard(snapshot({
         MarginAndCollateralUtilizationPct: 42,
         MarginUtilizationPct: 10,
         CollateralCreditValue: { Line: 29924.83, UtilizationPct: 42 },
         CollateralLoan: 5000,
      }), new Date(0))

      // Then
      expect(margin).toMatchObject({
         marginAndLoanUtilizationPct: 42,
         marginUtilizationPct: 10,
         collateralUtilizationPct: 42,
         collateralLoan: 5000,
         collateralCreditLine: 29924.83,
      })
   })

   it('shows transactions not booked only when Saxo returns them', () => {
      // When
      const withPending = toDashboard(snapshot({ TransactionsNotBooked: -5008.71 }), new Date(0))
      const without = toDashboard(snapshot({}), new Date(0))

      // Then
      expect(withPending.balance.transactionsNotBooked).toBe(-5008.71)
      expect(without.balance.transactionsNotBooked).toBeNull()
   })

   it('sums the base-currency P/L and counts positions without one', () => {
      // When
      const { profitLoss } = toDashboard(snapshot({}), new Date(0))

      // Then
      expect(profitLoss).toEqual({
         unrealized: 100,
         unrealizedPct: null,
         positionsWithoutBaseCurrencyProfitLoss: 1,
         allTime: { ok: true, value: { amount: 900, returnPct: -4.24, thru: '2026-11-22' } },
      })
   })

   it('lists what each position counts for as collateral', () => {
      // When
      const { collateral } = toDashboard(snapshot({
         MarginCollateralNotAvailableDetail: {
            InstrumentCollateralDetails: [{ Symbol: 'XNAS:xswx', Description: 'Xtrackers NASDAQ 100', MarketValue: 5549.25, MaintenanceCollateral: 5284.55 }],
         },
      }), new Date(0))

      // Then
      expect(collateral).toEqual([{ symbol: 'XNAS:xswx', description: 'Xtrackers NASDAQ 100', marketValue: 5549.25, collateralValue: 5284.55 }])
   })

   describe('with balances per account', () => {
      const clientBalance: SaxoBalance = {
         TotalValue: 10000,
         CashBalance: -1000,
         MarginAndCollateralUtilizationPct: 20,
         MarginUtilizationPct: 20,
         CollateralCreditValue: { Line: 5000, UtilizationPct: 20 },
         MarginAvailableForTrading: 4000,
         CollateralAvailable: 4000,
         InitialMargin: { MarginAvailable: 4000 },
         MarginCollateralNotAvailableDetail: { InstrumentCollateralDetails: [{ Symbol: 'ETF:xswx', MarketValue: 10000, MaintenanceCollateral: 5000 }] },
      }
      const accountBalance: SaxoBalance = {
         Currency: 'CHF',
         TotalValue: 10000,
         CashBalance: -1000,
         CashAvailableForTrading: 7100,
         MarginAndCollateralUtilizationPct: 11.11,
         MarginUtilizationPct: 11.11,
         CollateralCreditValue: { Line: 9000, UtilizationPct: 11.11 },
         MarginAvailableForTrading: 8000,
         CollateralAvailable: 8000,
         InitialMargin: { MarginAvailable: 7100 },
         MarginCollateralNotAvailableDetail: { InstrumentCollateralDetails: [{ Symbol: 'ETF:xswx', MarketValue: 10000, MaintenanceCollateral: 9000 }] },
      }

      function withAccounts(...balances: SaxoBalance[]) {
         return {
            ...snapshot(clientBalance),
            accounts: balances.map((balance, index) => ({ account: { AccountKey: `account-${index}` }, balance })),
         }
      }

      it('takes the margin from the balance of a single account', () => {
         // When
         const { balance, margin, collateral } = toDashboard(withAccounts(accountBalance), new Date(0))

         // Then
         expect(margin).toMatchObject({
            marginAndLoanUtilizationPct: 11.11,
            marginUtilizationPct: 11.11,
            collateralUtilizationPct: 11.11,
            collateralCreditLine: 9000,
            marginAvailableForTrading: 8000,
            collateralAvailable: 8000,
            initialMarginAvailable: 7100,
         })
         expect(collateral).toMatchObject([{ symbol: 'ETF:xswx', collateralValue: 9000 }])
         expect(balance).toMatchObject({ totalValue: 10000, cash: -1000, cashAvailableForTrading: 7100 })
      })

      it.each([
         ['no account', []],
         ['several accounts', [accountBalance, accountBalance]],
         ['a single account in another currency', [{ ...accountBalance, Currency: 'EUR' }]],
      ])('takes the margin from the client balance with %s', (_, balances) => {
         // When
         const { balance, margin, collateral } = toDashboard(withAccounts(...balances), new Date(0))

         // Then
         expect(margin).toMatchObject({ marginAndLoanUtilizationPct: 20, collateralCreditLine: 5000, initialMarginAvailable: 4000 })
         expect(collateral).toMatchObject([{ collateralValue: 5000 }])
         expect(balance.cashAvailableForTrading).toBeNull()
      })
   })

   it('rebuilds the price and market value Saxo leaves out without a price feed', () => {
      // Given
      const data = snapshot({})
      data.positions = [{
         NetPositionBase: { Amount: 921 },
         NetPositionView: {
            AverageOpenPrice: 5.434,
            CurrentPrice: 0,
            MarketValueOpen: -5004.71,
            MarketValueOpenInBaseCurrency: -5004.71,
            ProfitLossOnTrade: -143.68,
            ProfitLossOnTradeInBaseCurrency: -143.68,
         },
      }]

      // When
      const { positions: [position], profitLoss } = toDashboard(data, new Date(0))

      // Then
      expect(position.currentPrice).toBeCloseTo(5.278, 3)
      expect(position.marketValue).toBeCloseTo(4861.03, 2)
      expect(position.profitLossPct).toBeCloseTo(-2.871, 3)
      expect(profitLoss.unrealizedPct).toBeCloseTo(-2.871, 3)
   })
})
