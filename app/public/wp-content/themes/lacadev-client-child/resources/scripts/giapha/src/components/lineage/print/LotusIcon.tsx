import { __ } from '@wordpress/i18n'

export default function LotusIcon() {
  return (
    <svg
      className='gp-lotus'
      viewBox='0 0 24 24'
      aria-label={__('Đã mất', 'laca')}
      role='img'>
      <path
        fill='currentColor'
        d='M12 3c1.8 2 2.8 4.3 2.8 6.6 0 2.6-1.2 4.7-2.8 6.1-1.6-1.4-2.8-3.5-2.8-6.1C9.2 7.3 10.2 5 12 3Zm-7.5 6.2c2.4.2 4.3 1.3 5.3 3 .9 1.5 1 3.3.4 5-2-.2-3.8-1.2-4.8-2.8-1-1.6-1.2-3.4-.9-5.2Zm15 0c.3 1.8.1 3.6-.9 5.2-1 1.6-2.8 2.6-4.8 2.8-.6-1.7-.5-3.5.4-5 1-1.7 2.9-2.8 5.3-3ZM3 18.5h18c-1.6 1.6-5.2 2.5-9 2.5s-7.4-.9-9-2.5Z'
      />
    </svg>
  )
}
