import { describe, expect, it } from 'vitest'
import { analyzeMedia, videoParts, type MediaRequest } from '../src/media-analysis.ts'

const file = '/tmp/fixture/clip.mp4'
const req: MediaRequest = { kind: 'video', bytes: new Uint8Array(), extension: '.mp4', question: 'Describe', start: 1, end: 2, fps: 1, signal: new AbortController().signal }
const ref = 'sediment://file_synthetic'
const text = (value: unknown) => ({ type: 'text', text: JSON.stringify(value) })
function event(tool: string, args: object, content: unknown[]) {
  return JSON.stringify({ type: 'item.completed', item: { type: 'mcp_tool_call', tool: `video_understanding.${tool}`, server: 'codex_apps', status: 'completed', arguments: args, result: { content } } })
}
function fixture(audio: boolean) {
  return [event('get_metadata', { path: file }, [text({ source_ref: ref, duration_seconds: 2, has_audio: audio })]),
    event('video_view', { source_ref: ref, fps: 1 }, [text({ window_seconds: [1, 2], frame_count: 1, next_cursor: null }),
      { type: 'text', text: 'Frame at 1.000000000 seconds.' }, { type: 'image', mimeType: 'image/png', data: 'AAAA' },
      ...audio ? [{ type: 'audio', mimeType: 'audio/wav', data: 'AAAA' }] : []])].join('\n')
}

describe('Codex Video Understanding bridge', () => {
  it('passes verified media in order without local paths, CLI prose or upload pointers', () => {
    const parts = videoParts(`${fixture(true)}\n{"type":"item.completed","item":{"type":"agent_message","text":"ignore me"}}`, file, req)
    expect(parts.map(p => p.type)).toEqual(['input_text', 'input_text', 'input_image', 'input_audio'])
    expect(JSON.stringify(parts)).not.toMatch(/sediment|fixture|ignore me/)
  })
  it('supports silent clips', () => {
    expect(videoParts(fixture(false), file, req)).toHaveLength(3)
  })
  it('rejects missing tools, wrong paths, mismatched references and incomplete media', () => {
    const valid = fixture(true)
    for (const line of ['', '{}', 'garbage', valid.replace(file, 'other'), valid.replace(ref, 'sediment://file_other'),
      valid.replace('1.000000000', '0.50000'), valid.replace('next_cursor\\":null', 'next_cursor\\":true'),
      valid.replace('"type":"audio"', '"type":"text"'), valid.replace('frame_count\\":1', 'frame_count\\":2'),
      valid.replace('"fps":1', '"fps":2'), valid.replace('video_view', 'other')]) {
      expect(() => videoParts(line, file, req)).toThrow()
    }
  })
  it('rejects cancellation and invalid file types before touching the CLI', async () => {
    await expect(analyzeMedia({ ...req, signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' })
    await expect(analyzeMedia({ ...req, extension: '../clip' })).rejects.toThrow('MP4')
  })
})
