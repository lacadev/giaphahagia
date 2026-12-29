'use client'

import { __ } from '@wordpress/i18n'
import Image from 'next/image'

import LotusMark from '@/components/motifs/LotusMark'
import { useAvatarUrl } from '@/context/AvatarUrlContext'
import type { Person } from '@/types'
import { getPersonInitial, isPersonDeceased } from '@/utils/memberTableFormat'

interface PersonAvatarCircleProps {
  person: Person
  size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg'
  showLotus?: boolean
  className?: string
}

const SIZE_CLASSES: Record<
  NonNullable<PersonAvatarCircleProps['size']>,
  { box: string; imgPx: number; lotus: number }
> = {
  '2xs': { box: 'size-6 text-[11px]', imgPx: 24, lotus: 9 },
  xs: { box: 'size-8 text-xs', imgPx: 32, lotus: 10 },
  sm: { box: 'size-9 text-[13px]', imgPx: 36, lotus: 11 },
  md: { box: 'size-12 text-[17px]', imgPx: 48, lotus: 12 },
  lg: { box: 'size-[88px] text-[32px]', imgPx: 88, lotus: 14 }
}

/**
 * Avatar tròn dùng chung trong app GP-06: ảnh thật (nếu có) hoặc chữ cái đầu trên nền nam (#2f4f6f) / nữ (#8a3557),
 * kèm tuỳ chọn hoa sen nhỏ góc dưới cho người đã mất.
 */
export default function PersonAvatarCircle({
  person,
  size = 'sm',
  showLotus = false,
  className = ''
}: PersonAvatarCircleProps) {
  const avatarUrl = useAvatarUrl()
  const resolvedUrl = avatarUrl(person.avatar_url)
  const dead = isPersonDeceased(person)
  const spec = SIZE_CLASSES[size]
  const genderClass =
    person.gender === 'male'
      ? 'gp-av--male'
      : person.gender === 'female'
      ? 'gp-av--female'
      : 'gp-av--other'

  const deceasedLabel = __('Đã mất', 'laca')

  return (
    <span
      className={`gp-av ${genderClass} ${dead ? 'gp-av--dead' : ''} ${
        spec.box
      } ${className}`}>
      <span className='gp-av-clip'>
        {resolvedUrl ? (
          <Image
            unoptimized
            src={resolvedUrl}
            alt=''
            aria-hidden='true'
            width={spec.imgPx}
            height={spec.imgPx}
            className='gp-av-img size-full rounded-full object-cover'
          />
        ) : (
          <span className='gp-av-face select-none' aria-hidden='true'>
            {getPersonInitial(person.full_name)}
          </span>
        )}
      </span>
      {showLotus && dead && (
        <span
          className='gp-av-lotus'
          role='img'
          aria-label={deceasedLabel}
          title={deceasedLabel}
          data-lotus-deceased='true'>
          <LotusMark size={spec.lotus} stroke={1.8} />
        </span>
      )}
    </span>
  )
}
