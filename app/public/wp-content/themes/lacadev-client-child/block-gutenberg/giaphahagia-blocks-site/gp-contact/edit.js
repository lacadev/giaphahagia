import { __ } from '@wordpress/i18n';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { PanelBody, TextControl, ToggleControl } from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';
import { BlockPreviewMock, useInserterPreview } from '../../utils/preview';
import { GpLayoutPanels } from '../gp-block-layout';

export default function Edit( { attributes, setAttributes } ) {
	const isPreview = useInserterPreview( attributes );
	const blockProps = useBlockProps();

	if ( isPreview ) {
		return (
			<BlockPreviewMock
				kicker={ __( 'Liên hệ', 'laca' ) }
				title={ __( 'Thông tin ban liên lạc', 'laca' ) }
				columns={ 2 }
			/>
		);
	}

	const { infoTitle, showMap, showForm } = attributes;

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Nội dung liên hệ', 'laca' ) }
					initialOpen={ true }
				>
					<TextControl
						label={ __( 'Tiêu đề thẻ thông tin', 'laca' ) }
						value={ infoTitle || '' }
						onChange={ ( value ) =>
							setAttributes( { infoTitle: value } )
						}
						placeholder={ __( 'Thông tin ban liên lạc', 'laca' ) }
					/>
					<ToggleControl
						label={ __( 'Hiện bản đồ nhà thờ họ', 'laca' ) }
						checked={ showMap !== false }
						onChange={ ( value ) =>
							setAttributes( { showMap: value } )
						}
					/>
					<ToggleControl
						label={ __( 'Hiện biểu mẫu gửi lời nhắn', 'laca' ) }
						checked={ showForm !== false }
						onChange={ ( value ) =>
							setAttributes( { showForm: value } )
						}
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				<ServerSideRender
					block="lacadev/gp-contact"
					attributes={ attributes }
				/>
			</div>
		</>
	);
}
