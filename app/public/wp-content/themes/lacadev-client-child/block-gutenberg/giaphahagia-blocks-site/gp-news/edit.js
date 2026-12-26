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
				kicker={ __( 'Tin tức', 'laca' ) }
				title={ __( 'Tin tức & hoạt động', 'laca' ) }
				columns={ 3 }
			/>
		);
	}

	const { title, moreText, moreUrl, count } = attributes;

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Nội dung tin tức', 'laca' ) }
					initialOpen={ true }
				>
					<TextControl
						label={ __( 'Tiêu đề mục', 'laca' ) }
						value={ title || '' }
						onChange={ ( value ) =>
							setAttributes( { title: value } )
						}
						placeholder={ __( 'Tin tức & hoạt động', 'laca' ) }
					/>
					<RangeControl
						label={ __( 'Số bài viết hiển thị', 'laca' ) }
						value={ count ?? 3 }
						min={ 1 }
						max={ 6 }
						onChange={ ( value ) =>
							setAttributes( { count: value } )
						}
					/>
					<TextControl
						label={ __( 'Nhãn xem tất cả', 'laca' ) }
						value={ moreText || '' }
						onChange={ ( value ) =>
							setAttributes( { moreText: value } )
						}
						placeholder={ __( 'Tất cả tin', 'laca' ) }
					/>
					<TextControl
						label={ __( 'Đường dẫn xem tất cả', 'laca' ) }
						value={ moreUrl || '' }
						onChange={ ( value ) =>
							setAttributes( { moreUrl: value } )
						}
						placeholder="/tin-tuc/"
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				<ServerSideRender
					block="lacadev/gp-news"
					attributes={ attributes }
				/>
			</div>
		</>
	);
}
