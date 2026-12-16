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
  it('decodes a complete single-text MCP envelope without changing the verified parts', () => {
    for (const audio of [true, false]) {
      const original = fixture(audio)
      const [metadata, view] = original.split('\n')
      const blocks = JSON.parse(view!).item.result.content as unknown[]
      const wrapped = event('video_view', { source_ref: ref, fps: 1 }, [text({ content: blocks })])
      expect(videoParts(`${metadata}\n${wrapped}`, file, req)).toEqual(videoParts(original, file, req))
    }
  })
  it('rejects partial, malformed, paginated, wrong-source and off-grid wrapped media', () => {
    const [metadata, view] = fixture(false).split('\n')
    const blocks = JSON.parse(view!).item.result.content as unknown[]
    const info = { window_seconds: [1, 2], frame_count: 1 }
    const wrap = (content: unknown[]) => text({ content })
    const complete = wrap(blocks)
    for (const content of [
      [text({ content: blocks, truncated: true })], [text({ content: blocks, isError: true })],
      [{ type: 'text', text: complete.text.slice(0, -1) }], [complete, complete], [wrap([complete])],
      [wrap(blocks.slice(0, -1))], [wrap([...blocks, { type: 'text', text: '... truncated' }])],
      [wrap([text({ ...info, next_cursor: 'more' }), ...blocks.slice(1)])],
      [wrap([text({ ...info, source_ref: 'sediment://file_wrong' }), ...blocks.slice(1)])],
      [wrap([blocks[0], { type: 'text', text: 'Frame at 1.5000 seconds.' }, blocks[2]])],
      [wrap([blocks[0], blocks[1], { type: 'image', mimeType: 'image/png', data: 'AAA...' }])],
    ]) {
      const wrapped = event('video_view', { source_ref: ref, fps: 1 }, content)
      expect(() => videoParts(`${metadata}\n${wrapped}`, file, req)).toThrow()
    }
    const short = event('video_view', { source_ref: ref, fps: 2 }, [complete])
    expect(() => videoParts(`${metadata}\n${short}`, file, { ...req, fps: 2 })).toThrow()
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
