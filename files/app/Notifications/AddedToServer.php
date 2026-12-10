<?php

declare(strict_types=1);

namespace Pterodactyl\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class AddedToServer extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * Create a new notification instance.
     *
     * @param  array{user: string, name: string, uuidShort: string}  $server
     */
    public function __construct(
        public readonly array $server,
    ) {
        $this->afterCommit();
    }

    /**
     * Get the notification's delivery channels.
     *
     * @return list<string>
     */
    public function via(): array
    {
        return ['mail'];
    }

    /**
     * Get the mail representation of the notification.
     */
    public function toMail(): MailMessage
    {
        return (new MailMessage)
            ->subject(__('You have been added to a server'))
            ->greeting(__('Hello :name!', ['name' => $this->server['user']]))
            ->line(__('You have been added as a subuser for the following server, allowing you certain control over the server.'))
            ->line(__('Server Name: :value', ['value' => $this->server['name']]))
            ->action(__('Visit Server'), url('/server/'.$this->server['uuidShort']));
    }
}
