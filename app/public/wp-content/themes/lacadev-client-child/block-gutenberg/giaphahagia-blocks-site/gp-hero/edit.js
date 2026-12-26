import { __ } from '@wordpress/i18n';
import {
	InnerBlocks,
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import { PanelBody, TextControl } from '@wordpress/components';
import { BlockPreviewMock, useInserterPreview } from '../../utils/preview';
import { GpLayoutPanels, getGpMaxWidthStyle } from '../gp-block-layout';

const ALLOWED_BLOCKS = [ 'lacadev/gp-upcoming' ];
const TEMPLATE = [ [ 'lacadev/gp-upcoming', {} ] ];

export default function Edit( { attributes, setAttributes } ) {
	const isPreview = useInserterPreview( attributes );
	const blockProps = useBlockProps( {
		className: 'container-fluid gp-home-hero gp-home-hero--split',
	} );

	if ( isPreview ) {
		return (
			<BlockPreviewMock
				kicker={ __( 'Uống nước nhớ nguồn', 'laca' ) }
				title={ __( 'Hero Gia phả (chia đôi)', 'laca' ) }
				columns={ 2 }
			/>
		);
	}

	const {
		eyebrow,
		title,
		lead,
		primaryText,
		primaryUrl,
		secondaryText,
		secondaryUrl,
	} = attributes;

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
						label={ __( 'Đường dẫn nút chính', 'laca' ) }
						value={ primaryUrl || '' }
						onChange={ ( value ) =>
							setAttributes( { primaryUrl: value } )
						}
						placeholder="/gia-pha/"
					/>
					<TextControl
						label={ __( 'Đường dẫn nút phụ', 'laca' ) }
						value={ secondaryUrl || '' }
						onChange={ ( value ) =>
							setAttributes( { secondaryUrl: value } )
						}
						placeholder="/gioi-thieu/"
					/>
				</PanelBody>
			</InspectorControls>

			<section { ...blockProps }>
				<div
					className="gp-block__maxwidth"
					style={ getGpMaxWidthStyle( attributes ) }
				>
					<div className="gp-home-hero__grid">
						<div className="gp-home-hero__intro">
							<RichText
								tagName="p"
								className="gp-eyebrow"
								value={ eyebrow }
								onChange={ ( value ) =>
									setAttributes( { eyebrow: value } )
								}
								placeholder={ __(
									'Uống nước nhớ nguồn',
									'laca'
								) }
								allowedFormats={ [] }
							/>
							<RichText
								tagName="h1"
								className="gp-home-hero__title"
								value={ title }
								onChange={ ( value ) =>
									setAttributes( { title: value } )
								}
								placeholder={ __( 'Gia phả họ Hà', 'laca' ) }
								allowedFormats={ [] }
							/>
							<RichText
								tagName="p"
								className="gp-home-hero__lead"
								value={ lead }
								onChange={ ( value ) =>
									setAttributes( { lead: value } )
								}
								placeholder={ __(
									'Nhập mô tả ngắn giới thiệu dòng họ…',
									'laca'
								) }
							/>
							<div className="gp-home-hero__actions">
								<span className="btn-pill btn-pill--primary">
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
										value={ primaryText }
										onChange={ ( value ) =>
											setAttributes( {
												primaryText: value,
											} )
										}
										placeholder={ __(
											'Xem cây gia phả',
											'laca'
										) }
										allowedFormats={ [] }
									/>
								</span>
								<span className="btn-pill btn-pill--outline">
									<RichText
										tagName="span"
										value={ secondaryText }
										onChange={ ( value ) =>
											setAttributes( {
												secondaryText: value,
											} )
										}
										placeholder={ __(
											'Lịch sử dòng họ',
											'laca'
										) }
										allowedFormats={ [] }
									/>
								</span>
							</div>
						</div>

						<div className="gp-home-hero__altar">
							<InnerBlocks
								allowedBlocks={ ALLOWED_BLOCKS }
								template={ TEMPLATE }
								templateLock="all"
							/>
						</div>
					</div>
				</div>
			</section>
		</>
	);
}
