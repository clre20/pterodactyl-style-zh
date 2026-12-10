<?php

declare(strict_types=1);

return [
    'location' => [
        'no_location_found' => '找不到符合此簡碼的位置。',
        'ask_short' => '位置簡碼',
        'ask_long' => '位置說明',
        'created' => '已成功建立新位置（:name），ID 為 :id。',
        'deleted' => '已成功刪除指定的位置。',
    ],
    'user' => [
        'search_users' => '請輸入使用者名稱、使用者 ID 或電子郵件地址',
        'select_search_user' => '要刪除的使用者 ID（輸入「0」重新搜尋）',
        'deleted' => '已從面板刪除使用者。',
        'confirm_delete' => '確定要從面板刪除此使用者嗎？',
        'no_users_found' => '找不到符合搜尋條件的使用者。',
        'multiple_found' => '找到多個符合的帳戶，因使用了 --no-interaction 參數而無法刪除使用者。',
        'ask_admin' => '此使用者是否為管理員？',
        'ask_email' => '電子郵件地址',
        'ask_username' => '使用者名稱',
        'ask_name_first' => '名字',
        'ask_name_last' => '姓氏',
        'ask_password' => '密碼',
        'ask_password_tip' => '若要建立帳戶並以電子郵件寄送隨機密碼給使用者，請重新執行此指令（CTRL+C）並加上 `--no-password` 參數。',
        'ask_password_help' => '密碼長度至少需要 8 個字元。',
        '2fa_help_text' => [
            '此指令會停用使用者帳戶的雙重驗證（若已啟用）。僅應在使用者無法登入帳戶時，作為帳戶復原手段使用。',
            '若這不是您要執行的操作，請按 CTRL+C 結束。',
        ],
        '2fa_disabled' => '已停用 :email 的雙重驗證。',
    ],
    'schedule' => [
        'output_line' => '正在派送 `:schedule`（:hash）中第一個任務的工作。',
    ],
    'maintenance' => [
        'deleting_service_backup' => '正在刪除服務備份檔案 :file。',
    ],
    'server' => [
        'rebuild_failed' => '節點「:node」上「:name」（#:id）的重建請求失敗，錯誤：:message',
        'reinstall' => [
            'failed' => '節點「:node」上「:name」（#:id）的重新安裝請求失敗，錯誤：:message',
            'confirm' => '即將對一批伺服器執行重新安裝，確定要繼續嗎？',
        ],
        'power' => [
            'confirm' => '即將對 :count 台伺服器執行 :action，確定要繼續嗎？',
            'action_failed' => '節點「:node」上「:name」（#:id）的電源操作請求失敗，錯誤：:message',
        ],
    ],
    'environment' => [
        'mail' => [
            'ask_smtp_host' => 'SMTP 主機（例如 smtp.gmail.com）',
            'ask_smtp_port' => 'SMTP 連接埠',
            'ask_smtp_username' => 'SMTP 使用者名稱',
            'ask_smtp_password' => 'SMTP 密碼',
            'ask_mailgun_domain' => 'Mailgun 網域',
            'ask_mailgun_endpoint' => 'Mailgun 端點',
            'ask_mailgun_secret' => 'Mailgun 密鑰',
            'ask_mandrill_secret' => 'Mandrill 密鑰',
            'ask_postmark_username' => 'Postmark API 金鑰',
            'ask_driver' => '要使用哪個驅動程式寄送電子郵件？',
            'ask_mail_from' => '寄件者電子郵件地址',
            'ask_mail_name' => '寄件者顯示名稱',
            'ask_encryption' => '要使用的加密方式',
        ],
    ],
];
