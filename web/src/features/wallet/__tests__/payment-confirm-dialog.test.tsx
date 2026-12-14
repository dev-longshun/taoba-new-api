/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { beforeEach, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'

import { PaymentConfirmDialog } from '../components/dialogs/payment-confirm-dialog'
import type { PaymentMethod } from '../types'

const i18n = createInstance()

const CNY_NOTICE =
  'This is the amount in CNY, not the number of USDT. After you confirm, it is converted at the current rate and the next screen shows the exact USDT to send.'

const usdtMethod: PaymentMethod = {
  name: 'USDT-Arbitrum',
  type: 'usdt.arbitrum',
  provider: 'bepusdt',
}

const epayMethod: PaymentMethod = { name: 'Alipay', type: 'alipay' }

beforeEach(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: false,
    nsSeparator: false,
    resources: { en },
    interpolation: { escapeValue: false },
  })
})

function renderDialog(paymentMethod: PaymentMethod) {
  render(
    <I18nextProvider i18n={i18n}>
      <PaymentConfirmDialog
        open
        onOpenChange={vi.fn()}
        onConfirm={vi.fn()}
        topupAmount={100}
        paymentAmount={100}
        paymentMethod={paymentMethod}
        calculating={false}
        processing={false}
      />
    </I18nextProvider>
  )
}

it('marks the amount as CNY and explains the USDT conversion when paying with USDT', () => {
  renderDialog(usdtMethod)

  expect(screen.getByText('¥100')).toBeVisible()
  expect(screen.getByText(CNY_NOTICE)).toBeVisible()
})

it('keeps the plain amount without the USDT notice for other payment methods', () => {
  renderDialog(epayMethod)

  expect(screen.getByText('100')).toBeVisible()
  expect(screen.queryByText(CNY_NOTICE)).not.toBeInTheDocument()
})
