import { __, sprintf } from '@wordpress/i18n'

export interface PrintPrefaceProps {
  introduction: string
  surname: string | null
  compileYearLabel: string
}

export default function PrintPreface({
  introduction,
  surname,
  compileYearLabel
}: PrintPrefaceProps) {
  const paragraphs = introduction
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)

  if (paragraphs.length === 0) return null

  const signLine = surname
    ? sprintf(
        /* translators: %s: họ dòng họ */
        __('Ban biên soạn gia phả họ %s', 'laca'),
        surname
      )
    : __('Ban biên soạn gia phả', 'laca')

  return (
    <section
      className='gp-sheet gp-sheet--intro'
      aria-label={__('Lời nói đầu', 'laca')}>
      <h1 className='gp-page-title'>{__('Lời nói đầu', 'laca')}</h1>
      <div className='gp-rule' aria-hidden='true'>
        <i />
      </div>
      <div className='gp-prose gp-prose--dropcap'>
        {paragraphs.map((para, i) => (
          <p key={i} className='whitespace-pre-line'>
            {para}
          </p>
        ))}
      </div>

      <div className='gp-howto'>
        <h2>{__('Cách đọc số mục', 'laca')}</h2>
        <p style={{ marginBottom: 0 }}>
          {__(
            'Mỗi người trong sách có một số mục dạng chữ số La Mã và số thứ tự, ví dụ XII.3 là người thứ ba của đời thứ XII. Trong mục của cha mẹ, tên mỗi người con có kèm số mục để tiện lật tới mục riêng của người đó.',
            'laca'
          )}
        </p>
      </div>

      <p className='gp-sign'>
        {signLine}
        <br />
        {sprintf(
          /* translators: %s: năm biên soạn (vd Bính Ngọ · 2026) */
          __('Năm %s', 'laca'),
          compileYearLabel
        )}
      </p>
    </section>
  )
}
