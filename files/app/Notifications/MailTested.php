<?php

declare(strict_types=1);

namespace Pterodactyl\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Pterodactyl\Models\User;

class MailTested extends Notification
{
    /**
     * The test is sent to an address rather than to the user, so it is written in their language here.
     */
    public function __construct(private readonly User $user)
    {
        $this->locale($user->preferredLocale());
    }

    /**
     * @return list<string>
     */
    public function via(): array
    {
        return ['mail'];
    }

    public function toMail(): MailMessage
    {
        return (new MailMessage)
            ->subject(__('Pterodactyl Test Message'))
            ->greeting(__('Hello :name!', ['name' => $this->user->name]))
            ->line(__("This is a test of the Pterodactyl mail system. You're good to go!"));
    }
}
