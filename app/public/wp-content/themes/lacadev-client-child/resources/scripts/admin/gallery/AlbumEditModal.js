import { useState, useRef } from '@wordpress/element';
import {
	Button,
	Modal,
	Notice,
	SelectControl,
	TextareaControl,
	TextControl,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import {
	deletePhoto,
	updateAlbum,
	updatePhoto,
	uploadPhotoToAlbum,
} from './api';
import PersonMultiPicker from './PersonMultiPicker';

export default function AlbumEditModal( {
	album,
	allAlbums,
	categories,
	persons = [],
	relationships = [],
	onClose,
	onSaved,
} ) {
	const [ title, setTitle ] = useState( album.title || '' );
	const [ description, setDescription ] = useState( album.description || '' );
	const [ category, setCategory ] = useState( album.category || '' );
	const [ eventDate, setEventDate ] = useState( album.event_date || '' );
	const [ coverId, setCoverId ] = useState( album.cover_id || '' );
	const [ personIds, setPersonIds ] = useState(
		Array.isArray( album.person_ids ) ? album.person_ids : []
	);
	const [ images, setImages ] = useState(
		Array.isArray( album.images ) ? album.images : []
	);
	const [ photoTitles, setPhotoTitles ] = useState( () =>
		( Array.isArray( album.images ) ? album.images : [] ).reduce(
			( acc, im ) => {
				acc[ im.id ] = im.title || '';
				return acc;
			},
			{}
		)
	);
	const [ saving, setSaving ] = useState( false );
	const [ uploading, setUploading ] = useState( false );
	const [ uploadStatus, setUploadStatus ] = useState( '' );
	const [ busyPhotoId, setBusyPhotoId ] = useState( '' );
	const [ dragIndex, setDragIndex ] = useState( null );
	const [ feedback, setFeedback ] = useState( null );
	const fileInputRef = useRef( null );

	const otherAlbums = allAlbums.filter( ( a ) => a.id !== album.id );
	const categoryOptions = [
		{ label: __( '— Chọn phân loại —', 'laca' ), value: '' },
		...categories.map( ( c ) => ( { label: c, value: c } ) ),
	];

	const syncFromAlbum = ( fresh ) => {
		if ( ! fresh ) {
			return;
		}
		setTitle( fresh.title || '' );
		setDescription( fresh.description || '' );
		setCategory( fresh.category || '' );
		setEventDate( fresh.event_date || '' );
		setCoverId( fresh.cover_id || '' );
		setPersonIds(
			Array.isArray( fresh.person_ids ) ? fresh.person_ids : []
		);
		const nextImgs = Array.isArray( fresh.images ) ? fresh.images : [];
		setImages( nextImgs );
		setPhotoTitles(
			nextImgs.reduce( ( acc, im ) => {
				acc[ im.id ] = im.title || '';
				return acc;
			}, {} )
		);
	};

	const handleSaveMeta = async () => {
		if ( ! title.trim() ) {
			setFeedback( {
				status: 'error',
				text: __( 'Vui lòng nhập tiêu đề album.', 'laca' ),
			} );
			return;
		}
		setSaving( true );
		setFeedback( null );
		try {
			const fresh = await updateAlbum( album.id, {
				title: title.trim(),
				description: description.trim(),
				category: category || null,
				event_date: eventDate || null,
				cover_id: coverId || null,
				person_ids: personIds,
				ordered_image_ids: images.map( ( im ) => im.id ),
			} );
			syncFromAlbum( fresh );
			onSaved( __( 'Đã lưu thông tin và thứ tự ảnh album.', 'laca' ) );
		} catch ( err ) {
			setFeedback( {
				status: 'error',
				text:
					err?.message ||
					__( 'Không thể lưu thay đổi album.', 'laca' ),
			} );
		} finally {
			setSaving( false );
		}
	};

	const handleUploadMore = async ( ev ) => {
		const files = Array.from( ev.target.files || [] );
		if ( files.length === 0 ) {
			return;
		}
		setUploading( true );
		setFeedback( null );
		let okCount = 0;
		const errors = [];
		for ( let i = 0; i < files.length; i++ ) {
			setUploadStatus(
				sprintf(
					/* translators: 1: số thứ tự đang tải, 2: tổng số tệp */
					__( 'Đang nén và tải ảnh %1$d/%2$d…', 'laca' ),
					i + 1,
					files.length
				)
			);
			try {
				await uploadPhotoToAlbum( files[ i ], {
					albumId: album.id,
					category,
					eventDate,
				} );
				okCount++;
			} catch ( err ) {
				errors.push(
					`${ files[ i ].name }: ${ err?.message || 'Lỗi' }`
				);
			}
		}
		if ( fileInputRef.current ) {
			fileInputRef.current.value = '';
		}
		setUploadStatus( '' );
		setUploading( false );

		try {
			const fresh = await updateAlbum( album.id, {} );
			syncFromAlbum( fresh );
		} catch ( e ) {
			// giữ nguyên state hiện tại nếu lỗi tải lại
		}

		if ( errors.length > 0 ) {
			setFeedback( {
				status: okCount > 0 ? 'warning' : 'error',
				text: sprintf(
					/* translators: 1: số ảnh thành công, 2: chi tiết lỗi */
					__( 'Đã thêm %1$d ảnh. Lỗi: %2$s', 'laca' ),
					okCount,
					errors.join( '; ' )
				),
			} );
		} else {
			setFeedback( {
				status: 'success',
				text: sprintf(
					/* translators: %d: số ảnh vừa thêm */
					__( 'Đã thêm %d ảnh mới vào album.', 'laca' ),
					okCount
				),
			} );
		}
		onSaved();
	};

	const movePhotoOrder = async ( fromIdx, toIdx ) => {
		if (
			toIdx < 0 ||
			toIdx >= images.length ||
			fromIdx === toIdx ||
			fromIdx === null
		) {
			return;
		}
		const next = [ ...images ];
		const [ moved ] = next.splice( fromIdx, 1 );
		next.splice( toIdx, 0, moved );
		setImages( next );
		try {
			const fresh = await updateAlbum( album.id, {
				ordered_image_ids: next.map( ( im ) => im.id ),
			} );
			syncFromAlbum( fresh );
			setFeedback( {
				status: 'success',
				text: __( 'Đã cập nhật thứ tự ảnh.', 'laca' ),
			} );
			onSaved();
		} catch ( err ) {
			setFeedback( {
				status: 'error',
				text: err?.message || __( 'Không thể lưu thứ tự ảnh.', 'laca' ),
			} );
		}
	};

	const handleSetCover = async ( imgId ) => {
		setBusyPhotoId( imgId );
		setFeedback( null );
		try {
			const fresh = await updateAlbum( album.id, { cover_id: imgId } );
			syncFromAlbum( fresh );
			setFeedback( {
				status: 'success',
				text: __( 'Đã đặt làm ảnh bìa album.', 'laca' ),
			} );
			onSaved();
		} catch ( err ) {
			setFeedback( {
				status: 'error',
				text: err?.message || __( 'Không thể đặt ảnh bìa.', 'laca' ),
			} );
		} finally {
			setBusyPhotoId( '' );
		}
	};

	const handleSavePhotoTitle = async ( imgId ) => {
		const nextTitle = ( photoTitles[ imgId ] || '' ).trim();
		if ( ! nextTitle ) {
			setFeedback( {
				status: 'error',
				text: __( 'Tiêu đề ảnh không được để trống.', 'laca' ),
			} );
			return;
		}
		setBusyPhotoId( imgId );
		setFeedback( null );
		try {
			await updatePhoto( imgId, { title: nextTitle } );
			setImages( ( prev ) =>
				prev.map( ( im ) =>
					im.id === imgId ? { ...im, title: nextTitle } : im
				)
			);
			setFeedback( {
				status: 'success',
				text: __( 'Đã cập nhật tiêu đề ảnh.', 'laca' ),
			} );
			onSaved();
		} catch ( err ) {
			setFeedback( {
				status: 'error',
				text:
					err?.message ||
					__( 'Không thể cập nhật tiêu đề ảnh.', 'laca' ),
			} );
		} finally {
			setBusyPhotoId( '' );
		}
	};

	const handleMoveToAlbum = async ( imgId, targetAlbumId ) => {
		if ( ! targetAlbumId ) {
			return;
		}
		setBusyPhotoId( imgId );
		setFeedback( null );
		try {
			await updatePhoto( imgId, { album_id: targetAlbumId } );
			setImages( ( prev ) => prev.filter( ( im ) => im.id !== imgId ) );
			setFeedback( {
				status: 'success',
				text: __( 'Đã chuyển ảnh sang album khác.', 'laca' ),
			} );
			onSaved();
		} catch ( err ) {
			setFeedback( {
				status: 'error',
				text:
					err?.message ||
					__( 'Không thể chuyển ảnh sang album khác.', 'laca' ),
			} );
		} finally {
			setBusyPhotoId( '' );
		}
	};

	const handleDeletePhoto = async ( imgId ) => {
		// eslint-disable-next-line no-alert
		if (
			! window.confirm(
				__( 'Xoá vĩnh viễn ảnh này khỏi album?', 'laca' )
			)
		) {
			return;
		}
		setBusyPhotoId( imgId );
		setFeedback( null );
		try {
			await deletePhoto( imgId );
			const remaining = images.filter( ( im ) => im.id !== imgId );
			setImages( remaining );
			setFeedback( {
				status: 'success',
				text: __( 'Đã xoá ảnh.', 'laca' ),
			} );
			onSaved();
			if ( remaining.length === 0 ) {
				onClose();
			}
		} catch ( err ) {
			setFeedback( {
				status: 'error',
				text: err?.message || __( 'Không thể xoá ảnh.', 'laca' ),
			} );
		} finally {
			setBusyPhotoId( '' );
		}
	};

	return (
		<Modal
			title={ sprintf(
				/* translators: %s: tên album */
				__( 'Sửa album: %s', 'laca' ),
				album.title || ''
			) }
			onRequestClose={ onClose }
			className="gp-admin-edit-modal"
		>
			{ feedback && (
				<Notice
					status={ feedback.status }
					onRemove={ () => setFeedback( null ) }
				>
					{ feedback.text }
				</Notice>
			) }

			<div className="gp-admin-edit-meta">
				<TextControl
					label={ __( 'Tiêu đề album *', 'laca' ) }
					value={ title }
					onChange={ setTitle }
				/>
				<div className="gp-admin-edit-meta__row">
					<SelectControl
						label={ __( 'Phân loại', 'laca' ) }
						value={ category }
						options={ categoryOptions }
						onChange={ setCategory }
					/>
					<TextControl
						label={ __( 'Ngày sự kiện / chụp', 'laca' ) }
						type="date"
						value={ eventDate }
						onChange={ setEventDate }
					/>
				</div>
				<TextareaControl
					label={ __( 'Mô tả album', 'laca' ) }
					value={ description }
					onChange={ setDescription }
					rows={ 2 }
				/>
				<PersonMultiPicker
					persons={ persons }
					relationships={ relationships }
					selectedIds={ personIds }
					onChange={ setPersonIds }
					label={ __( 'Người liên quan', 'laca' ) }
				/>
				<div className="gp-admin-edit-meta__actions">
					<Button
						variant="primary"
						isBusy={ saving }
						disabled={ saving }
						onClick={ handleSaveMeta }
					>
						{ __( 'Lưu thông tin album', 'laca' ) }
					</Button>
				</div>
			</div>

			<hr className="gp-admin-divider" />

			<div className="gp-admin-upload-bar">
				<div>
					<strong>
						{ sprintf(
							/* translators: %d: số lượng ảnh */
							__( 'Ảnh trong album (%d)', 'laca' ),
							images.length
						) }
					</strong>
					<p className="description">
						{ __(
							'Kéo thả hoặc bấm nút ↑ ↓ để sắp xếp thứ tự. Ảnh tự động nén WebP và xoá dữ liệu EXIF.',
							'laca'
						) }
					</p>
				</div>
				<div>
					<input
						ref={ fileInputRef }
						type="file"
						accept="image/jpeg,image/png,image/webp,image/gif"
						multiple
						onChange={ handleUploadMore }
						style={ { display: 'none' } }
					/>
					<Button
						variant="secondary"
						disabled={ uploading }
						isBusy={ uploading }
						onClick={ () => fileInputRef.current?.click() }
					>
						{ uploading
							? uploadStatus
							: __( '+ Thêm ảnh vào album', 'laca' ) }
					</Button>
				</div>
			</div>

			{ images.length === 0 ? (
				<p className="description">
					{ __(
						'Album chưa có ảnh nào. Bấm "+ Thêm ảnh vào album" để tải lên.',
						'laca'
					) }
				</p>
			) : (
				<div className="gp-admin-photo-list">
					{ images.map( ( img, idx ) => {
						const isCover =
							coverId === img.id || ( ! coverId && idx === 0 );
						const isBusy = busyPhotoId === img.id;
						return (
							<div
								key={ img.id }
								className={ `gp-admin-photo-row ${
									isCover ? 'is-cover' : ''
								}` }
								draggable
								onDragStart={ () => setDragIndex( idx ) }
								onDragOver={ ( ev ) => ev.preventDefault() }
								onDrop={ () => {
									movePhotoOrder( dragIndex, idx );
									setDragIndex( null );
								} }
							>
								<div className="gp-admin-photo-row__thumb">
									<img
										src={ img.thumb_url || img.image_url }
										alt={ img.title || '' }
									/>
									{ isCover && (
										<span className="gp-admin-photo-row__cover-tag">
											{ __( 'Ảnh bìa', 'laca' ) }
										</span>
									) }
								</div>

								<div className="gp-admin-photo-row__body">
									<div className="gp-admin-photo-row__title-edit">
										<TextControl
											label={ __(
												'Tiêu đề ảnh',
												'laca'
											) }
											hideLabelFromVision
											value={
												photoTitles[ img.id ] ?? ''
											}
											onChange={ ( val ) =>
												setPhotoTitles( ( prev ) => ( {
													...prev,
													[ img.id ]: val,
												} ) )
											}
										/>
										<Button
											variant="secondary"
											size="small"
											disabled={ isBusy }
											onClick={ () =>
												handleSavePhotoTitle( img.id )
											}
										>
											{ __( 'Lưu tên', 'laca' ) }
										</Button>
									</div>

									<div className="gp-admin-photo-row__controls">
										<Button
											variant="tertiary"
											size="small"
											disabled={ idx === 0 || isBusy }
											onClick={ () =>
												movePhotoOrder( idx, idx - 1 )
											}
											aria-label={ __(
												'Chuyển lên',
												'laca'
											) }
										>
											↑
										</Button>
										<Button
											variant="tertiary"
											size="small"
											disabled={
												idx === images.length - 1 ||
												isBusy
											}
											onClick={ () =>
												movePhotoOrder( idx, idx + 1 )
											}
											aria-label={ __(
												'Chuyển xuống',
												'laca'
											) }
										>
											↓
										</Button>
										{ ! isCover && (
											<Button
												variant="secondary"
												size="small"
												disabled={ isBusy }
												onClick={ () =>
													handleSetCover( img.id )
												}
											>
												{ __( 'Đặt ảnh bìa', 'laca' ) }
											</Button>
										) }
										{ otherAlbums.length > 0 && (
											<SelectControl
												label={ __(
													'Chuyển sang album khác',
													'laca'
												) }
												hideLabelFromVision
												value=""
												disabled={ isBusy }
												options={ [
													{
														label: __(
															'Chuyển sang album…',
															'laca'
														),
														value: '',
													},
													...otherAlbums.map(
														( a ) => ( {
															label: a.title,
															value: a.id,
														} )
													),
												] }
												onChange={ ( targetId ) =>
													handleMoveToAlbum(
														img.id,
														targetId
													)
												}
											/>
										) }
										<Button
											variant="tertiary"
											size="small"
											isDestructive
											disabled={ isBusy }
											onClick={ () =>
												handleDeletePhoto( img.id )
											}
										>
											{ __( 'Xoá ảnh', 'laca' ) }
										</Button>
									</div>
								</div>
							</div>
						);
					} ) }
				</div>
			) }
		</Modal>
	);
}
