import { __ } from '@wordpress/i18n'

import type { GraveGroup } from '@/utils/printBook'

export interface PrintGravesProps {
  groups: GraveGroup[]
}

export default function PrintGraves({ groups }: PrintGravesProps) {
  if (groups.length === 0) return null

  return (
    <section
      className='gp-sheet gp-sheet--mo'
      aria-label={__('Mộ phần', 'laca')}>
      <h1 className='gp-page-title'>{__('Mộ phần', 'laca')}</h1>
      <div className='gp-rule' aria-hidden='true'>
        <i />
      </div>

      <table className='gp-tbl'>
        <thead>
          <tr>
            <th style={{ width: '26mm' }}>{__('Khu · Hàng · Số', 'laca')}</th>
            <th>{__('Họ tên', 'laca')}</th>
            <th style={{ width: '16mm' }}>{__('Mục', 'laca')}</th>
            <th>{__('Ghi chú', 'laca')}</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((grp) => (
            <GraveGroupRows key={grp.area} group={grp} />
          ))}
        </tbody>
      </table>
    </section>
  )
}

function GraveGroupRows({ group }: { group: GraveGroup }) {
  return (
    <>
      <tr className='gp-grp'>
        <td colSpan={4}>{group.area}</td>
      </tr>
      {group.items.map((item) => (
        <tr key={item.personId}>
          <td>{item.locationCode}</td>
          <td>{item.name}</td>
          <td className='gp-ref'>{item.ref}</td>
          <td className='gp-muted'>{item.note}</td>
        </tr>
      ))}
    </>
  )
}
