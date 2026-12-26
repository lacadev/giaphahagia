import { __ } from '@wordpress/i18n';
import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import { PanelBody, TextControl } from '@wordpress/components';
import { BlockPreviewMock, useInserterPreview } from '../../utils/preview';
import { GpLayoutPanels, getGpMaxWidthStyle } from '../gp-block-layout';

export default function Edit( { attributes, setAttributes } ) {
	const isPreview = useInserterPreview( attributes );
	const blockProps = useBlockProps( {
		className: 'container-fluid gp-home-intro',
	} );

	if ( isPreview ) {
		return (
			<BlockPreviewMock
				kicker={ __( 'Cội nguồn', 'laca' ) }
				title={ __( 'Cội nguồn & câu đối', 'laca' ) }
				columns={ 2 }
			/>
		);
	}

	const {
		eyebrow,
		title,
		content,
		buttonText,
		buttonUrl,
		coupletLine1,
		coupletLine2,
		coupletCaption,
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
						label={ __( 'Đường dẫn nút đọc thêm', 'laca' ) }
						value={ buttonUrl || '' }
						onChange={ ( value ) =>
							setAttributes( { buttonUrl: value } )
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
					<div className="gp-home-intro__grid">
						<div className="gp-home-intro__text">
							<RichText
								tagName="p"
								className="gp-eyebrow"
								value={ eyebrow }
								onChange={ ( value ) =>
									setAttributes( { eyebrow: value } )
								}
								placeholder={ __( 'Nhãn phụ…', 'laca' ) }
								allowedFormats={ [] }
							/>
							<RichText
								tagName="h2"
								className="gp-home-intro__heading"
								value={ title }
								onChange={ ( value ) =>
									setAttributes( { title: value } )
								}
								placeholder={ __( 'Tiêu đề mục…', 'laca' ) }
								allowedFormats={ [
									'core/bold',
									'core/italic',
								] }
							/>
							<RichText
								tagName="div"
								multiline="p"
								className="gp-home-intro__body"
								value={ content }
								onChange={ ( value ) =>
									setAttributes( { content: value } )
								}
								placeholder={ __(
									'Nhập nội dung giới thiệu dòng họ…',
									'laca'
								) }
							/>
							<p className="gp-home-intro__action">
								<span className="btn-pill btn-pill--outline">
									<RichText
										tagName="span"
										value={ buttonText }
										onChange={ ( value ) =>
											setAttributes( {
												buttonText: value,
											} )
										}
										placeholder={ __(
											'Đọc lịch sử dòng họ',
											'laca'
										) }
										allowedFormats={ [] }
										withoutInteractiveFormatting
									/>
									<span aria-hidden="true">&rarr;</span>
								</span>
							</p>
						</div>

						<div className="gp-home-couplet">
							<div className="gp-home-couplet__lines">
								<RichText
									tagName="p"
									className="gp-home-couplet__line"
									value={ coupletLine1 }
									onChange={ ( value ) =>
										setAttributes( {
											coupletLine1: value,
										} )
									}
									placeholder={ __(
										'Câu đối vế 1…',
										'laca'
									) }
									allowedFormats={ [] }
								/>
								<RichText
									tagName="p"
									className="gp-home-couplet__line"
									value={ coupletLine2 }
									onChange={ ( value ) =>
										setAttributes( {
											coupletLine2: value,
										} )
									}
									placeholder={ __(
										'Câu đối vế 2…',
										'laca'
									) }
									allowedFormats={ [] }
								/>
							</div>
							<RichText
								tagName="p"
								className="gp-home-couplet__caption"
								value={ coupletCaption }
								onChange={ ( value ) =>
									setAttributes( { coupletCaption: value } )
								}
								placeholder={ __(
									'Chú thích hoành phi…',
									'laca'
								) }
								allowedFormats={ [ 'core/italic' ] }
							/>
						</div>
					</div>
				</div>
			</section>
		</>
	);
}
