/**
 * Kiểu chữ dùng chung cho block: cỡ chữ PC/Tablet/Mobile + thẻ tiêu đề.
 * Cặp với app/helpers/block-typography.php và mixin customFontSize
 * (resources/styles/theme/abstracts/_typography.scss).
 *
 * fields: [{ name: 'stats-number', attr: 'numberFontSize', label, max }]
 *   - name: tên biến CSS --fs-{name}-{pc|tablet|mobile}, có tiền tố block.
 *   - attr: attribute PC; Tablet/Mobile = attr + 'Tablet' / 'Mobile' (number, default 0).
 */
import { __ } from '@wordpress/i18n';
import { SelectControl } from '@wordpress/components';
import { ResponsiveRangeControl } from './inspector-panels';

export const DEVICE_SUFFIX = { pc: '', tablet: 'Tablet', mobile: 'Mobile' };

// Style object chỉ chứa tier đã đặt (> 0) — giống laca_block_font_size_vars().
export function getFontSizeVars( attributes, fields ) {
	const style = {};
	fields.forEach( ( { name, attr } ) => {
		Object.entries( DEVICE_SUFFIX ).forEach( ( [ device, suffix ] ) => {
			const size = Number( attributes[ attr + suffix ] ) || 0;
			if ( size > 0 ) {
				style[ `--fs-${ name }-${ device }` ] = `${ Math.min(
					200,
					size
				) }px`;
			}
		} );
	} );
	return style;
}

export function FontSizeControls( { attributes, setAttributes, fields } ) {
	return (
		<>
			<p style={ { fontSize: 12, color: '#666' } }>
				{ __(
					'Cỡ chữ (px). Để 0 = cỡ mặc định. Tablet/Mobile để 0 sẽ dùng cỡ của màn hình lớn hơn.',
					'laca'
				) }
			</p>
			{ fields.map( ( { attr, label, max = 120 } ) => (
				<ResponsiveRangeControl
					key={ attr }
					label={ label }
					min={ 0 }
					max={ max }
					valuesByDevice={ {
						pc: attributes[ attr ] || 0,
						tablet: attributes[ attr + 'Tablet' ] || 0,
						mobile: attributes[ attr + 'Mobile' ] || 0,
					} }
					onChange={ ( device, v ) =>
						setAttributes( {
							[ attr + DEVICE_SUFFIX[ device ] ]:
								Number( v ) || 0,
						} )
					}
				/>
			) ) }
		</>
	);
}

export function getHeadingTagOptions( allowH1 = false ) {
	const options = [
		{ label: 'H2', value: 'h2' },
		{ label: 'H3', value: 'h3' },
		{ label: 'H4', value: 'h4' },
		{ label: 'H5', value: 'h5' },
		{ label: 'H6', value: 'h6' },
		{ label: __( 'Đoạn văn (p)', 'laca' ), value: 'p' },
		{ label: __( 'Khối thường (div)', 'laca' ), value: 'div' },
	];
	return allowH1 ? [ { label: 'H1', value: 'h1' }, ...options ] : options;
}

export function HeadingTagControl( {
	label,
	value,
	onChange,
	allowH1 = false,
} ) {
	return (
		<SelectControl
			label={ label }
			help={ __(
				'Chọn đúng thứ bậc tiêu đề của trang (chuẩn SEO): mỗi trang chỉ 1 H1, rồi H2 → H3… Không đổi giao diện.',
				'laca'
			) }
			value={ value }
			options={ getHeadingTagOptions( allowH1 ) }
			onChange={ onChange }
		/>
	);
}
