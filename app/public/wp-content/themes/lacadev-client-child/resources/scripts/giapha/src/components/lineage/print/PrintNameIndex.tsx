import { __ } from '@wordpress/i18n'

import type { NameIndexGroup } from '@/utils/printBook'

export interface PrintNameIndexProps {
  groups: NameIndexGroup[]
}

export default function PrintNameIndex({ groups }: PrintNameIndexProps) {
  if (groups.length === 0) return null

  return (
    <section
      className='gp-sheet gp-sheet--idx'
      aria-label={__('Chỉ mục tên', 'laca')}>
      <h1 className='gp-page-title'>{__('Chỉ mục tên', 'laca')}</h1>
      <div className='gp-rule' aria-hidden='true'>
        <i />
      </div>
      <p className='gp-muted' style={{ textAlign: 'center', fontSize: '10pt' }}>
        {__(
          'Xếp theo tên gọi (chữ cuối của họ tên). Tra theo số mục trong phần phả ký.',
          'laca'
        )}
      </p>

      <div className='gp-index'>
        {groups.map((grp) => (
          <div key={grp.letter}>
            <h3>{grp.letter}</h3>
            {grp.items.map((item) => (
              <div key={item.personId} className='gp-index-row'>
                <span>
                  <b>{item.givenName}</b> · {item.fullName}
                  {item.spouseHint && (
                    <span className='gp-muted'> ({item.spouseHint})</span>
                  )}
                </span>
                <span className='gp-dots' aria-hidden='true' />
                <span className='gp-ref'>{item.ref}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
