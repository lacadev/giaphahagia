import { useState, useEffect, useCallback } from '@wordpress/element';
import {
	Button,
	CheckboxControl,
	Modal,
	Notice,
	SelectControl,
	Spinner,
	TextControl,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import {
	fetchSnapshotForPicker,
	getAdminConfig,
	listPendingAlbums,
	moderateAlbum,
	updateSidebarPendingBadge,
} from './api';
import PersonMultiPicker from './PersonMultiPicker';

export default function PendingModerator() {
	const cfg = getAdminConfig();
	const [ items, setItems ] = useState( [] );
	const [ additions, setAdditions ] = useState( [] );
	const [ categories, setCategories ] = useState( cfg.categories || [] );
	const [ allPersons, setAllPersons ] = useState( [] );
	const [ allRelationships, setAllRelationships ] = useState( [] );
	const [ ttlDays, setTtlDays ] = useState( cfg.ttlDays || 14 );
	const [ privateExposed, setPrivateExposed ] = useState( false );
	const [ loading, setLoading ] = useState( true );
	const [ error, setError ] = useState( '' );
	const [ notice, setNotice ] = useState( null );
	const [ busyId, setBusyId ] = useState( '' );
	const [ keptMap, setKeptMap ] = useState( {} );
	const [ editsMap, setEditsMap ] = useState( {} );
	const [ rejectTarget, setRejectTarget ] = useState( null );
	const [ rejectAdditionTarget, setRejectAdditionTarget ] = useState( null );
	const [ expandedDescMap, setExpandedDescMap ] = useState( {} );

	const load = useCallback( async () => {
		setLoading( true );
		setError( '' );
		try {
			const res = await listPendingAlbums( 1 );
			const list = Array.isArray( res.items ) ? res.items : [];
			const addList = Array.isArray( res.additions ) ? res.additions : [];
			setItems( list );
			setAdditions( addList );
			if ( Array.isArray( res.categories ) ) {
				setCategories( res.categories );
			}
			if ( typeof res.ttl_days === 'number' ) {
				setTtlDays( res.ttl_days );
			}
			setPrivateExposed( Boolean( res.private_dir_exposed ) );
			updateSidebarPendingBadge(
				( res.total ?? list.length ) + addList.length
			);

			const nextKept = {};
			const nextEdits = {};
			list.forEach( ( alb ) => {
				const imgs = Array.isArray( alb.images ) ? alb.images : [];
				nextKept[ alb.id ] = imgs.reduce( ( acc, im ) => {
					acc[ im.id ] = true;
					return acc;
				}, {} );
				nextEdits[ alb.id ] = {
					title: alb.title || '',
					category: alb.category || '',
					event_date: alb.event_date || '',
					person_ids: Array.isArray( alb.person_ids )
						? alb.person_ids
						: [],
				};
			} );
			addList.forEach( ( group ) => {
				const albumId = group?.album?.id;
				if ( ! albumId ) {
					return;
				}
				const imgs = Array.isArray( group.images ) ? group.images : [];
				nextKept[ `add:${ albumId }` ] = imgs.reduce( ( acc, im ) => {
					acc[ im.id ] = true;
					return acc;
				}, {} );
			} );
			setKeptMap( nextKept );
			setEditsMap( nextEdits );
		} catch ( err ) {
			setError(
				err?.message ||
					__( 'Không thể tải danh sách ảnh chờ duyệt.', 'laca' )
			);
		} finally {
			setLoading( false );
		}
	}, [] );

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

	const toggleKeep = ( albumId, imgId, checked ) => {
		setKeptMap( ( prev ) => ( {
			...prev,
			[ albumId ]: {
				...( prev[ albumId ] || {} ),
				[ imgId ]: checked,
			},
		} ) );
	};

	const setAlbumEdit = ( albumId, field, value ) => {
		setEditsMap( ( prev ) => ( {
			...prev,
			[ albumId ]: {
				...( prev[ albumId ] || {} ),
				[ field ]: value,
			},
		} ) );
	};

	const handleApprove = async ( album ) => {
		const imgs = Array.isArray( album.images ) ? album.images : [];
		const keepState = keptMap[ album.id ] || {};
		const dropIds = imgs
			.filter( ( im ) => keepState[ im.id ] === false )
			.map( ( im ) => im.id );

		setBusyId( album.id );
		setNotice( null );
		try {
			const res = await moderateAlbum( {
				action: 'approve_album',
				album_id: album.id,
				drop_image_ids: dropIds,
				edits: editsMap[ album.id ] || {},
			} );
			const approvedCount = Number( res?.approved || 0 );
			const droppedCount = Number( res?.dropped || 0 );
			setNotice( {
				status: 'success',
				text:
					approvedCount > 0
						? sprintf(
								/* translators: 1: số ảnh đã duyệt, 2: số ảnh đã bỏ */
								__(
									'Đã duyệt %1$d ảnh công khai (bỏ %2$d ảnh).',
									'laca'
								),
								approvedCount,
								droppedCount
						  )
						: __(
								'Đã từ chối album do tất cả ảnh đều bị bỏ chọn.',
								'laca'
						  ),
			} );
			await load();
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err?.message ||
					__( 'Không thể duyệt album. Vui lòng thử lại.', 'laca' ),
			} );
		} finally {
			setBusyId( '' );
		}
	};

	const handleRejectConfirm = async () => {
		if ( ! rejectTarget ) {
			return;
		}
		const album = rejectTarget;
		setRejectTarget( null );
		setBusyId( album.id );
		setNotice( null );
		try {
			const res = await moderateAlbum( {
				action: 'reject_album',
				album_id: album.id,
			} );
			setNotice( {
				status: 'success',
				text: sprintf(
					/* translators: %d: số ảnh đã xoá */
					__( 'Đã từ chối và xoá ngay %d ảnh chờ duyệt.', 'laca' ),
					Number( res?.rejected || 0 )
				),
			} );
			await load();
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err?.message ||
					__( 'Không thể từ chối album. Vui lòng thử lại.', 'laca' ),
			} );
		} finally {
			setBusyId( '' );
		}
	};

	const handleApproveAddition = async ( group ) => {
		const albumId = group?.album?.id;
		const imgs = Array.isArray( group?.images ) ? group.images : [];
		if ( ! albumId || imgs.length === 0 ) {
			return;
		}
		const keepState = keptMap[ `add:${ albumId }` ] || {};
		const keepIds = imgs
			.filter( ( im ) => keepState[ im.id ] !== false )
			.map( ( im ) => im.id );
		const dropIds = imgs
			.filter( ( im ) => keepState[ im.id ] === false )
			.map( ( im ) => im.id );

		setBusyId( `add:${ albumId }` );
		setNotice( null );
		try {
			if ( dropIds.length > 0 ) {
				await moderateAlbum( {
					action: 'reject',
					ids: dropIds,
				} );
			}
			if ( keepIds.length > 0 ) {
				await moderateAlbum( {
					action: 'approve',
					ids: keepIds,
				} );
			}
			setNotice( {
				status: 'success',
				text:
					keepIds.length > 0
						? sprintf(
								/* translators: 1: số ảnh đã duyệt, 2: số ảnh đã bỏ */
								__(
									'Đã duyệt %1$d ảnh công khai (bỏ %2$d ảnh).',
									'laca'
								),
								keepIds.length,
								dropIds.length
						  )
						: sprintf(
								/* translators: %d: số ảnh đã xoá */
								__(
									'Đã từ chối và xoá ngay %d ảnh chờ duyệt.',
									'laca'
								),
								dropIds.length
						  ),
			} );
			await load();
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err?.message ||
					__(
						'Không thể duyệt ảnh bổ sung. Vui lòng thử lại.',
						'laca'
					),
			} );
		} finally {
			setBusyId( '' );
		}
	};

	const handleRejectAdditionConfirm = async () => {
		if ( ! rejectAdditionTarget ) {
			return;
		}
		const group = rejectAdditionTarget;
		const albumId = group?.album?.id || '';
		const ids = ( group?.images || [] ).map( ( im ) => im.id );
		setRejectAdditionTarget( null );
		if ( ids.length === 0 ) {
			return;
		}
		setBusyId( `add:${ albumId }` );
		setNotice( null );
		try {
			const res = await moderateAlbum( {
				action: 'reject',
				ids,
			} );
			setNotice( {
				status: 'success',
				text: sprintf(
					/* translators: %d: số ảnh đã xoá */
					__( 'Đã từ chối và xoá ngay %d ảnh chờ duyệt.', 'laca' ),
					Number( res?.rejected || ids.length )
				),
			} );
			await load();
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err?.message ||
					__(
						'Không thể từ chối ảnh bổ sung. Vui lòng thử lại.',
						'laca'
					),
			} );
		} finally {
			setBusyId( '' );
		}
	};

	const categoryOptions = [
		{ label: __( '— Chọn phân loại —', 'laca' ), value: '' },
		...categories.map( ( c ) => ( { label: c, value: c } ) ),
	];

	return (
		<div className="gp-admin-gallery">
			<div className="gp-admin-gallery__header">
				<div>
					<h1>{ __( 'Ảnh chờ duyệt', 'laca' ) }</h1>
					<p className="description">
						{ sprintf(
							/* translators: %d: số ngày giữ ảnh chờ duyệt */
							__(
								'Ảnh khách gửi sẽ tự động xoá sau %d ngày nếu chưa duyệt. Đồng bộ trực tiếp với mục Chờ duyệt trên ứng dụng gia phả.',
								'laca'
							),
							ttlDays
						) }
					</p>
				</div>
				<div className="gp-admin-gallery__actions">
					<Button variant="secondary" href={ cfg.albumsUrl }>
						{ __( 'Quay lại Thư viện ảnh', 'laca' ) }
					</Button>
					<Button variant="tertiary" href={ cfg.spaPendingUrl }>
						{ __( 'Mở trang Chờ duyệt ↗', 'laca' ) }
					</Button>
				</div>
			</div>

			{ privateExposed && (
				<Notice status="warning" isDismissible={ false }>
					{ __(
						'Cảnh báo bảo mật: Thư mục uploads/giapha-private/ hiện có thể truy cập trực tiếp. Hãy cấu hình chặn trong Nginx theo hướng dẫn production.',
						'laca'
					) }
				</Notice>
			) }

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

			{ loading && (
				<div className="gp-admin-gallery__loading">
					<Spinner />
					<span>
						{ __( 'Đang tải danh sách chờ duyệt…', 'laca' ) }
					</span>
				</div>
			) }
			{ ! loading && items.length === 0 && additions.length === 0 && (
				<div className="gp-admin-gallery__empty">
					<p>
						{ __(
							'Hiện không có album ảnh nào đang chờ duyệt.',
							'laca'
						) }
					</p>
					<Button variant="secondary" href={ cfg.albumsUrl }>
						{ __( 'Về danh sách Thư viện ảnh', 'laca' ) }
					</Button>
				</div>
			) }
			{ ! loading && additions.length > 0 && (
				<div className="gp-admin-pending-list">
					<h2>{ __( 'Ảnh bổ sung vào album đã có', 'laca' ) }</h2>
					{ additions.map( ( group ) => {
						const alb = group.album || {};
						const imgs = Array.isArray( group.images )
							? group.images
							: [];
						const key = `add:${ alb.id }`;
						const keepState = keptMap[ key ] || {};
						const keptCount = imgs.filter(
							( im ) => keepState[ im.id ] !== false
						).length;
						const isBusy = busyId === key;

						return (
							<div key={ key } className="gp-admin-pending-card">
								<div className="gp-admin-pending-card__top">
									<div>
										<strong>{ alb.title || '' }</strong>
										{ alb.category && (
											<span className="gp-admin-pending-card__meta">
												{ ' · ' }
												{ alb.category }
											</span>
										) }
										<span className="gp-admin-pending-card__meta">
											{ ' · ' }
											{ sprintf(
												/* translators: %d: số ảnh chờ duyệt */
												__(
													'%d ảnh bổ sung chờ duyệt',
													'laca'
												),
												imgs.length
											) }
										</span>
									</div>
								</div>

								<div className="gp-admin-pending-card__photos gp-admin-pending-card__photos--additions">
									{ imgs.map( ( img ) => {
										const checked =
											keepState[ img.id ] !== false;
										const titleText = String(
											img.title || ''
										).trim();
										const descText = String(
											img.description || ''
										).trim();
										const takenDate = String(
											img.taken_at || img.event_date || ''
										).trim();
										const sentDate = img.created_at
											? new Date(
													img.created_at
											  ).toLocaleDateString( 'vi-VN' )
											: '';
										const metaLine = [
											img.submitter_name,
											img.submitter_contact,
											sentDate,
										]
											.filter( Boolean )
											.join( ' · ' );
										const isExpanded = Boolean(
											expandedDescMap[ img.id ]
										);
										const hasLongDesc =
											descText.length > 100 ||
											descText.includes( '\n' );

										return (
											<div
												key={ img.id }
												className={ `gp-admin-pending-photo ${
													checked ? '' : 'is-dropped'
												}` }
											>
												<img
													src={
														img.thumb_url ||
														img.image_url
													}
													alt={ titleText }
												/>
												<CheckboxControl
													label={
														checked
															? __(
																	'Giữ ảnh này',
																	'laca'
															  )
															: __(
																	'Sẽ bỏ ảnh',
																	'laca'
															  )
													}
													checked={ checked }
													onChange={ ( val ) =>
														toggleKeep(
															key,
															img.id,
															val
														)
													}
												/>
												<div className="gp-admin-pending-photo__details">
													{ titleText && (
														<p
															className="gp-admin-pending-photo__title"
															title={ titleText }
														>
															{ titleText }
														</p>
													) }
													{ descText && (
														<div className="gp-admin-pending-photo__desc-wrap">
															<p
																className={ `gp-admin-pending-photo__desc${
																	isExpanded
																		? ' is-expanded'
																		: ''
																}` }
																title={
																	descText
																}
															>
																{ descText }
															</p>
															{ hasLongDesc && (
																<button
																	type="button"
																	className="gp-admin-pending-photo__more-btn"
																	onClick={ () =>
																		setExpandedDescMap(
																			(
																				prev
																			) => ( {
																				...prev,
																				[ img.id ]:
																					! prev[
																						img
																							.id
																					],
																			} )
																		)
																	}
																>
																	{ isExpanded
																		? __(
																				'Thu gọn',
																				'laca'
																		  )
																		: __(
																				'Xem thêm',
																				'laca'
																		  ) }
																</button>
															) }
														</div>
													) }
													{ takenDate && (
														<p className="gp-admin-pending-photo__meta">
															{ sprintf(
																/* translators: %s: ngày chụp ảnh */
																__(
																	'Ngày chụp: %s',
																	'laca'
																),
																takenDate
															) }
														</p>
													) }
													{ metaLine && (
														<p
															className="gp-admin-pending-photo__meta"
															title={ metaLine }
														>
															{ metaLine }
														</p>
													) }
												</div>
											</div>
										);
									} ) }
								</div>

								<div className="gp-admin-pending-card__actions">
									<Button
										variant="primary"
										disabled={ isBusy }
										isBusy={ isBusy }
										onClick={ () =>
											handleApproveAddition( group )
										}
									>
										{ sprintf(
											/* translators: 1: số ảnh giữ, 2: tổng ảnh */
											__(
												'Duyệt ảnh đã chọn (%1$d/%2$d)',
												'laca'
											),
											keptCount,
											imgs.length
										) }
									</Button>
									<Button
										variant="secondary"
										isDestructive
										disabled={ isBusy }
										onClick={ () =>
											setRejectAdditionTarget( group )
										}
									>
										{ __( 'Từ chối tất cả', 'laca' ) }
									</Button>
								</div>
							</div>
						);
					} ) }
				</div>
			) }
			{ ! loading && items.length > 0 && (
				<div className="gp-admin-pending-list">
					{ items.map( ( album ) => {
						const imgs = Array.isArray( album.images )
							? album.images
							: [];
						const keepState = keptMap[ album.id ] || {};
						const keptCount = imgs.filter(
							( im ) => keepState[ im.id ] !== false
						).length;
						const edit = editsMap[ album.id ] || {};
						const isBusy = busyId === album.id;

						return (
							<div
								key={ album.id }
								className="gp-admin-pending-card"
							>
								<div className="gp-admin-pending-card__top">
									<div>
										<strong>
											{ album.submitter_name ||
												__( 'Khách đóng góp', 'laca' ) }
										</strong>
										{ album.submitter_contact && (
											<span className="gp-admin-pending-card__meta">
												{ ' · ' }
												{ album.submitter_contact }
											</span>
										) }
										{ album.created_at && (
											<span className="gp-admin-pending-card__meta">
												{ ' · ' }
												{ new Date(
													album.created_at
												).toLocaleString( 'vi-VN' ) }
											</span>
										) }
									</div>
									<span className="gp-admin-badge gp-admin-badge--pending">
										{ sprintf(
											/* translators: %d: số ngày còn lại trước khi tự xoá */
											__( 'Còn %d ngày tự xoá', 'laca' ),
											Number( album.days_left ?? ttlDays )
										) }
									</span>
								</div>

								<div className="gp-admin-pending-card__fields">
									<TextControl
										label={ __( 'Tiêu đề album', 'laca' ) }
										value={ edit.title || '' }
										onChange={ ( val ) =>
											setAlbumEdit(
												album.id,
												'title',
												val
											)
										}
									/>
									<SelectControl
										label={ __( 'Phân loại', 'laca' ) }
										value={ edit.category || '' }
										options={ categoryOptions }
										onChange={ ( val ) =>
											setAlbumEdit(
												album.id,
												'category',
												val
											)
										}
									/>
									<TextControl
										label={ __( 'Ngày chụp', 'laca' ) }
										type="date"
										value={ edit.event_date || '' }
										onChange={ ( val ) =>
											setAlbumEdit(
												album.id,
												'event_date',
												val
											)
										}
									/>
								</div>

								<PersonMultiPicker
									persons={ allPersons }
									relationships={ allRelationships }
									selectedIds={ edit.person_ids || [] }
									onChange={ ( nextIds ) =>
										setAlbumEdit(
											album.id,
											'person_ids',
											nextIds
										)
									}
									label={ __( 'Người liên quan', 'laca' ) }
								/>

								{ album.description && (
									<p className="gp-admin-pending-card__desc">
										{ album.description }
									</p>
								) }

								<div className="gp-admin-pending-card__photos">
									{ imgs.map( ( img ) => {
										const checked =
											keepState[ img.id ] !== false;
										return (
											<div
												key={ img.id }
												className={ `gp-admin-pending-photo ${
													checked ? '' : 'is-dropped'
												}` }
											>
												<img
													src={
														img.thumb_url ||
														img.image_url
													}
													alt={ img.title || '' }
												/>
												<CheckboxControl
													label={
														checked
															? __(
																	'Giữ ảnh này',
																	'laca'
															  )
															: __(
																	'Sẽ bỏ ảnh',
																	'laca'
															  )
													}
													checked={ checked }
													onChange={ ( val ) =>
														toggleKeep(
															album.id,
															img.id,
															val
														)
													}
												/>
											</div>
										);
									} ) }
								</div>

								<div className="gp-admin-pending-card__actions">
									<Button
										variant="primary"
										disabled={ isBusy }
										isBusy={ isBusy }
										onClick={ () => handleApprove( album ) }
									>
										{ keptCount === imgs.length
											? sprintf(
													/* translators: %d: số ảnh */
													__(
														'Duyệt cả album (%d ảnh)',
														'laca'
													),
													imgs.length
											  )
											: sprintf(
													/* translators: 1: số ảnh giữ, 2: tổng ảnh */
													__(
														'Duyệt %1$d/%2$d ảnh đã chọn',
														'laca'
													),
													keptCount,
													imgs.length
											  ) }
									</Button>
									<Button
										variant="secondary"
										isDestructive
										disabled={ isBusy }
										onClick={ () =>
											setRejectTarget( album )
										}
									>
										{ __( 'Từ chối & xoá ảnh', 'laca' ) }
									</Button>
								</div>
							</div>
						);
					} ) }
				</div>
			) }

			{ rejectTarget && (
				<Modal
					title={ __( 'Xác nhận từ chối album', 'laca' ) }
					onRequestClose={ () => setRejectTarget( null ) }
				>
					<p>
						{ sprintf(
							/* translators: 1: tên album, 2: số ảnh sẽ xoá */
							__(
								'Từ chối album "%1$s" sẽ xoá ngay toàn bộ %2$d ảnh chờ duyệt khỏi máy chủ. Bạn có chắc chắn?',
								'laca'
							),
							rejectTarget.title || '',
							( rejectTarget.images || [] ).length
						) }
					</p>
					<div className="gp-admin-modal-actions">
						<Button
							variant="secondary"
							onClick={ () => setRejectTarget( null ) }
						>
							{ __( 'Huỷ', 'laca' ) }
						</Button>
						<Button
							variant="primary"
							isDestructive
							onClick={ handleRejectConfirm }
						>
							{ __( 'Từ chối & xoá ngay', 'laca' ) }
						</Button>
					</div>
				</Modal>
			) }
			{ rejectAdditionTarget && (
				<Modal
					title={ __( 'Xác nhận từ chối ảnh bổ sung', 'laca' ) }
					onRequestClose={ () => setRejectAdditionTarget( null ) }
				>
					<p>
						{ sprintf(
							/* translators: 1: số ảnh sẽ xoá, 2: tên album */
							__(
								'Từ chối và xoá ngay %1$d ảnh bổ sung cho album "%2$s"?',
								'laca'
							),
							( rejectAdditionTarget.images || [] ).length,
							rejectAdditionTarget.album?.title || ''
						) }
					</p>
					<div className="gp-admin-modal-actions">
						<Button
							variant="secondary"
							onClick={ () => setRejectAdditionTarget( null ) }
						>
							{ __( 'Huỷ', 'laca' ) }
						</Button>
						<Button
							variant="primary"
							isDestructive
							onClick={ handleRejectAdditionConfirm }
						>
							{ __( 'Từ chối tất cả', 'laca' ) }
						</Button>
					</div>
				</Modal>
			) }
		</div>
	);
}
