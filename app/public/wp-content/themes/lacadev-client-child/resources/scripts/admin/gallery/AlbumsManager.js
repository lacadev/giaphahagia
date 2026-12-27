import { useState, useEffect, useCallback, useRef } from '@wordpress/element';
import {
	Button,
	Modal,
	Notice,
	SelectControl,
	Spinner,
	TextareaControl,
	TextControl,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import {
	createAlbum,
	deleteAlbum,
	fetchSnapshotForPicker,
	getAdminConfig,
	listAlbums,
	saveCategories,
	updateSidebarPendingBadge,
	uploadPhotoToAlbum,
} from './api';
import AlbumEditModal from './AlbumEditModal';
import PersonMultiPicker from './PersonMultiPicker';

const STATUS_LABELS = {
	approved: __( 'Đã duyệt', 'laca' ),
	pending: __( 'Chờ duyệt', 'laca' ),
	rejected: __( 'Đã từ chối', 'laca' ),
};

export default function AlbumsManager() {
	const cfg = getAdminConfig();
	const [ albums, setAlbums ] = useState( [] );
	const [ categories, setCategories ] = useState( cfg.categories || [] );
	const [ years, setYears ] = useState( [] );
	const [ pendingCount, setPendingCount ] = useState(
		Number( cfg.pendingCount || 0 )
	);
	const [ loading, setLoading ] = useState( true );
	const [ error, setError ] = useState( '' );
	const [ notice, setNotice ] = useState( null );

	// Bộ lọc
	const [ statusFilter, setStatusFilter ] = useState( 'all' );
	const [ categoryFilter, setCategoryFilter ] = useState( '' );
	const [ yearFilter, setYearFilter ] = useState( '' );
	const [ searchInput, setSearchInput ] = useState( '' );
	const [ searchQuery, setSearchQuery ] = useState( '' );

	// Modal tạo album
	const [ showCreate, setShowCreate ] = useState( false );
	const [ newTitle, setNewTitle ] = useState( '' );
	const [ newDesc, setNewDesc ] = useState( '' );
	const [ newCategory, setNewCategory ] = useState( '' );
	const [ newDate, setNewDate ] = useState( '' );
	const [ newPersonIds, setNewPersonIds ] = useState( [] );
	const [ newFiles, setNewFiles ] = useState( [] );
	const [ creating, setCreating ] = useState( false );
	const [ createProgress, setCreateProgress ] = useState( '' );
	const createFileRef = useRef( null );
	const [ allPersons, setAllPersons ] = useState( [] );
	const [ allRelationships, setAllRelationships ] = useState( [] );

	// Modal sửa / xoá / phân loại
	const [ editingAlbum, setEditingAlbum ] = useState( null );
	const [ deletingAlbum, setDeletingAlbum ] = useState( null );
	const [ deletingBusy, setDeletingBusy ] = useState( false );
	const [ showCategoriesModal, setShowCategoriesModal ] = useState( false );
	const [ catDrafts, setCatDrafts ] = useState( [] );
	const [ newCatName, setNewCatName ] = useState( '' );
	const [ savingCats, setSavingCats ] = useState( false );

	const load = useCallback( async () => {
		setLoading( true );
		setError( '' );
		try {
			const res = await listAlbums( {
				status: statusFilter,
				category: categoryFilter,
				year: yearFilter ? Number( yearFilter ) : 0,
				search: searchQuery,
			} );
			setAlbums( Array.isArray( res.items ) ? res.items : [] );
			if ( Array.isArray( res.categories ) ) {
				setCategories( res.categories );
			}
			if ( Array.isArray( res.years ) ) {
				setYears( res.years );
			}
			if ( typeof res.pending_count === 'number' ) {
				setPendingCount( res.pending_count );
				updateSidebarPendingBadge( res.pending_count );
			}
		} catch ( err ) {
			setError(
				err?.message ||
					__( 'Không thể tải danh sách album ảnh.', 'laca' )
			);
		} finally {
			setLoading( false );
		}
	}, [ statusFilter, categoryFilter, yearFilter, searchQuery ] );

	useEffect( () => {
		load();
	}, [ load ] );

	useEffect( () => {
		fetchSnapshotForPicker().then( ( snap ) => {
			setAllPersons( Array.isArray( snap?.persons ) ? snap.persons : [] );
			setAllRelationships(
				Array.isArray( snap?.relationships ) ? snap.relationships : []
			);
		} );
	}, [] );

	const handleSearchSubmit = ( ev ) => {
		ev.preventDefault();
		setSearchQuery( searchInput.trim() );
	};

	const resetCreateForm = () => {
		setNewTitle( '' );
		setNewDesc( '' );
		setNewCategory( categories[ 0 ] || '' );
		setNewDate( '' );
		setNewPersonIds( [] );
		setNewFiles( [] );
		setCreateProgress( '' );
		if ( createFileRef.current ) {
			createFileRef.current.value = '';
		}
	};

	const handleOpenCreate = () => {
		resetCreateForm();
		setShowCreate( true );
	};

	const handleCreateSubmit = async ( ev ) => {
		ev.preventDefault();
		if ( ! newTitle.trim() ) {
			setNotice( {
				status: 'error',
				text: __( 'Vui lòng nhập tiêu đề album.', 'laca' ),
			} );
			return;
		}
		setCreating( true );
		setNotice( null );
		try {
			setCreateProgress( __( 'Đang tạo album…', 'laca' ) );
			const created = await createAlbum( {
				title: newTitle.trim(),
				description: newDesc.trim() || null,
				category: newCategory || null,
				event_date: newDate || null,
				person_ids: newPersonIds,
			} );
			const albumId = created.id;
			const filesToUpload =
				newFiles.length > 0
					? newFiles
					: Array.from( createFileRef.current?.files || [] );
			let uploadedOk = 0;
			const uploadErrors = [];

			for ( let i = 0; i < filesToUpload.length; i++ ) {
				setCreateProgress(
					sprintf(
						/* translators: 1: thứ tự ảnh, 2: tổng số ảnh */
						__( 'Đang nén và tải ảnh %1$d/%2$d…', 'laca' ),
						i + 1,
						filesToUpload.length
					)
				);
				try {
					await uploadPhotoToAlbum( filesToUpload[ i ], {
						albumId,
						category: newCategory,
						eventDate: newDate,
					} );
					uploadedOk++;
				} catch ( err ) {
					uploadErrors.push(
						`${ filesToUpload[ i ].name }: ${
							err?.message || 'Lỗi'
						}`
					);
				}
			}

			setShowCreate( false );
			resetCreateForm();
			setNotice( {
				status: uploadErrors.length > 0 ? 'warning' : 'success',
				text:
					uploadErrors.length > 0
						? sprintf(
								/* translators: 1: tên album, 2: số ảnh thành công, 3: lỗi */
								__(
									'Đã tạo album "%1$s" với %2$d ảnh. Một số ảnh lỗi: %3$s',
									'laca'
								),
								created.title,
								uploadedOk,
								uploadErrors.join( '; ' )
						  )
						: sprintf(
								/* translators: 1: tên album, 2: số ảnh */
								__( 'Đã tạo album "%1$s" (%2$d ảnh).', 'laca' ),
								created.title,
								uploadedOk
						  ),
			} );
			await load();
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err?.message ||
					__( 'Không thể tạo album mới. Vui lòng thử lại.', 'laca' ),
			} );
		} finally {
			setCreating( false );
			setCreateProgress( '' );
		}
	};

	const handleDeleteConfirm = async () => {
		if ( ! deletingAlbum ) {
			return;
		}
		setDeletingBusy( true );
		setNotice( null );
		try {
			const res = await deleteAlbum( deletingAlbum.id );
			setNotice( {
				status: 'success',
				text: sprintf(
					/* translators: 1: tên album, 2: số ảnh đã xoá */
					__( 'Đã xoá album "%1$s" và %2$d ảnh bên trong.', 'laca' ),
					deletingAlbum.title || '',
					Number( res?.images_deleted ?? 0 )
				),
			} );
			setDeletingAlbum( null );
			await load();
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text: err?.message || __( 'Không thể xoá album.', 'laca' ),
			} );
		} finally {
			setDeletingBusy( false );
		}
	};

	const openCategoriesModal = () => {
		setCatDrafts( [ ...categories ] );
		setNewCatName( '' );
		setShowCategoriesModal( true );
	};

	const handleSaveCategories = async () => {
		const cleaned = catDrafts.map( ( c ) => c.trim() ).filter( Boolean );
		if ( cleaned.length === 0 ) {
			setNotice( {
				status: 'error',
				text: __( 'Cần giữ lại ít nhất 1 phân loại.', 'laca' ),
			} );
			return;
		}
		setSavingCats( true );
		try {
			const res = await saveCategories( cleaned );
			if ( Array.isArray( res.gallery_categories ) ) {
				setCategories( res.gallery_categories );
			}
			setShowCategoriesModal( false );
			setNotice( {
				status: 'success',
				text: __( 'Đã lưu danh sách phân loại thư viện ảnh.', 'laca' ),
			} );
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text: err?.message || __( 'Không thể lưu phân loại.', 'laca' ),
			} );
		} finally {
			setSavingCats( false );
		}
	};

	const hasActiveFilters = Boolean(
		statusFilter !== 'all' || categoryFilter || yearFilter || searchQuery
	);

	return (
		<div className="gp-admin-gallery">
			<div className="gp-admin-gallery__header">
				<div>
					<h1>{ __( 'Thư viện ảnh dòng họ', 'laca' ) }</h1>
					<p className="description">
						{ __(
							'Quản lý album ảnh tư liệu của dòng họ. Ảnh tải lên được nén tự động sang WebP và xoá EXIF, không làm rác Thư viện Media.',
							'laca'
						) }
					</p>
				</div>
				<div className="gp-admin-gallery__actions">
					<Button variant="primary" onClick={ handleOpenCreate }>
						{ __( '+ Thêm album', 'laca' ) }
					</Button>
					<Button variant="secondary" onClick={ openCategoriesModal }>
						{ __( 'Quản lý phân loại', 'laca' ) }
					</Button>
					<Button variant="secondary" href={ cfg.pendingUrl }>
						{ pendingCount > 0
							? sprintf(
									/* translators: %d: số album chờ duyệt */
									__( 'Ảnh chờ duyệt (%d)', 'laca' ),
									pendingCount
							  )
							: __( 'Ảnh chờ duyệt', 'laca' ) }
					</Button>
					<Button variant="tertiary" href={ cfg.publicGalleryUrl }>
						{ __( 'Xem ngoài trang ↗', 'laca' ) }
					</Button>
				</div>
			</div>

			{ notice && (
				<Notice
					status={ notice.status }
					onRemove={ () => setNotice( null ) }
				>
					{ notice.text }
				</Notice>
			) }

			{ error && (
				<Notice status="error" isDismissible={ false }>
					{ error }{ ' ' }
					<Button variant="link" onClick={ load }>
						{ __( 'Thử lại', 'laca' ) }
					</Button>
				</Notice>
			) }

			<form
				className="gp-admin-gallery__filters"
				onSubmit={ handleSearchSubmit }
			>
				<SelectControl
					label={ __( 'Trạng thái', 'laca' ) }
					value={ statusFilter }
					options={ [
						{
							label: __( 'Tất cả trạng thái', 'laca' ),
							value: 'all',
						},
						{ label: __( 'Đã duyệt', 'laca' ), value: 'approved' },
						{ label: __( 'Chờ duyệt', 'laca' ), value: 'pending' },
						{
							label: __( 'Đã từ chối', 'laca' ),
							value: 'rejected',
						},
					] }
					onChange={ setStatusFilter }
				/>
				<SelectControl
					label={ __( 'Phân loại', 'laca' ) }
					value={ categoryFilter }
					options={ [
						{ label: __( 'Mọi phân loại', 'laca' ), value: '' },
						...categories.map( ( c ) => ( {
							label: c,
							value: c,
						} ) ),
					] }
					onChange={ setCategoryFilter }
				/>
				<SelectControl
					label={ __( 'Năm', 'laca' ) }
					value={ yearFilter }
					options={ [
						{ label: __( 'Mọi năm', 'laca' ), value: '' },
						...years.map( ( y ) => ( {
							label: sprintf(
								/* translators: %d: năm */
								__( 'Năm %d', 'laca' ),
								y
							),
							value: String( y ),
						} ) ),
					] }
					onChange={ setYearFilter }
				/>
				<TextControl
					label={ __( 'Tìm theo tên album', 'laca' ) }
					value={ searchInput }
					onChange={ setSearchInput }
					placeholder={ __( 'Nhập tên album…', 'laca' ) }
				/>
				<div className="gp-admin-gallery__filter-btns">
					<Button type="submit" variant="secondary">
						{ __( 'Tìm', 'laca' ) }
					</Button>
					{ hasActiveFilters && (
						<Button
							variant="link"
							onClick={ () => {
								setStatusFilter( 'all' );
								setCategoryFilter( '' );
								setYearFilter( '' );
								setSearchInput( '' );
								setSearchQuery( '' );
							} }
						>
							{ __( 'Xoá lọc', 'laca' ) }
						</Button>
					) }
				</div>
			</form>

			{ loading && (
				<div className="gp-admin-gallery__loading">
					<Spinner />
					<span>{ __( 'Đang tải thư viện ảnh…', 'laca' ) }</span>
				</div>
			) }
			{ ! loading && albums.length === 0 && (
				<div className="gp-admin-gallery__empty">
					<p>
						{ hasActiveFilters
							? __(
									'Không tìm thấy album ảnh nào khớp bộ lọc hiện tại.',
									'laca'
							  )
							: __(
									'Chưa có album nào — Thêm album đầu tiên',
									'laca'
							  ) }
					</p>
					{ ! hasActiveFilters && (
						<Button variant="primary" onClick={ handleOpenCreate }>
							{ __( '+ Thêm album đầu tiên', 'laca' ) }
						</Button>
					) }
				</div>
			) }
			{ ! loading && albums.length > 0 && (
				<div className="gp-admin-album-grid">
					{ albums.map( ( album ) => {
						const imgs = Array.isArray( album.images )
							? album.images
							: [];
						const coverImg =
							imgs.find( ( i ) => i.id === album.cover_id ) ||
							imgs[ 0 ] ||
							null;
						const statusKey = album.status || 'approved';
						return (
							<article
								key={ album.id }
								className="gp-admin-album-card"
							>
								<div className="gp-admin-album-card__cover">
									{ coverImg ? (
										<img
											src={
												coverImg.thumb_url ||
												coverImg.image_url
											}
											alt={ album.title || '' }
										/>
									) : (
										<div className="gp-admin-album-card__placeholder">
											{ __( 'Chưa có ảnh', 'laca' ) }
										</div>
									) }
									<span
										className={ `gp-admin-badge gp-admin-badge--${ statusKey }` }
									>
										{ STATUS_LABELS[ statusKey ] ||
											statusKey }
									</span>
								</div>
								<div className="gp-admin-album-card__body">
									<h3>{ album.title }</h3>
									<p className="gp-admin-album-card__meta">
										{ [
											album.category || '',
											album.event_date || '',
											sprintf(
												/* translators: %d: số ảnh */
												__( '%d ảnh', 'laca' ),
												Number(
													album.image_count ??
														imgs.length
												)
											),
										]
											.filter( Boolean )
											.join( ' · ' ) }
									</p>
									<div className="gp-admin-album-card__actions">
										<Button
											variant="secondary"
											size="small"
											onClick={ () =>
												setEditingAlbum( album )
											}
										>
											{ __( 'Sửa album', 'laca' ) }
										</Button>
										<Button
											variant="tertiary"
											size="small"
											isDestructive
											onClick={ () =>
												setDeletingAlbum( album )
											}
										>
											{ __( 'Xoá', 'laca' ) }
										</Button>
									</div>
								</div>
							</article>
						);
					} ) }
				</div>
			) }

			{ showCreate && (
				<Modal
					title={ __( 'Thêm album ảnh mới', 'laca' ) }
					onRequestClose={ () =>
						! creating && setShowCreate( false )
					}
				>
					<form onSubmit={ handleCreateSubmit }>
						<TextControl
							label={ __( 'Tiêu đề album *', 'laca' ) }
							value={ newTitle }
							onChange={ setNewTitle }
							placeholder={ __(
								'Ví dụ: Lễ giỗ tổ năm 2026',
								'laca'
							) }
							required
						/>
						<TextareaControl
							label={ __( 'Mô tả (tuỳ chọn)', 'laca' ) }
							value={ newDesc }
							onChange={ setNewDesc }
							rows={ 2 }
						/>
						<div className="gp-admin-edit-meta__row">
							<SelectControl
								label={ __( 'Phân loại', 'laca' ) }
								value={ newCategory }
								options={ [
									{
										label: __(
											'— Chọn phân loại —',
											'laca'
										),
										value: '',
									},
									...categories.map( ( c ) => ( {
										label: c,
										value: c,
									} ) ),
								] }
								onChange={ setNewCategory }
							/>
							<TextControl
								label={ __( 'Ngày sự kiện / chụp', 'laca' ) }
								type="date"
								value={ newDate }
								onChange={ setNewDate }
							/>
						</div>

						<PersonMultiPicker
							persons={ allPersons }
							relationships={ allRelationships }
							selectedIds={ newPersonIds }
							onChange={ setNewPersonIds }
							label={ __( 'Người liên quan (tuỳ chọn)', 'laca' ) }
						/>

						<div className="gp-admin-file-field">
							<label htmlFor="gp-admin-create-files">
								{ __(
									'Chọn ảnh tải lên (nhiều ảnh, tự nén WebP & xoá EXIF)',
									'laca'
								) }
							</label>
							<input
								id="gp-admin-create-files"
								ref={ createFileRef }
								type="file"
								accept="image/jpeg,image/png,image/webp,image/gif"
								multiple
								onChange={ ( ev ) =>
									setNewFiles(
										Array.from( ev.target.files || [] )
									)
								}
							/>
							{ newFiles.length > 0 && (
								<p className="description">
									{ sprintf(
										/* translators: %d: số tệp đã chọn */
										__( 'Đã chọn %d tệp ảnh.', 'laca' ),
										newFiles.length
									) }
								</p>
							) }
						</div>

						{ createProgress && (
							<p className="description">{ createProgress }</p>
						) }

						<div className="gp-admin-modal-actions">
							<Button
								variant="secondary"
								disabled={ creating }
								onClick={ () => setShowCreate( false ) }
							>
								{ __( 'Huỷ', 'laca' ) }
							</Button>
							<Button
								type="submit"
								variant="primary"
								isBusy={ creating }
								disabled={ creating }
							>
								{ __( 'Tạo album', 'laca' ) }
							</Button>
						</div>
					</form>
				</Modal>
			) }

			{ editingAlbum && (
				<AlbumEditModal
					album={ editingAlbum }
					allAlbums={ albums }
					categories={ categories }
					persons={ allPersons }
					relationships={ allRelationships }
					onClose={ () => setEditingAlbum( null ) }
					onSaved={ ( msg ) => {
						if ( msg ) {
							setNotice( { status: 'success', text: msg } );
						}
						load();
					} }
				/>
			) }

			{ deletingAlbum && (
				<Modal
					title={ __( 'Xác nhận xoá album', 'laca' ) }
					onRequestClose={ () =>
						! deletingBusy && setDeletingAlbum( null )
					}
				>
					<p>
						{ sprintf(
							/* translators: 1: tên album, 2: số ảnh sẽ bị xoá */
							__(
								'Bạn chắc chắn muốn xoá album "%1$s"? Thao tác này sẽ xoá vĩnh viễn %2$d ảnh bên trong và không thể hoàn tác.',
								'laca'
							),
							deletingAlbum.title || '',
							Number(
								deletingAlbum.image_count ??
									( deletingAlbum.images || [] ).length
							)
						) }
					</p>
					<div className="gp-admin-modal-actions">
						<Button
							variant="secondary"
							disabled={ deletingBusy }
							onClick={ () => setDeletingAlbum( null ) }
						>
							{ __( 'Huỷ', 'laca' ) }
						</Button>
						<Button
							variant="primary"
							isDestructive
							isBusy={ deletingBusy }
							disabled={ deletingBusy }
							onClick={ handleDeleteConfirm }
						>
							{ __( 'Xoá vĩnh viễn', 'laca' ) }
						</Button>
					</div>
				</Modal>
			) }

			{ showCategoriesModal && (
				<Modal
					title={ __( 'Quản lý phân loại thư viện ảnh', 'laca' ) }
					onRequestClose={ () =>
						! savingCats && setShowCategoriesModal( false )
					}
				>
					<div className="gp-admin-cats-list">
						{ catDrafts.map( ( cat, idx ) => (
							<div key={ idx } className="gp-admin-cats-row">
								<TextControl
									label={ sprintf(
										/* translators: %d: số thứ tự phân loại */
										__( 'Phân loại %d', 'laca' ),
										idx + 1
									) }
									hideLabelFromVision
									value={ cat }
									onChange={ ( val ) =>
										setCatDrafts( ( prev ) =>
											prev.map( ( item, i ) =>
												i === idx ? val : item
											)
										)
									}
								/>
								<Button
									variant="tertiary"
									isDestructive
									disabled={ catDrafts.length <= 1 }
									onClick={ () =>
										setCatDrafts( ( prev ) =>
											prev.filter( ( _, i ) => i !== idx )
										)
									}
								>
									{ __( 'Xoá', 'laca' ) }
								</Button>
							</div>
						) ) }
					</div>

					<div className="gp-admin-cats-add">
						<TextControl
							label={ __( 'Thêm phân loại mới', 'laca' ) }
							value={ newCatName }
							onChange={ setNewCatName }
							placeholder={ __( 'Ví dụ: Khuyến học', 'laca' ) }
						/>
						<Button
							variant="secondary"
							onClick={ () => {
								const t = newCatName.trim();
								if ( t && ! catDrafts.includes( t ) ) {
									setCatDrafts( ( prev ) => [ ...prev, t ] );
									setNewCatName( '' );
								}
							} }
						>
							{ __( 'Thêm', 'laca' ) }
						</Button>
					</div>

					<div className="gp-admin-modal-actions">
						<Button
							variant="secondary"
							disabled={ savingCats }
							onClick={ () => setShowCategoriesModal( false ) }
						>
							{ __( 'Huỷ', 'laca' ) }
						</Button>
						<Button
							variant="primary"
							isBusy={ savingCats }
							disabled={ savingCats }
							onClick={ handleSaveCategories }
						>
							{ __( 'Lưu phân loại', 'laca' ) }
						</Button>
					</div>
				</Modal>
			) }
		</div>
	);
}
