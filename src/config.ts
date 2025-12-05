// Environment variables for Supabase
// Create a .env.local file with these values:
// VITE_SUPABASE_URL=your-project-url
// VITE_SUPABASE_ANON_KEY=your-anon-key

export const config = {
  supabase: {
    url: import.meta.env.VITE_SUPABASE_URL || '',
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
  },
  allowedEmails: ['he@gmail.com', 'she@gmail.com'],
}
