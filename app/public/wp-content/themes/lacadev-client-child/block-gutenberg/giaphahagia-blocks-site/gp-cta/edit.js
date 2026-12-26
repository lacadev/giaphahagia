import { __ } from '@wordpress/i18n';
import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import { PanelBody, TextControl, ToggleControl } from '@wordpress/components';
import { BlockPreviewMock, useInserterPreview } from '../../utils/preview';
import { GpLayoutPanels, getGpMaxWidthStyle } from '../gp-block-layout';

export default function Edit( { attributes, setAttributes } ) {
	const isPreview = useInserterPreview( attributes );
	const blockProps = useBlockProps( {
		className: 'container-fluid gp-home-cta',
	} );

	if ( isPreview ) {
		return (
			<BlockPreviewMock
				kicker={ __( 'Kêu gọi', 'laca' ) }
				title={ __( 'Tra cứu cây gia phả trực tuyến', 'laca' ) }
				columns={ 1 }
			/>
		);
	}

	const { title, desc, buttonText, buttonUrl, showDrum } = attributes;
	const boxClass = showDrum
		? 'gp-home-cta__box gp-home-cta__box--has-drum'
		: 'gp-home-cta__box';

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Liên kết nút bấm', 'laca' ) }
					initialOpen={ true }
				>
					<TextControl
						label={ __( 'Đường dẫn nút mở cây gia phả', 'laca' ) }
						value={ buttonUrl || '' }
						onChange={ ( value ) =>
							setAttributes( { buttonUrl: value } )
						}
						placeholder="/gia-pha/"
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Giao diện', 'laca' ) }
					initialOpen={ false }
				>
					<ToggleControl
						label={ __( 'Hiện hoa văn trống đồng nền', 'laca' ) }
						checked={ showDrum !== false }
						onChange={ ( value ) =>
							setAttributes( { showDrum: value } )
						}
					/>
				</PanelBody>
			</InspectorControls>

			<section { ...blockProps }>
				<div
					className="gp-block__maxwidth"
					style={ getGpMaxWidthStyle( attributes ) }
				>
					<div className={ boxClass }>
						<div className="gp-home-cta__inner">
							<RichText
								tagName="h2"
								className="gp-home-cta__title"
								value={ title }
								onChange={ ( value ) =>
									setAttributes( { title: value } )
								}
								placeholder={ __(
									'Tra cứu cây gia phả trực tuyến',
									'laca'
								) }
								allowedFormats={ [] }
							/>
							<RichText
								tagName="p"
								className="gp-home-cta__desc"
								value={ desc }
								onChange={ ( value ) =>
									setAttributes( { desc: value } )
								}
								placeholder={ __( 'Nhập mô tả ngắn…', 'laca' ) }
								allowedFormats={ [
									'core/bold',
									'core/italic',
								] }
							/>
							<div className="gp-home-cta__actions">
								<span className="btn-pill btn-pill--white">
									<svg
										width="18"
										height="18"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										strokeWidth="2"
										strokeLinecap="round"
										strokeLinejoin="round"
										aria-hidden="true"
									>
										<rect
											x="16"
											y="16"
											width="6"
											height="6"
											rx="1"
										/>
										<rect
											x="2"
											y="16"
											width="6"
											height="6"
											rx="1"
										/>
										<rect
											x="9"
											y="2"
											width="6"
											height="6"
											rx="1"
										/>
										<path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3" />
										<path d="M12 12V8" />
									</svg>
									<RichText
										tagName="span"
										value={ buttonText }
										onChange={ ( value ) =>
											setAttributes( {
												buttonText: value,
											} )
										}
										placeholder={ __(
											'Mở cây gia phả',
											'laca'
										) }
										allowedFormats={ [] }
										withoutInteractiveFormatting
									/>
								</span>
							</div>
						</div>
					</div>
				</div>
			</section>
		</>
	);
}
