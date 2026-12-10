<?php

declare(strict_types=1);

return [
    'permissions' => [
        'websocket_*' => '允許存取此伺服器的 WebSocket。',
        'control_console' => '允許使用者傳送資料到伺服器主控台。',
        'control_start' => '允許使用者啟動伺服器。',
        'control_stop' => '允許使用者停止伺服器。',
        'control_restart' => '允許使用者重新啟動伺服器。',
        'control_kill' => '允許使用者強制終止伺服器。',
        'user_create' => '允許使用者為伺服器建立新的使用者帳戶。',
        'user_read' => '允許使用者查看此伺服器的使用者。',
        'user_update' => '允許使用者修改此伺服器的其他使用者。',
        'user_delete' => '允許使用者刪除此伺服器的其他使用者。',
        'file_create' => '允許使用者建立新的檔案與資料夾。',
        'file_read' => '允許使用者查看此伺服器的檔案與資料夾，以及其內容。',
        'file_update' => '允許使用者修改伺服器的檔案與資料夾。',
        'file_delete' => '允許使用者刪除檔案與資料夾。',
        'file_archive' => '允許使用者建立壓縮檔以及解壓縮現有的壓縮檔。',
        'file_sftp' => '允許使用者透過 SFTP 用戶端執行上述檔案操作。',
        'allocation_read' => '允許存取伺服器的連接埠管理頁面。',
        'allocation_update' => '允許使用者修改伺服器的連接埠。',
        'database_create' => '允許使用者為伺服器建立新資料庫。',
        'database_read' => '允許使用者查看伺服器的資料庫。',
        'database_update' => '允許使用者修改資料庫。若使用者沒有「查看密碼」權限，將無法修改密碼。',
        'database_delete' => '允許使用者刪除資料庫。',
        'database_view_password' => '允許使用者查看資料庫密碼。',
        'schedule_create' => '允許使用者為伺服器建立新排程。',
        'schedule_read' => '允許使用者查看伺服器的排程。',
        'schedule_update' => '允許使用者修改現有的伺服器排程。',
        'schedule_delete' => '允許使用者刪除伺服器的排程。',
    ],
];
