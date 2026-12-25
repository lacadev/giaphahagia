<?php
/**
 * App Layout: layouts/app.php
 *
 * Trang kết quả tìm kiếm (tương thích JS load-more của parent search.js).
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

$search_query    = get_search_query();
$post_types      = get_post_types(['public' => true], 'objects');
$organized_types = [
	'post'  => [],
	'page'  => [],
	'other' => [],
];

foreach ($post_types as $post_type) {
	$type_name = $post_type->name;
	if ($type_name === 'attachment') {
		continue;
	}
	if ($type_name === 'post') {
		$organized_types['post'][] = $type_name;
	} elseif ($type_name === 'page') {
		$organized_types['page'][] = $type_name;
	} else {
		$organized_types['other'][] = $type_name;
	}
}

$sections = [];

if (!empty($organized_types['post'])) {
	$paged_post = max(1, (int) get_query_var('paged_post', 1));
	$posts      = new WP_Query([
		'post_type'      => 'post',
		'posts_per_page' => 8,
		's'              => $search_query,
		'post_status'    => 'publish',
		'paged'          => $paged_post,
	]);
	if ($posts->have_posts()) {
		update_post_caches($posts->posts, 'post', true, true);
		update_object_term_cache(wp_list_pluck($posts->posts, 'ID'), 'post');
		$sections['post'] = [
			'label'         => __('Bài viết', 'laca'),
			'query'         => $posts,
			'template_slug' => 'post',
			'paged'         => $paged_post,
		];
	}
}

if (!empty($organized_types['page'])) {
	$paged_page = max(1, (int) get_query_var('paged_page', 1));
	$pages      = new WP_Query([
		'post_type'      => 'page',
		'posts_per_page' => 8,
		's'              => $search_query,
		'post_status'    => 'publish',
		'paged'          => $paged_page,
	]);
	if ($pages->have_posts()) {
		update_post_caches($pages->posts, 'page', true, true);
		$sections['page'] = [
			'label'         => __('Trang', 'laca'),
			'query'         => $pages,
			'template_slug' => 'post',
			'paged'         => $paged_page,
		];
	}
}

foreach ($organized_types['other'] as $custom_type) {
	$paged_custom = max(1, (int) get_query_var('paged_' . $custom_type, 1));
	$custom_posts = new WP_Query([
		'post_type'      => $custom_type,
		'posts_per_page' => 8,
		's'              => $search_query,
		'post_status'    => 'publish',
		'paged'          => $paged_custom,
	]);
	if ($custom_posts->have_posts()) {
		$post_type_obj          = get_post_type_object($custom_type);
		$sections[$custom_type] = [
			'label'         => $post_type_obj ? $post_type_obj->labels->name : $custom_type,
			'query'         => $custom_posts,
			'template_slug' => $custom_type,
			'paged'         => $paged_custom,
		];
	}
}

$total_results = 0;
foreach ($sections as $section) {
	$total_results += (int) $section['query']->found_posts;
}
$active_key = array_key_first($sections);
?>

<div class="search-results-page">
	<div class="page-hero">
		<div class="container-fluid page-hero__inner">
			<div class="hero-content">
				<?php if (function_exists('laca_seo_breadcrumbs') || function_exists('rank_math_the_breadcrumbs')): ?>
					<div class="page-hero__breadcrumb">
						<?php
						if (function_exists('laca_seo_breadcrumbs')) {
							laca_seo_breadcrumbs();
						} elseif (function_exists('rank_math_the_breadcrumbs')) {
							rank_math_the_breadcrumbs();
						}
						?>
					</div>
				<?php endif; ?>
				<h1 class="page-title">
					<?php
					if ($search_query !== '') {
						printf(
							/* translators: %s: từ khóa tìm kiếm */
							esc_html__('Tìm kiếm: %s', 'laca'),
							esc_html($search_query)
						);
					} else {
						esc_html_e('Tìm kiếm', 'laca');
					}
					?>
				</h1>
				<p class="search-results-page__subtitle">
					<?php
					printf(
						/* translators: 1: số kết quả, 2: từ khóa tìm kiếm */
						esc_html__('%1$d kết quả cho "%2$s"', 'laca'),
						(int) $total_results,
						esc_html($search_query)
					);
					?>
				</p>
			</div>
		</div>
	</div>

	<div class="container-fluid search-results-page__body">
		<?php if (!empty($sections)): ?>
			<nav class="search-results-page__tabs" aria-label="<?php esc_attr_e('Lọc theo loại kết quả', 'laca'); ?>">
				<?php foreach ($sections as $key => $section): ?>
					<a href="#search-section-<?php echo esc_attr($key); ?>" class="search-results-page__tab<?php echo $key === $active_key ? ' is-active' : ''; ?>">
						<?php echo esc_html($section['label']); ?>
					</a>
				<?php endforeach; ?>
			</nav>
		<?php endif; ?>

		<?php
		foreach ($sections as $key => $section):
			$query           = $section['query'];
			$total_displayed = ($section['paged'] - 1) * 8 + $query->post_count;
			?>
			<section id="search-section-<?php echo esc_attr($key); ?>" class="search-section search-section--<?php echo esc_attr($key); ?>">
				<h2 class="search-section__title">
					<strong>
						<?php
						printf(
							/* translators: %s: tên nhóm loại nội dung */
							esc_html__('%s liên quan', 'laca'),
							esc_html($section['label'])
						);
						?>
					</strong>
					<span
						class="search-section__count"
						data-displayed="<?php echo (int) $total_displayed; ?>"
						data-total="<?php echo (int) $query->found_posts; ?>"
					>
						(<?php
						printf(
							/* translators: 1: số hiển thị, 2: tổng số */
							esc_html__('hiển thị %1$d/%2$d', 'laca'),
							(int) $total_displayed,
							(int) $query->found_posts
						);
						?>)
					</span>
				</h2>
				<div class="list-post">
					<?php
					$templateSlug = $section['template_slug'];
					if (!locate_template("template-parts/loop-{$templateSlug}.php")) {
						$templateSlug = 'post';
					}
					while ($query->have_posts()):
						$query->the_post();
						get_template_part('template-parts/loop', $templateSlug);
					endwhile;
					wp_reset_postdata();
					?>
				</div>
				<?php if ($query->max_num_pages > 1): ?>
					<div class="load-more-container">
						<button
							type="button"
							class="load-more-btn btn-pill btn-pill--outline"
							data-post-type="<?php echo esc_attr($key); ?>"
							data-search="<?php echo esc_attr($search_query); ?>"
							data-page="1"
							data-max-pages="<?php echo (int) $query->max_num_pages; ?>"
						>
							<?php esc_html_e('Xem thêm', 'laca'); ?>
						</button>
					</div>
				<?php endif; ?>
			</section>
		<?php endforeach; ?>

		<?php if (empty($sections)): ?>
			<div class="search-results-page__empty">
				<h2>
					<?php
					printf(
						/* translators: %s: từ khóa tìm kiếm */
						esc_html__('Không tìm thấy kết quả nào cho "%s"', 'laca'),
						esc_html($search_query)
					);
					?>
				</h2>
				<p><?php esc_html_e('Vui lòng thử lại với từ khóa khác.', 'laca'); ?></p>
			</div>
		<?php endif; ?>
	</div>
</div>
