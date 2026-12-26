<?php
/**
 * Cấu hình dữ liệu mẫu cho lệnh `wp giapha demo seed`.
 * Mọi nội dung và thông tin liên hệ trong tệp này đều là dữ liệu mẫu hư cấu.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

return [
    'wp_options' => [
        'blogname'           => 'Gia phả họ Hà',
        'blogdescription'    => 'Uống nước nhớ nguồn',
        'timezone_string'    => 'Asia/Ho_Chi_Minh',
        'date_format'        => 'd/m/Y',
        'time_format'        => 'H:i',
        'users_can_register' => 1,
    ],

    'theme_options' => [
        'clan_name'             => 'Họ Hà',
        'clan_motto'            => 'Uống nước nhớ nguồn',
        'ancestral_hall_name'   => 'Nhà thờ họ Hà',
        'ancestral_anniversary' => 'Mùng 10 tháng 3 âm lịch',
        'address'               => 'Thôn Đông, xã Mẫu Sơn (địa chỉ mẫu)',
        'phone_number'          => '0900 000 000',
        'email'                 => 'lienhe@example.test',
        'hour_working'          => 'Chủ nhật, 8:00–11:00',
        'footer_note'           => 'Trang thông tin và lưu trữ gia phả trực tuyến của dòng họ Hà.',
        'facebook'              => '',
        'youtube'               => '',
        'tiktok'                => '',
        'zalo'                  => '',
        'googlemap'             => '',
        'footer_links_col1'     => [
            ['name' => 'Lịch sử dòng họ', 'url' => '/gioi-thieu/'],
            ['name' => 'Nhà thờ họ', 'url' => '/gioi-thieu/nha-tho-ho/'],
            ['name' => 'Tộc ước', 'url' => '/gioi-thieu/toc-uoc/'],
        ],
        'footer_links_col2'     => [
            ['name' => 'Lịch giỗ chạp', 'url' => '/lich-gio-chap/'],
            ['name' => 'Hướng dẫn sử dụng', 'url' => '/huong-dan/'],
            ['name' => 'Vào ứng dụng Gia phả', 'url' => '/gia-pha/'],
        ],
    ],

    'family_introduction' => implode("\n\n", [
        'Dòng họ Hà tại thôn Đông, xã Mẫu Sơn được cụ thủy tổ Hà Văn Tổ (1880–1950) gây dựng và truyền nối qua sáu thế hệ với hai chi chính là chi trưởng (cụ Hà Văn Trưởng) và chi thứ (cụ Hà Văn Thứ).',
        'Hằng năm, con cháu nội ngoại các chi từ khắp mọi miền trở về Nhà thờ họ Hà vào ngày mùng 10 tháng 3 âm lịch để tổ chức lễ giỗ tổ, đồng thời duy trì tiết Thanh minh, họp họ đầu xuân và Quỹ khuyến học động viên thế hệ trẻ.',
        'Ứng dụng Gia phả trực tuyến này giúp lưu giữ đầy đủ phả đồ, thông tin thành viên, ngày giỗ âm lịch và thư viện ảnh tư liệu của dòng họ. [Nội dung mẫu]',
    ]),

    'categories' => [
        ['name' => 'Tin dòng họ', 'slug' => 'tin-dong-ho', 'description' => 'Tin tức và thông báo sinh hoạt chung của dòng họ Hà.'],
        ['name' => 'Khuyến học', 'slug' => 'khuyen-hoc', 'description' => 'Hoạt động Quỹ khuyến học và khen thưởng con cháu.'],
        ['name' => 'Giỗ chạp', 'slug' => 'gio-chap', 'description' => 'Thông báo lễ giỗ tổ, tiết Thanh minh và các ngày lễ trọng.'],
    ],

    'pages' => [
        [
            'slug'     => 'trang-chu',
            'title'    => 'Trang chủ',
            'file'     => 'pages/trang-chu.html',
            'parent'   => null,
            'template' => '',
            'role'     => 'front',
        ],
        [
            'slug'     => 'gioi-thieu',
            'title'    => 'Lịch sử dòng họ',
            'file'     => 'pages/gioi-thieu.html',
            'parent'   => null,
            'template' => '',
            'role'     => '',
        ],
        [
            'slug'     => 'nha-tho-ho',
            'title'    => 'Nhà thờ họ',
            'file'     => 'pages/nha-tho-ho.html',
            'parent'   => 'gioi-thieu',
            'template' => '',
            'role'     => '',
        ],
        [
            'slug'     => 'toc-uoc',
            'title'    => 'Tộc ước',
            'file'     => 'pages/toc-uoc.html',
            'parent'   => 'gioi-thieu',
            'template' => '',
            'role'     => '',
        ],
        [
            'slug'     => 'lich-gio-chap',
            'title'    => 'Lịch giỗ chạp',
            'file'     => 'pages/lich-gio-chap.html',
            'parent'   => null,
            'template' => '',
            'role'     => '',
        ],
        [
            'slug'     => 'huong-dan',
            'title'    => 'Hướng dẫn sử dụng gia phả',
            'file'     => 'pages/huong-dan.html',
            'parent'   => null,
            'template' => '',
            'role'     => '',
        ],
        [
            'slug'     => 'tin-tuc',
            'title'    => 'Tin tức',
            'file'     => 'pages/tin-tuc.html',
            'parent'   => null,
            'template' => '',
            'role'     => 'posts',
        ],
        [
            'slug'     => 'thu-vien-anh',
            'title'    => 'Thư viện ảnh',
            'file'     => 'pages/thu-vien-anh.html',
            'parent'   => null,
            'template' => '',
            'role'     => '',
        ],
        [
            'slug'     => 'lien-he',
            'title'    => 'Liên hệ',
            'file'     => 'pages/lien-he.html',
            'parent'   => null,
            'template' => '',
            'role'     => '',
        ],
    ],

    'posts' => [
        [
            'slug'     => 'le-gio-to-ho-ha-nam-binh-ngo-2026',
            'title'    => 'Lễ giỗ tổ họ Hà năm Bính Ngọ 2026',
            'file'     => 'posts/le-gio-to-ho-ha-nam-binh-ngo-2026.html',
            'category' => 'gio-chap',
            'date'     => '2026-04-28 09:00:00',
            'excerpt'  => 'Đông đảo con cháu nội ngoại các chi họ Hà đã hội tụ về Nhà thờ họ tại thôn Đông để thành kính tổ chức Lễ giỗ cụ thủy tổ Hà Văn Tổ.',
        ],
        [
            'slug'     => 'trao-15-suat-hoc-bong-khuyen-hoc-cho-con-chau',
            'title'    => 'Trao 15 suất học bổng khuyến học cho con cháu',
            'file'     => 'posts/trao-15-suat-hoc-bong-khuyen-hoc-cho-con-chau.html',
            'category' => 'khuyen-hoc',
            'date'     => '2026-08-22 10:00:00',
            'excerpt'  => 'Ban khuyến học họ Hà tổ chức lễ tổng kết năm học và trao 15 suất học bổng động viên các cháu học sinh, sinh viên đạt thành tích xuất sắc.',
        ],
        [
            'slug'     => 'hoan-thanh-tu-bo-mai-nha-tho-ho',
            'title'    => 'Hoàn thành tu bổ mái nhà thờ họ',
            'file'     => 'posts/hoan-thanh-tu-bo-mai-nha-tho-ho.html',
            'category' => 'tin-dong-ho',
            'date'     => '2026-06-15 08:30:00',
            'excerpt'  => 'Công trình đảo ngói mũi hài, thay mới rui mè và chống thấm khu nội tự Nhà thờ họ Hà đã hoàn thành đúng tiến độ nhờ công đức con cháu.',
        ],
        [
            'slug'     => 'hop-mat-dau-xuan-va-mung-tho-cac-cu',
            'title'    => 'Họp mặt đầu xuân và mừng thọ các cụ',
            'file'     => 'posts/hop-mat-dau-xuan-va-mung-tho-cac-cu.html',
            'category' => 'gio-chap',
            'date'     => '2026-02-24 09:30:00',
            'excerpt'  => 'Hội đồng gia tộc họ Hà tổ chức buổi họp mặt mùng 6 tháng Giêng âm lịch, mừng thọ các cụ cao niên và thống nhất kế hoạch năm Bính Ngọ.',
        ],
        [
            'slug'     => 'keu-goi-bo-sung-thong-tin-cho-gia-pha',
            'title'    => 'Kêu gọi bổ sung thông tin cho gia phả',
            'file'     => 'posts/keu-goi-bo-sung-thong-tin-cho-gia-pha.html',
            'category' => 'tin-dong-ho',
            'date'     => '2026-09-10 14:00:00',
            'excerpt'  => 'Ban biên tập gia phả kính mong con cháu các chi rà soát, bổ sung thông tin thành viên và ảnh tư liệu để hoàn thiện kho gia phả trực tuyến.',
        ],
    ],

    'demo_users' => [
        [
            'login'        => 'demo-quantri',
            'email'        => 'demo-quantri@example.test',
            'display_name' => 'Quản trị mẫu (Họ Hà)',
            'role'         => 'giapha_admin',
            'status'       => 'active',
        ],
        [
            'login'        => 'demo-bientap',
            'email'        => 'demo-bientap@example.test',
            'display_name' => 'Biên tập mẫu (Họ Hà)',
            'role'         => 'giapha_editor',
            'status'       => 'active',
        ],
        [
            'login'        => 'demo-thanhvien',
            'email'        => 'demo-thanhvien@example.test',
            'display_name' => 'Thành viên mẫu (Họ Hà)',
            'role'         => 'giapha_member',
            'status'       => 'active',
        ],
        [
            'login'        => 'demo-choduyet',
            'email'        => 'demo-choduyet@example.test',
            'display_name' => 'Tài khoản chờ duyệt (mẫu)',
            'role'         => 'giapha_member',
            'status'       => 'pending',
        ],
        [
            'login'        => 'demo-bikhoa',
            'email'        => 'demo-bikhoa@example.test',
            'display_name' => 'Tài khoản bị khóa (mẫu)',
            'role'         => 'giapha_member',
            'status'       => 'locked',
        ],
    ],

    'gallery' => [
        [
            'title'       => 'Lễ giỗ tổ 2025',
            'description' => 'Con cháu các chi họ Hà dâng hương tưởng niệm cụ thủy tổ tại Nhà thờ họ. [Ảnh mẫu]',
            'category'    => 'Giỗ tổ & lễ trọng',
            'event_date'  => '2025-04-07',
            'bg_rgb'      => [106, 20, 20],
            'accent_rgb'  => [176, 125, 43],
            'label'       => 'Anh mau 1 - Le gio to 2025',
            'person_nns'  => [14, 21, 25, 34],
            'photo_count' => 1,
        ],
        [
            'title'       => 'Nhà thờ họ sau tu bổ',
            'description' => 'Toàn cảnh Nhà thờ họ Hà khang trang sau đợt lợp lại mái ngói và sơn son thếp vàng hoành phi. [Ảnh mẫu]',
            'category'    => 'Nhà thờ họ',
            'event_date'  => '2026-06-15',
            'bg_rgb'      => [138, 28, 28],
            'accent_rgb'  => [243, 231, 207],
            'label'       => 'Anh mau 2 - Nha tho ho sau tu bo',
            'person_nns'  => [21, 23, 27],
            'photo_count' => 1,
        ],
        [
            'title'       => 'Họp họ đầu xuân',
            'description' => 'Buổi họp mặt mùng 6 tháng Giêng âm lịch và lễ mừng thọ các cụ cao tuổi trong dòng họ. [Ảnh mẫu]',
            'category'    => 'Họp họ',
            'event_date'  => '2026-02-22',
            'bg_rgb'      => [92, 68, 36],
            'accent_rgb'  => [243, 231, 207],
            'label'       => 'Hop ho dau xuan',
            'person_nns'  => [14, 18, 20, 21],
            'photo_count' => 3,
        ],
        [
            'title'       => 'Trao học bổng khuyến học họ Hà',
            'description' => 'Lễ trao 15 suất học bổng khuyến học cho các cháu học sinh, sinh viên đạt thành tích tốt. [Ảnh mẫu]',
            'category'    => 'Họp họ',
            'event_date'  => '2026-08-20',
            'bg_rgb'      => [45, 58, 72],
            'accent_rgb'  => [176, 125, 43],
            'label'       => 'Trao hoc bong',
            'person_nns'  => [34, 37, 42, 43],
            'photo_count' => 11,
        ],
    ],
];
