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
				title={ __( 'Thư viện hình ảnh dòng họ', 'laca' ) }
				columns={ 4 }
			/>
		);
	}

	const { title, perPage, showFilters, showUpload } = attributes;

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Nội dung thư viện', 'laca' ) }
					initialOpen={ true }
				>
					<TextControl
						label={ __( 'Tiêu đề khối', 'laca' ) }
						value={ title || '' }
						onChange={ ( value ) =>
							setAttributes( { title: value } )
						}
						placeholder={ __(
							'Thư viện hình ảnh dòng họ',
							'laca'
						) }
					/>
					<RangeControl
						label={ __( 'Số ảnh mỗi trang', 'laca' ) }
						value={ perPage ?? 24 }
						min={ 6 }
						max={ 48 }
						step={ 6 }
						onChange={ ( value ) =>
							setAttributes( { perPage: value } )
						}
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
							'Hiện bộ lọc phân loại & thời gian',
							'laca'
						) }
						checked={ showFilters !== false }
						onChange={ ( value ) =>
							setAttributes( { showFilters: value } )
						}
					/>
					<ToggleControl
						label={ __(
							'Hiện nút tải ảnh lên (chờ duyệt)',
							'laca'
						) }
						checked={ showUpload !== false }
						onChange={ ( value ) =>
							setAttributes( { showUpload: value } )
						}
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				<ServerSideRender
					block="lacadev/gp-gallery"
					attributes={ attributes }
				/>
			</div>
		</>
	);
}
