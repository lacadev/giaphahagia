import { __ } from '@wordpress/i18n';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	RangeControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';
import { BlockPreviewMock, useInserterPreview } from '../../utils/preview';
import { GpLayoutPanels } from '../gp-block-layout';

export default function Edit( { attributes, setAttributes } ) {
	const isPreview = useInserterPreview( attributes );
	const blockProps = useBlockProps();

	if ( isPreview ) {
		return (
			<BlockPreviewMock
				kicker={ __( 'Hình ảnh', 'laca' ) }
				title={ __( 'Hình ảnh dòng họ', 'laca' ) }
				columns={ 3 }
			/>
		);
	}

	const { title, moreText, moreUrl, count, showMeta } = attributes;

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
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
					<RangeControl
						label={ __( 'Số album hiển thị', 'laca' ) }
						value={ count ?? 3 }
						min={ 2 }
						max={ 6 }
						onChange={ ( value ) =>
							setAttributes( { count: value } )
						}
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
