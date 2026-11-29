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
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { ContourBackground } from '../contour-background'

/**
 * Taoba home hero: animated contour background, slogan and entry buttons.
 */
export function TaobaHero(props: { isAuthenticated: boolean }) {
  const { t } = useTranslation()
  const baseUrl =
    typeof window === 'undefined' ? '' : `${window.location.origin}/v1`

  return (
    <section className='relative h-[min(860px,100svh)] min-h-[560px] overflow-hidden'>
      <ContourBackground className='absolute inset-0' />
      <div
        aria-hidden='true'
        className='pointer-events-none absolute inset-x-0 bottom-0 h-[42%]'
        style={{
          background:
            'linear-gradient(to bottom, transparent, var(--background))',
        }}
      />
      <div className='pointer-events-none absolute inset-x-0 top-[24%] z-10 flex flex-col items-center gap-5 px-5 text-center sm:top-[27%]'>
        <h1 className='m-0 text-[clamp(34px,5.2vw,60px)] leading-tight font-bold tracking-[0.01em]'>
          {t('taobaHome.title')}
        </h1>
        <p className='m-0 -mt-1 text-[clamp(20px,2.2vw,28px)] font-medium'>
          {t('taobaHome.lead')}
        </p>
        <p className='text-muted-foreground m-0 text-[clamp(15px,1.4vw,18px)] leading-relaxed'>
          {t('taobaHome.lineup')}
          <span className='mx-2 opacity-40'>|</span>
          {t('taobaHome.protocols')}
        </p>
        {baseUrl && (
          <div className='border-border bg-background/70 text-muted-foreground pointer-events-auto inline-flex items-center gap-2.5 rounded-lg border px-4 py-2 font-mono text-[13.5px] backdrop-blur'>
            base_url
            <span className='text-primary font-medium'>{baseUrl}</span>
          </div>
        )}
        <div className='pointer-events-auto mt-1 flex flex-wrap justify-center gap-3'>
          {props.isAuthenticated ? (
            <Button
              size='lg'
              className='rounded-full px-6'
              render={<Link to='/dashboard' />}
            >
              {t('taobaHome.console')}
              <ArrowRight className='ml-1 h-4 w-4' />
            </Button>
          ) : (
            <Button
              size='lg'
              className='rounded-full px-6'
              render={<Link to='/sign-up' />}
            >
              {t('taobaHome.signUp')}
              <ArrowRight className='ml-1 h-4 w-4' />
            </Button>
          )}
          <Button
            size='lg'
            variant='outline'
            className='bg-background/70 rounded-full px-6 backdrop-blur'
            render={<a href='#pricing' />}
          >
            {t('taobaHome.seePricing')}
          </Button>
        </div>
      </div>
    </section>
  )
}
