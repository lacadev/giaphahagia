import { __, sprintf } from '@wordpress/i18n';
import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	TextControl,
	TextareaControl,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { BlockPreviewMock, useInserterPreview } from '../../utils/preview';
import { GpLayoutPanels, getGpMaxWidthStyle } from '../gp-block-layout';

function LotusIcon() {
	return (
		<span className="gp-motif-lotus" aria-hidden="true">
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 48 40"
				width="30"
				height="25"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinejoin="round"
				strokeLinecap="round"
				aria-hidden="true"
				focusable="false"
			>
				<path d="M24 4 C29 11 29 21 24 29 C19 21 19 11 24 4Z" />
				<path d="M24 29 C20 23 13 18 7 17 C8 24 14 29 24 29Z" />
				<path d="M24 29 C28 23 35 18 41 17 C40 24 34 29 24 29Z" />
				<path d="M24 29 C17 27 9 27 3 30 C8 34 16 34 24 29Z" />
				<path d="M24 29 C31 27 39 27 45 30 C40 34 32 34 24 29Z" />
				<path d="M12 36 H36" />
			</svg>
		</span>
	);
}

export default function Edit( { attributes, setAttributes } ) {
	const isPreview = useInserterPreview( attributes );
	const blockProps = useBlockProps( {
		className: 'container-fluid gp-home-rituals',
	} );
	const [ openIndex, setOpenIndex ] = useState( 0 );

	if ( isPreview ) {
		return (
			<BlockPreviewMock
				kicker={ __( 'Lễ nghi', 'laca' ) }
				title={ __( 'Các ngày lễ trọng', 'laca' ) }
				columns={ 3 }
			/>
		);
	}

	const { eyebrow, title } = attributes;
	const items = Array.isArray( attributes.items ) ? attributes.items : [];

	const updateItem = ( index, patch ) => {
		const next = items.map( ( item, idx ) =>
			idx === index ? { ...item, ...patch } : item
		);
		setAttributes( { items: next } );
	};

	const addItem = () => {
		const next = [
			...items,
			{
				title: __( 'Ngày lễ mới', 'laca' ),
				when: __( 'Âm lịch', 'laca' ),
				desc: __( 'Mô tả hoạt động trong ngày lễ.', 'laca' ),
			},
		];
		setAttributes( { items: next } );
		setOpenIndex( next.length - 1 );
	};

	const removeItem = ( index ) => {
		const next = items.filter( ( _, idx ) => idx !== index );
		setAttributes( { items: next } );
		if ( openIndex === index ) {
			setOpenIndex( -1 );
		} else if ( openIndex > index ) {
			setOpenIndex( openIndex - 1 );
		}
	};

	const moveItem = ( index, delta ) => {
		const target = index + delta;
		if ( target < 0 || target >= items.length ) {
			return;
		}
		const next = [ ...items ];
		const [ moved ] = next.splice( index, 1 );
		next.splice( target, 0, moved );
		setAttributes( { items: next } );
		if ( openIndex === index ) {
			setOpenIndex( target );
		}
	};

	return (
		<>
			<InspectorControls>
				<GpLayoutPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Danh sách lễ', 'laca' ) }
					initialOpen={ true }
				>
					<TextControl
						label={ __( 'Nhãn phụ (tuỳ chọn)', 'laca' ) }
						value={ eyebrow || '' }
						onChange={ ( value ) =>
							setAttributes( { eyebrow: value } )
						}
						placeholder={ __( 'Để trống nếu không cần', 'laca' ) }
					/>

					<div className="gp-rituals-inspector__list">
						{ items.map( ( item, index ) => {
							const isOpen = openIndex === index;
							const summaryLabel = item.title
								? `${ index + 1 }. ${ item.title }`
								: sprintf(
										/* translators: %d: thứ tự mục lễ */
										__( 'Ngày lễ #%d', 'laca' ),
										index + 1
								  );

							return (
								<div
									key={ index }
									className="gp-rituals-inspector__item"
								>
									<div className="gp-rituals-inspector__head">
										<Button
											variant="tertiary"
											className="gp-rituals-inspector__toggle"
											aria-expanded={ isOpen }
											onClick={ () =>
												setOpenIndex(
													isOpen ? -1 : index
												)
											}
										>
											<span>{ summaryLabel }</span>
											<span aria-hidden="true">
												{ isOpen ? '▴' : '▾' }
											</span>
										</Button>
										<div className="gp-rituals-inspector__actions">
											<Button
												size="small"
												variant="tertiary"
												disabled={ index === 0 }
												onClick={ () =>
													moveItem( index, -1 )
												}
												label={ __(
													'Đưa lên trên',
													'laca'
												) }
											>
												↑
											</Button>
											<Button
												size="small"
												variant="tertiary"
												disabled={
													index === items.length - 1
												}
												onClick={ () =>
													moveItem( index, 1 )
												}
												label={ __(
													'Đưa xuống dưới',
													'laca'
												) }
											>
												↓
											</Button>
											<Button
												size="small"
												variant="tertiary"
												isDestructive
												onClick={ () =>
													removeItem( index )
												}
												label={ __(
													'Xoá mục',
													'laca'
												) }
											>
												×
											</Button>
										</div>
									</div>

									{ isOpen && (
										<div className="gp-rituals-inspector__fields">
											<TextControl
												label={ __(
													'Tên ngày lễ',
													'laca'
												) }
												value={ item.title || '' }
												onChange={ ( value ) =>
													updateItem( index, {
														title: value,
													} )
												}
											/>
											<TextControl
												label={ __(
													'Thời gian',
													'laca'
												) }
												value={ item.when || '' }
												onChange={ ( value ) =>
													updateItem( index, {
														when: value,
													} )
												}
											/>
											<TextareaControl
												label={ __( 'Mô tả', 'laca' ) }
												rows={ 3 }
												value={ item.desc || '' }
												onChange={ ( value ) =>
													updateItem( index, {
														desc: value,
													} )
												}
											/>
										</div>
									) }
								</div>
							);
						} ) }
					</div>

					<Button variant="secondary" onClick={ addItem }>
						{ __( '+ Thêm ngày lễ', 'laca' ) }
					</Button>
				</PanelBody>
			</InspectorControls>

			<section { ...blockProps }>
				<div
					className="gp-block__maxwidth"
					style={ getGpMaxWidthStyle( attributes ) }
				>
					{ eyebrow && (
						<RichText
							tagName="p"
							className="gp-eyebrow gp-home-rituals__eyebrow"
							value={ eyebrow }
							onChange={ ( value ) =>
								setAttributes( { eyebrow: value } )
							}
							allowedFormats={ [] }
						/>
					) }

					<div className="gp-sec-title">
						<LotusIcon />
						<RichText
							tagName="h2"
							className="gp-sec-title__heading"
							value={ title }
							onChange={ ( value ) =>
								setAttributes( { title: value } )
							}
							placeholder={ __( 'Các ngày lễ trọng', 'laca' ) }
							allowedFormats={ [] }
						/>
					</div>

					<div className="gp-home-rituals__grid">
						{ items.map( ( item, index ) => (
							<article key={ index } className="gp-ritual-card">
								<LotusIcon />
								<RichText
									tagName="h3"
									className="gp-ritual-card__title"
									value={ item.title || '' }
									onChange={ ( value ) =>
										updateItem( index, { title: value } )
									}
									placeholder={ __( 'Tên ngày lễ…', 'laca' ) }
									allowedFormats={ [] }
								/>
								<RichText
									tagName="p"
									className="gp-ritual-card__when"
									value={ item.when || '' }
									onChange={ ( value ) =>
										updateItem( index, { when: value } )
									}
									placeholder={ __(
										'Thời gian âm lịch…',
										'laca'
									) }
									allowedFormats={ [] }
								/>
								<RichText
									tagName="p"
									className="gp-ritual-card__desc"
									value={ item.desc || '' }
									onChange={ ( value ) =>
										updateItem( index, { desc: value } )
									}
									placeholder={ __( 'Mô tả ngắn…', 'laca' ) }
									allowedFormats={ [
										'core/bold',
										'core/italic',
									] }
								/>
							</article>
						) ) }
					</div>
				</div>
			</section>
		</>
	);
}
