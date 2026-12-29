import { __ } from '@wordpress/i18n';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';
import { ResponsiveRangeControl } from '../../utils/inspector-panels';
import { BlockPreviewMock, useInserterPreview } from '../../utils/preview';
import { GpLayoutPanels } from '../gp-block-layout';

const COUNT_KEYS = {
	pc: 'count',
	tablet: 'countTablet',
	mobile: 'countMobile',
};

const COLUMN_OPTIONS = [
	{ label: __( '3 cột', 'laca' ), value: '3' },
	{ label: __( '4 cột', 'laca' ), value: '4' },
];

export default function Edit( { attributes, setAttributes } ) {
	const isPreview = useInserterPreview( attributes );
	const blockProps = useBlockProps();

	if ( isPreview ) {
		return (
			<BlockPreviewMock
				kicker={ __( 'Hình ảnh', 'laca' ) }
				title={ __( 'Hình ảnh dòng họ', 'laca' ) }
				columns={ 4 }
			/>
		);
	}

	const {
		title,
		moreText,
		moreUrl,
		count,
		countTablet,
		countMobile,
		columns,
		showMeta,
	} = attributes;

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
					layoutExtra={
						<>
							<ResponsiveRangeControl
								label={ __( 'Số album hiển thị', 'laca' ) }
								help={ __(
									'Mỗi thiết bị hiện số album riêng. Điện thoại 2 cột nên chọn số chẵn cho đều hàng.',
									'laca'
								) }
								min={ 1 }
								max={ 8 }
								step={ 1 }
								valuesByDevice={ {
									pc: count ?? 4,
									tablet: countTablet ?? 3,
									mobile: countMobile ?? 4,
								} }
								onChange={ ( device, value ) =>
									setAttributes( {
										[ COUNT_KEYS[ device ] ]: value,
									} )
								}
							/>
							<SelectControl
								label={ __( 'Số cột trên máy tính', 'laca' ) }
								help={ __(
									'Máy tính bảng luôn 3 cột, điện thoại luôn 2 cột.',
									'laca'
								) }
								value={ String( columns ?? 4 ) }
								options={ COLUMN_OPTIONS }
								onChange={ ( value ) =>
									setAttributes( {
										columns: Number( value ),
									} )
								}
							/>
						</>
					}
				/>
				<PanelBody
					title={ __( 'Nội dung', 'laca' ) }
					initialOpen={ true }
				>
					<TextControl
						label={ __( 'Tiêu đề mục', 'laca' ) }
						value={ title || '' }
						onChange={ ( value ) =>
							setAttributes( { title: value } )
						}
						placeholder={ __( 'Hình ảnh dòng họ', 'laca' ) }
					/>
					<TextControl
						label={ __( 'Nhãn xem thư viện', 'laca' ) }
						value={ moreText || '' }
						onChange={ ( value ) =>
							setAttributes( { moreText: value } )
						}
						placeholder={ __( 'Xem thư viện', 'laca' ) }
					/>
					<TextControl
						label={ __( 'Đường dẫn trang thư viện', 'laca' ) }
						value={ moreUrl || '' }
						onChange={ ( value ) =>
							setAttributes( { moreUrl: value } )
						}
						placeholder="/thu-vien-anh/"
					/>
					<Button
						variant="secondary"
						href="admin.php?page=giapha-gallery"
					>
						{ __( 'Quản lý thư viện ảnh', 'laca' ) }
					</Button>
				</PanelBody>
				<PanelBody
					title={ __( 'Giao diện', 'laca' ) }
					initialOpen={ false }
				>
					<ToggleControl
						label={ __(
							'Hiện phân loại, ngày và số ảnh trên thẻ',
							'laca'
						) }
						checked={ showMeta !== false }
						onChange={ ( value ) =>
							setAttributes( { showMeta: value } )
						}
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				<ServerSideRender
					block="lacadev/gp-gallery-teaser"
					attributes={ attributes }
				/>
			</div>
		</>
	);
}
