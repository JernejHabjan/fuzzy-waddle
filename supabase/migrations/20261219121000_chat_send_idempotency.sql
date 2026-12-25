-- Preserve one message when a client replays a send after losing its acknowledgement.
alter table public.chat_messages add column client_message_id uuid;
create unique index chat_messages_client_message_unique_idx
  on public.chat_messages (channel_id, sender_user_id, client_message_id);
