# Snowballz AI provider setup

The AI page keeps Pollinations as the no-key fallback. Optional providers are routed through the Supabase Edge Function `snowballz-ai`; provider keys are never placed in the browser bundle or committed to GitHub.

## Providers wired in

- Groq — `GROQ_API_KEY`
- Google Gemini — `GEMINI_API_KEY`
- Mistral — `MISTRAL_API_KEY`
- OpenRouter — `OPENROUTER_API_KEY`
- DeepSeek — `DEEPSEEK_API_KEY`
- OpenAI — `OPENAI_API_KEY`
- Venice — `VENICE_API_KEY`

You only need to configure the providers you want to use. If a key is missing, that provider will return a clear setup error and the free Pollinations option remains available.

## Configure keys

In the Supabase dashboard for project `ltmdfhcbldhyahmranzy`, open **Edge Functions → Secrets** and add the provider secrets above. Paste each key into the matching secret value. Do not paste keys into `index.html`, `snowballz-cloud.js`, GitHub, or a public issue.

## Deploy the function

From the repository root with the Supabase CLI installed:

```sh
supabase login
supabase link --project-ref ltmdfhcbldhyahmranzy
supabase functions deploy snowballz-ai
```

The function uses JWT verification, so optional paid providers require a signed-in Snowballz account. Image input is still supported only by providers that have a separate vision implementation; this first secure multi-provider version is text-only.

## Social features and leaderboard database

Run `supabase-social-leaderboards.sql` in the Supabase SQL Editor after the existing chat and admin setup scripts. It creates the numeric chat-member mapping, friend requests, friendships, private messages, and the public playtime leaderboard RPC. The leaderboard reads the existing `play_sessions` table and applies the four-hour session cap. The migration also enables public-channel image uploads through a separate Supabase Storage bucket. Optional AI image analysis is currently supported through the ChatGPT provider; other providers are text-only.
