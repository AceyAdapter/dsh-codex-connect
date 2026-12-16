# Astra media tools

This fork registers three DSH tools when the tools and filesystem services are present. Each requests approval before reading/uploading a regular file in the session workspace. Declining or disabling prompts prevents the operation. Never send a file you are not authorized to share.

| Tool | Example arguments | Limits |
|---|---|---|
| `read_audio` | `{"source":"cue.wav","question":"What sounds overlap?"}` | Whole WAV/MP3/M4A/OGG, ≤32 MiB; provider duration limits apply. |
| `read_video` | `{"source":"clip.mp4","question":"What changes during the opening?"}` | First 8 seconds at 3 fps by default. |
| `inspect_video_segment` | `{"source":"clip.mp4","start":0.5,"end":1,"fps":8,"question":"When do the hands clasp?"}` | Seconds, exclusive end, 12 fps by default. |

Videos: MP4/WebM ≤128 MiB, 1–30 fps, ≤60 requested frames. The CLI is asked for 240p. Only complete single-page results are accepted, including results serialized inside one JSON text block. Complex footage may paginate at far fewer frames; use `inspect_video_segment` with a shorter window (e.g. 0.5 seconds at 8 fps). Never interpret a partial page as a complete review. Each call uploads the **entire** file, even for a segment. Each video uses a temporary owner-only copy and a read-only, ephemeral Codex CLI turn. The CLI bundled with ChatGPT for Mac must be installed and signed in with access to the first-party Video Understanding app. The CLI uses the ChatGPT sign-in, not necessarily the same account as DSH. Only approve where both accounts are authorized. The temporary file is removed after use; local cleanup does not delete the provider upload.

The CLI uses `video_understanding.get_metadata` and `video_understanding.video_view`. The connector checks the source reference, timestamps, requested window, rate, frame count and soundtrack before sending native returned media and the question through the connector's OAuth account to `gpt-6.3-astra`. This consumes Codex usage for both steps. Audio-only requests use the connector directly. No fallback to an API key, local frame extraction or transcription. This is not the public Responses API `video_read` tool. Do not treat timestamps as sample-accurate.

Verified with Codex CLI 0.177.1, DSH 0.2.2-rc.5, Node 24.19.0. Synthetic tests: 3-second MP4 with a tone over yellow between magenta and blue (12 frames); silent version (9 frames); [1,2) yellow segment with tone (12 frames). Timings varied across model runs. Account availability, CLI event schemas, and native tool names may change. A missing or unverified media result fails the tool rather than using a text-only answer. No project footage is needed for unit tests: `pnpm exec vitest run tests/media-*.spec.ts`.

[OpenAI Video Understanding](https://help.openai.com/en/articles/20001708-analyze-uploaded-videos-with-video-understanding)
