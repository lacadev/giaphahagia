import { __ } from '@wordpress/i18n';
import { PanelBody } from '@wordpress/components';
import {
	ResponsiveRangeControl,
	ResponsiveSelectControl,
} from '../utils/inspector-panels';

const MAX_WIDTH_KEYS = {
	pc: 'maxWidth',
	tablet: 'maxWidthTablet',
	mobile: 'maxWidthMobile',
};

const CONTENT_ALIGN_KEYS = {
	pc: 'contentAlign',
	tablet: 'contentAlignTablet',
	mobile: 'contentAlignMobile',
};

const ALIGN_OPTIONS = [
	{ label: __( 'Trái', 'laca' ), value: 'left' },
	{ label: __( 'Giữa', 'laca' ), value: 'center' },
	{ label: __( 'Phải', 'laca' ), value: 'right' },
];

function alignMarginCss( align ) {
	if ( align === 'left' ) {
		return '0 auto 0 0';
	}
	if ( align === 'right' ) {
		return '0 0 0 auto';
	}
	return '0 auto';
}

export function getGpMaxWidthStyle( attributes = {} ) {
	const mwPc = attributes.maxWidth ?? 100;
	const mwTablet = attributes.maxWidthTablet ?? 100;
	const mwMobile = attributes.maxWidthMobile ?? 100;
	return {
		'--mw-pc': `${ mwPc }%`,
		'--mw-tablet': `${ mwTablet }%`,
		'--mw-mobile': `${ mwMobile }%`,
		'--align-margin-pc': alignMarginCss(
			attributes.contentAlign || 'center'
		),
		'--align-margin-tablet': alignMarginCss(
			attributes.contentAlignTablet || 'center'
		),
		'--align-margin-mobile': alignMarginCss(
			attributes.contentAlignMobile || 'center'
		),
	};
}

/**
 * Hai panel cố định đầu Inspector theo quy ước GP-07:
 * 1. "Bố cục" (maxWidth 3 tier, mặc định 100/100/100)
 * 2. "Căn lề" (Vị trí khung 3 tier, mặc định center)
 *
 * @param {Object}      props               Props.
 * @param {Object}      props.attributes    Block attributes.
 * @param {Function}    props.setAttributes Block setAttributes.
 * @param {JSX.Element} [props.layoutExtra] Control bổ sung trong panel "Bố cục".
 * @return {JSX.Element} Hai PanelBody chuẩn.
 */
export function GpLayoutPanels( { attributes, setAttributes, layoutExtra } ) {
	return (
		<>
			<PanelBody title={ __( 'Bố cục', 'laca' ) } initialOpen={ false }>
				<ResponsiveRangeControl
					label={ __( 'Độ rộng tối đa (%)', 'laca' ) }
					help={ __(
						'Mặc định 100% để các khu trang chủ rộng hết khung nội dung.',
						'laca'
					) }
					min={ 30 }
					max={ 100 }
					step={ 5 }
					valuesByDevice={ {
						pc: attributes.maxWidth ?? 100,
						tablet: attributes.maxWidthTablet ?? 100,
						mobile: attributes.maxWidthMobile ?? 100,
					} }
					onChange={ ( device, value ) =>
						setAttributes( { [ MAX_WIDTH_KEYS[ device ] ]: value } )
					}
				/>
				{ layoutExtra }
			</PanelBody>

			<PanelBody title={ __( 'Căn lề', 'laca' ) } initialOpen={ false }>
				<ResponsiveSelectControl
					label={ __( 'Vị trí khung', 'laca' ) }
					options={ ALIGN_OPTIONS }
					valuesByDevice={ {
						pc: attributes.contentAlign || 'center',
						tablet: attributes.contentAlignTablet || 'center',
						mobile: attributes.contentAlignMobile || 'center',
					} }
					onChange={ ( device, value ) =>
						setAttributes( {
							[ CONTENT_ALIGN_KEYS[ device ] ]: value,
						} )
					}
				/>
			</PanelBody>
		</>
	);
}
