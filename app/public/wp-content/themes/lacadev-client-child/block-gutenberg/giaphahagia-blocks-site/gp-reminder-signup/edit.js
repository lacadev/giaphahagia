import { __ } from '@wordpress/i18n';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	PanelBody,
	TextControl,
	TextareaControl,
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
				kicker={ __( 'Nhắc lịch giỗ', 'laca' ) }
				title={ __( 'Nhận thông báo nhắc ngày giỗ chạp', 'laca' ) }
				columns={ 1 }
			/>
		);
	}

	const { title, desc, showCalendarLinks } = attributes;

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Nội dung nhắc giỗ', 'laca' ) }
					initialOpen={ true }
				>
					<TextControl
						label={ __( 'Tiêu đề', 'laca' ) }
						value={ title || '' }
						onChange={ ( value ) =>
							setAttributes( { title: value } )
						}
						placeholder={ __(
							'Nhận thông báo nhắc ngày giỗ chạp',
							'laca'
						) }
					/>
					<TextareaControl
						label={ __( 'Mô tả ngắn', 'laca' ) }
						rows={ 3 }
						value={ desc || '' }
						onChange={ ( value ) =>
							setAttributes( { desc: value } )
						}
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Giao diện', 'laca' ) }
					initialOpen={ false }
				>
					<ToggleControl
						label={ __(
							'Hiện nút theo dõi lịch trên điện thoại & Google Lịch',
							'laca'
						) }
						checked={ showCalendarLinks !== false }
						onChange={ ( value ) =>
							setAttributes( { showCalendarLinks: value } )
						}
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				<ServerSideRender
					block="lacadev/gp-reminder-signup"
					attributes={ attributes }
				/>
			</div>
		</>
	);
}
