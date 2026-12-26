import { __ } from '@wordpress/i18n';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { PanelBody, RangeControl, TextControl } from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';
import { BlockPreviewMock, useInserterPreview } from '../../utils/preview';
import { GpLayoutPanels } from '../gp-block-layout';

export default function Edit( { attributes, setAttributes } ) {
	const isPreview = useInserterPreview( attributes );
	const blockProps = useBlockProps();

	if ( isPreview ) {
		return (
			<BlockPreviewMock
				kicker={ __( 'Âm lịch', 'laca' ) }
				title={ __( 'Giỗ chạp sắp tới', 'laca' ) }
				columns={ 1 }
			/>
		);
	}

	const { count, heading, moreText, moreUrl } = attributes;

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Nội dung lịch giỗ', 'laca' ) }
					initialOpen={ true }
				>
					<RangeControl
						label={ __( 'Số mốc hiển thị', 'laca' ) }
						value={ count ?? 3 }
						min={ 1 }
						max={ 10 }
						onChange={ ( value ) =>
							setAttributes( { count: value } )
						}
					/>
					<TextControl
						label={ __( 'Tiêu đề khung', 'laca' ) }
						value={ heading || '' }
						onChange={ ( value ) =>
							setAttributes( { heading: value } )
						}
						placeholder={ __( 'Giỗ chạp sắp tới', 'laca' ) }
					/>
					<TextControl
						label={ __( 'Nhãn liên kết xem thêm', 'laca' ) }
						value={ moreText || '' }
						onChange={ ( value ) =>
							setAttributes( { moreText: value } )
						}
						placeholder={ __( 'Cả năm', 'laca' ) }
					/>
					<TextControl
						label={ __( 'Đường dẫn xem cả năm', 'laca' ) }
						value={ moreUrl || '' }
						onChange={ ( value ) =>
							setAttributes( { moreUrl: value } )
						}
						placeholder="/lich-gio-chap/"
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				<ServerSideRender
					block="lacadev/gp-upcoming"
					attributes={ attributes }
				/>
			</div>
		</>
	);
}
