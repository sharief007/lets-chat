# Supabase Setup Instructions

## 1. Create Supabase Project

1. Go to https://supabase.com and create a new project
2. Copy your project URL and anon key

## 2. Create `.env.local` file in the root directory:

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

## 3. Database Setup

Run this SQL in the Supabase SQL Editor:

```sql
-- Create signaling messages table
create table signaling_messages (
  id uuid default gen_random_uuid() primary key,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  sender_email text not null,
  recipient_email text not null,
  message_type text not null,
  payload text not null
);

-- Enable RLS
alter table signaling_messages enable row level security;

-- Create policy for allowed users
create policy "Allow He and She Access"
on signaling_messages
for all
using (
  auth.email() in ('he@gmail.com', 'she@gmail.com')
);

-- Create index for efficient queries
create index signaling_messages_recipient_idx on signaling_messages(recipient_email, created_at desc);

-- Enable Realtime
alter publication supabase_realtime add table signaling_messages;
```

## 4. Configure Google OAuth

1. Go to Authentication > Providers in Supabase Dashboard
2. Enable Google provider
3. Add your Google OAuth credentials
4. Add authorized redirect URIs (your app URL and localhost for development)

## 5. Update Allowed Emails

Edit `src/config.ts` and replace 'he@gmail.com' and 'she@gmail.com' with your actual email addresses.
