import { __ } from '@wordpress/i18n';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { PanelBody, TextControl, ToggleControl } from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';
import { BlockPreviewMock, useInserterPreview } from '../../utils/preview';
import { GpLayoutPanels } from '../gp-block-layout';

const DEFAULT_ITEMS = [
	{
		key: 'members',
		label: __( 'Thành viên được ghi chép', 'laca' ),
		show: true,
	},
	{
		key: 'generations',
		label: __( 'Thế hệ truyền nối', 'laca' ),
		show: true,
	},
	{
		key: 'families',
		label: __( 'Gia đình trong phả hệ', 'laca' ),
		show: true,
	},
];

const ITEM_NAMES = {
	members: __( 'Số thành viên', 'laca' ),
	generations: __( 'Số thế hệ', 'laca' ),
	families: __( 'Số gia đình', 'laca' ),
};

export default function Edit( { attributes, setAttributes } ) {
	const isPreview = useInserterPreview( attributes );
	const blockProps = useBlockProps();

	if ( isPreview ) {
		return (
			<BlockPreviewMock
				kicker={ __( 'Thống kê', 'laca' ) }
				title={ __( 'Số liệu dòng họ', 'laca' ) }
				columns={ 3 }
			/>
		);
	}

	const items =
		Array.isArray( attributes.items ) && attributes.items.length > 0
			? attributes.items
			: DEFAULT_ITEMS;

	const updateItem = ( index, patch ) => {
		const next = items.map( ( item, idx ) =>
			idx === index ? { ...item, ...patch } : item
		);
		setAttributes( { items: next } );
	};

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Danh sách chỉ số', 'laca' ) }
					initialOpen={ true }
				>
					<p className="components-base-control__help">
						{ __(
							'Con số được tính tự động từ dữ liệu gia phả; chỉ tuỳ chỉnh nhãn và bật/tắt từng ô.',
							'laca'
						) }
					</p>
					{ items.map( ( item, index ) => (
						<div
							key={ item.key || index }
							style={ {
								paddingTop: index > 0 ? '12px' : 0,
								marginTop: index > 0 ? '12px' : 0,
								borderTop:
									index > 0 ? '1px solid #e2ddd3' : 'none',
							} }
						>
							<ToggleControl
								label={
									ITEM_NAMES[ item.key ] || item.label || ''
								}
								checked={ item.show !== false }
								onChange={ ( value ) =>
									updateItem( index, { show: value } )
								}
							/>
							{ item.show !== false && (
								<TextControl
									label={ __( 'Nhãn hiển thị', 'laca' ) }
									value={ item.label || '' }
									onChange={ ( value ) =>
										updateItem( index, { label: value } )
									}
									placeholder={
										DEFAULT_ITEMS[ index ]?.label || ''
									}
								/>
							) }
						</div>
					) ) }
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				<ServerSideRender
					block="lacadev/gp-stats"
					attributes={ attributes }
				/>
			</div>
		</>
	);
}
