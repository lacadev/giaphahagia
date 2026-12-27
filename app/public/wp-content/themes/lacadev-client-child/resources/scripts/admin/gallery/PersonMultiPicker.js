import { useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

function normalizeSearch( text ) {
	return String( text || '' )
		.normalize( 'NFD' )
		.replace( /[\u0300-\u036f]/g, '' )
		.replace( /đ/g, 'd' )
		.replace( /Đ/g, 'd' )
		.toLowerCase()
		.trim();
}

function buildLineageMap( persons, relationships ) {
	const byId = new Map();
	persons.forEach( ( p ) => byId.set( p.id, p ) );

	const parentByChild = new Map();
	( relationships || [] ).forEach( ( r ) => {
		if ( r.type !== 'biological_child' && r.type !== 'adopted_child' ) {
			return;
		}
		const prev = parentByChild.get( r.person_b );
		const parent = byId.get( r.person_a );
		if ( ! parent ) {
			return;
		}
		if (
			! prev ||
			( prev.gender !== 'male' && parent.gender === 'male' )
		) {
			parentByChild.set( r.person_b, parent );
		}
	} );

	const hints = new Map();
	persons.forEach( ( p ) => {
		const chain = [];
		const seen = new Set( [ p.id ] );
		let cur = parentByChild.get( p.id );
		while ( cur && ! seen.has( cur.id ) && chain.length < 4 ) {
			seen.add( cur.id );
			chain.unshift( cur.full_name );
			cur = parentByChild.get( cur.id );
		}
		const parts = [];
		if ( p.generation !== null && p.generation !== undefined ) {
			parts.push(
				sprintf(
					/* translators: %d: số đời */
					__( 'Đời %d', 'laca' ),
					Number( p.generation )
				)
			);
		}
		if ( p.birth_year ) {
			parts.push( String( p.birth_year ) );
		}
		if ( chain.length > 0 ) {
			parts.push( chain.slice( -3 ).join( ' → ' ) );
		}
		hints.set( p.id, parts.join( ' · ' ) );
	} );
	return hints;
}

export default function PersonMultiPicker( {
	persons = [],
	relationships = [],
	selectedIds = [],
	onChange,
	maxCount = 50,
	label,
	placeholder,
} ) {
	const [ query, setQuery ] = useState( '' );
	const [ open, setOpen ] = useState( false );

	const byId = useMemo( () => {
		const m = new Map();
		persons.forEach( ( p ) => m.set( p.id, p ) );
		return m;
	}, [ persons ] );

	const hints = useMemo(
		() => buildLineageMap( persons, relationships ),
		[ persons, relationships ]
	);

	const selectedSet = useMemo(
		() => new Set( selectedIds ),
		[ selectedIds ]
	);

	const selectedPersons = useMemo(
		() => selectedIds.map( ( id ) => byId.get( id ) ).filter( Boolean ),
		[ selectedIds, byId ]
	);

	const candidates = useMemo( () => {
		const normQ = normalizeSearch( query );
		const out = [];
		for ( let i = 0; i < persons.length; i++ ) {
			const p = persons[ i ];
			if ( selectedSet.has( p.id ) ) {
				continue;
			}
			if ( ! normQ ) {
				out.push( p );
			} else {
				const hay = normalizeSearch(
					`${ p.full_name || '' } ${ p.other_names || '' } ${
						hints.get( p.id ) || ''
					}`
				);
				if ( hay.includes( normQ ) ) {
					out.push( p );
				}
			}
			if ( out.length >= 20 ) {
				break;
			}
		}
		return out;
	}, [ persons, selectedSet, query, hints ] );

	const handleAdd = ( id ) => {
		if ( selectedSet.has( id ) || selectedIds.length >= maxCount ) {
			return;
		}
		onChange( [ ...selectedIds, id ] );
		setQuery( '' );
	};

	const handleRemove = ( id ) => {
		onChange( selectedIds.filter( ( x ) => x !== id ) );
	};

	return (
		<div className="gp-admin-person-picker">
			<div className="gp-admin-person-picker__head">
				<span className="gp-admin-person-picker__label">
					{ label || __( 'Người liên quan', 'laca' ) }
				</span>
				<span className="gp-admin-person-picker__count">
					{ sprintf(
						/* translators: 1: số đã chọn, 2: tối đa */
						__( '%1$d/%2$d người', 'laca' ),
						selectedIds.length,
						maxCount
					) }
				</span>
			</div>

			{ selectedPersons.length > 0 && (
				<div className="gp-admin-person-picker__chips">
					{ selectedPersons.map( ( p ) => (
						<span key={ p.id } className="gp-admin-person-chip">
							<span>{ p.full_name }</span>
							{ p.generation !== null &&
								p.generation !== undefined && (
									<small>
										{ sprintf(
											/* translators: %d: số đời */
											__( 'Đ%d', 'laca' ),
											Number( p.generation )
										) }
									</small>
								) }
							<button
								type="button"
								className="gp-admin-person-chip__rm"
								aria-label={ sprintf(
									/* translators: %s: họ tên */
									__( 'Gỡ %s', 'laca' ),
									p.full_name
								) }
								onClick={ () => handleRemove( p.id ) }
							>
								×
							</button>
						</span>
					) ) }
				</div>
			) }

			<div className="gp-admin-person-picker__input-wrap">
				<input
					type="search"
					className="components-text-control__input gp-admin-person-picker__input"
					value={ query }
					disabled={ selectedIds.length >= maxCount }
					onFocus={ () => setOpen( true ) }
					onBlur={ () =>
						window.setTimeout( () => setOpen( false ), 160 )
					}
					onChange={ ( ev ) => {
						setQuery( ev.target.value );
						setOpen( true );
					} }
					placeholder={
						placeholder ||
						__(
							'Gõ tên (có/không dấu) để tìm và gắn người liên quan…',
							'laca'
						)
					}
				/>
				{ open && (
					<div
						className="gp-admin-person-picker__menu"
						role="listbox"
					>
						{ candidates.length === 0 ? (
							<div className="gp-admin-person-picker__empty">
								{ __(
									'Không tìm thấy thành viên phù hợp.',
									'laca'
								) }
							</div>
						) : (
							candidates.map( ( p ) => (
								<button
									key={ p.id }
									type="button"
									role="option"
									aria-selected={ false }
									className="gp-admin-person-picker__option"
									onMouseDown={ ( ev ) => {
										ev.preventDefault();
										handleAdd( p.id );
									} }
								>
									<strong>{ p.full_name }</strong>
									{ hints.get( p.id ) && (
										<span>{ hints.get( p.id ) }</span>
									) }
								</button>
							) )
						) }
					</div>
				) }
			</div>
		</div>
	);
}
