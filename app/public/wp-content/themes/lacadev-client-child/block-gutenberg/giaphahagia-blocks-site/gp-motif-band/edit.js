import { __ } from '@wordpress/i18n';
import { useBlockProps } from '@wordpress/block-editor';
import ServerSideRender from '@wordpress/server-side-render';
import { BlockPreviewMock, useInserterPreview } from '../../utils/preview';

export default function Edit( { attributes } ) {
	const isPreview = useInserterPreview( attributes );
	const blockProps = useBlockProps();

	if ( isPreview ) {
		return (
			<BlockPreviewMock
				kicker={ __( 'Hoa văn', 'laca' ) }
				title={ __( 'Dải hoa văn chia khu', 'laca' ) }
				columns={ 1 }
			/>
		);
	}

	return (
		<div { ...blockProps }>
			<ServerSideRender
				block="lacadev/gp-motif-band"
				attributes={ attributes }
			/>
		</div>
	);
}
