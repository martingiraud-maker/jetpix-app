/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_TSA?: 'demo' | 'universign' | 'disig'
  readonly VITE_TSA_ENDPOINT?: string
}
