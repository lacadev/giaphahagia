import { __, _n, sprintf } from '@wordpress/i18n'

import type { DeathCalendar } from '@/utils/printBook'

export interface PrintDeathCalendarProps {
  calendar: DeathCalendar
}

export default function PrintDeathCalendar({
  calendar
}: PrintDeathCalendarProps) {
  const totalCount = calendar.months.reduce((s, m) => s + m.items.length, 0)
  if (totalCount === 0) return null

  return (
    <section
      className='gp-sheet gp-sheet--gio'
      aria-label={__('Lịch giỗ trong năm', 'laca')}>
      <h1 className='gp-page-title'>{__('Lịch giỗ trong năm', 'laca')}</h1>
      <div className='gp-rule' aria-hidden='true'>
        <i />
      </div>
      <p className='gp-muted' style={{ textAlign: 'center', fontSize: '10pt' }}>
        {__(
          'Theo âm lịch. Ngày dương lịch đổi mỗi năm, xem chi tiết trên trang gia phả.',
          'laca'
        )}
      </p>

      <div className='gp-months'>
        {calendar.months.map((m) => (
          <section key={m.month} className='gp-month'>
            <h3>
              <span>{m.label}</span>
              <small>
                {m.items.length > 0
                  ? sprintf(
                      /* translators: %d: số ngày giỗ trong tháng */
                      _n('%d ngày giỗ', '%d ngày giỗ', m.items.length, 'laca'),
                      m.items.length
                    )
                  : ''}
              </small>
            </h3>
            {m.items.length > 0 ? (
              <ul>
                {m.items.map((item) => {
                  const dayLabel = `${item.day}${item.day === 30 ? '*' : ''}${
                    item.leap ? '†' : ''
                  }`
                  return (
                    <li key={item.personId}>
                      <b>{dayLabel}</b>
                      <span>
                        {item.name}
                        {item.note && (
                          <span className='gp-muted'>, {item.note}</span>
                        )}
                        {item.leap && (
                          <span className='gp-muted'>
                            {' '}
                            ({__('tháng nhuận', 'laca')})
                          </span>
                        )}
                      </span>
                      <span className='gp-ref'>{item.ref}</span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className='gp-empty'>{__('Không có ngày giỗ', 'laca')}</p>
            )}
          </section>
        ))}
      </div>

      {calendar.hasDay30 && (
        <p className='gp-tree-note'>
          * {__('Năm tháng thiếu (chỉ có 29 ngày) làm giỗ ngày 29.', 'laca')}
        </p>
      )}
      {calendar.hasLeapMonth && (
        <p className='gp-tree-note'>
          † {__('Năm không có tháng nhuận làm giỗ tháng thường.', 'laca')}
        </p>
      )}
    </section>
  )
}
