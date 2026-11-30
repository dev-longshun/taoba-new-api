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
import { useLocation } from '@tanstack/react-router'
import { Check, Copy, Headset, Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { cn } from '@/lib/utils'

const SUPPORT_HANDLE = '@TAB4139'
const SUPPORT_URL = 'https://t.me/Tab4139'
const SUPPORT_QR_SRC = '/support-qr.jpg'

// 这些页面右下角是输入框和发送按钮，浮动按钮会挡住
const FLOATING_HIDDEN_PREFIXES = ['/playground', '/chat']

function CustomerServicePanel() {
  const { t } = useTranslation()
  const { copiedText, copyToClipboard } = useCopyToClipboard()

  return (
    <>
      <div className='flex flex-col gap-0.5 px-1 pt-1'>
        <PopoverTitle>{t('support.title')}</PopoverTitle>
        <PopoverDescription className='text-xs'>
          {t('support.description')}
        </PopoverDescription>
      </div>
      <div className='rounded-md bg-white p-3'>
        <img
          src={SUPPORT_QR_SRC}
          alt={t('support.qrAlt')}
          width={486}
          height={560}
          className='mx-auto h-auto w-full max-w-52'
        />
      </div>
      <div className='flex gap-2'>
        <Button
          className='flex-1'
          size='sm'
          render={<a href={SUPPORT_URL} target='_blank' rel='noreferrer' />}
        >
          <Send />
          {t('support.openTelegram')}
        </Button>
        <Button
          variant='outline'
          size='sm'
          onClick={() => copyToClipboard(SUPPORT_HANDLE)}
          aria-label={t('support.copyHandle')}
          title={t('support.copyHandle')}
        >
          {copiedText === SUPPORT_HANDLE ? <Check /> : <Copy />}
          {SUPPORT_HANDLE}
        </Button>
      </div>
    </>
  )
}

/** 控制台顶栏里的「联系客服」按钮 */
export function CustomerServiceButton() {
  const { t } = useTranslation()

  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant='ghost' size='sm' className='h-9 gap-1.5' />}
      >
        <Headset className='size-[1.1rem]' />
        <span className='hidden sm:inline'>{t('support.button')}</span>
      </PopoverTrigger>
      <PopoverContent align='end' sideOffset={8} className='w-64 p-3'>
        <CustomerServicePanel />
      </PopoverContent>
    </Popover>
  )
}

/** 全站右下角的浮动客服按钮 */
export function CustomerServiceFloating() {
  const { t } = useTranslation()
  const pathname = useLocation({ select: (location) => location.pathname })

  if (FLOATING_HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type='button'
            aria-label={t('support.button')}
            title={t('support.button')}
            className={cn(
              'fixed end-5 bottom-5 z-40 flex size-12 items-center justify-center rounded-full',
              'bg-primary text-primary-foreground shadow-lg ring-1 ring-black/5',
              'transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              'data-popup-open:scale-105'
            )}
          />
        }
      >
        <Headset className='size-5' />
      </PopoverTrigger>
      <PopoverContent
        side='top'
        align='end'
        sideOffset={12}
        className='w-64 p-3'
      >
        <CustomerServicePanel />
      </PopoverContent>
    </Popover>
  )
}
