import { __ } from '@wordpress/i18n';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { PanelBody, ToggleControl } from '@wordpress/components';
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
				title={ __( 'Lịch giỗ chạp cả năm', 'laca' ) }
				columns={ 1 }
			/>
		);
	}

	const { showUndated } = attributes;

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Hiển thị lịch giỗ', 'laca' ) }
					initialOpen={ true }
				>
					<ToggleControl
						label={ __(
							'Hiện danh sách thành viên chưa rõ ngày mất',
							'laca'
						) }
						checked={ showUndated !== false }
						onChange={ ( value ) =>
							setAttributes( { showUndated: value } )
						}
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				<ServerSideRender
					block="lacadev/gp-anniversary-calendar"
					attributes={ attributes }
				/>
			</div>
		</>
	);
}
