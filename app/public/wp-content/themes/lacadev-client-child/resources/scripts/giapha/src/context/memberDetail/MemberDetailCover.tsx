'use client'

import { __, sprintf } from '@wordpress/i18n'
import { m } from 'framer-motion'
import Image from 'next/image'
import { useRef, useState } from 'react'

import DefaultAvatar from '@/components/DefaultAvatar'
import { FemaleIcon, MaleIcon } from '@/components/GenderIcons'
import PhotoLightbox from '@/components/media/PhotoLightbox'
import { useAvatarUrl } from '@/context/AvatarUrlContext'
import { itemVariants } from '@/context/memberDetail/memberDetailShared'
import { Person } from '@/types'

export default function MemberDetailCover({ person }: { person: Person }) {
  const avatarUrl = useAvatarUrl()
  const resolvedAvatarUrl = avatarUrl(person.avatar_url)
  const avatarBtnRef = useRef<HTMLButtonElement | null>(null)
  const [lightboxOpen, setLightboxOpen] = useState(false)

  const frameClass = `flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-raised text-sm font-medium sm:h-32 sm:w-32 sm:border-[6px] ${
    person.gender === 'male'
      ? 'bg-info text-canvas'
      : person.gender === 'female'
      ? 'bg-highlight text-canvas'
      : 'bg-ink/5 text-ink-muted'
  }`

  return (
    <div className='relative h-28 shrink-0 bg-ink/5 sm:h-36'>
      <m.div
        variants={itemVariants}
        className='absolute -bottom-12 left-6 z-10 sm:-bottom-16 sm:left-8'>
        {resolvedAvatarUrl ? (
          <button
            ref={avatarBtnRef}
            type='button'
            onClick={() => setLightboxOpen(true)}
            data-testid='member-avatar-zoom-btn'
            aria-label={sprintf(
              /* translators: %s: họ tên thành viên */
              __('Xem ảnh lớn của %s', 'laca'),
              person.full_name
            )}
            className={`${frameClass} gp-focus cursor-zoom-in p-0`}>
            <Image
              unoptimized
              src={resolvedAvatarUrl}
              alt={person.full_name}
              width={128}
              height={128}
              className='gp-av-img h-full w-full object-cover'
            />
          </button>
        ) : (
          <div className={frameClass}>
            <DefaultAvatar gender={person.gender} size={128} />
          </div>
        )}
        {/* Gender Indicator Icon */}
        <div
          className={`pointer-events-none absolute right-1 bottom-1 flex size-6 items-center justify-center rounded-full ring-2 ring-raised sm:right-2 sm:bottom-2 sm:size-8 sm:ring-4 ${
            person.gender === 'male'
              ? 'bg-info-soft text-info'
              : person.gender === 'female'
              ? 'bg-highlight-soft text-highlight'
              : 'bg-ink/5 text-ink-muted'
          }`}>
          {person.gender === 'male' ? (
            <MaleIcon className='size-4 sm:size-5' />
          ) : person.gender === 'female' ? (
            <FemaleIcon className='size-4 sm:size-5' />
          ) : null}
        </div>
      </m.div>

      {lightboxOpen && resolvedAvatarUrl && (
        <PhotoLightbox
          photos={[
            {
              id: person.id,
              url: resolvedAvatarUrl,
              alt: person.full_name
            }
          ]}
          title={person.full_name}
          onClose={() => {
            setLightboxOpen(false)
            requestAnimationFrame(() => avatarBtnRef.current?.focus())
          }}
        />
      )}
    </div>
  )
}
